/*
 * pixeltext — Renderer teks pixel mosaic LED glitch RGB
 * Creator: ReyCode
 * Install: npm install @napi-rs/canvas
 * Font Anton (google/fonts) auto-download saat pertama dipakai
 */
const { createCanvas, GlobalFonts } = require("@napi-rs/canvas");
const fs = require("fs");
const path = require("path");
const crypto = require("crypto");
const BASE_URL = "https://example.com";

const FONT_FAMILY = "AntonPixel";
const FONT_URL = "https://cdn.jsdelivr.net/gh/google/fonts@main/ofl/anton/Anton-Regular.ttf";
const FONT_PATH = path.join(__dirname, "fonts", "Anton-Regular.ttf");
const RESULT_DIR = path.join(__dirname, "results", "pixeltext");
const KEEP_MS = 24 * 60 * 60 * 1000;
const WIDTH = 1080;
const HEIGHT = 1350;
const SAFE_MARGIN = 30;
const TARGET_W = WIDTH - SAFE_MARGIN * 2;
const DEFAULT_LINES = ["SELAYAKNYA", "PEMUDA SAJA", "BERDUIT DAN", "BERSENANG SENANG"];
const GLITCH = [[0, 229, 255], [255, 0, 200], [255, 40, 40], [255, 220, 0], [40, 120, 255], [0, 255, 140], [255, 120, 0]];

async function ensureFont() {
  if (GlobalFonts.has(FONT_FAMILY)) return;
  if (!fs.existsSync(FONT_PATH)) {
    fs.mkdirSync(path.dirname(FONT_PATH), { recursive: true });
    const res = await fetch(FONT_URL);
    if (!res.ok) throw new Error("Gagal download font Anton: HTTP " + res.status);
    fs.writeFileSync(FONT_PATH, Buffer.from(await res.arrayBuffer()));
  }
  GlobalFonts.registerFromPath(FONT_PATH, FONT_FAMILY);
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

function parseLines(text) {
  const raw = String(text || "").trim();
  if (!raw) return DEFAULT_LINES.slice();
  const lines = raw.split(/\\n|\r?\n|\|/).map((s) => s.trim().toUpperCase()).filter(Boolean);
  if (!lines.length) return DEFAULT_LINES.slice();
  if (lines.length > 8 || (lines.length > 1 && lines.some((line) => line.length > 40)) || raw.length > 240) {
    const err = new Error("Parameter text maksimal 8 baris, 40 karakter per baris, 240 karakter total. Pisahkan baris pakai | atau enter.");
    err.statusCode = 400;
    throw err;
  }
  if (lines.length === 1) return wrapLine(lines[0]);
  return lines;
}

function wrapLine(line) {
  const words = line.split(/\s+/).filter(Boolean);
  if (words.length < 2 || line.length <= 9) return [line];
  const perLine = line.length <= 24 ? 9 : 12;
  const count = Math.min(8, words.length, Math.max(2, Math.ceil(line.length / perLine)));
  const target = Math.ceil(line.length / count);
  const wrapped = [];
  let current = "";
  for (let i = 0; i < words.length; i++) {
    const word = words[i];
    const next = current ? current + " " + word : word;
    const remainingWords = words.length - i - 1;
    const remainingLines = count - wrapped.length - 1;
    if (current && next.length > target && remainingWords >= remainingLines) {
      wrapped.push(current);
      current = word;
    } else {
      current = next;
    }
  }
  if (current) wrapped.push(current);
  return wrapped.length ? wrapped : [line];
}

function renderPixelText(lines) {
  const count = lines.length;
  const glyphHeights = [240, 210, 185, 122, 122, 122, 122, 122];
  const targetH = glyphHeights[Math.min(count, 8) - 1];
  const lineH = Math.round(targetH * 1.21);
  const totalH = lineH * count;
  const height = count <= 4 ? HEIGHT : totalH + 758;
  const mask = createCanvas(WIDTH, height);
  const mctx = mask.getContext("2d");
  mctx.fillStyle = "#000";
  mctx.fillRect(0, 0, WIDTH, height);
  const yStart = Math.floor((height - totalH) / 2);
  const fontSize = 260;
  for (let i = 0; i < count; i++) {
    const probe = createCanvas(Math.max(1200, lines[i].length * 180 + 80), 420);
    const pctx = probe.getContext("2d");
    pctx.font = fontSize + "px \"" + FONT_FAMILY + "\"";
    pctx.fillStyle = "#fff";
    pctx.textBaseline = "top";
    pctx.fillText(lines[i], 20, 20);
    const data = pctx.getImageData(0, 0, probe.width, probe.height).data;
    let minX = probe.width;
    let minY = probe.height;
    let maxX = -1;
    let maxY = -1;
    for (let y = 0; y < probe.height; y++) {
      for (let x = 0; x < probe.width; x++) {
        if (data[(y * probe.width + x) * 4 + 3] > 10) {
          if (x < minX) minX = x;
          if (x > maxX) maxX = x;
          if (y < minY) minY = y;
          if (y > maxY) maxY = y;
        }
      }
    }
    if (maxX < 0) continue;
    const boxW = maxX - minX + 1;
    const boxH = maxY - minY + 1;
    const drawW = TARGET_W;
    const drawH = targetH;
    const x = Math.floor((WIDTH - drawW) / 2);
    const y = yStart + i * lineH + Math.floor((lineH - drawH) / 2);
    mctx.drawImage(probe, minX, minY, boxW, boxH, x, y, drawW, drawH);
  }
  const cell = 7;
  const step = 8;
  const smallW = Math.floor(WIDTH / step);
  const smallH = Math.floor(height / step);
  const small = createCanvas(smallW, smallH);
  const sctx = small.getContext("2d");
  sctx.drawImage(mask, 0, 0, smallW, smallH);
  const sdata = sctx.getImageData(0, 0, smallW, smallH).data;
  const grid = new Uint8Array(smallW * smallH);
  for (let i = 0; i < smallW * smallH; i++) grid[i] = sdata[i * 4] > 64 ? 1 : 0;
  const out = createCanvas(WIDTH, height);
  const octx = out.getContext("2d");
  octx.fillStyle = "#000";
  octx.fillRect(0, 0, WIDTH, height);
  const rand = mulberry32(20270101);
  for (let gy = 0; gy < smallH; gy++) {
    for (let gx = 0; gx < smallW; gx++) {
      if (!grid[gy * smallW + gx]) continue;
      const edge = !(gx + 1 < smallW && grid[gy * smallW + gx + 1]) || !(gx > 0 && grid[gy * smallW + gx - 1]) || !(gy + 1 < smallH && grid[(gy + 1) * smallW + gx]) || !(gy > 0 && grid[(gy - 1) * smallW + gx]);
      if (edge && rand() < 0.36) {
        const c = GLITCH[Math.floor(rand() * GLITCH.length)];
        octx.fillStyle = "rgb(" + c[0] + "," + c[1] + "," + c[2] + ")";
      } else {
        const v = 232 + Math.floor(rand() * 24);
        octx.fillStyle = "rgb(" + v + "," + v + "," + v + ")";
      }
      octx.fillRect(gx * step, gy * step, cell, cell);
    }
  }
  return out;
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
  await ensureFont();
  const lines = parseLines(text);
  const canvas = renderPixelText(lines);
  const buffer = canvas.toBuffer("image/png");
  fs.mkdirSync(RESULT_DIR, { recursive: true });
  const id = crypto.randomBytes(12).toString("hex");
  await fs.promises.writeFile(path.join(RESULT_DIR, id + ".png"), buffer);
  cleanup();
  return {
    id,
    text: lines.join("\n"),
    lines,
    image: BASE_URL + "/canvas/pixeltext/image/" + id + ".png",
    width: canvas.width,
    height: canvas.height,
    size: buffer.length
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

module.exports = { create, outputFile, renderPixelText, parseLines, DEFAULT_LINES };

if (require.main === module) {
  create(process.argv.slice(2).join(" ") || "SELAYAKNYA|PEMUDA SAJA|BERDUIT DAN|BERSENANG SENANG").then(console.log).catch(console.error);
}
