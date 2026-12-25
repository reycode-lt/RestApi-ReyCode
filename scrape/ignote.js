const path = require("path");
const fs = require("fs");
const crypto = require("crypto");
const dns = require("dns").promises;
const net = require("net");
const { createCanvas, GlobalFonts, loadImage } = require("@napi-rs/canvas");
const config = require("../config");
const hd = require("./hd");

const FONT_DIR = path.join(__dirname, "fonts");
const RESULT_DIR = path.join(__dirname, "..", "results", "ignote");
const KEEP_MS = 24 * 60 * 60 * 1000;

for (const [file, name] of [["Inter-Regular.ttf", "IgNoteRegular"], ["Inter-Medium.ttf", "IgNoteMedium"], ["Inter-SemiBold.ttf", "IgNoteSemiBold"]]) {
  try {
    const p = path.join(FONT_DIR, file);
    if (fs.existsSync(p) && !GlobalFonts.has(name)) GlobalFonts.registerFromPath(p, name);
  } catch {}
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

function isPrivateIP(ip) {
  if (net.isIPv4(ip)) {
    const p = ip.split(".").map(Number);
    return p[0] === 10 || p[0] === 127 || p[0] === 0 || (p[0] === 172 && p[1] >= 16 && p[1] <= 31) || (p[0] === 192 && p[1] === 168) || (p[0] === 169 && p[1] === 254) || (p[0] === 100 && p[1] >= 64 && p[1] <= 127);
  }
  const low = String(ip).toLowerCase();
  return low === "::1" || low.startsWith("fe80:") || low.startsWith("fc") || low.startsWith("fd") || low.startsWith("::ffff:127.") || low.startsWith("::ffff:10.") || low.startsWith("::ffff:192.168.");
}

async function fetchImageBuffer(rawUrl) {
  let url;
  try {
    url = new URL(String(rawUrl));
  } catch {
    throw httpError(400, "URL gambar tidak valid.");
  }
  if (url.protocol !== "https:" && url.protocol !== "http:") throw httpError(400, "URL gambar harus http atau https.");
  const host = url.hostname.toLowerCase();
  if (host === "localhost" || host.endsWith(".local") || host.endsWith(".internal")) throw httpError(400, "URL gambar tidak diizinkan.");
  if (net.isIP(host)) {
    if (isPrivateIP(host)) throw httpError(400, "URL gambar tidak diizinkan.");
  } else {
    const records = await dns.lookup(host, { all: true }).catch(() => []);
    if (!records.length || records.some((r) => isPrivateIP(r.address))) throw httpError(400, "URL gambar tidak diizinkan.");
  }
  const res = await fetch(url, { signal: AbortSignal.timeout(10000), redirect: "follow", headers: { "User-Agent": "Mozilla/5.0" } }).catch(() => null);
  if (!res || !res.ok) throw httpError(502, "Gambar dari URL gagal diambil.");
  const buf = Buffer.from(await res.arrayBuffer());
  if (buf.length > hd.MAX_BYTES) throw httpError(413, "Gambar maksimal 10 MB.");
  if (!hd.detectImage(buf)) throw httpError(400, "Format gambar harus JPG, PNG, atau WebP.");
  return buf;
}

function boolField(value, fallback) {
  if (value == null || value === "") return fallback;
  return !["0", "false", "no", "off"].includes(String(value).toLowerCase());
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function fitText(ctx, text, maxWidth) {
  let out = String(text);
  if (ctx.measureText(out).width <= maxWidth) return out;
  while (out.length > 1 && ctx.measureText(out + "…").width > maxWidth) out = out.slice(0, -1);
  return out + "…";
}

function wrapText(ctx, text, maxWidth, maxLines) {
  const words = String(text).split(/\s+/).filter(Boolean);
  const lines = [];
  let line = "";
  for (const word of words) {
    const next = line ? line + " " + word : word;
    if (ctx.measureText(next).width <= maxWidth || !line) line = next;
    else {
      lines.push(line);
      line = word;
      if (lines.length >= maxLines) break;
    }
  }
  if (line && lines.length < maxLines) lines.push(line);
  if (lines.length === maxLines && words.join(" ").length > lines.join(" ").length) {
    lines[maxLines - 1] = fitText(ctx, lines[maxLines - 1] + "…", maxWidth);
  }
  return lines;
}

function drawAvatar(ctx, img, cx, cy, r, username) {
  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.clip();
  if (img) {
    const side = Math.min(img.width, img.height);
    const sx = (img.width - side) / 2;
    const sy = (img.height - side) / 2;
    ctx.drawImage(img, sx, sy, side, side, cx - r, cy - r, r * 2, r * 2);
    const data = ctx.getImageData(cx - r, cy - r, r * 2, r * 2);
    const px = data.data;
    for (let i = 0; i < px.length; i += 4) {
      const gray = px[i] * 0.299 + px[i + 1] * 0.587 + px[i + 2] * 0.114;
      px[i] = gray;
      px[i + 1] = gray;
      px[i + 2] = gray;
    }
    ctx.putImageData(data, cx - r, cy - r);
  } else {
    const grad = ctx.createLinearGradient(cx - r, cy - r, cx + r, cy + r);
    grad.addColorStop(0, "#feda75");
    grad.addColorStop(0.5, "#d62976");
    grad.addColorStop(1, "#4f5bd5");
    ctx.fillStyle = grad;
    ctx.fillRect(cx - r, cy - r, r * 2, r * 2);
    ctx.fillStyle = "#ffffff";
    ctx.font = Math.round(r * 0.95) + "px IgNoteSemiBold, sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(String(username || "R").trim().charAt(0).toUpperCase() || "R", cx, cy + 2);
  }
  ctx.restore();
}

function drawKeyboard(ctx, W, H, s) {
  const kbH = 640 * s;
  const kbY = H - kbH;
  ctx.fillStyle = "#1c1c1e";
  ctx.fillRect(0, kbY, W, kbH);
  const rows = ["qwertyuiop", "asdfghjkl", "zxcvbnm"];
  const gap = 12 * s;
  const keyH = 118 * s;
  let y = kbY + 34 * s;
  rows.forEach((row, ri) => {
    const keys = row.split("");
    const totalW = W - 24 * s;
    const keyW = (totalW - gap * (keys.length - 1)) / 10;
    const rowW = keyW * keys.length + gap * (keys.length - 1);
    let x = (W - rowW) / 2;
    if (ri === 2) {
      ctx.fillStyle = "#3a3a3c";
      roundRect(ctx, 12 * s, y, keyW * 1.35, keyH, 16 * s);
      ctx.fill();
      ctx.fillStyle = "#ffffff";
      ctx.font = Math.round(44 * s) + "px IgNoteRegular, sans-serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText("⇧", 12 * s + keyW * 0.675, y + keyH / 2);
      ctx.fillStyle = "#3a3a3c";
      roundRect(ctx, W - 12 * s - keyW * 1.35, y, keyW * 1.35, keyH, 16 * s);
      ctx.fill();
      ctx.fillStyle = "#ffffff";
      ctx.fillText("⌫", W - 12 * s - keyW * 0.675, y + keyH / 2);
    }
    for (const key of keys) {
      ctx.fillStyle = "#2c2c2e";
      roundRect(ctx, x, y, keyW, keyH, 16 * s);
      ctx.fill();
      ctx.fillStyle = "#ffffff";
      ctx.font = Math.round(52 * s) + "px IgNoteRegular, sans-serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(key, x + keyW / 2, y + keyH / 2 + 2 * s);
      x += keyW + gap;
    }
    y += keyH + 26 * s;
  });
  const bottom = [["123", 150], [":)", 110], ["space", 430], ["return", 210]];
  const totalBottom = bottom.reduce((a, b) => a + b[1] * s, 0) + gap * (bottom.length - 1);
  let bx = (W - totalBottom) / 2;
  for (const [label, w] of bottom) {
    ctx.fillStyle = label === "space" ? "#2c2c2e" : "#3a3a3c";
    roundRect(ctx, bx, y, w * s, keyH, 16 * s);
    ctx.fill();
    if (label !== "space") {
      ctx.fillStyle = "#ffffff";
      ctx.font = Math.round(40 * s) + "px IgNoteRegular, sans-serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(label, bx + w * s / 2, y + keyH / 2);
    }
    bx += w * s + gap;
  }
  return kbY;
}

async function render(opts, avatarImg, keyboardImg, sendImg) {
  const scale = Math.max(0.5, Math.min(2, Number(opts.scale) || 1));
  const W = Math.round(1080 * scale);
  const H = Math.round(1920 * scale);
  const s = scale;
  const canvas = createCanvas(W, H);
  const ctx = canvas.getContext("2d");
  ctx.fillStyle = "#000000";
  ctx.fillRect(0, 0, W, H);

  ctx.strokeStyle = "#ffffff";
  ctx.lineWidth = 9 * s;
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  ctx.beginPath();
  ctx.moveTo(78 * s, 118 * s);
  ctx.lineTo(44 * s, 152 * s);
  ctx.lineTo(78 * s, 186 * s);
  ctx.stroke();

  const avatarCx = 196 * s;
  const avatarCy = 152 * s;
  const avatarR = 62 * s;
  ctx.strokeStyle = "#3a3a3c";
  ctx.lineWidth = 7 * s;
  ctx.beginPath();
  ctx.arc(avatarCx, avatarCy, avatarR + 12 * s, 0, Math.PI * 2);
  ctx.stroke();
  ctx.strokeStyle = "#ffffff";
  ctx.lineCap = "round";
  ctx.beginPath();
  ctx.arc(avatarCx, avatarCy, avatarR + 12 * s, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * opts.progress);
  ctx.stroke();
  drawAvatar(ctx, avatarImg, avatarCx, avatarCy, avatarR, opts.username);

  const textX = 292 * s;
  ctx.textAlign = "left";
  ctx.textBaseline = "alphabetic";
  ctx.fillStyle = "#ffffff";
  ctx.font = Math.round(46 * s) + "px IgNoteSemiBold, sans-serif";
  ctx.fillText(fitText(ctx, opts.username, 560 * s), textX, 138 * s);
  const nameW = Math.min(ctx.measureText(opts.username).width, 560 * s);
  ctx.fillStyle = "#a8a8a8";
  ctx.font = Math.round(40 * s) + "px IgNoteRegular, sans-serif";
  ctx.fillText("• " + opts.time, textX + nameW + 16 * s, 138 * s);
  ctx.font = Math.round(40 * s) + "px IgNoteRegular, sans-serif";
  ctx.fillText(fitText(ctx, opts.song + " • " + opts.artist, 720 * s), textX, 196 * s);

  const playCx = W - 84 * s;
  const playCy = 152 * s;
  ctx.fillStyle = "#262626";
  ctx.beginPath();
  ctx.arc(playCx, playCy, 46 * s, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#ffffff";
  if (opts.playing) {
    ctx.fillRect(playCx - 20 * s, playCy - 24 * s, 14 * s, 48 * s);
    ctx.fillRect(playCx + 6 * s, playCy - 24 * s, 14 * s, 48 * s);
  } else {
    ctx.beginPath();
    ctx.moveTo(playCx - 16 * s, playCy - 26 * s);
    ctx.lineTo(playCx + 26 * s, playCy);
    ctx.lineTo(playCx - 16 * s, playCy + 26 * s);
    ctx.closePath();
    ctx.fill();
  }

  ctx.strokeStyle = "#262626";
  ctx.lineWidth = 2 * s;
  ctx.beginPath();
  ctx.moveTo(0, 258 * s);
  ctx.lineTo(W, 258 * s);
  ctx.stroke();

  let kbY = H;
  if (opts.keyboard) {
    if (keyboardImg) {
      const kbH = 640 * s;
      kbY = H - kbH;
      ctx.drawImage(keyboardImg, 0, kbY, W, kbH);
    } else {
      kbY = drawKeyboard(ctx, W, H, s);
    }
  }

  const inputH = 150 * s;
  const inputY = kbY - inputH - 28 * s;
  ctx.fillStyle = "#000000";
  ctx.fillRect(0, inputY - 20 * s, W, inputH + 48 * s);
  ctx.fillStyle = "#262626";
  roundRect(ctx, 36 * s, inputY, W - 72 * s, inputH, inputH / 2);
  ctx.fill();
  ctx.fillStyle = "#ffffff";
  ctx.textAlign = "left";
  ctx.textBaseline = "alphabetic";
  ctx.font = Math.round(44 * s) + "px IgNoteRegular, sans-serif";
  const lines = wrapText(ctx, opts.message, W - 330 * s, 2);
  lines.forEach((line, i) => {
    ctx.fillText(line, 84 * s, inputY + (lines.length > 1 ? 62 * s : 92 * s) + i * 56 * s);
  });
  if (opts.cursor) {
    const last = lines[lines.length - 1] || "";
    const cursorX = 84 * s + ctx.measureText(last).width + 8 * s;
    const cursorY = inputY + (lines.length > 1 ? 62 * s : 92 * s) + (lines.length - 1) * 56 * s;
    ctx.fillStyle = "#0095f6";
    ctx.fillRect(cursorX, cursorY - 42 * s, 5 * s, 54 * s);
  }
  if (sendImg) {
    ctx.save();
    ctx.beginPath();
    ctx.arc(W - 126 * s, inputY + inputH / 2, 56 * s, 0, Math.PI * 2);
    ctx.clip();
    ctx.drawImage(sendImg, W - 182 * s, inputY + inputH / 2 - 56 * s, 112 * s, 112 * s);
    ctx.restore();
  } else {
    ctx.fillStyle = "#0095f6";
    ctx.beginPath();
    ctx.arc(W - 126 * s, inputY + inputH / 2, 56 * s, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = "#ffffff";
    ctx.lineWidth = 8 * s;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.beginPath();
    ctx.moveTo(W - 152 * s, inputY + inputH / 2 + 4 * s);
    ctx.lineTo(W - 96 * s, inputY + inputH / 2 - 26 * s);
    ctx.lineTo(W - 112 * s, inputY + inputH / 2 + 30 * s);
    ctx.lineTo(W - 128 * s, inputY + inputH / 2 + 6 * s);
    ctx.closePath();
    ctx.stroke();
  }
  return canvas;
}

async function create(fields, files) {
  fields = fields || {};
  files = files || {};
  const opts = {
    username: String(fields.username || "kyu vs kondom").trim().slice(0, 60) || "kyu vs kondom",
    time: String(fields.time || "21d").trim().slice(0, 20) || "21d",
    song: String(fields.song || "Nightmare").trim().slice(0, 80) || "Nightmare",
    artist: String(fields.artist || "Avenged Sevenfold").trim().slice(0, 80) || "Avenged Sevenfold",
    message: String(fields.message || fields.text || "capek pura-pura kuat terus, padahal tiap malam masih tenggelam sendirian di mimpi buruk yang sama.").trim().slice(0, 500),
    progress: Math.max(0, Math.min(1, fields.progress == null || fields.progress === "" ? 0.35 : Number(fields.progress) || 0)),
    playing: boolField(fields.playing, true),
    cursor: boolField(fields.cursor, true),
    keyboard: boolField(fields.keyboard, true),
    scale: fields.scale
  };
  let avatarImg = null;
  const avatarFile = files.avatar || files.file || null;
  if (avatarFile && Buffer.isBuffer(avatarFile.data) && avatarFile.data.length) {
    if (avatarFile.data.length > hd.MAX_BYTES) throw httpError(413, "Foto avatar maksimal 10 MB.");
    if (!hd.detectImage(avatarFile.data)) throw httpError(400, "Format foto avatar harus JPG, PNG, atau WebP.");
    avatarImg = await loadImage(avatarFile.data).catch(() => null);
    if (!avatarImg) throw httpError(400, "Foto avatar tidak terbaca, coba gambar lain yaa.");
  } else if (fields.avatar && /^https?:\/\//i.test(String(fields.avatar))) {
    avatarImg = await loadImage(await fetchImageBuffer(fields.avatar)).catch(() => null);
    if (!avatarImg) throw httpError(400, "Foto avatar dari URL tidak terbaca.");
  }
  let keyboardImg = null;
  if (opts.keyboard && fields.keyboardImage && /^https?:\/\//i.test(String(fields.keyboardImage))) {
    keyboardImg = await loadImage(await fetchImageBuffer(fields.keyboardImage)).catch(() => null);
  }
  let sendImg = null;
  if (fields.sendImage && /^https?:\/\//i.test(String(fields.sendImage))) {
    sendImg = await loadImage(await fetchImageBuffer(fields.sendImage)).catch(() => null);
  }
  const canvas = await render(opts, avatarImg, keyboardImg, sendImg);
  const png = canvas.toBuffer("image/png");
  cleanupOld();
  const id = crypto.randomBytes(12).toString("hex");
  fs.mkdirSync(RESULT_DIR, { recursive: true });
  fs.writeFileSync(path.join(RESULT_DIR, id + ".png"), png);
  const image = config.baseUrl + "/canvas/ig-note/image/" + id + ".png";
  return {
    id,
    username: opts.username,
    time: opts.time,
    song: opts.song,
    artist: opts.artist,
    message: opts.message,
    progress: opts.progress,
    playing: opts.playing,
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

module.exports = { create, outputFile, render };
