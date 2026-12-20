/**
 ❉ Name     : Fake Call Android & iOS
 ❉ Creator  : Rin imup
 ❉ Category : Canvas
 ❉ Deskripsi: Canvas fake call WhatsApp Android dan iOS, nama + durasi + foto profil, support emoji Apple.
**/
const path = require("path");
const fs = require("fs");
const crypto = require("crypto");
const { createCanvas, GlobalFonts, loadImage } = require("@napi-rs/canvas");
const config = require("../config");
const hd = require("./hd");

const ASSET_DIR = path.join(__dirname, "assets");
const FONT_DIR = path.join(__dirname, "fonts");
const RESULT_DIR = path.join(__dirname, "..", "results", "fakecall");
const KEEP_MS = 24 * 60 * 60 * 1000;
const TEMPLATES = {
  android: { file: "fakecall-android.png", ppY: 728, ppRadius: 220, nameY: 75, nameSize: 42, durationY: 130, durationSize: 30, durationColor: "#AEBAC1" },
  ios: { file: "fakecall-ios.png", ppYRatio: 0.5, ppRadiusRatio: 0.22, nameY: 75, nameSize: 42, durationY: 133, durationSize: 35, durationColor: "#C5C5C5" }
};
const templateCache = {};
let emojiMap = null;
let emojiMapTried = false;
const emojiImageCache = new Map();

for (const [file, family] of [["Roboto-Regular.ttf", "RobotoWA"], ["Roboto-Bold.ttf", "RobotoWABold"]]) {
  const p = path.join(FONT_DIR, file);
  try {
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

async function templateImage(mode) {
  if (!templateCache[mode]) {
    templateCache[mode] = loadImage(path.join(ASSET_DIR, TEMPLATES[mode].file)).catch((err) => {
      delete templateCache[mode];
      throw err;
    });
  }
  return templateCache[mode];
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

async function measureTokens(ctx, tokens, fontSize) {
  let total = 0;
  for (const token of tokens) {
    if (token.type === "emoji") {
      token.img = await emojiImage(token.value);
      total += token.img ? fontSize * 1.05 : ctx.measureText(token.value).width;
    } else {
      total += ctx.measureText(token.value).width;
    }
  }
  return total;
}

async function drawCentered(ctx, text, centerX, y, fontSize, fontFamily, color, maxWidth) {
  const tokens = tokenize(text);
  let size = fontSize;
  ctx.font = size + "px " + fontFamily + ", sans-serif";
  let total = await measureTokens(ctx, tokens, size);
  while (total > maxWidth && size > 22) {
    size -= 2;
    ctx.font = size + "px " + fontFamily + ", sans-serif";
    total = await measureTokens(ctx, tokens, size);
  }
  ctx.fillStyle = color;
  ctx.textBaseline = "top";
  ctx.textAlign = "left";
  let x = centerX - total / 2;
  for (const token of tokens) {
    if (token.type === "emoji" && token.img) {
      const emojiSize = size * 1.05;
      ctx.drawImage(token.img, x, y + (size - emojiSize) / 2, emojiSize, emojiSize);
      x += emojiSize;
    } else {
      ctx.fillText(token.value, x, y);
      x += ctx.measureText(token.value).width;
    }
  }
  return size;
}

async function render(mode, name, duration, photoImage) {
  const spec = TEMPLATES[mode];
  const bg = await templateImage(mode);
  const canvas = createCanvas(bg.width, bg.height);
  const ctx = canvas.getContext("2d");
  ctx.drawImage(bg, 0, 0, canvas.width, canvas.height);
  const ppX = canvas.width / 2;
  const ppY = spec.ppY || canvas.height * spec.ppYRatio;
  const ppRadius = spec.ppRadius || canvas.width * spec.ppRadiusRatio;
  const target = ppRadius * 2;
  const scale = Math.max(target / photoImage.width, target / photoImage.height);
  const drawW = photoImage.width * scale;
  const drawH = photoImage.height * scale;
  ctx.save();
  ctx.beginPath();
  ctx.arc(ppX, ppY, ppRadius, 0, Math.PI * 2);
  ctx.closePath();
  ctx.clip();
  ctx.drawImage(photoImage, ppX - drawW / 2, ppY - drawH / 2, drawW, drawH);
  ctx.restore();
  await drawCentered(ctx, name, canvas.width / 2, spec.nameY, spec.nameSize, "RobotoWABold", "#FFFFFF", canvas.width - 160);
  await drawCentered(ctx, duration, canvas.width / 2, spec.durationY, spec.durationSize, "RobotoWA", spec.durationColor, canvas.width - 160);
  return canvas;
}

async function create(mode, fields, file) {
  if (!TEMPLATES[mode]) throw httpError(400, "Mode tidak dikenal.");
  fields = fields || {};
  const name = String(fields.name == null ? "" : fields.name).trim();
  const duration = String(fields.duration == null ? "" : fields.duration).trim();
  if (!name) throw httpError(400, "Parameter name wajib diisi.");
  if (name.length > 40) throw httpError(400, "Parameter name maksimal 40 karakter.");
  if (!duration) throw httpError(400, "Parameter duration wajib diisi, contoh 01:32:04.");
  if (!/^\d{1,2}:[0-5]\d(:[0-5]\d)?$/.test(duration)) throw httpError(400, "Format duration harus MM:SS atau HH:MM:SS, contoh 01:32:04.");
  if (!file || !Buffer.isBuffer(file.data) || !file.data.length) throw httpError(400, "Foto profil wajib diupload. Pakai form-data field file.");
  if (file.data.length > hd.MAX_BYTES) throw httpError(413, "Foto maksimal 10 MB.");
  if (!hd.detectImage(file.data)) throw httpError(400, "Format foto harus JPG, PNG, atau WebP.");
  let photoImage;
  try {
    photoImage = await loadImage(file.data);
  } catch {
    throw httpError(400, "Foto tidak terbaca, coba gambar lain yaa.");
  }
  if (!photoImage.width || !photoImage.height) throw httpError(400, "Foto tidak terbaca, coba gambar lain yaa.");
  const canvas = await render(mode, name, duration, photoImage);
  const png = canvas.toBuffer("image/png");
  cleanupOld();
  const id = crypto.randomBytes(12).toString("hex");
  fs.mkdirSync(RESULT_DIR, { recursive: true });
  fs.writeFileSync(path.join(RESULT_DIR, id + ".png"), png);
  const image = config.baseUrl + "/canvas/fakecall/image/" + id + ".png";
  return {
    id,
    mode,
    name,
    duration,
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
