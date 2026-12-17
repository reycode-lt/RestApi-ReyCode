const http = require("http");
const https = require("https");
const config = require("./config");
const docsHTML = require("./docs");
const assets = require("./assets");

const startTime = Date.now();
const hits = new Map();
const mascot = Buffer.from(assets.mascot, "base64");
const bangers = Buffer.from(assets.bangers, "base64");

function allow(ip, max, windowMs) {
  const now = Date.now();
  const kept = (hits.get(ip) || []).filter((t) => now - t < windowMs);
  if (kept.length >= max) {
    hits.set(ip, kept);
    return false;
  }
  kept.push(now);
  hits.set(ip, kept);
  return true;
}

function clientIP(req) {
  const xff = req.headers["x-forwarded-for"];
  if (xff) return String(xff).split(",")[0].trim();
  return req.socket.remoteAddress || "";
}

function sendJSON(res, code, payload) {
  const body = JSON.stringify(payload, null, 2);
  res.writeHead(code, {
    "Content-Type": "application/json; charset=utf-8",
    "Access-Control-Allow-Origin": "*"
  });
  res.end(body);
}

function ok(res, result) {
  sendJSON(res, 200, { status: true, creator: "ReyCode", result });
}

function fail(res, code, message) {
  sendJSON(res, code, { status: false, creator: "ReyCode", message });
}

function fixUrl(pathOrUrl) {
  if (!pathOrUrl) return "";
  if (/^https?:\/\//i.test(pathOrUrl)) return pathOrUrl;
  return "https://www.tikwm.com" + (pathOrUrl.startsWith("/") ? "" : "/") + pathOrUrl;
}

function postForm(url, formObj) {
  return new Promise((resolve, reject) => {
    const body = new URLSearchParams(formObj).toString();
    const parsed = new URL(url);
    const req = https.request(
      {
        hostname: parsed.hostname,
        path: parsed.pathname + parsed.search,
        method: "POST",
        timeout: 30000,
        headers: {
          "Content-Type": "application/x-www-form-urlencoded; charset=UTF-8",
          "Content-Length": Buffer.byteLength(body),
          "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36",
          Accept: "application/json, text/javascript, */*; q=0.01",
          Origin: "https://www.tikwm.com",
          Referer: "https://www.tikwm.com/"
        }
      },
      (resp) => {
        let raw = "";
        resp.on("data", (chunk) => {
          raw += chunk;
        });
        resp.on("end", () => {
          try {
            resolve(JSON.parse(raw));
          } catch {
            reject(new Error("Gagal mem-parsing respons TikTok."));
          }
        });
      }
    );
    req.on("timeout", () => req.destroy(new Error("Koneksi ke TikTok timeout.")));
    req.on("error", reject);
    req.write(body);
    req.end();
  });
}

async function tiktok(req, res, query) {
  if (!allow(clientIP(req), 30, 60000)) {
    return fail(res, 429, "Terlalu banyak request, coba lagi sebentar lagi.");
  }
  const raw = String(query.get("url") || "").trim();
  if (!raw) return fail(res, 400, "Parameter url wajib diisi.");
  let parsed;
  try {
    parsed = new URL(raw);
  } catch {
    return fail(res, 400, "URL TikTok tidak valid.");
  }
  const host = parsed.hostname.toLowerCase();
  if (!["http:", "https:"].includes(parsed.protocol) || (host !== "tiktok.com" && !host.endsWith(".tiktok.com"))) {
    return fail(res, 400, "URL harus dari tiktok.com.");
  }
  let json;
  try {
    json = await postForm("https://www.tikwm.com/api/", {
      url: raw,
      count: 12,
      cursor: 0,
      web: 1,
      hd: 1
    });
  } catch {
    return fail(res, 502, "Koneksi ke TikTok gagal, coba lagi.");
  }
  if (!json || json.code !== 0 || !json.data) {
    return fail(res, 404, (json && json.msg) || "Video atau foto TikTok tidak ditemukan / akun privat.");
  }
  const d = json.data;
  const images = Array.isArray(d.images) ? d.images.map(fixUrl).filter(Boolean) : [];
  ok(res, {
    type: images.length ? "image" : "video",
    id: d.id || "",
    title: d.title || "",
    author: (d.author && (d.author.nickname || d.author.unique_id)) || "",
    username: (d.author && d.author.unique_id) || "",
    avatar: fixUrl(d.author && d.author.avatar),
    duration: d.duration || 0,
    cover: fixUrl(d.cover || d.origin_cover || d.ai_dynamic_cover),
    video: {
      fhd: fixUrl(d.hdplay),
      hd: fixUrl(d.play),
      sd: fixUrl(d.wmplay)
    },
    images,
    audio: fixUrl(d.music || (d.music_info && d.music_info.play)),
    music: {
      title: (d.music_info && d.music_info.title) || "",
      author: (d.music_info && d.music_info.author) || ""
    },
    stats: {
      plays: d.play_count || 0,
      likes: d.digg_count || 0,
      comments: d.comment_count || 0,
      shares: d.share_count || 0,
      downloads: d.download_count || 0
    }
  });
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, config.baseUrl);
  try {
    if (url.pathname === "/" || url.pathname === "/docs") {
      res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
      return res.end(docsHTML);
    }
    if (url.pathname === "/status") {
      return ok(res, {
        name: "ReyCode API",
        version: "1.0.0",
        uptime: Math.floor((Date.now() - startTime) / 1000),
        baseUrl: config.baseUrl,
        docs: config.baseUrl + "/docs",
        endpoints: ["GET /download/tiktok?url=", "GET /status"]
      });
    }
    if (url.pathname === "/download/tiktok") {
      return await tiktok(req, res, url.searchParams);
    }
    if (url.pathname === "/mascot.webp") {
      res.writeHead(200, { "Content-Type": "image/webp", "Cache-Control": "public, max-age=86400" });
      return res.end(mascot);
    }
    if (url.pathname === "/bangers.ttf") {
      res.writeHead(200, { "Content-Type": "font/ttf", "Cache-Control": "public, max-age=86400" });
      return res.end(bangers);
    }
    return fail(res, 404, "Endpoint tidak ditemukan. Buka /docs untuk dokumentasi.");
  } catch {
    return fail(res, 500, "Terjadi kesalahan di server.");
  }
});

server.listen(config.port, config.host, () => {
  console.log("ReyCode API running di " + config.host + ":" + config.port);
});
