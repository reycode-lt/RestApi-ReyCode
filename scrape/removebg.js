const fs = require("fs");
const path = require("path");
const crypto = require("crypto");
const config = require("../config");
const hd = require("./hd");

const RESULT_DIR = path.join(__dirname, "..", "results", "removebg");
const KEEP_MS = 24 * 60 * 60 * 1000;
const MAX_BYTES = 10 * 1024 * 1024;
const TIMEOUT_MS = 180 * 1000;
const MAX_QUEUE = 5;

let engine = null;
let queue = Promise.resolve();
let waiting = 0;

function httpError(statusCode, message) {
  const err = new Error(message);
  err.statusCode = statusCode;
  return err;
}

function loadEngine() {
  if (engine) return engine;
  try {
    engine = require("@imgly/background-removal-node");
  } catch (err) {
    const detail = String((err && err.message) || err).replace(/\/home\/container\//g, "").slice(0, 160);
    throw httpError(503, "Engine Remove BG lagi tidak tersedia: " + detail);
  }
  return engine;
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
  const file = path.join(RESULT_DIR, id + ".png");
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

async function processImage(buf, detected) {
  const { removeBackground } = loadEngine();
  const started = Date.now();
  const blob = await removeBackground(new Blob([buf], { type: detected.mime }), {
    output: { format: "image/png", type: "foreground" }
  });
  const out = Buffer.from(await blob.arrayBuffer());
  const outDetected = hd.detectImage(out);
  if (!out.length || !outDetected || outDetected.ext !== "png") {
    throw httpError(502, "Hasil Remove BG tidak terbaca, coba gambar lain.");
  }
  cleanupOld();
  const id = crypto.randomBytes(12).toString("hex");
  const outName = id + ".png";
  fs.mkdirSync(RESULT_DIR, { recursive: true });
  fs.writeFileSync(path.join(RESULT_DIR, outName), out);
  const image = config.baseUrl + "/tools/removebg/image/" + outName;
  return {
    image,
    result: image,
    downloadUrl: image,
    mime: "image/png",
    transparent: true,
    size: out.length,
    originalSize: buf.length,
    filename: "reycode-removebg.png",
    processingMs: Date.now() - started,
    expiresIn: "24 jam"
  };
}

async function remove(file) {
  const buf = file && file.data;
  if (!Buffer.isBuffer(buf) || !buf.length) throw httpError(400, "File gambar wajib diupload. Pakai form-data field file.");
  if (buf.length > MAX_BYTES) throw httpError(413, "Gambar maksimal 10 MB.");
  const detected = hd.detectImage(buf);
  if (!detected) throw httpError(400, "Format gambar harus JPG, PNG, atau WebP.");
  if (waiting >= MAX_QUEUE) throw httpError(429, "Antrian Remove BG lagi penuh, coba lagi sebentar lagi.");
  waiting += 1;
  const task = queue.then(() => processImage(buf, detected));
  queue = task.catch(() => {});
  try {
    return await Promise.race([
      task,
      new Promise((_, reject) => setTimeout(() => reject(httpError(504, "Proses Remove BG timeout, coba gambar yang lebih kecil.")), TIMEOUT_MS))
    ]);
  } catch (err) {
    if (err && err.statusCode) throw err;
    throw httpError(502, "Proses Remove BG gagal, coba gambar lain atau coba lagi sebentar lagi.");
  } finally {
    waiting -= 1;
  }
}

module.exports = { remove, outputFile, MAX_BYTES };
