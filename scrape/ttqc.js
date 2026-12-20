/**
 ❉ Name     : TTQC (TikTok Quote Chat)
 ❉ Category : Canvas
 ❉ Deskripsi: Canvas quote chat TikTok, username + teks + avatar upload, support emoji Apple.
 ❉ Assets   : Ditzzx-vibecoder/Assets
**/
const path = require("path");
const fs = require("fs");
const crypto = require("crypto");
const { createCanvas, GlobalFonts, loadImage } = require("@napi-rs/canvas");
const config = require("../config");
const hd = require("./hd");

const ASSET_DIR = path.join(__dirname, "assets");
const FONT_DIR = path.join(__dirname, "fonts");
const RESULT_DIR = path.join(__dirname, "..", "results", "ttqc");
const KEEP_MS = 24 * 60 * 60 * 1000;
const W = 1080;
const H = 2280;
const MENU = [
  { icon: "", text: "Balas", color: "#000000" },
  { icon: "", text: "Teruskan", color: "#000000" },
  { icon: "", text: "Salin", color: "#000000" },
  { icon: "", text: "Terjemahkan", color: "#000000" },
  { icon: "", text: "Hapus untuk saya", color: "#000000" },
  { icon: "", text: "Laporkan", color: "#ea4335" }
];
let templateCache = null;
let emojiMap = null;
let emojiMapTried = false;
const emojiImageCache = new Map();

for (const [file, family] of [["PlusJakartaSans-Regular.ttf", "PJSRegular"], ["PlusJakartaSans-Medium.ttf", "PJSMedium"], ["PlusJakartaSans-Bold.ttf", "PJSBold"], ["fa-solid-900.ttf", "FontAwesomeSolid"]]) {
  try {
    const p = path.join(FONT_DIR, file);
    if (fs.existsSync(p) && !GlobalFonts.has(family)) GlobalFonts.registerFromPath(p, family);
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

async function templateImage() {
  if (!templateCache) {
    templateCache = loadImage(path.join(ASSET_DIR, "ttqc.png")).catch((err) => {
      templateCache = null;
      throw err;
    });
  }
  return templateCache;
}

function loadEmojiMap() {
  if (emojiMapTried) return emojiMap;
  emojiMapTried = true;
  try {
    emojiMap = JSON.parse(fs.readFileSync(path.join(ASSET_DIR, "emoji-apple.json"), "utf8"));
  } catch {
    emojiMap = null;
  }
  return emojiMap;
}

const EMOJI_RE = /(\p{Emoji_Presentation}|\p{Extended_Pictographic})/u;

function graphemes(text) {
  try {
    return [...new Intl.Segmenter("id", { granularity: "grapheme" }).segment(text)].map((part) => part.segment);
  } catch {
    return [...text];
  }
}

function tokenize(text) {
  const tokens = [];
  let current = "";
  for (const part of graphemes(text)) {
    if (EMOJI_RE.test(part)) {
      if (current) {
        tokens.push({ type: "text", value: current });
        current = "";
      }
      tokens.push({ type: "emoji", value: part });
    } else {
      current += part;
    }
  }
  if (current) tokens.push({ type: "text", value: current });
  return tokens;
}

async function emojiImage(emoji) {
  if (emojiImageCache.has(emoji)) return emojiImageCache.get(emoji);
  const map = loadEmojiMap();
  let img = null;
  if (map) {
    const base = [...emoji].map((c) => c.codePointAt(0).toString(16).padStart(4, "0")).join("-");
    const stripped = base.replace(/-fe0f/gi, "");
    for (const key of [base, stripped, stripped + "-fe0f", base.toUpperCase(), stripped.toUpperCase(), stripped.toUpperCase() + "-FE0F"]) {
      if (map[key]) {
        try {
          img = await loadImage(Buffer.from(map[key], "base64"));
        } catch {
          img = null;
        }
        break;
      }
    }
  }
  emojiImageCache.set(emoji, img);
  return img;
}

async function measureText(ctx, text, fontSize, family) {
  ctx.font = fontSize + "px " + family + ", sans-serif";
  let total = 0;
  for (const token of tokenize(text)) {
    if (token.type === "emoji") {
      token.img = await emojiImage(token.value);
      total += token.img ? fontSize * 1.05 : ctx.measureText(token.value).width;
    } else {
      total += ctx.measureText(token.value).width;
    }
  }
  return total;
}

async function drawText(ctx, text, x, centerY, fontSize, family) {
  ctx.font = fontSize + "px " + family + ", sans-serif";
  ctx.textAlign = "left";
  ctx.textBaseline = "middle";
  let currentX = x;
  for (const token of tokenize(text)) {
    if (token.type === "emoji") {
      const img = await emojiImage(token.value);
      if (img) {
        const size = fontSize * 1.05;
        ctx.drawImage(img, currentX, centerY - size / 2, size, size);
        currentX += size;
      } else {
        ctx.fillText(token.value, currentX, centerY);
        currentX += ctx.measureText(token.value).width;
      }
    } else {
      ctx.fillText(token.value, currentX, centerY);
      currentX += ctx.measureText(token.value).width;
    }
  }
}

async function splitLongWord(ctx, word, maxWidth, fontSize, family) {
  const parts = [];
  let current = "";
  for (const part of graphemes(word)) {
    const test = current + part;
    if (current && await measureText(ctx, test, fontSize, family) > maxWidth) {
      parts.push(current);
      current = part;
    } else {
      current = test;
    }
  }
  if (current) parts.push(current);
  return parts;
}

async function wrapText(ctx, text, maxWidth, fontSize, family) {
  const lines = [];
  for (const paragraph of String(text).split("\n")) {
    const words = paragraph.split(/\s+/).filter(Boolean);
    if (!words.length) {
      lines.push("");
      continue;
    }
    let current = "";
    for (const rawWord of words) {
      const chunks = await measureText(ctx, rawWord, fontSize, family) > maxWidth ? await splitLongWord(ctx, rawWord, maxWidth, fontSize, family) : [rawWord];
      for (const word of chunks) {
        const test = current ? current + " " + word : word;
        if (current && await measureText(ctx, test, fontSize, family) > maxWidth) {
          lines.push(current);
          current = word;
        } else {
          current = test;
        }
      }
    }
    if (current) lines.push(current);
  }
  return lines.length ? lines : [""];
}

function drawRoundedRect(ctx, x, y, w, h, r, fill, stroke, shadow) {
  ctx.save();
  if (shadow) {
    ctx.shadowColor = "rgba(0,0,0,0.05)";
    ctx.shadowBlur = 40;
    ctx.shadowOffsetY = 12;
  }
  ctx.fillStyle = fill;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, [r]);
  ctx.fill();
  if (stroke) {
    ctx.strokeStyle = stroke;
    ctx.lineWidth = 1;
    ctx.stroke();
  }
  ctx.restore();
}

function drawCircleImage(ctx, img, cx, cy, r) {
  const dim = Math.min(img.width, img.height);
  const sx = (img.width - dim) / 2;
  const sy = (img.height - dim) / 2;
  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.closePath();
  ctx.clip();
  ctx.drawImage(img, sx, sy, dim, dim, cx - r, cy - r, r * 2, r * 2);
  ctx.restore();
}

async function render(username, text, avatarImage) {
  const template = await templateImage();
  const canvas = createCanvas(W, H);
  const ctx = canvas.getContext("2d");
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(template, 0, 0, W, H);
  drawCircleImage(ctx, avatarImage, 183, 83, 42);
  let nameSize = 34;
  while (nameSize > 18 && await measureText(ctx, username, nameSize, "PJSBold") > 720) nameSize -= 1;
  ctx.fillStyle = "#000000";
  await drawText(ctx, username, 250, 82, nameSize, "PJSBold");
  const textX = 175;
  const textY = 962;
  const bubbleWidth = 520;
  const padX = 30;
  const padY = 24;
  const menuH = 580;
  const maxBubbleH = 2050 - menuH - 28 - (textY - padY);
  let textSize = 30;
  let lines = [];
  let lineH = 0;
  let bubbleH = 0;
  while (true) {
    lines = await wrapText(ctx, text, bubbleWidth - 52, textSize, "PJSMedium");
    lineH = textSize * 1.45;
    bubbleH = lines.length * lineH + padY * 2;
    if (bubbleH <= maxBubbleH || textSize <= 18) break;
    textSize -= 1;
  }
  let maxW = 0;
  for (const line of lines) {
    maxW = Math.max(maxW, await measureText(ctx, line, textSize, "PJSMedium"));
  }
  const bubbleW = Math.max(maxW + padX * 2, 180);
  const bubbleX = textX - padX;
  const bubbleY = textY - padY;
  drawCircleImage(ctx, avatarImage, 75, bubbleY + bubbleH / 2, 38);
  drawRoundedRect(ctx, bubbleX, bubbleY, bubbleW, bubbleH, 35, "#ffffff");
  ctx.fillStyle = "#161823";
  for (let i = 0; i < lines.length; i++) {
    await drawText(ctx, lines[i], textX, textY + i * lineH + textSize / 2, textSize, "PJSMedium");
  }
  const menuX = 90;
  const menuY = bubbleY + bubbleH + 28;
  drawRoundedRect(ctx, menuX, menuY, 565, menuH, 40, "#ffffff", "rgba(0,0,0,0.02)", true);
  const itemH = 90;
  MENU.forEach((item, i) => {
    const cy = menuY + 25 + i * itemH + itemH / 2;
    ctx.fillStyle = item.color;
    ctx.font = "900 34px FontAwesomeSolid";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(item.icon, menuX + 60, cy);
    ctx.font = "34px PJSMedium, sans-serif";
    ctx.textAlign = "left";
    ctx.fillText(item.text, menuX + 130, cy);
  });
  return canvas;
}

async function create(fields, file) {
  fields = fields || {};
  const username = String(fields.username == null ? "" : fields.username).trim();
  const text = String(fields.text == null ? "" : fields.text).trim();
  if (!username) throw httpError(400, "Parameter username wajib diisi.");
  if (username.length > 30) throw httpError(400, "Parameter username maksimal 30 karakter.");
  if (!text) throw httpError(400, "Parameter text wajib diisi.");
  if (text.length > 300) throw httpError(400, "Parameter text maksimal 300 karakter.");
  if (!file || !Buffer.isBuffer(file.data) || !file.data.length) throw httpError(400, "Foto avatar wajib diupload.");
  if (file.data.length > hd.MAX_BYTES) throw httpError(413, "Foto avatar maksimal 10 MB.");
  if (!hd.detectImage(file.data)) throw httpError(400, "Format foto avatar harus JPG, PNG, atau WebP.");
  let avatarImage;
  try {
    avatarImage = await loadImage(file.data);
  } catch {
    throw httpError(400, "Foto avatar tidak terbaca, coba gambar lain yaa.");
  }
  if (!avatarImage.width || !avatarImage.height) throw httpError(400, "Foto avatar tidak terbaca, coba gambar lain yaa.");
  const canvas = await render(username, text, avatarImage);
  const png = canvas.toBuffer("image/png");
  cleanupOld();
  const id = crypto.randomBytes(12).toString("hex");
  fs.mkdirSync(RESULT_DIR, { recursive: true });
  fs.writeFileSync(path.join(RESULT_DIR, id + ".png"), png);
  const image = config.baseUrl + "/canvas/ttqc/image/" + id + ".png";
  return {
    id,
    username,
    text,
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
