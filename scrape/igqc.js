/**
 ❉ Name     : IGQC (Instagram Quote Chat)
 ❉ Category : Canvas
 ❉ Deskripsi: Canvas quote chat Instagram, teks + foto opsional, support emoji Apple.
**/
const path = require("path");
const fs = require("fs");
const crypto = require("crypto");
const { createCanvas, GlobalFonts, loadImage } = require("@napi-rs/canvas");
const config = require("../config");
const hd = require("./hd");

const ASSET_DIR = path.join(__dirname, "assets");
const FONT_DIR = path.join(__dirname, "fonts");
const RESULT_DIR = path.join(__dirname, "..", "results", "igqc");
const KEEP_MS = 24 * 60 * 60 * 1000;
const W = 878;
const H = 1791;
let templateCache = null;
let emojiMap = null;
let emojiMapTried = false;
const emojiImageCache = new Map();

try {
  const p = path.join(FONT_DIR, "Inter-Regular.ttf");
  if (fs.existsSync(p) && !GlobalFonts.has("InterRegular")) GlobalFonts.registerFromPath(p, "InterRegular");
} catch {}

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
    templateCache = loadImage(path.join(ASSET_DIR, "igqc.png")).catch((err) => {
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
    const variants = [base, stripped, stripped + "-fe0f", base.toUpperCase(), stripped.toUpperCase(), stripped.toUpperCase() + "-FE0F"];
    for (const key of variants) {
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

async function measureText(ctx, text, fontSize) {
  ctx.font = fontSize + "px InterRegular, sans-serif";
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

async function drawText(ctx, text, x, centerY, fontSize) {
  ctx.font = fontSize + "px InterRegular, sans-serif";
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

async function splitLongWord(ctx, word, maxWidth, fontSize) {
  const parts = [];
  let current = "";
  for (const part of graphemes(word)) {
    const test = current + part;
    if (current && await measureText(ctx, test, fontSize) > maxWidth) {
      parts.push(current);
      current = part;
    } else {
      current = test;
    }
  }
  if (current) parts.push(current);
  return parts;
}

async function wrapText(ctx, text, maxWidth, fontSize) {
  const lines = [];
  for (const paragraph of String(text).split("\n")) {
    const words = paragraph.split(/\s+/).filter(Boolean);
    if (!words.length) {
      lines.push("");
      continue;
    }
    let current = "";
    for (const rawWord of words) {
      const chunks = await measureText(ctx, rawWord, fontSize) > maxWidth ? await splitLongWord(ctx, rawWord, maxWidth, fontSize) : [rawWord];
      for (const word of chunks) {
        const test = current ? current + " " + word : word;
        if (current && await measureText(ctx, test, fontSize) > maxWidth) {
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

function defaultTime() {
  try {
    const parts = new Intl.DateTimeFormat("id-ID", { timeZone: "Asia/Jakarta", weekday: "short", hour: "2-digit", minute: "2-digit", hour12: false }).formatToParts(new Date());
    const get = (type) => (parts.find((part) => part.type === type) || {}).value || "";
    return (get("weekday").slice(0, 3).toUpperCase() + " " + get("hour") + "." + get("minute")).trim();
  } catch {
    return "";
  }
}

async function render(text, time, photoImage) {
  const bg = await templateImage();
  const canvas = createCanvas(W, H);
  const ctx = canvas.getContext("2d");
  ctx.drawImage(bg, 0, 0, W, H);
  const menuBoxTop = 985;
  ctx.fillStyle = "#a1a4a9";
  ctx.font = "20px InterRegular, sans-serif";
  ctx.textAlign = "left";
  ctx.textBaseline = "top";
  ctx.fillText(time, 72, menuBoxTop + 35);
  const maxWidthLimit = 530;
  const maxImgWidthLimit = 420;
  const minBubbleWidth = 280;
  const paddingX = 30;
  const paddingY = 22;
  const fixedX = 38;
  const bubbleBottom = menuBoxTop - 20;
  const emCardH = 104;
  const minEmCardY = 60;
  const hasImg = !!photoImage;
  const hasTxt = !!text;
  let chatFontSize = 30;
  const minFontSize = 12;
  let imageScale = 1;
  let chatLines = [];
  let lineHeight = 0;
  let textBubbleH = 0;
  let imgDrawW = 0;
  let imgDrawH = 0;
  let textBubbleTop = 0;
  let imgBubbleTop = 0;
  let emCardY = 0;
  let topmostY = 0;
  while (true) {
    if (hasTxt) {
      chatLines = await wrapText(ctx, text, maxWidthLimit, chatFontSize);
      lineHeight = chatFontSize + 14;
      textBubbleH = (chatLines.length - 1) * lineHeight + chatFontSize + paddingY * 2;
      textBubbleTop = bubbleBottom - textBubbleH;
    }
    if (hasImg) {
      const imgAspect = photoImage.width / photoImage.height;
      const baseImgW = Math.min(Math.max(photoImage.width, minBubbleWidth), maxImgWidthLimit);
      imgDrawW = Math.round(baseImgW * imageScale);
      imgDrawH = Math.round(imgDrawW / imgAspect);
      imgBubbleTop = hasTxt ? textBubbleTop - imgDrawH - 12 : bubbleBottom - imgDrawH;
      topmostY = imgBubbleTop;
    } else {
      topmostY = textBubbleTop;
    }
    emCardY = topmostY - emCardH - 20;
    if (emCardY >= minEmCardY) break;
    let shrunk = false;
    if (hasTxt && chatFontSize > minFontSize) {
      chatFontSize -= 1;
      shrunk = true;
    }
    if (hasImg && imageScale > 0.3) {
      imageScale = Math.max(0.3, imageScale - 0.05);
      shrunk = true;
    }
    if (!shrunk) break;
  }
  if (hasImg) {
    ctx.save();
    ctx.beginPath();
    ctx.roundRect(fixedX, imgBubbleTop, imgDrawW, imgDrawH, [24]);
    ctx.closePath();
    ctx.clip();
    ctx.drawImage(photoImage, fixedX, imgBubbleTop, imgDrawW, imgDrawH);
    ctx.restore();
  }
  if (hasTxt) {
    let longestW = 0;
    for (const line of chatLines) {
      longestW = Math.max(longestW, await measureText(ctx, line.trim(), chatFontSize));
    }
    const bubbleW = Math.max(longestW + paddingX * 2, 180);
    const rad = 25;
    const top = textBubbleTop;
    ctx.fillStyle = "#262628";
    ctx.beginPath();
    ctx.moveTo(fixedX + 8, top);
    ctx.lineTo(fixedX + bubbleW - rad, top);
    ctx.quadraticCurveTo(fixedX + bubbleW, top, fixedX + bubbleW, top + rad);
    ctx.lineTo(fixedX + bubbleW, top + textBubbleH - rad);
    ctx.quadraticCurveTo(fixedX + bubbleW, top + textBubbleH, fixedX + bubbleW - rad, top + textBubbleH);
    ctx.lineTo(fixedX + rad, top + textBubbleH);
    ctx.quadraticCurveTo(fixedX, top + textBubbleH, fixedX, top + textBubbleH - rad);
    ctx.lineTo(fixedX, top + 8);
    ctx.quadraticCurveTo(fixedX, top, fixedX + 8, top);
    ctx.closePath();
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(fixedX + 4, top + 20);
    ctx.quadraticCurveTo(fixedX - 10, top + 4, fixedX - 16, top);
    ctx.quadraticCurveTo(fixedX - 2, top, fixedX + 14, top + 2);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = "#eff0f4";
    for (let i = 0; i < chatLines.length; i++) {
      const lineY = top + paddingY + i * lineHeight + chatFontSize / 2;
      await drawText(ctx, chatLines[i].trim(), fixedX + paddingX, lineY, chatFontSize);
    }
  }
  const emojis = ["❤️", "😂", "😮", "😢", "😡", "👍"];
  const emojiSize = 56;
  const emCardW = 600;
  const emCardX = fixedX - 6;
  ctx.fillStyle = "#222328";
  ctx.beginPath();
  ctx.roundRect(emCardX, emCardY, emCardW, emCardH, [emCardH / 2]);
  ctx.fill();
  const startX = emCardX + 52;
  const spacingX = 80;
  const emojiCY = emCardY + emCardH / 2;
  for (let i = 0; i < emojis.length; i++) {
    const img = await emojiImage(emojis[i]);
    if (img) ctx.drawImage(img, startX + i * spacingX - emojiSize / 2, emojiCY - emojiSize / 2, emojiSize, emojiSize);
  }
  ctx.fillStyle = "#8e8e93";
  ctx.font = "42px InterRegular, sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText("+", startX + 6 * spacingX - 2, emojiCY - 2);
  return canvas;
}

async function create(fields, file) {
  fields = fields || {};
  const text = String(fields.text == null ? fields.txt == null ? "" : fields.txt : fields.text).trim();
  const time = String(fields.time == null ? "" : fields.time).trim() || defaultTime();
  if (text.length > 500) throw httpError(400, "Parameter text maksimal 500 karakter.");
  if (time.length > 20) throw httpError(400, "Parameter time maksimal 20 karakter.");
  const hasFile = !!(file && Buffer.isBuffer(file.data) && file.data.length);
  if (!text && !hasFile) throw httpError(400, "Isi text atau upload foto, salah satu wajib ada.");
  let photoImage = null;
  if (hasFile) {
    if (file.data.length > hd.MAX_BYTES) throw httpError(413, "Foto maksimal 10 MB.");
    if (!hd.detectImage(file.data)) throw httpError(400, "Format foto harus JPG, PNG, atau WebP.");
    try {
      photoImage = await loadImage(file.data);
    } catch {
      throw httpError(400, "Foto tidak terbaca, coba gambar lain yaa.");
    }
    if (!photoImage.width || !photoImage.height) throw httpError(400, "Foto tidak terbaca, coba gambar lain yaa.");
  }
  const canvas = await render(text, time, photoImage);
  const png = canvas.toBuffer("image/png");
  cleanupOld();
  const id = crypto.randomBytes(12).toString("hex");
  fs.mkdirSync(RESULT_DIR, { recursive: true });
  fs.writeFileSync(path.join(RESULT_DIR, id + ".png"), png);
  const image = config.baseUrl + "/canvas/igqc/image/" + id + ".png";
  return {
    id,
    text: text || null,
    time,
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
