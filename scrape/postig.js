/**
 ❉ Name     : Post IG (Instagram Post)
 ❉ Category : Canvas
 ❉ Deskripsi: Canvas postingan Instagram, foto upload + avatar + username verified + jumlah like/komentar/repost.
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
const H = 1400;
const TEMPLATE_H = 1564;
const PHOTO_Y = 162;
const PHOTO_H = 1078;
const BAR_Y = 1240;
let templateCache = null;
const iconCache = new Map();

for (const [file, family] of [["Inter-Medium.ttf", "InterMedium"], ["Inter-SemiBold.ttf", "InterSemiBold"]]) {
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
    templateCache = loadImage(path.join(ASSET_DIR, "storyig.png")).catch((err) => {
      templateCache = null;
      throw err;
    });
  }
  return templateCache;
}

async function iconImage(name) {
  if (iconCache.has(name)) return iconCache.get(name);
  const svg = fs.readFileSync(path.join(ASSET_DIR, name + ".svg"), "utf8")
    .replace(/width="\d+"/, 'width="256"')
    .replace(/height="\d+"/, 'height="256"');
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

async function render(opts, photo, avatar) {
  const bg = await templateImage();
  const canvas = createCanvas(W, H);
  const ctx = canvas.getContext("2d");
  ctx.drawImage(bg, 0, 0, W, TEMPLATE_H);
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, PHOTO_Y, W, PHOTO_H);
  ctx.clip();
  ctx.filter = "blur(45px) brightness(0.82)";
  drawCover(ctx, photo, -70, PHOTO_Y - 70, W + 140, PHOTO_H + 140);
  ctx.filter = "none";
  const fit = Math.min(W / photo.width, PHOTO_H / photo.height);
  const dw = Math.round(photo.width * fit);
  const dh = Math.round(photo.height * fit);
  ctx.drawImage(photo, Math.round((W - dw) / 2), PHOTO_Y + Math.round((PHOTO_H - dh) / 2), dw, dh);
  ctx.restore();
  ctx.save();
  ctx.beginPath();
  ctx.arc(84, 85, 46, 0, Math.PI * 2);
  ctx.clip();
  drawCover(ctx, avatar || photo, 38, 39, 92, 92);
  ctx.restore();
  let fontSize = 40;
  const maxNameW = opts.verified ? 545 : 595;
  ctx.textAlign = "left";
  ctx.textBaseline = "middle";
  while (fontSize > 20) {
    ctx.font = fontSize + "px InterSemiBold, InterMedium, sans-serif";
    if (ctx.measureText(opts.username).width <= maxNameW) break;
    fontSize -= 2;
  }
  ctx.font = fontSize + "px InterSemiBold, InterMedium, sans-serif";
  ctx.fillStyle = "#ffffff";
  ctx.fillText(opts.username, 168, 87);
  if (opts.verified) {
    const verify = await iconImage("verifyig");
    const nameW = ctx.measureText(opts.username).width;
    ctx.drawImage(verify, 168 + nameW + 12, 85 - 19, 38, 38);
  }
  const iconSize = 62;
  const centerY = BAR_Y + 80;
  const groups = [
    ["like", opts.like],
    ["comment", opts.comment],
    ["repost", opts.repost],
    ["share", null]
  ];
  ctx.font = "36px InterMedium, sans-serif";
  ctx.fillStyle = "#ffffff";
  let x = 36;
  for (const [name, count] of groups) {
    const icon = await iconImage(name);
    ctx.drawImage(icon, x, centerY - iconSize / 2, iconSize, iconSize);
    x += iconSize;
    if (count) {
      x += 14;
      ctx.fillText(count, x, centerY + 2);
      x += ctx.measureText(count).width;
    }
    x += 42;
  }
  const save = await iconImage("save");
  ctx.drawImage(save, W - 36 - iconSize, centerY - iconSize / 2, iconSize, iconSize);
  return canvas;
}

async function create(fields, files) {
  fields = fields || {};
  files = files || {};
  const username = String(fields.username == null ? "" : fields.username).trim().replace(/^@+/, "");
  if (!username) throw httpError(400, "Parameter username wajib diisi.");
  if (username.length > 30) throw httpError(400, "Parameter username maksimal 30 karakter.");
  if (/[\s\n\r]/.test(username)) throw httpError(400, "Username tidak boleh pakai spasi.");
  const counts = {};
  for (const [key, fallback] of [["like", "100"], ["comment", "31"], ["repost", "489"]]) {
    const value = String(fields[key] == null ? "" : fields[key]).trim() || fallback;
    if (value.length > 12) throw httpError(400, "Parameter " + key + " maksimal 12 karakter.");
    counts[key] = value;
  }
  const verifiedRaw = String(fields.verified == null ? "1" : fields.verified).trim().toLowerCase();
  if (!["1", "0", "true", "false", ""].includes(verifiedRaw)) throw httpError(400, "Parameter verified isi 1 atau 0.");
  const verified = verifiedRaw !== "0" && verifiedRaw !== "false";
  const photo = await loadPhoto(files.file, "Foto utama");
  if (!photo) throw httpError(400, "Foto utama wajib diupload. Pakai form-data field file.");
  const avatar = await loadPhoto(files.avatar, "Foto avatar");
  const opts = { username, verified, like: counts.like, comment: counts.comment, repost: counts.repost };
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
