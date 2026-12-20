const fs = require("fs");
const path = require("path");
const crypto = require("crypto");
const { Readable } = require("stream");
const { pipeline } = require("stream/promises");
const config = require("../config");

const UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";
const RESULT_DIR = path.join(__dirname, "..", "results", "youtube");
const KEEP_MS = 24 * 60 * 60 * 1000;
const MAX_DURATION = 15 * 60;
const MAX_VIDEO_BYTES = 100 * 1024 * 1024;
const MAX_AUDIO_BYTES = 50 * 1024 * 1024;
const PROVIDER_KEY = "C5D58EF67A7584E4A29F6C35BBC4EB12";
let activeDownloads = 0;

function httpError(statusCode, message) {
  const err = new Error(message);
  err.statusCode = statusCode;
  return err;
}

function parseVideoId(raw) {
  const text = String(raw || "").trim();
  if (!text) return null;
  if (/^[A-Za-z0-9_-]{11}$/.test(text)) return text;
  let parsed;
  try {
    parsed = new URL(text);
  } catch {
    return null;
  }
  const host = parsed.hostname.replace(/^www\./, "").replace(/^m\./, "");
  if (host === "youtu.be") {
    const id = parsed.pathname.split("/").filter(Boolean)[0] || "";
    return /^[A-Za-z0-9_-]{11}$/.test(id) ? id : null;
  }
  if (host === "youtube.com" || host === "music.youtube.com" || host === "youtube-nocookie.com") {
    const v = parsed.searchParams.get("v") || "";
    if (/^[A-Za-z0-9_-]{11}$/.test(v)) return v;
    const parts = parsed.pathname.split("/").filter(Boolean);
    if (["shorts", "live", "embed", "v"].includes(parts[0]) && /^[A-Za-z0-9_-]{11}$/.test(parts[1] || "")) return parts[1];
  }
  return null;
}

function durationToSeconds(text) {
  const clean = String(text || "").trim();
  if (!clean) return null;
  const parts = clean.split(/[:.]/).map(Number);
  if (!parts.length || parts.some((n) => !Number.isFinite(n))) return null;
  return parts.reduce((total, n) => total * 60 + n, 0);
}

function formatDuration(sec) {
  if (!Number.isFinite(sec) || sec === null) return null;
  const total = Math.floor(sec);
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  if (h) return h + ":" + String(m).padStart(2, "0") + ":" + String(s).padStart(2, "0");
  return m + ":" + String(s).padStart(2, "0");
}

function viewsToNumber(text) {
  const clean = String(text || "").replace(/[^\d]/g, "");
  return clean ? Number(clean) : null;
}

async function fetchWithTimeout(url, options, timeoutMs) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs || 30000);
  try {
    return await fetch(url, { ...options, signal: controller.signal });
  } catch (err) {
    if (err && err.name === "AbortError") throw httpError(504, "Request ke YouTube timeout, coba lagi sebentar lagi.");
    throw httpError(502, "Gagal menghubungi YouTube, coba lagi sebentar lagi.");
  } finally {
    clearTimeout(timer);
  }
}

async function search(query, limit) {
  const q = String(query || "").trim().replace(/\s+/g, " ").slice(0, 160);
  if (!q) throw httpError(400, "Parameter query wajib diisi.");
  const max = Math.min(20, Math.max(1, Number(limit) || 10));
  const res = await fetchWithTimeout("https://www.youtube.com/results?search_query=" + encodeURIComponent(q) + "&hl=id&gl=ID", {
    headers: {
      "User-Agent": UA,
      "Accept-Language": "id-ID,id;q=0.9,en;q=0.8",
      Cookie: "CONSENT=YES+cb.20240101-00-p0.en+FX+100; SOCS=CAI"
    }
  }, 25000);
  if (!res.ok) throw httpError(502, "Pencarian YouTube gagal: HTTP " + res.status);
  const html = await res.text();
  const match = html.match(/var ytInitialData\s*=\s*(\{.+?\});\s*<\/script>/s) || html.match(/var ytInitialData\s*=\s*(\{.+?\});/s);
  if (!match) throw httpError(502, "Hasil pencarian YouTube tidak terbaca, coba lagi sebentar lagi.");
  let json;
  try {
    json = JSON.parse(match[1]);
  } catch {
    throw httpError(502, "Hasil pencarian YouTube tidak terbaca, coba lagi sebentar lagi.");
  }
  const sections = json && json.contents && json.contents.twoColumnSearchResultsRenderer && json.contents.twoColumnSearchResultsRenderer.primaryContents && json.contents.twoColumnSearchResultsRenderer.primaryContents.sectionListRenderer && json.contents.twoColumnSearchResultsRenderer.primaryContents.sectionListRenderer.contents || [];
  const results = [];
  for (const section of sections) {
    const items = section && section.itemSectionRenderer && section.itemSectionRenderer.contents || [];
    for (const item of items) {
      const d = item && item.videoRenderer;
      if (!d || !d.videoId) continue;
      const title = d.title && d.title.runs ? d.title.runs.map((run) => run.text).join("") : "";
      if (!title) continue;
      const durationText = d.lengthText && d.lengthText.simpleText || null;
      const thumbs = d.thumbnail && d.thumbnail.thumbnails || [];
      results.push({
        title,
        videoId: d.videoId,
        url: "https://www.youtube.com/watch?v=" + d.videoId,
        channel: d.ownerText && d.ownerText.runs && d.ownerText.runs[0] ? d.ownerText.runs[0].text : null,
        duration: durationToSeconds(durationText),
        durationText,
        views: viewsToNumber(d.viewCountText && d.viewCountText.simpleText),
        viewsText: d.viewCountText && d.viewCountText.simpleText || null,
        published: d.publishedTimeText && d.publishedTimeText.simpleText || null,
        thumbnail: thumbs.length ? thumbs[thumbs.length - 1].url : "https://i.ytimg.com/vi/" + d.videoId + "/hqdefault.jpg"
      });
      if (results.length >= max) break;
    }
    if (results.length >= max) break;
  }
  if (!results.length) throw httpError(404, "Tidak ada hasil untuk query itu.");
  return { query: q, total: results.length, results };
}

function decryptProvider(base64) {
  const raw = Buffer.from(base64, "base64");
  const decipher = crypto.createDecipheriv("aes-128-cbc", Buffer.from(PROVIDER_KEY, "hex"), raw.subarray(0, 16));
  const decrypted = Buffer.concat([decipher.update(raw.subarray(16)), decipher.final()]);
  return JSON.parse(decrypted.toString("utf8"));
}

async function providerInfo(videoId) {
  const cdnRes = await fetchWithTimeout("https://media.savetube.vip/api/random-cdn", {}, 20000);
  const cdnData = await cdnRes.json().catch(() => null);
  const cdn = cdnData && cdnData.cdn;
  if (!cdn) throw httpError(502, "Layanan download YouTube lagi tidak tersedia, coba lagi sebentar lagi.");
  const videoUrl = "https://www.youtube.com/watch?v=" + videoId;
  const infoRes = await fetchWithTimeout("https://" + cdn + "/v2/info", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ url: videoUrl })
  }, 45000);
  const infoData = await infoRes.json().catch(() => null);
  if (!infoRes.ok || !infoData || !infoData.status || !infoData.data) {
    throw httpError(400, "Video tidak bisa diunduh. Pastikan link-nya video publik, bukan privat, live, atau dibatasi umur.");
  }
  let info;
  try {
    info = decryptProvider(infoData.data);
  } catch {
    throw httpError(502, "Info video tidak terbaca, coba lagi sebentar lagi.");
  }
  return { cdn, info, videoUrl };
}

async function channelName(videoUrl) {
  try {
    const res = await fetchWithTimeout("https://www.youtube.com/oembed?url=" + encodeURIComponent(videoUrl) + "&format=json", { headers: { "User-Agent": UA } }, 15000);
    if (!res.ok) return null;
    const data = await res.json().catch(() => null);
    return data && data.author_name || null;
  } catch {
    return null;
  }
}

function cleanupOld() {
  try {
    fs.mkdirSync(RESULT_DIR, { recursive: true });
    const now = Date.now();
    for (const name of fs.readdirSync(RESULT_DIR)) {
      const file = path.join(RESULT_DIR, name);
      try {
        if (now - fs.statSync(file).mtimeMs > KEEP_MS) fs.unlinkSync(file);
      } catch {}
    }
  } catch {}
}

function outputFile(id, ext) {
  if (!/^[a-f0-9]+$/.test(String(id || ""))) return null;
  const file = path.join(RESULT_DIR, id + "." + ext);
  try {
    const stat = fs.statSync(file);
    if (!stat.size || Date.now() - stat.mtimeMs > KEEP_MS) {
      fs.unlinkSync(file);
      return null;
    }
    return file;
  } catch {
    return null;
  }
}

async function saveRemoteFile(remoteUrl, ext, maxBytes) {
  cleanupOld();
  fs.mkdirSync(RESULT_DIR, { recursive: true });
  const id = crypto.randomBytes(12).toString("hex");
  const file = path.join(RESULT_DIR, id + "." + ext);
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 240000);
  let size = 0;
  try {
    const res = await fetch(remoteUrl, { headers: { "User-Agent": UA }, signal: controller.signal });
    if (!res.ok || !res.body) throw httpError(502, "Unduh hasil dari server gagal, coba lagi sebentar lagi.");
    const declared = Number(res.headers.get("content-length") || 0);
    if (declared > maxBytes) throw httpError(413, "File hasil terlalu besar, maksimal " + Math.round(maxBytes / 1048576) + " MB.");
    const source = Readable.fromWeb(res.body);
    source.on("data", (chunk) => {
      size += chunk.length;
      if (size > maxBytes) controller.abort();
    });
    await pipeline(source, fs.createWriteStream(file));
  } catch (err) {
    fs.promises.unlink(file).catch(() => {});
    if (err && err.statusCode) throw err;
    if (size > maxBytes) throw httpError(413, "File hasil terlalu besar, maksimal " + Math.round(maxBytes / 1048576) + " MB.");
    if (err && err.name === "AbortError") throw httpError(504, "Download timeout, coba kualitas lebih kecil atau coba lagi sebentar lagi.");
    throw httpError(502, "Download gagal, coba lagi sebentar lagi.");
  } finally {
    clearTimeout(timer);
  }
  const stat = fs.statSync(file);
  if (!stat.size) {
    fs.promises.unlink(file).catch(() => {});
    throw httpError(502, "File hasil kosong, coba lagi sebentar lagi.");
  }
  const head = Buffer.alloc(12);
  const fd = fs.openSync(file, "r");
  fs.readSync(fd, head, 0, 12, 0);
  fs.closeSync(fd);
  const valid = ext === "mp4"
    ? head.toString("ascii", 4, 8) === "ftyp"
    : head.toString("ascii", 0, 3) === "ID3" || (head[0] === 0xff && (head[1] & 0xe0) === 0xe0);
  if (!valid) {
    fs.promises.unlink(file).catch(() => {});
    throw httpError(502, "File hasil tidak terbaca, coba lagi sebentar lagi.");
  }
  return { id, size: stat.size };
}

async function download(rawUrl, type, quality) {
  const videoId = parseVideoId(rawUrl);
  if (!videoId) throw httpError(400, "Parameter url harus link YouTube yang valid, contoh https://youtu.be/xxxx atau https://www.youtube.com/watch?v=xxxx.");
  const isVideo = type === "video";
  const pickedQuality = isVideo ? Number(quality || 720) : 128;
  if (isVideo && ![360, 480, 720].includes(pickedQuality)) throw httpError(400, "Parameter quality cuma boleh 360, 480, atau 720.");
  if (activeDownloads >= 2) throw httpError(429, "Server lagi download video lain, coba lagi sebentar lagi.");
  activeDownloads += 1;
  try {
    const { cdn, info, videoUrl } = await providerInfo(videoId);
    const duration = Number(info.duration || 0);
    if (!duration) throw httpError(400, "Video tidak bisa diunduh. Pastikan bukan live streaming atau video privat.");
    if (duration > MAX_DURATION) throw httpError(400, "Durasi maksimal 15 menit, video ini " + formatDuration(duration) + ".");
    const dlRes = await fetchWithTimeout("https://" + cdn + "/download", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ downloadType: isVideo ? "video" : "audio", quality: String(pickedQuality), key: info.key })
    }, 90000);
    const dlData = await dlRes.json().catch(() => null);
    const remoteUrl = dlData && dlData.data && dlData.data.downloadUrl;
    if (!dlRes.ok || !remoteUrl) throw httpError(502, "Video tidak bisa diunduh saat ini, coba kualitas lain atau coba lagi sebentar lagi.");
    const ext = isVideo ? "mp4" : "mp3";
    const saved = await saveRemoteFile(remoteUrl, ext, isVideo ? MAX_VIDEO_BYTES : MAX_AUDIO_BYTES);
    const channel = await channelName(videoUrl);
    const resultUrl = config.baseUrl + "/download/youtube/file/" + saved.id + "." + ext;
    const base = {
      title: info.title || null,
      channel,
      videoId,
      url: videoUrl,
      duration,
      durationText: formatDuration(duration),
      quality: isVideo ? pickedQuality + "p" : "128kbps",
      mime: isVideo ? "video/mp4" : "audio/mpeg",
      size: saved.size,
      thumbnail: info.thumbnail || "https://i.ytimg.com/vi/" + videoId + "/hqdefault.jpg",
      filename: "reycode-" + (isVideo ? "ytdownload-" + pickedQuality + "p" : "ytmusik") + "." + ext,
      expiresIn: "24 jam"
    };
    if (isVideo) {
      base.video = resultUrl;
    } else {
      base.audio = resultUrl;
    }
    base.downloadUrl = resultUrl;
    return base;
  } finally {
    activeDownloads -= 1;
  }
}

module.exports = { search, download, outputFile, parseVideoId };
