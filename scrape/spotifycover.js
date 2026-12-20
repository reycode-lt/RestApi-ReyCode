/**
 ❉ Name     : Spotify Cover
 ❉ Category : Canvas
 ❉ Deskripsi: Canvas Spotify Now Playing dari link track, varian v1 No Pole dan v2 Starboy.
**/
const path = require("path");
const fs = require("fs");
const crypto = require("crypto");
const { createCanvas, GlobalFonts, loadImage } = require("@napi-rs/canvas");
const config = require("../config");

const FONT_DIR = path.join(__dirname, "fonts");
const RESULT_DIR = path.join(__dirname, "..", "results", "spotifycover");
const CACHE_DIR = path.join(__dirname, "cache", "spotify");
const KEEP_MS = 24 * 60 * 60 * 1000;
let fontFamily = "InterRegular";
let fontBoldFamily = "InterSemiBold";

for (const [file, family] of [["SegoeUI.woff", "SegoeUI"], ["SegoeUI-Bold.woff", "SegoeUIBold"], ["Inter-Regular.ttf", "InterRegular"], ["Inter-SemiBold.ttf", "InterSemiBold"]]) {
  try {
    const p = path.join(FONT_DIR, file);
    if (fs.existsSync(p) && !GlobalFonts.has(family)) GlobalFonts.registerFromPath(p, family);
  } catch {}
}
if (GlobalFonts.has("SegoeUI")) {
  fontFamily = "SegoeUI";
  fontBoldFamily = GlobalFonts.has("SegoeUIBold") ? "SegoeUIBold" : "SegoeUI";
}

function httpError(statusCode, message) {
  const err = new Error(message);
  err.statusCode = statusCode;
  return err;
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

function outputFile(id) {
  const safe = String(id || "");
  if (!/^[a-f0-9]+$/.test(safe)) return null;
  const file = path.join(RESULT_DIR, safe + ".png");
  try {
    const stat = fs.statSync(file);
    if (Date.now() - stat.mtimeMs > KEEP_MS) {
      fs.unlinkSync(file);
      return null;
    }
    return file;
  } catch {
    return null;
  }
}

function parseTrackId(raw) {
  const text = String(raw || "").trim();
  if (!text) throw httpError(400, "Parameter url wajib diisi.");
  const match = text.match(/(?:spotify:track:|open\.spotify\.com\/(?:intl-[a-z]{2}\/)?(?:embed\/)?track\/)([A-Za-z0-9]{22})/) || text.match(/^([A-Za-z0-9]{22})$/);
  if (!match) throw httpError(400, "Link Spotify tidak valid, pakai link track Spotify yaa.");
  return match[1];
}

async function fetchWithRetry(url, options) {
  let lastErr = null;
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 12000);
      const res = await fetch(url, { ...(options || {}), signal: controller.signal });
      clearTimeout(timer);
      if (!res.ok) throw httpError(res.status === 404 ? 404 : 502, res.status === 404 ? "Track Spotify tidak ditemukan." : "Spotify lagi tidak bisa diakses, coba lagi sebentar lagi yaa.");
      return res;
    } catch (err) {
      lastErr = err;
      if (err.statusCode === 404) throw err;
      if (attempt < 2) await new Promise((resolve) => setTimeout(resolve, 600 * (attempt + 1)));
    }
  }
  throw lastErr && lastErr.statusCode ? lastErr : httpError(502, "Spotify lagi tidak bisa diakses, coba lagi sebentar lagi yaa.");
}

async function fetchTrack(id) {
  const res = await fetchWithRetry("https://open.spotify.com/embed/track/" + id, {
    headers: { "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36", Accept: "text/html" }
  });
  const html = await res.text();
  const match = html.match(/<script id="__NEXT_DATA__" type="application\/json">([\s\S]*?)<\/script>/);
  if (!match) throw httpError(502, "Data track Spotify tidak terbaca, coba lagi sebentar lagi yaa.");
  let entity = null;
  try {
    entity = JSON.parse(match[1]).props.pageProps.state.data.entity;
  } catch {
    entity = null;
  }
  if (!entity || !entity.name) throw httpError(404, "Track Spotify tidak ditemukan.");
  const images = (entity.visualIdentity && entity.visualIdentity.image) || [];
  const cover = images.slice().sort((a, b) => (b.maxWidth || 0) - (a.maxWidth || 0))[0];
  return {
    id,
    title: entity.name,
    artist: (entity.artists || []).map((item) => item.name).filter(Boolean).join(", ") || "Unknown Artist",
    album: entity.albumOfTrack && entity.albumOfTrack.name ? entity.albumOfTrack.name : null,
    duration: Number(entity.duration || 0),
    explicit: Boolean(entity.isExplicit),
    coverUrl: cover ? cover.url : null,
    palette: entity.visualIdentity || {}
  };
}

function pruneCache() {
  try {
    fs.mkdirSync(CACHE_DIR, { recursive: true });
    const files = fs.readdirSync(CACHE_DIR).map((name) => {
      const file = path.join(CACHE_DIR, name);
      return { file, mtime: fs.statSync(file).mtimeMs };
    }).sort((a, b) => b.mtime - a.mtime);
    for (const item of files.slice(50)) {
      try {
        fs.unlinkSync(item.file);
      } catch {}
    }
  } catch {}
}

async function coverImage(track) {
  if (!track.coverUrl) return null;
  const cacheFile = path.join(CACHE_DIR, track.id + ".jpg");
  try {
    if (fs.existsSync(cacheFile) && fs.statSync(cacheFile).size > 0) {
      return await loadImage(cacheFile);
    }
  } catch {}
  const res = await fetchWithRetry(track.coverUrl, { headers: { "User-Agent": "Mozilla/5.0" } });
  const buffer = Buffer.from(await res.arrayBuffer());
  try {
    fs.mkdirSync(CACHE_DIR, { recursive: true });
    fs.writeFileSync(cacheFile, buffer);
    pruneCache();
  } catch {}
  return loadImage(buffer);
}

function rgb(color, fallback) {
  if (!color) return fallback;
  return "rgb(" + color.red + "," + color.green + "," + color.blue + ")";
}

function shade(color, factor, fallback) {
  if (!color) return fallback;
  const part = (value) => Math.max(0, Math.min(255, Math.round(value * factor)));
  return "rgb(" + part(color.red) + "," + part(color.green) + "," + part(color.blue) + ")";
}

function formatTime(ms) {
  const total = Math.max(0, Math.round(ms / 1000));
  return Math.floor(total / 60) + ":" + String(total % 60).padStart(2, "0");
}

function fitText(ctx, text, maxWidth, size, family) {
  let current = size;
  while (current > 16) {
    ctx.font = current + "px " + family + ", sans-serif";
    if (ctx.measureText(text).width <= maxWidth) break;
    current -= 2;
  }
  ctx.font = current + "px " + family + ", sans-serif";
  if (ctx.measureText(text).width > maxWidth) {
    let trimmed = text;
    while (trimmed.length > 1 && ctx.measureText(trimmed + "…").width > maxWidth) trimmed = trimmed.slice(0, -1);
    return trimmed + "…";
  }
  return text;
}

function drawCover(ctx, img, x, y, size, radius, palette) {
  ctx.save();
  ctx.shadowColor = "rgba(0,0,0,0.45)";
  ctx.shadowBlur = 36;
  ctx.shadowOffsetY = 14;
  ctx.fillStyle = shade(palette.backgroundBase, 0.7, "#282828");
  ctx.beginPath();
  ctx.roundRect(x, y, size, size, [radius]);
  ctx.fill();
  ctx.restore();
  if (img) {
    ctx.save();
    ctx.beginPath();
    ctx.roundRect(x, y, size, size, [radius]);
    ctx.clip();
    const dim = Math.min(img.width, img.height);
    ctx.drawImage(img, (img.width - dim) / 2, (img.height - dim) / 2, dim, dim, x, y, size, size);
    ctx.restore();
  }
}

function drawProgress(ctx, x, y, w, progress, accent) {
  ctx.save();
  ctx.fillStyle = "rgba(255,255,255,0.28)";
  ctx.beginPath();
  ctx.roundRect(x, y, w, 7, [4]);
  ctx.fill();
  ctx.fillStyle = accent;
  ctx.beginPath();
  ctx.roundRect(x, y, Math.max(7, w * progress), 7, [4]);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(x + w * progress, y + 3.5, 11, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawControls(ctx, cx, cy, paused, scale) {
  ctx.save();
  ctx.fillStyle = "#ffffff";
  ctx.strokeStyle = "#ffffff";
  const prevX = cx - 150 * scale;
  const nextX = cx + 150 * scale;
  for (const [x, dir] of [[prevX, -1], [nextX, 1]]) {
    ctx.beginPath();
    ctx.moveTo(x - 22 * scale * dir, cy - 24 * scale);
    ctx.lineTo(x + 18 * scale * dir, cy);
    ctx.lineTo(x - 22 * scale * dir, cy + 24 * scale);
    ctx.closePath();
    ctx.fill();
    ctx.fillRect(x + 30 * scale * dir - 4 * scale, cy - 24 * scale, 8 * scale, 48 * scale);
  }
  ctx.beginPath();
  ctx.arc(cx, cy, 52 * scale, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#121212";
  if (paused) {
    ctx.beginPath();
    ctx.moveTo(cx - 15 * scale, cy - 24 * scale);
    ctx.lineTo(cx + 26 * scale, cy);
    ctx.lineTo(cx - 15 * scale, cy + 24 * scale);
    ctx.closePath();
    ctx.fill();
  } else {
    ctx.fillRect(cx - 20 * scale, cy - 24 * scale, 13 * scale, 48 * scale);
    ctx.fillRect(cx + 8 * scale, cy - 24 * scale, 13 * scale, 48 * scale);
  }
  ctx.restore();
}

function drawVolume(ctx, x, y, w, volume) {
  ctx.save();
  ctx.fillStyle = "rgba(255,255,255,0.85)";
  ctx.beginPath();
  ctx.moveTo(x, y - 7);
  ctx.lineTo(x + 10, y - 7);
  ctx.lineTo(x + 24, y - 18);
  ctx.lineTo(x + 24, y + 18);
  ctx.lineTo(x + 10, y + 7);
  ctx.lineTo(x, y + 7);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = "rgba(255,255,255,0.85)";
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(x + 28, y, 10, -0.9, 0.9);
  ctx.stroke();
  ctx.fillStyle = "rgba(255,255,255,0.28)";
  ctx.beginPath();
  ctx.roundRect(x + 52, y - 3, w, 6, [3]);
  ctx.fill();
  ctx.fillStyle = "#ffffff";
  ctx.beginPath();
  ctx.roundRect(x + 52, y - 3, Math.max(6, w * volume), 6, [3]);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(x + 52 + w * volume, y, 8, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawExplicit(ctx, x, y, size) {
  ctx.save();
  ctx.fillStyle = "rgba(255,255,255,0.75)";
  ctx.beginPath();
  ctx.roundRect(x, y, size, size, [4]);
  ctx.fill();
  ctx.fillStyle = "#121212";
  ctx.font = "700 " + Math.round(size * 0.72) + "px " + fontBoldFamily + ", sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText("E", x + size / 2, y + size / 2 + 1);
  ctx.restore();
}

async function render(track, img, options) {
  const variant = options.variant;
  const W = variant === "v2" ? 672 : 736;
  const H = variant === "v2" ? 1195 : 1308;
  const palette = track.palette || {};
  const canvas = createCanvas(W, H);
  const ctx = canvas.getContext("2d");
  const gradient = ctx.createLinearGradient(0, 0, 0, H);
  gradient.addColorStop(0, shade(palette.backgroundBase, variant === "v2" ? 0.55 : 0.85, "#3a3a3a"));
  gradient.addColorStop(0.55, shade(palette.backgroundTintedBase, 0.65, "#1d1d1d"));
  gradient.addColorStop(1, "#0a0a0a");
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, W, H);
  if (img) {
    ctx.save();
    ctx.globalAlpha = variant === "v2" ? 0.16 : 0.1;
    ctx.filter = "blur(60px)";
    ctx.drawImage(img, -W * 0.25, -H * 0.08, W * 1.5, W * 1.5);
    ctx.restore();
  }
  const pad = variant === "v2" ? 56 : 48;
  const coverSize = W - pad * 2;
  const coverY = variant === "v2" ? 72 : 64;
  drawCover(ctx, img, pad, coverY, coverSize, variant === "v2" ? 24 : 14, palette);
  const textY = coverY + coverSize + (variant === "v2" ? 64 : 58);
  const centered = variant === "v2";
  ctx.textAlign = centered ? "center" : "left";
  ctx.textBaseline = "middle";
  const titleX = centered ? W / 2 : pad;
  ctx.fillStyle = rgb(palette.textBase, "#ffffff");
  const title = fitText(ctx, track.title, coverSize - (track.explicit && !centered ? 44 : 0), variant === "v2" ? 42 : 44, fontBoldFamily);
  ctx.fillText(title, titleX, textY);
  if (track.explicit && !centered) {
    const titleWidth = ctx.measureText(title).width;
    drawExplicit(ctx, pad + titleWidth + 14, textY - 13, 26);
  }
  ctx.fillStyle = rgb(palette.textSubdued, "rgba(255,255,255,0.7)");
  const artist = fitText(ctx, track.artist, coverSize, variant === "v2" ? 30 : 32, fontFamily);
  ctx.fillText(artist, titleX, textY + 52);
  const progressY = textY + 118;
  drawProgress(ctx, pad, progressY, coverSize, options.progress, "#ffffff");
  ctx.font = "24px " + fontFamily + ", sans-serif";
  ctx.fillStyle = "rgba(255,255,255,0.75)";
  ctx.textAlign = "left";
  ctx.fillText(formatTime(track.duration * options.progress), pad, progressY + 34);
  ctx.textAlign = "right";
  ctx.fillText("-" + formatTime(track.duration * (1 - options.progress)), W - pad, progressY + 34);
  drawControls(ctx, W / 2, progressY + 128, options.paused, variant === "v2" ? 0.92 : 1);
  const volumeY = H - (variant === "v2" ? 118 : 122);
  drawVolume(ctx, pad, volumeY, coverSize - 110, options.volume);
  ctx.font = "25px " + fontFamily + ", sans-serif";
  ctx.fillStyle = "#1ed760";
  ctx.textAlign = "center";
  ctx.fillText(fitText(ctx, "Memutar di " + options.device, coverSize, 25, fontFamily), W / 2, H - 52);
  return canvas;
}

function clamp01(value, fallback) {
  const num = Number(value);
  if (!Number.isFinite(num)) return fallback;
  return Math.max(0, Math.min(1, num));
}

async function create(fields) {
  fields = fields || {};
  const id = parseTrackId(fields.url == null ? fields.id : fields.url);
  const variant = String(fields.variant || "v1").trim().toLowerCase();
  if (variant !== "v1" && variant !== "v2") throw httpError(400, "Parameter variant harus v1 atau v2.");
  const progress = clamp01(fields.progress == null || fields.progress === "" ? 0.5 : fields.progress, 0.5);
  const volume = clamp01(fields.volume == null || fields.volume === "" ? 0.43 : fields.volume, 0.43);
  const device = String(fields.device == null || fields.device === "" ? "iPhone" : fields.device).trim();
  if (device.length > 30) throw httpError(400, "Parameter device maksimal 30 karakter.");
  const paused = ["1", "true", "yes"].includes(String(fields.paused || "0").trim().toLowerCase());
  const track = await fetchTrack(id);
  const img = await coverImage(track);
  const canvas = await render(track, img, { variant, progress, volume, device, paused });
  const png = canvas.toBuffer("image/png");
  cleanupOld();
  const outId = crypto.randomBytes(12).toString("hex");
  fs.mkdirSync(RESULT_DIR, { recursive: true });
  fs.writeFileSync(path.join(RESULT_DIR, outId + ".png"), png);
  const image = config.baseUrl + "/canvas/spotifycover/image/" + outId + ".png";
  return {
    id: outId,
    trackId: track.id,
    title: track.title,
    artist: track.artist,
    album: track.album,
    duration: track.duration,
    durationText: formatTime(track.duration),
    explicit: track.explicit,
    variant,
    progress,
    volume,
    device,
    paused,
    image,
    downloadUrl: image,
    mime: "image/png",
    size: png.length,
    width: canvas.width,
    height: canvas.height,
    expiresIn: "24 jam"
  };
}

cleanupOld();
setInterval(cleanupOld, 60 * 60 * 1000).unref();

module.exports = { create, outputFile, render, parseTrackId };
