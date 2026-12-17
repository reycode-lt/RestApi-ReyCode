package main

import (
	"encoding/base64"
	"encoding/json"
	"fmt"
	"io"
	"log"
	"net"
	"net/http"
	"net/url"
	"os"
	"strings"
	"sync"
	"time"
)

var mascot, _ = base64.StdEncoding.DecodeString(mascotB64)

var bangersFont, _ = base64.StdEncoding.DecodeString(bangersB64)

var startTime = time.Now()

type limiter struct {
	mu   sync.Mutex
	hits map[string][]time.Time
}

var apiLimiter = &limiter{hits: map[string][]time.Time{}}

func (l *limiter) allow(key string, max int, window time.Duration) bool {
	l.mu.Lock()
	defer l.mu.Unlock()
	now := time.Now()
	kept := l.hits[key][:0]
	for _, t := range l.hits[key] {
		if now.Sub(t) < window {
			kept = append(kept, t)
		}
	}
	if len(kept) >= max {
		l.hits[key] = kept
		return false
	}
	l.hits[key] = append(kept, now)
	return true
}

func clientIP(r *http.Request) string {
	if xff := r.Header.Get("X-Forwarded-For"); xff != "" {
		return strings.TrimSpace(strings.Split(xff, ",")[0])
	}
	host, _, err := net.SplitHostPort(r.RemoteAddr)
	if err != nil {
		return r.RemoteAddr
	}
	return host
}

func writeJSON(w http.ResponseWriter, code int, payload any) {
	w.Header().Set("Content-Type", "application/json; charset=utf-8")
	w.Header().Set("Access-Control-Allow-Origin", "*")
	w.WriteHeader(code)
	enc := json.NewEncoder(w)
	enc.SetEscapeHTML(false)
	enc.SetIndent("", "  ")
	enc.Encode(payload)
}

func okJSON(w http.ResponseWriter, result any) {
	writeJSON(w, http.StatusOK, map[string]any{
		"status":  true,
		"creator": "ReyCode",
		"result":  result,
	})
}

func errJSON(w http.ResponseWriter, code int, message string) {
	writeJSON(w, code, map[string]any{
		"status":  false,
		"creator": "ReyCode",
		"message": message,
	})
}

func statusHandler(w http.ResponseWriter, r *http.Request) {
	okJSON(w, map[string]any{
		"name":    "ReyCode API",
		"version": "1.0.0",
		"uptime":  int(time.Since(startTime).Seconds()),
		"docs":    "/docs",
		"endpoints": []string{
			"GET /download/tiktok?url=",
			"GET /status",
		},
	})
}

func fixURL(s string) string {
	if s == "" {
		return ""
	}
	if strings.HasPrefix(s, "http://") || strings.HasPrefix(s, "https://") {
		return s
	}
	if strings.HasPrefix(s, "/") {
		return "https://www.tikwm.com" + s
	}
	return "https://www.tikwm.com/" + s
}

func str(m map[string]any, key string) string {
	if v, ok := m[key].(string); ok {
		return v
	}
	return ""
}

func num(m map[string]any, key string) float64 {
	if v, ok := m[key].(float64); ok {
		return v
	}
	return 0
}

func tiktokHandler(w http.ResponseWriter, r *http.Request) {
	if !apiLimiter.allow(clientIP(r), 30, time.Minute) {
		errJSON(w, http.StatusTooManyRequests, "Terlalu banyak request, coba lagi sebentar lagi.")
		return
	}
	raw := strings.TrimSpace(r.URL.Query().Get("url"))
	if raw == "" {
		errJSON(w, http.StatusBadRequest, "Parameter url wajib diisi.")
		return
	}
	parsed, err := url.Parse(raw)
	if err != nil || (parsed.Scheme != "http" && parsed.Scheme != "https") {
		errJSON(w, http.StatusBadRequest, "URL TikTok tidak valid.")
		return
	}
	host := strings.ToLower(parsed.Hostname())
	if host != "tiktok.com" && !strings.HasSuffix(host, ".tiktok.com") {
		errJSON(w, http.StatusBadRequest, "URL harus dari tiktok.com.")
		return
	}
	form := url.Values{}
	form.Set("url", raw)
	form.Set("count", "12")
	form.Set("cursor", "0")
	form.Set("web", "1")
	form.Set("hd", "1")
	req, err := http.NewRequest(http.MethodPost, "https://www.tikwm.com/api/", strings.NewReader(form.Encode()))
	if err != nil {
		errJSON(w, http.StatusInternalServerError, "Gagal membuat request.")
		return
	}
	req.Header.Set("Content-Type", "application/x-www-form-urlencoded; charset=UTF-8")
	req.Header.Set("User-Agent", "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36")
	req.Header.Set("Accept", "application/json, text/javascript, */*; q=0.01")
	req.Header.Set("Origin", "https://www.tikwm.com")
	req.Header.Set("Referer", "https://www.tikwm.com/")
	client := &http.Client{Timeout: 30 * time.Second}
	resp, err := client.Do(req)
	if err != nil {
		errJSON(w, http.StatusBadGateway, "Koneksi ke TikTok gagal, coba lagi.")
		return
	}
	defer resp.Body.Close()
	body, err := io.ReadAll(io.LimitReader(resp.Body, 4<<20))
	if err != nil {
		errJSON(w, http.StatusBadGateway, "Gagal membaca respons TikTok.")
		return
	}
	var payload map[string]any
	if err := json.Unmarshal(body, &payload); err != nil {
		errJSON(w, http.StatusBadGateway, "Respons TikTok tidak bisa dibaca.")
		return
	}
	data, _ := payload["data"].(map[string]any)
	if num(payload, "code") != 0 || data == nil {
		msg := str(payload, "msg")
		if msg == "" {
			msg = "Video atau foto TikTok tidak ditemukan / akun privat."
		}
		errJSON(w, http.StatusNotFound, msg)
		return
	}
	author, _ := data["author"].(map[string]any)
	music, _ := data["music_info"].(map[string]any)
	images := []string{}
	if arr, ok := data["images"].([]any); ok {
		for _, item := range arr {
			if s, ok := item.(string); ok && s != "" {
				images = append(images, fixURL(s))
			}
		}
	}
	kind := "video"
	if len(images) > 0 {
		kind = "image"
	}
	cover := fixURL(str(data, "cover"))
	if cover == "" {
		cover = fixURL(str(data, "origin_cover"))
	}
	if cover == "" {
		cover = fixURL(str(data, "ai_dynamic_cover"))
	}
	audio := fixURL(str(data, "music"))
	if audio == "" {
		audio = fixURL(str(music, "play"))
	}
	nickname := str(author, "nickname")
	if nickname == "" {
		nickname = str(author, "unique_id")
	}
	okJSON(w, map[string]any{
		"type":     kind,
		"id":       str(data, "id"),
		"title":    str(data, "title"),
		"author":   nickname,
		"username": str(author, "unique_id"),
		"avatar":   fixURL(str(author, "avatar")),
		"duration": int(num(data, "duration")),
		"cover":    cover,
		"video": map[string]any{
			"fhd": fixURL(str(data, "hdplay")),
			"hd":  fixURL(str(data, "play")),
			"sd":  fixURL(str(data, "wmplay")),
		},
		"images": images,
		"audio":  audio,
		"music": map[string]any{
			"title":  str(music, "title"),
			"author": str(music, "author"),
		},
		"stats": map[string]any{
			"plays":     int64(num(data, "play_count")),
			"likes":     int64(num(data, "digg_count")),
			"comments":  int64(num(data, "comment_count")),
			"shares":    int64(num(data, "share_count")),
			"downloads": int64(num(data, "download_count")),
		},
	})
}

func docsHandler(w http.ResponseWriter, r *http.Request) {
	w.Header().Set("Content-Type", "text/html; charset=utf-8")
	io.WriteString(w, docsHTML)
}

func mascotHandler(w http.ResponseWriter, r *http.Request) {
	w.Header().Set("Content-Type", "image/webp")
	w.Header().Set("Cache-Control", "public, max-age=86400")
	w.Write(mascot)
}

func main() {
	port := os.Getenv("PORT")
	if port == "" {
		port = os.Getenv("SERVER_PORT")
	}
	if port == "" {
		port = "2006"
	}
	mux := http.NewServeMux()
	mux.HandleFunc("/", func(w http.ResponseWriter, r *http.Request) {
		if r.URL.Path != "/" {
			errJSON(w, http.StatusNotFound, "Endpoint tidak ditemukan. Buka /docs untuk dokumentasi.")
			return
		}
		docsHandler(w, r)
	})
	mux.HandleFunc("/docs", docsHandler)
	mux.HandleFunc("/status", statusHandler)
	mux.HandleFunc("/download/tiktok", tiktokHandler)
	mux.HandleFunc("/mascot.webp", mascotHandler)
	mux.HandleFunc("/bangers.ttf", func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Content-Type", "font/ttf")
		w.Header().Set("Cache-Control", "public, max-age=86400")
		w.Write(bangersFont)
	})
	server := &http.Server{
		Addr:         ":" + port,
		Handler:      mux,
		ReadTimeout:  15 * time.Second,
		WriteTimeout: 60 * time.Second,
		IdleTimeout:  60 * time.Second,
	}
	fmt.Println("REYCODE_GO_READY ReyCode API jalan di port " + port)
	log.Fatal(server.ListenAndServe())
}
