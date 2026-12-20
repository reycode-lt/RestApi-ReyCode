/**
 ❉ Name     : Post IG (Instagram Post)
 ❉ Category : Canvas
 ❉ Deskripsi: Canvas postingan Instagram gaya feed dark, foto upload + avatar + username verified + musik + like/komentar/repost + disukai oleh + caption + waktu.
**/
const path = require("path");
const fs = require("fs");
const crypto = require("crypto");
const { createCanvas, GlobalFonts, loadImage } = require("@napi-rs/canvas");
const config = require("../config");
const hd = require("./hd");

const ASSET_DIR = path.join(__dirname, "assets", "postig");
const FONT_DIR = path.join(__dirname, "fonts");
const RESULT_DIR = path.join(__dirname, "..", "results", "postig");
const KEEP_MS = 24 * 60 * 60 * 1000;
const W = 1080;
const BG = "#000000";
const iconCache = new Map();
let emojiMap = null;
let emojiMapTried = false;
const emojiImageCache = new Map();

for (const [file, family] of [["Inter-Regular.ttf", "InterRegular"], ["Inter-Medium.ttf", "InterMedium"], ["Inter-SemiBold.ttf", "InterSemiBold"]]) {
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

async function iconImage(name) {
  if (iconCache.has(name)) return iconCache.get(name);
  const svg = fs.readFileSync(path.join(ASSET_DIR, name + ".svg"), "utf8")
    .replace(/width="\d+"/, 'width="256"')
    .replace(/height="\d+"/, 'height="256"')
    .replace(/fill="red"/g, 'fill="white"');
  const img = await loadImage(Buffer.from(svg));
  iconCache.set(name, img);
  return img;
}

function drawCover(ctx, img, x, y, w, h) {
  const scale = Math.max(w / img.width, h / img.height);
  const dw = img.width * scale;
  const dh = img.height * scale;
  ctx.drawImage(img, x + (w - dw) / 2, y + (h - dh) / 2, dw, dh);
}

async function loadPhoto(file, label) {
  if (!file || !Buffer.isBuffer(file.data) || !file.data.length) return null;
  if (file.data.length > hd.MAX_BYTES) throw httpError(413, label + " maksimal 10 MB.");
  if (!hd.detectImage(file.data)) throw httpError(400, "Format " + label.toLowerCase() + " harus JPG, PNG, atau WebP.");
  let img = null;
  try {
    img = await loadImage(file.data);
  } catch {
    throw httpError(400, label + " tidak terbaca, coba gambar lain yaa.");
  }
  if (!img.width || !img.height) throw httpError(400, label + " tidak terbaca, coba gambar lain yaa.");
  return img;
}

function loadEmojiMap() {
  if (emojiMapTried) return emojiMap;
  emojiMapTried = true;
  try {
    emojiMap = JSON.parse(fs.readFileSync(path.join(__dirname, "assets", "emoji-apple.json"), "utf8"));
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

const CAPTION_SIZE = 34;
const CAPTION_LINE_H = 48;
const CAPTION_X = 36;
const CAPTION_MAX_W = W - CAPTION_X * 2;

async function measureWord(ctx, word) {
  ctx.font = CAPTION_SIZE + "px InterRegular, InterMedium, sans-serif";
  let total = 0;
  for (const token of tokenize(word)) {
    if (token.type === "emoji") {
      const img = await emojiImage(token.value);
      total += img ? CAPTION_SIZE * 1.05 : ctx.measureText(token.value).width;
    } else {
      total += ctx.measureText(token.value).width;
    }
  }
  return total;
}

async function splitLongWord(ctx, word, maxWidth) {
  const parts = [];
  let current = "";
  for (const part of graphemes(word)) {
    const test = current + part;
    if (current && await measureWord(ctx, test) > maxWidth) {
      parts.push(current);
      current = part;
    } else {
      current = test;
    }
  }
  if (current) parts.push(current);
  return parts;
}

async function captionLayout(username, caption) {
  if (!caption) return [];
  const measureCtx = createCanvas(10, 10).getContext("2d");
  measureCtx.font = CAPTION_SIZE + "px InterSemiBold, InterMedium, sans-serif";
  const prefixW = measureCtx.measureText(username).width + measureCtx.measureText(" ").width;
  measureCtx.font = CAPTION_SIZE + "px InterRegular, InterMedium, sans-serif";
  const spaceW = measureCtx.measureText(" ").width;
  const lines = [];
  let line = [];
  let lineW = prefixW;
  const pushLine = () => {
    lines.push(line);
    line = [];
    lineW = 0;
  };
  for (const paragraph of caption.split("\n")) {
    const words = paragraph.split(/\s+/).filter(Boolean);
    if (!words.length) {
      if (line.length) pushLine();
      lines.push([]);
      continue;
    }
    for (const rawWord of words) {
      const availFirst = CAPTION_MAX_W - (lines.length === 0 && !line.length ? prefixW : 0);
      const chunks = await measureWord(measureCtx, rawWord) > Math.max(availFirst, CAPTION_MAX_W - prefixW) && await measureWord(measureCtx, rawWord) > CAPTION_MAX_W
        ? await splitLongWord(measureCtx, rawWord, CAPTION_MAX_W)
        : [rawWord];
      for (const word of chunks) {
        const wordW = await measureWord(measureCtx, word);
        const extra = line.length ? spaceW + wordW : wordW;
        if (line.length && lineW + extra > CAPTION_MAX_W) {
          pushLine();
          line.push(word);
          lineW = wordW;
        } else {
          line.push(word);
          lineW += extra;
        }
      }
    }
    if (line.length) pushLine();
  }
  while (lines.length && !lines[lines.length - 1].length) lines.pop();
  if (lines.length > 4) {
    const kept = lines.slice(0, 4);
    const moreW = spaceW + await measureWord(measureCtx, "…") + spaceW + await measureWord(measureCtx, "lainnya");
    let lastW = 0;
    for (const word of kept[3]) lastW += (lastW ? spaceW : 0) + await measureWord(measureCtx, word);
    while (kept[3].length && lastW + moreW > CAPTION_MAX_W) {
      const removed = kept[3].pop();
      lastW -= await measureWord(measureCtx, removed) + (kept[3].length ? spaceW : 0);
    }
    kept[3] = kept[3].concat(["…", "lainnya"]);
    return kept;
  }
  return lines;
}


async function drawCaptionWord(ctx, word, x, centerY) {
  const isTag = /^[#@]/.test(word);
  const isMore = word === "…" || word === "lainnya";
  ctx.font = CAPTION_SIZE + "px InterRegular, InterMedium, sans-serif";
  ctx.fillStyle = isMore ? "#a8a8a8" : isTag ? "#e0f1ff" : "#ffffff";
  let currentX = x;
  for (const token of tokenize(word)) {
    if (token.type === "emoji") {
      const img = await emojiImage(token.value);
      if (img) {
        const size = CAPTION_SIZE * 1.05;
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
  return currentX;
}

async function render(opts, photo, avatar) {
  const lines = await captionLayout(opts.username, opts.caption);
  const headerH = opts.music ? 132 : 112;
  const ratio = Math.min(Math.max(photo.width / photo.height, 0.8), 1.91);
  const photoH = Math.round(W / ratio);
  const barH = 98;
  const likedH = opts.likedby ? 52 : 0;
  const captionH = lines.length * CAPTION_LINE_H;
  const timeH = opts.time ? 50 : 0;
  const totalH = headerH + photoH + barH + likedH + captionH + timeH + 34;
  const canvas = createCanvas(W, totalH);
  const ctx = canvas.getContext("2d");
  ctx.fillStyle = BG;
  ctx.fillRect(0, 0, W, totalH);
  ctx.textAlign = "left";
  ctx.textBaseline = "middle";
  const avatarD = 84;
  ctx.save();
  ctx.beginPath();
  ctx.arc(36 + avatarD / 2, headerH / 2, avatarD / 2, 0, Math.PI * 2);
  ctx.clip();
  drawCover(ctx, avatar || photo, 36, headerH / 2 - avatarD / 2, avatarD, avatarD);
  ctx.restore();
  const nameX = 144;
  let fontSize = 37;
  const maxNameW = W - nameX - 110 - (opts.verified ? 48 : 0);
  while (fontSize > 20) {
    ctx.font = fontSize + "px InterSemiBold, InterMedium, sans-serif";
    if (ctx.measureText(opts.username).width <= maxNameW) break;
    fontSize -= 2;
  }
  ctx.font = fontSize + "px InterSemiBold, InterMedium, sans-serif";
  ctx.fillStyle = "#ffffff";
  const nameY = opts.music ? 42 : headerH / 2;
  ctx.fillText(opts.username, nameX, nameY);
  if (opts.verified) {
    const verify = await iconImage("verifyig");
    ctx.drawImage(verify, nameX + ctx.measureText(opts.username).width + 10, nameY - 17, 34, 34);
  }
  if (opts.music) {
    let music = opts.music;
    ctx.font = "30px InterRegular, InterMedium, sans-serif";
    while (music.length > 4 && ctx.measureText(music).width > W - nameX - 150) music = music.slice(0, -1);
    if (music !== opts.music) music = music.trimEnd() + "\u2026";
    ctx.fillStyle = "#f5f5f5";
    ctx.save();
    ctx.translate(nameX + 2, 92);
    ctx.beginPath();
    ctx.ellipse(8, 10, 9, 7, -0.35, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillRect(15, -14, 4, 25);
    ctx.beginPath();
    ctx.moveTo(15, -14);
    ctx.quadraticCurveTo(30, -10, 28, 2);
    ctx.quadraticCurveTo(24, -5, 19, -6);
    ctx.lineTo(19, -14);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
    ctx.fillText(music, nameX + 40, 92);
  }
  ctx.strokeStyle = "#ffffff";
  ctx.lineWidth = 5;
  ctx.lineCap = "round";
  ctx.beginPath();
  ctx.moveTo(W - 92, headerH / 2 - 9);
  ctx.lineTo(W - 40, headerH / 2 - 9);
  ctx.moveTo(W - 92, headerH / 2 + 11);
  ctx.lineTo(W - 58, headerH / 2 + 11);
  ctx.stroke();
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, headerH, W, photoH);
  ctx.clip();
  drawCover(ctx, photo, 0, headerH, W, photoH);
  ctx.restore();
  const iconSize = 54;
  const centerY = headerH + photoH + barH / 2;
  const groups = [
    ["like", opts.likeProvided ? opts.like : null],
    ["comment", opts.comment],
    ["repost", opts.repost],
    ["share", null]
  ];
  ctx.font = "34px InterMedium, InterRegular, sans-serif";
  ctx.fillStyle = "#ffffff";
  let x = 32;
  for (const [name, count] of groups) {
    const icon = await iconImage(name);
    ctx.drawImage(icon, x, centerY - iconSize / 2, iconSize, iconSize);
    x += iconSize;
    if (count) {
      x += 12;
      ctx.fillText(count, x, centerY + 2);
      x += ctx.measureText(count).width;
    }
    x += 40;
  }
  const save = await iconImage("save");
  ctx.drawImage(save, W - 32 - iconSize, centerY - iconSize / 2, iconSize, iconSize);
  let y = headerH + photoH + barH;
  if (opts.likedby) {
    ctx.font = CAPTION_SIZE + "px InterRegular, InterMedium, sans-serif";
    ctx.fillStyle = "#ffffff";
    const pre = "Disukai oleh ";
    ctx.fillText(pre, CAPTION_X, y + 26);
    let lx = CAPTION_X + ctx.measureText(pre).width;
    ctx.font = CAPTION_SIZE + "px InterSemiBold, InterMedium, sans-serif";
    ctx.fillText(opts.likedby, lx, y + 26);
    lx += ctx.measureText(opts.likedby).width;
    ctx.font = CAPTION_SIZE + "px InterRegular, InterMedium, sans-serif";
    ctx.fillText(" dan lainnya", lx, y + 26);
    y += likedH;
  }
  for (let i = 0; i < lines.length; i++) {
    const lineY = y + CAPTION_LINE_H / 2;
    let lineX = CAPTION_X;
    if (i === 0) {
      ctx.font = CAPTION_SIZE + "px InterSemiBold, InterMedium, sans-serif";
      ctx.fillStyle = "#ffffff";
      ctx.fillText(opts.username, lineX, lineY);
      lineX += ctx.measureText(opts.username + " ").width;
    }
    ctx.font = CAPTION_SIZE + "px InterRegular, InterMedium, sans-serif";
    const spaceW = ctx.measureText(" ").width;
    for (const word of lines[i]) {
      lineX = await drawCaptionWord(ctx, word, lineX, lineY);
      lineX += spaceW;
    }
    y += CAPTION_LINE_H;
  }
  if (opts.time) {
    ctx.font = "30px InterRegular, InterMedium, sans-serif";
    ctx.fillStyle = "#a8a8a8";
    ctx.fillText(opts.time, CAPTION_X, y + 25);
  }
  return canvas;
}

async function create(fields, files) {
  fields = fields || {};
  files = files || {};
  const username = String(fields.username == null ? "" : fields.username).trim().replace(/^@+/, "");
  if (!username) throw httpError(400, "Parameter username wajib diisi.");
  if (username.length > 30) throw httpError(400, "Parameter username maksimal 30 karakter.");
  if (/[\s\n\r]/.test(username)) throw httpError(400, "Username tidak boleh pakai spasi.");
  const likeProvided = String(fields.like == null ? "" : fields.like).trim() !== "";
  const counts = {};
  for (const [key, fallback] of [["like", ""], ["comment", "31"], ["repost", "489"]]) {
    const value = String(fields[key] == null ? "" : fields[key]).trim() || fallback;
    if (value.length > 12) throw httpError(400, "Parameter " + key + " maksimal 12 karakter.");
    counts[key] = value;
  }
  const verifiedRaw = String(fields.verified == null ? "1" : fields.verified).trim().toLowerCase();
  if (!["1", "0", "true", "false", ""].includes(verifiedRaw)) throw httpError(400, "Parameter verified isi 1 atau 0.");
  const verified = verifiedRaw !== "0" && verifiedRaw !== "false";
  const caption = String(fields.caption == null ? "" : fields.caption).trim();
  if (caption.length > 300) throw httpError(400, "Parameter caption maksimal 300 karakter.");
  const time = String(fields.time == null ? "" : fields.time).trim();
  if (time.length > 30) throw httpError(400, "Parameter time maksimal 30 karakter.");
  const music = String(fields.music == null ? "" : fields.music).trim();
  if (music.length > 60) throw httpError(400, "Parameter music maksimal 60 karakter.");
  const likedby = String(fields.likedby == null ? "" : fields.likedby).trim().replace(/^@+/, "");
  if (likedby.length > 30) throw httpError(400, "Parameter likedby maksimal 30 karakter.");
  if (/[\s\n\r]/.test(likedby)) throw httpError(400, "Parameter likedby tidak boleh pakai spasi.");
  const photo = await loadPhoto(files.file, "Foto utama");
  if (!photo) throw httpError(400, "Foto utama wajib diupload. Pakai form-data field file.");
  const avatar = await loadPhoto(files.avatar, "Foto avatar");
  const opts = { username, verified, like: counts.like, likeProvided, comment: counts.comment, repost: counts.repost, caption, time, music, likedby };
  const canvas = await render(opts, photo, avatar);
  const png = canvas.toBuffer("image/png");
  cleanupOld();
  const id = crypto.randomBytes(12).toString("hex");
  fs.mkdirSync(RESULT_DIR, { recursive: true });
  fs.writeFileSync(path.join(RESULT_DIR, id + ".png"), png);
  const image = config.baseUrl + "/canvas/postig/image/" + id + ".png";
  return {
    id,
    username,
    verified,
    like: counts.like,
    comment: counts.comment,
    repost: counts.repost,
    caption,
    time,
    music,
    likedby,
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
