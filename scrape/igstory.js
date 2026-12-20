/**
 ❉ Name     : IG Story
 ❉ Category : Canvas
 ❉ Deskripsi: Canvas story Instagram, nama + username + foto upload.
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
const RESULT_DIR = path.join(__dirname, "..", "results", "igstory");
const KEEP_MS = 24 * 60 * 60 * 1000;
const W = 898;
const H = 1600;
let templateCache = null;

for (const [file, family] of [["Inter-SemiBold.ttf", "InterSemiBold"], ["Inter-Regular.ttf", "InterRegular"]]) {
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
    templateCache = loadImage(path.join(ASSET_DIR, "igstory.png")).catch((err) => {
      templateCache = null;
      throw err;
    });
  }
  return templateCache;
}

function roundedBottomPath(ctx, x, y, w, h, r) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.lineTo(x + w, y);
  ctx.lineTo(x + w, y + h - radius);
  ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h);
  ctx.lineTo(x + radius, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - radius);
  ctx.lineTo(x, y);
  ctx.closePath();
}

function roundedBottomOuterPath(ctx, x, y, w, h, r, bw) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.rect(x - bw, y, bw, h - radius);
  ctx.rect(x + w, y, bw, h - radius);
  ctx.moveTo(x - bw, y + h - radius);
  ctx.lineTo(x, y + h - radius);
  ctx.quadraticCurveTo(x, y + h, x + radius, y + h);
  ctx.lineTo(x + radius, y + h + bw);
  ctx.quadraticCurveTo(x - bw, y + h + bw, x - bw, y + h - radius);
  ctx.closePath();
  ctx.moveTo(x + w + bw, y + h - radius);
  ctx.lineTo(x + w, y + h - radius);
  ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h);
  ctx.lineTo(x + w - radius, y + h + bw);
  ctx.quadraticCurveTo(x + w + bw, y + h + bw, x + w + bw, y + h - radius);
  ctx.closePath();
  ctx.rect(x + radius, y + h, w - radius * 2, bw);
}

function containSize(img, w, h) {
  const ratio = img.width / img.height;
  const boxRatio = w / h;
  if (ratio > boxRatio) return { fw: w, fh: w / ratio };
  return { fw: h * ratio, fh: h };
}

function coverSize(img, w, h) {
  const ratio = img.width / img.height;
  const boxRatio = w / h;
  if (ratio > boxRatio) return { fw: h * ratio, fh: h };
  return { fw: w, fh: w / ratio };
}

function drawFoto(ctx, img) {
  const x = 38;
  const y = 136;
  const w = 860 - 38;
  const h = 912 - 136;
  ctx.save();
  roundedBottomPath(ctx, x, y, w, h, 20);
  ctx.clip();
  const cover = coverSize(img, w + 80, h + 80);
  ctx.filter = "blur(28px)";
  ctx.drawImage(img, x + (w - cover.fw) / 2, y + (h - cover.fh) / 2, cover.fw, cover.fh);
  ctx.filter = "none";
  const fit = containSize(img, w, h);
  ctx.drawImage(img, x + (w - fit.fw) / 2, y + (h - fit.fh) / 2, fit.fw, fit.fh);
  ctx.restore();
  const edge = coverSize(img, w, h);
  ctx.save();
  roundedBottomOuterPath(ctx, x, y, w, h, 20, 3);
  ctx.clip();
  ctx.filter = "blur(10px)";
  ctx.drawImage(img, x + (w - edge.fw) / 2, y + (h - edge.fh) / 2, edge.fw, edge.fh);
  ctx.filter = "none";
  ctx.restore();
}

function drawPP(ctx, img) {
  const x = 110;
  const y = 82;
  const size = 80;
  const r = size / 2;
  const dim = Math.min(img.width, img.height);
  const sx = (img.width - dim) / 2;
  const sy = (img.height - dim) / 2;
  ctx.save();
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.closePath();
  ctx.clip();
  ctx.drawImage(img, sx, sy, dim, dim, x - r, y - r, size, size);
  ctx.restore();
}

async function render(name, username, photoImage, avatarImage) {
  const bg = await templateImage();
  const canvas = createCanvas(W, H);
  const ctx = canvas.getContext("2d");
  ctx.drawImage(bg, 0, 0, W, H);
  drawFoto(ctx, photoImage);
  drawPP(ctx, avatarImage);
  let nameSize = 25;
  ctx.textAlign = "left";
  ctx.textBaseline = "top";
  while (nameSize > 16) {
    ctx.font = nameSize + "px InterSemiBold, sans-serif";
    if (ctx.measureText(name).width <= 500) break;
    nameSize -= 1;
  }
  ctx.font = nameSize + "px InterSemiBold, sans-serif";
  ctx.fillStyle = "#feffff";
  ctx.fillText(name, 170, 58);
  let userSize = 17;
  while (userSize > 12) {
    ctx.font = userSize + "px InterRegular, sans-serif";
    if (ctx.measureText(username).width <= 500) break;
    userSize -= 1;
  }
  ctx.font = userSize + "px InterRegular, sans-serif";
  ctx.fillStyle = "#8c8d91";
  ctx.fillText(username, 170, 90);
  return canvas;
}

async function loadUpload(file, label) {
  if (file.data.length > hd.MAX_BYTES) throw httpError(413, label + " maksimal 10 MB.");
  if (!hd.detectImage(file.data)) throw httpError(400, "Format " + label.toLowerCase() + " harus JPG, PNG, atau WebP.");
  let img;
  try {
    img = await loadImage(file.data);
  } catch {
    throw httpError(400, label + " tidak terbaca, coba gambar lain yaa.");
  }
  if (!img.width || !img.height) throw httpError(400, label + " tidak terbaca, coba gambar lain yaa.");
  return img;
}

async function create(fields, files) {
  fields = fields || {};
  files = files || {};
  const name = String(fields.name == null ? "" : fields.name).trim();
  let username = String(fields.username == null ? "" : fields.username).trim();
  if (!name) throw httpError(400, "Parameter name wajib diisi.");
  if (name.length > 40) throw httpError(400, "Parameter name maksimal 40 karakter.");
  if (!username) throw httpError(400, "Parameter username wajib diisi.");
  if (username.length > 30) throw httpError(400, "Parameter username maksimal 30 karakter.");
  if (/\s/.test(username)) throw httpError(400, "Parameter username tidak boleh pakai spasi.");
  if (!username.startsWith("@")) username = "@" + username;
  const file = files.file;
  if (!file || !Buffer.isBuffer(file.data) || !file.data.length) throw httpError(400, "Foto utama wajib diupload.");
  const photoImage = await loadUpload(file, "Foto utama");
  let avatarImage = photoImage;
  if (files.avatar && Buffer.isBuffer(files.avatar.data) && files.avatar.data.length) {
    avatarImage = await loadUpload(files.avatar, "Foto avatar");
  }
  const canvas = await render(name, username, photoImage, avatarImage);
  const png = canvas.toBuffer("image/png");
  cleanupOld();
  const id = crypto.randomBytes(12).toString("hex");
  fs.mkdirSync(RESULT_DIR, { recursive: true });
  fs.writeFileSync(path.join(RESULT_DIR, id + ".png"), png);
  const image = config.baseUrl + "/canvas/igstory/image/" + id + ".png";
  return {
    id,
    name,
    username,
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
