const https = require("https");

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

async function tiktok(raw) {
  let parsed;
  try {
    parsed = new URL(raw);
  } catch {
    const err = new Error("URL TikTok tidak valid.");
    err.statusCode = 400;
    throw err;
  }
  const host = parsed.hostname.toLowerCase();
  if (!["http:", "https:"].includes(parsed.protocol) || (host !== "tiktok.com" && !host.endsWith(".tiktok.com"))) {
    const err = new Error("URL harus dari tiktok.com.");
    err.statusCode = 400;
    throw err;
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
    const err = new Error("Koneksi ke TikTok gagal, coba lagi.");
    err.statusCode = 502;
    throw err;
  }
  if (!json || json.code !== 0 || !json.data) {
    const err = new Error((json && json.msg) || "Video atau foto TikTok tidak ditemukan / akun privat.");
    err.statusCode = 404;
    throw err;
  }
  const d = json.data;
  const images = Array.isArray(d.images) ? d.images.map(fixUrl).filter(Boolean) : [];
  return {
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
  };
}

module.exports = tiktok;
