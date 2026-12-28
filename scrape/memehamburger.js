const fs = require("fs");
const path = require("path");
const crypto = require("crypto");
const { spawn } = require("child_process");
const config = require("../config");
const { createCanvas, loadImage, GlobalFonts } = require("@napi-rs/canvas");
const RESULT_DIR = path.join(__dirname, "..", "results", "memehamburger");
const CACHE_DIR = path.join(__dirname, "memehamburger-cache");
const KEEP_MS = 24 * 60 * 60 * 1000;
const MAX_QUEUE = 3;
const MAX_BYTES = 10 * 1024 * 1024;
const FPS = 60;
const WIDTH = 1080;
const HEIGHT = 1080;
const TOTAL_FRAMES = 546;
const CDN_BASE = "https://cdn.jsdelivr.net/gh/Napoleon-Fibonacci/assets@main/hamburger";
const jobs = new Map();
let queue = Promise.resolve();
let queued = 0;
let fontReady = false;
function httpError(statusCode, message) {
  const err = new Error(message);
  err.statusCode = statusCode;
  return err;
}
function cleanOld() {
  try {
    fs.mkdirSync(RESULT_DIR, { recursive: true });
    for (const name of fs.readdirSync(RESULT_DIR)) {
      const full = path.join(RESULT_DIR, name);
      try {
        if (Date.now() - fs.statSync(full).mtimeMs > KEEP_MS) fs.rmSync(full, { recursive: true, force: true });
      } catch {}
    }
  } catch {}
}
function validateImage(upload, label) {
  if (!upload) return null;
  const data = upload.data;
  if (!data || !data.length) throw httpError(400, "Foto " + label + " kosong, upload ulang yaa.");
  if (data.length > MAX_BYTES) throw httpError(413, "Foto " + label + " maksimal 10 MB.");
  const isJpeg = data[0] === 0xff && data[1] === 0xd8;
  const isPng = data[0] === 0x89 && data[1] === 0x50 && data[2] === 0x4e && data[3] === 0x47;
  const isWebp = data.toString("ascii", 0, 4) === "RIFF" && data.toString("ascii", 8, 12) === "WEBP";
  if (!isJpeg && !isPng && !isWebp) throw httpError(400, "Foto " + label + " harus JPG, PNG, atau WebP.");
  return data;
}
async function fetchBuffer(url) {
  let lastError = null;
  for (let attempt = 1; attempt <= 3; attempt++) {
    try {
      const res = await fetch(url, { signal: AbortSignal.timeout(30000) });
      if (!res.ok) throw new Error("HTTP " + res.status);
      return Buffer.from(await res.arrayBuffer());
    } catch (err) {
      lastError = err;
    }
  }
  throw httpError(502, "Aset Meme Hamburger gagal diambil dari CDN, coba lagi sebentar lagi yaa. " + (lastError ? lastError.message : ""));
}
async function cachedAsset(name) {
  fs.mkdirSync(CACHE_DIR, { recursive: true });
  const file = path.join(CACHE_DIR, name.replace(/\//g, "_"));
  if (fs.existsSync(file) && fs.statSync(file).size > 0) return fs.readFileSync(file);
  const data = await fetchBuffer(CDN_BASE + "/" + name);
  const tmp = file + ".tmp";
  fs.writeFileSync(tmp, data);
  fs.renameSync(tmp, file);
  return data;
}
async function loadFromBuffer(data, name) {
  fs.mkdirSync(CACHE_DIR, { recursive: true });
  const file = path.join(CACHE_DIR, name);
  fs.writeFileSync(file, data);
  try {
    return await loadImage(file);
  } finally {
    try { fs.rmSync(file, { force: true }); } catch {}
  }
}
async function registerCaptionFont() {
  if (fontReady) return;
  for (const name of ["font/arial.ttf", "font/arialbd.ttf"]) {
    try {
      const buf = await cachedAsset(name);
      GlobalFonts.register(buf, "Arial");
    } catch {}
  }
  fontReady = true;
}
function clamp(v, min, max) {
  return Math.max(min, Math.min(max, v));
}
function easeOutBack(t) {
  const c1 = 1.70158;
  const c3 = c1 + 1;
  return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2);
}
function hopPulse(timeSec, centerSec, halfWidthSec = 0.28, heightPx = 22) {
  const dist = Math.abs(timeSec - centerSec);
  if (dist >= halfWidthSec) return { dy: 0, scale: 1 };
  const t = Math.cos((dist / halfWidthSec) * (Math.PI / 2));
  const smooth = t * t;
  return { dy: -smooth * heightPx, scale: 1 + smooth * 0.02 };
}
function drawCover(ctx, img, x, y, w, h) {
  const imgRatio = img.width / img.height;
  const boxRatio = w / h;
  let sx = 0, sy = 0, sw = img.width, sh = img.height;
  if (imgRatio > boxRatio) {
    sw = img.height * boxRatio;
    sx = (img.width - sw) / 2;
  } else {
    sh = img.width / boxRatio;
    sy = (img.height - sh) / 2;
  }
  ctx.drawImage(img, sx, sy, sw, sh, x, y, w, h);
}
function drawCaption(ctx, text, popProgress = 1) {
  if (!text) return;
  const scale = 0.88 + 0.12 * easeOutBack(clamp(popProgress, 0, 1));
  ctx.save();
  ctx.translate(WIDTH / 2, HEIGHT - 85);
  ctx.scale(scale, scale);
  ctx.font = "bold 70px Arial, sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.lineJoin = "round";
  ctx.miterLimit = 2;
  ctx.shadowColor = "rgba(0,0,0,0.65)";
  ctx.shadowBlur = 8;
  ctx.shadowOffsetY = 3;
  ctx.lineWidth = 10;
  ctx.strokeStyle = "#000000";
  ctx.strokeText(text, 0, 0);
  ctx.shadowColor = "transparent";
  ctx.fillStyle = "#FFFFFF";
  ctx.fillText(text, 0, 0);
  ctx.restore();
}
function drawSlotCharacter(ctx, img, box, dx = 0, dy = 0, scale = 1) {
  const pivotX = box.x + box.w / 2;
  const pivotY = box.y + box.h;
  ctx.save();
  ctx.translate(pivotX + dx, pivotY + dy);
  ctx.scale(scale, scale);
  ctx.translate(-pivotX, -pivotY);
  drawCover(ctx, img, box.x, box.y, box.w, box.h);
  ctx.restore();
}
function drawBubble(ctx, img, scale, alpha = 1) {
  if (scale <= 0.001 || alpha <= 0.001) return;
  const size = 540;
  const x = WIDTH - size + 5;
  const y = 5;
  const pivotX = x + size * 0.35;
  const pivotY = y + size * 0.85;
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.translate(pivotX, pivotY);
  ctx.scale(scale, scale);
  ctx.translate(-pivotX, -pivotY);
  ctx.drawImage(img, x, y, size, size);
  ctx.restore();
}
function ffmpegPath() {
  try {
    const bundled = require("@ffmpeg-installer/ffmpeg").path;
    if (bundled && fs.existsSync(bundled)) return bundled;
  } catch {}
  return "ffmpeg";
}
async function render(job, pembeliData, kasirData) {
  cleanOld();
  fs.mkdirSync(RESULT_DIR, { recursive: true });
  await registerCaptionFont();
  const [bgDiningBuf, fgDiningBuf, bgCounterBuf, fgCounterBuf, burgerBuf, sodaBuf, audioBuffer, defaultPembeli, defaultKasir] = await Promise.all([
    cachedAsset("bg-dining.png"),
    cachedAsset("fg-dining.png"),
    cachedAsset("bg-counter.png"),
    cachedAsset("fg-counter.png"),
    cachedAsset("burger.png"),
    cachedAsset("soda.png"),
    cachedAsset("audio.m4a"),
    pembeliData ? Promise.resolve(null) : cachedAsset("pembeli.jpg"),
    kasirData ? Promise.resolve(null) : cachedAsset("kasir.png")
  ]);
  let pembeli, kasir;
  try {
    pembeli = await loadFromBuffer(pembeliData || defaultPembeli, job.id + "-pembeli.img");
  } catch {
    throw httpError(400, "Foto pembeli tidak terbaca, pakai JPG, PNG, atau WebP yang valid yaa.");
  }
  try {
    kasir = await loadFromBuffer(kasirData || defaultKasir, job.id + "-kasir.img");
  } catch {
    throw httpError(400, "Foto kasir tidak terbaca, pakai JPG, PNG, atau WebP yang valid yaa.");
  }
  const [bgDining, fgDining, bgCounter, fgCounter, burger, soda] = await Promise.all([
    loadFromBuffer(bgDiningBuf, job.id + "-bg-dining.png"),
    loadFromBuffer(fgDiningBuf, job.id + "-fg-dining.png"),
    loadFromBuffer(bgCounterBuf, job.id + "-bg-counter.png"),
    loadFromBuffer(fgCounterBuf, job.id + "-fg-counter.png"),
    loadFromBuffer(burgerBuf, job.id + "-burger.png"),
    loadFromBuffer(sodaBuf, job.id + "-soda.png")
  ]);
  const audioPath = path.join(CACHE_DIR, "audio.m4a");
  if (!fs.existsSync(audioPath)) fs.writeFileSync(audioPath, audioBuffer);
  const outFile = path.join(RESULT_DIR, job.id + ".mp4");
  const tmpFile = path.join(RESULT_DIR, job.id + ".tmp.mp4");
  const PEMBELI_BOX = { x: 242, y: 230, w: 592, h: 745 };
  const KASIR_BOX = { x: 240, y: 175, w: 520, h: 660 };
  const canvas = createCanvas(WIDTH, HEIGHT);
  const ctx = canvas.getContext("2d");
  const ffmpeg = spawn(ffmpegPath(), ["-y", "-f", "rawvideo", "-pix_fmt", "rgba", "-s", WIDTH + "x" + HEIGHT, "-r", String(FPS), "-i", "pipe:0", "-i", audioPath, "-c:v", "libx264", "-preset", "fast", "-crf", "18", "-pix_fmt", "yuv420p", "-c:a", "copy", tmpFile], { stdio: ["pipe", "ignore", "pipe"] });
  let stderr = "";
  let spawnError = null;
  ffmpeg.stderr.on("data", (d) => { stderr += d.toString(); if (stderr.length > 200000) stderr = stderr.slice(-200000); });
  ffmpeg.on("error", (err) => { spawnError = err; });
  const closed = new Promise((resolve) => ffmpeg.on("close", resolve));
  const timer = setTimeout(() => { try { ffmpeg.kill("SIGKILL"); } catch {} }, 5 * 60 * 1000);
  try {
    for (let f = 0; f < TOTAL_FRAMES; f++) {
      if (spawnError) throw httpError(503, "ffmpeg tidak tersedia di server: " + spawnError.message);
      const t = f / FPS;
      ctx.clearRect(0, 0, WIDTH, HEIGHT);
      if (f < 267) {
        ctx.drawImage(bgDining, 0, 0, WIDTH, HEIGHT);
        const introT = clamp(f / 28, 0, 1);
        const introEase = 1 - Math.pow(1 - introT, 4);
        const introSlide = (1 - introEase) * 420;
        const dx = Math.sin(t * 2.2) * 12;
        const h1 = hopPulse(t, 1.0, 0.30, 22);
        const h2 = hopPulse(t, 2.7, 0.28, 22);
        const h3 = hopPulse(t, 3.5, 0.28, 22);
        const dy = introSlide + h1.dy + h2.dy + h3.dy;
        const scale = h1.scale * h2.scale * h3.scale;
        drawSlotCharacter(ctx, pembeli, PEMBELI_BOX, dx, dy, scale);
        ctx.drawImage(fgDining, 0, 0, WIDTH, HEIGHT);
        if (f >= 69 && f < 141) {
          const popIn = easeOutBack(clamp((f - 69) / 10, 0, 1));
          drawBubble(ctx, burger, popIn * (f >= 134 ? 1 - Math.pow(clamp((f - 134) / 7, 0, 1), 2) : 1), 1);
        } else if (f >= 189) {
          const popIn = easeOutBack(clamp((f - 189) / 10, 0, 1));
          const shrink = f >= 258 ? 1 - Math.pow(clamp((f - 258) / 9, 0, 1), 2) : 1;
          drawBubble(ctx, burger, popIn * shrink, 1);
        }
        if (f < 9) {
        } else if (f < 27) {
          drawCaption(ctx, "I", (f - 9) / 8);
        } else if (f < 69) {
          drawCaption(ctx, "I WANT", (f - 27) / 8);
        } else if (f < 141) {
          drawCaption(ctx, "A HAMBURGER", (f - 69) / 8);
        } else if (f < 189) {
          drawCaption(ctx, "PLEASE SIR!", (f - 141) / 8);
        } else {
          drawCaption(ctx, "A HAMBURGER!", (f - 189) / 8);
        }
      } else if (f < 405) {
        const sf = f - 267;
        ctx.drawImage(bgCounter, 0, 0, WIDTH, HEIGHT);
        drawSlotCharacter(ctx, kasir, KASIR_BOX, 0, 0, 1);
        ctx.drawImage(fgCounter, 0, 0, WIDTH, HEIGHT);
        const dots = sf < 38 ? "." : sf < 76 ? ".  ." : ".  .  .";
        ctx.save();
        ctx.font = "bold 70px Arial, sans-serif";
        ctx.textAlign = "left";
        ctx.textBaseline = "middle";
        ctx.lineJoin = "round";
        ctx.shadowColor = "rgba(0,0,0,0.65)";
        ctx.shadowBlur = 8;
        ctx.shadowOffsetY = 3;
        ctx.lineWidth = 10;
        ctx.strokeStyle = "#000000";
        ctx.strokeText(dots, 735, 510);
        ctx.shadowColor = "transparent";
        ctx.fillStyle = "#FFFFFF";
        ctx.fillText(dots, 735, 510);
        ctx.restore();
      } else {
        const sf = f - 405;
        ctx.drawImage(bgDining, 0, 0, WIDTH, HEIGHT);
        const dx = Math.sin(t * 2.2) * 10;
        const h4 = hopPulse(t, 7.0, 0.28, 22);
        const h5 = hopPulse(t, 8.0, 0.24, 16);
        drawSlotCharacter(ctx, pembeli, PEMBELI_BOX, dx, h4.dy + h5.dy, h4.scale * h5.scale);
        ctx.drawImage(fgDining, 0, 0, WIDTH, HEIGHT);
        const switchFrame = 72;
        if (sf < switchFrame) {
          const popIn = easeOutBack(clamp(sf / 10, 0, 1));
          const preShrink = sf >= switchFrame - 7 ? 1 - 0.82 * Math.pow(clamp((sf - (switchFrame - 7)) / 7, 0, 1), 2) : 1;
          drawBubble(ctx, burger, popIn * preShrink, 1);
          drawCaption(ctx, "HAMBURGER", sf / 8);
        } else {
          const ssf = sf - switchFrame;
          const popOutSoda = 0.18 + 0.82 * easeOutBack(clamp(ssf / 12, 0, 1));
          const cross = clamp(ssf / 4, 0, 1);
          if (cross < 1) drawBubble(ctx, burger, popOutSoda, 1 - cross);
          drawBubble(ctx, soda, popOutSoda, cross);
          drawCaption(ctx, "AND SODA :3", ssf / 8);
        }
      }
      const buf = Buffer.from(canvas.data());
      if (!ffmpeg.stdin.write(buf)) {
        await new Promise((resolve) => ffmpeg.stdin.once("drain", resolve));
      }
    }
    ffmpeg.stdin.end();
    const code = await closed;
    if (spawnError) throw httpError(503, "ffmpeg tidak tersedia di server: " + spawnError.message);
    if (code !== 0) throw httpError(502, "Render Meme Hamburger gagal (ffmpeg " + code + "): " + stderr.slice(-300));
  } catch (err) {
    try { ffmpeg.kill("SIGKILL"); } catch {}
    try { fs.rmSync(tmpFile, { force: true }); } catch {}
    throw err;
  } finally {
    clearTimeout(timer);
  }
  fs.renameSync(tmpFile, outFile);
  return outFile;
}
function publicJob(job) {
  const base = String(config.baseUrl || "").replace(/\/$/, "");
  const result = {
    id: job.id,
    status: job.status,
    credit: "Napoleon-Fibonacci",
    width: WIDTH,
    height: HEIGHT,
    duration: 9.1,
    statusUrl: base + "/canvas/meme-hamburger/" + job.id,
    createdAt: job.createdAt
  };
  if (job.status === "done") {
    result.video = base + "/canvas/meme-hamburger/file/" + job.id + ".mp4";
    result.url = result.video;
    result.expiresIn = "24 jam";
  }
  if (job.status === "error") result.message = job.message;
  return result;
}
function start(fields, files) {
  const pembeliData = validateImage(files && (files.pembeli || files.file), "pembeli");
  const kasirData = validateImage(files && files.kasir, "kasir");
  if (queued >= MAX_QUEUE) throw httpError(429, "Antrean Meme Hamburger penuh, coba lagi sebentar lagi yaa.");
  const job = { id: crypto.randomBytes(8).toString("hex"), status: "queued", createdAt: new Date().toISOString(), message: null };
  jobs.set(job.id, job);
  queued++;
  queue = queue.then(async () => {
    job.status = "rendering";
    try {
      await render(job, pembeliData, kasirData);
      job.status = "done";
    } catch (err) {
      job.status = "error";
      job.message = err.message || "Render Meme Hamburger gagal.";
    } finally {
      queued--;
    }
  });
  return publicJob(job);
}
function getJob(id) {
  const job = jobs.get(id);
  if (job) return publicJob(job);
  const file = resultFile(id);
  if (file) return publicJob({ id, status: "done", createdAt: new Date(fs.statSync(file).mtimeMs).toISOString() });
  return null;
}
function waitJob(id, timeoutMs) {
  return new Promise((resolve) => {
    const deadline = Date.now() + timeoutMs;
    const check = () => {
      const job = getJob(id);
      if (!job || job.status === "done" || job.status === "error" || Date.now() >= deadline) return resolve(job);
      setTimeout(check, 500);
    };
    check();
  });
}
function resultFile(id) {
  if (!/^[a-f0-9]+$/.test(String(id || ""))) return null;
  const file = path.join(RESULT_DIR, id + ".mp4");
  if (!fs.existsSync(file)) return null;
  if (Date.now() - fs.statSync(file).mtimeMs > KEEP_MS) return null;
  return file;
}
module.exports = { start, getJob, waitJob, resultFile, MAX_BYTES };
