// Renderer "Retro Canon Digicam LCD Quote" — standalone (736x927)
// Font & mentahan via jsDelivr CDN (auto-cache lokal)
// Credit: Napoleon-Fibonacci (font consola), Ditzzx-vibecoder (template mentahan.png)
const { createCanvas, loadImage, GlobalFonts } = require("@napi-rs/canvas");
const fs = require("fs");
const path = require("path");
const crypto = require("crypto");
const BASE_URL = "https://example.com";

const FONT_URL = "https://cdn.jsdelivr.net/gh/Napoleon-Fibonacci/my-assets@main/font/consola.ttf";
const TEMPLATE_URL = "https://cdn.jsdelivr.net/gh/Ditzzx-vibecoder/Assets@main/Image/mentahan.png";
const FONT_FAMILY = "CamConsolas";
const FONT_CACHE_PATH = path.join(__dirname, "assets", "consola.ttf");
const TEMPLATE_CACHE_PATH = path.join(__dirname, "assets", "cam-mentahan.png");
const RESULT_DIR = path.join(__dirname, "results", "camqc");
const KEEP_MS = 24 * 60 * 60 * 1000;
const CREDIT = "Napoleon-Fibonacci (font consola) + Ditzzx-vibecoder (template mentahan.png)";
const DEFAULT_LINES = [
  "DON'T DOWNGRADE",
  "YOUR DREAMS",
  "TO MATCH YOUR",
  "REALITY.",
  "UPGRADE YOUR",
  "FAITH TO MATCH",
  "YOUR VISION."
];
const LCD_TEXT_BOX = {
  centerX: 358,
  centerY: 585,
  maxWidth: 575,
  maxHeight: 470,
  lineHeightRatio: 1.18,
  maxFontSize: 128,
  minFontSize: 28
};

async function ensureAsset(url, destPath, label) {
  if (fs.existsSync(destPath) && fs.statSync(destPath).size > 0) return destPath;
  const res = await fetch(url, { headers: { "User-Agent": "Mozilla/5.0" } });
  if (!res.ok) throw new Error("Gagal download asset camqc " + label + ": HTTP " + res.status);
  const buf = Buffer.from(await res.arrayBuffer());
  if (!buf.length) throw new Error("Asset " + label + " kosong dari " + url);
  fs.mkdirSync(path.dirname(destPath), { recursive: true });
  fs.writeFileSync(destPath, buf);
  return destPath;
}

let assetsPromise = null;
function ensureAssets() {
  if (!assetsPromise) {
    assetsPromise = (async () => {
      const [fontPath, templatePath] = await Promise.all([
        ensureAsset(FONT_URL, FONT_CACHE_PATH, "font"),
        ensureAsset(TEMPLATE_URL, TEMPLATE_CACHE_PATH, "template")
      ]);
      if (!GlobalFonts.has(FONT_FAMILY)) GlobalFonts.registerFromPath(fontPath, FONT_FAMILY);
      return templatePath;
    })().catch((err) => {
      assetsPromise = null;
      throw err;
    });
  }
  return assetsPromise;
}

function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

async function renderCam(lines, templatePath) {
  const baseImg = await loadImage(templatePath);
  const W = baseImg.width;
  const H = baseImg.height;
  const canvas = createCanvas(W, H);
  const ctx = canvas.getContext("2d");
  ctx.drawImage(baseImg, 0, 0);
  const upperLines = lines.map((l) => l.toUpperCase());
  const count = upperLines.length;
  const { maxWidth, maxHeight, lineHeightRatio, maxFontSize, minFontSize, centerX, centerY } = LCD_TEXT_BOX;
  let fontSize = Math.min(maxFontSize, Math.floor(maxHeight / Math.max(count * lineHeightRatio, 1)));
  ctx.save();
  ctx.font = fontSize + "px \"" + FONT_FAMILY + "\"";
  let widest = 0;
  for (const line of upperLines) {
    const w = ctx.measureText(line).width;
    if (w > widest) widest = w;
  }
  if (widest > 0) {
    const fitByWidth = Math.floor(fontSize * (maxWidth / widest));
    fontSize = clamp(Math.min(fontSize, fitByWidth), minFontSize, maxFontSize);
  }
  ctx.font = fontSize + "px \"" + FONT_FAMILY + "\"";
  let finalWidest = 0;
  for (const line of upperLines) {
    const w = ctx.measureText(line).width;
    if (w > finalWidest) finalWidest = w;
  }
  ctx.restore();
  const lineStep = fontSize * lineHeightRatio;
  const blockH = (count - 1) * lineStep + fontSize * 0.72;
  const startX = Math.round(centerX - finalWidest / 2);
  const startY = Math.round(centerY - blockH / 2 + fontSize * 0.72);
  const txtCanvas = createCanvas(W, H);
  const tctx = txtCanvas.getContext("2d");
  tctx.font = fontSize + "px \"" + FONT_FAMILY + "\"";
  tctx.textAlign = "left";
  tctx.textBaseline = "alphabetic";
  tctx.save();
  tctx.fillStyle = "rgb(168, 52, 36)";
  tctx.shadowColor = "rgba(205, 58, 34, 0.58)";
  tctx.shadowBlur = Math.max(3, fontSize * 0.085);
  for (let i = 0; i < count; i++) tctx.fillText(upperLines[i], startX, startY + i * lineStep);
  tctx.restore();
  tctx.save();
  tctx.globalAlpha = 0.28;
  tctx.fillStyle = "#e07a60";
  for (let i = 0; i < count; i++) tctx.fillText(upperLines[i], startX, startY + i * lineStep);
  tctx.restore();
  const imgData = tctx.getImageData(0, 0, W, H);
  const d = imgData.data;
  const rand = mulberry32(20261231);
  for (let y = 290; y < 880 && y < H; y++) {
    const scanMul = y % 2 === 0 ? 0.94 : 1.03;
    for (let x = 32; x < 685 && x < W; x++) {
      const i = (y * W + x) * 4;
      if (d[i + 3] === 0) continue;
      const n = (rand() - 0.5) * 10;
      d[i] = clamp(d[i] * scanMul + n, 0, 255);
      d[i + 1] = clamp(d[i + 1] * scanMul + n * 0.6, 0, 255);
      d[i + 2] = clamp(d[i + 2] * scanMul + n * 0.5, 0, 255);
    }
  }
  tctx.putImageData(imgData, 0, 0);
  ctx.drawImage(txtCanvas, 0, 0);
  return canvas;
}

function parseLines(text) {
  const raw = String(text || "").trim();
  if (!raw) return DEFAULT_LINES.slice();
  const lines = raw.split(/\\n|\r?\n|\|/).map((s) => s.trim()).filter(Boolean);
  if (!lines.length) return DEFAULT_LINES.slice();
  if (lines.length > 12 || lines.some((line) => line.length > 80) || raw.length > 400) {
    const err = new Error("Parameter text maksimal 12 baris, 80 karakter per baris, 400 karakter total. Pisahkan baris pakai | atau enter.");
    err.statusCode = 400;
    throw err;
  }
  return lines;
}

function cleanup() {
  if (!fs.existsSync(RESULT_DIR)) return;
  const now = Date.now();
  fs.readdir(RESULT_DIR, (err, files) => {
    if (err) return;
    for (const name of files) {
      if (!name.endsWith(".png")) continue;
      const file = path.join(RESULT_DIR, name);
      fs.stat(file, (statErr, stat) => {
        if (!statErr && now - stat.mtimeMs > KEEP_MS) fs.promises.unlink(file).catch(() => {});
      });
    }
  });
}

async function create(text) {
  const lines = parseLines(text);
  const templatePath = await ensureAssets();
  const canvas = await renderCam(lines, templatePath);
  const buffer = canvas.toBuffer("image/png");
  fs.mkdirSync(RESULT_DIR, { recursive: true });
  const id = crypto.randomBytes(12).toString("hex");
  await fs.promises.writeFile(path.join(RESULT_DIR, id + ".png"), buffer);
  cleanup();
  return {
    id,
    text: lines.join("\n"),
    lines,
    image: BASE_URL + "/canvas/camqc/image/" + id + ".png",
    width: canvas.width,
    height: canvas.height,
    size: buffer.length,
    credit: CREDIT
  };
}

function outputFile(id) {
  const safe = String(id || "");
  if (!/^[a-f0-9]+$/.test(safe)) return null;
  const file = path.join(RESULT_DIR, safe + ".png");
  return fs.existsSync(file) ? file : null;
}

cleanup();
setInterval(cleanup, 60 * 60 * 1000).unref();

if (require.main === module) {
  create(process.argv.slice(2).join(" ") || "halo dunia|dari ReyCode").then(console.log).catch(console.error);
}

module.exports = { create, outputFile, renderCam, parseLines, DEFAULT_LINES, CREDIT };
