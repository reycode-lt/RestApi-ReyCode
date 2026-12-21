const fs = require("fs");
const path = require("path");
const crypto = require("crypto");
const config = require("../config");
const hd = require("./hd");

const API = "https://api.longhair.ai";
const RESULT_DIR = path.join(__dirname, "..", "results", "imgtoimg");
const KEEP_MS = 24 * 60 * 60 * 1000;
const MAX_BYTES = 10 * 1024 * 1024;
const POLL_MS = 5000;
const TIMEOUT_MS = 180 * 1000;
const MAX_RUNNING = 2;
const MAX_WAITING = 5;

let running = 0;
const waiters = [];

function httpError(statusCode, message) {
  const err = new Error(message);
  err.statusCode = statusCode;
  return err;
}

function headers() {
  return {
    accept: "application/json",
    origin: "https://buzz-cut.ai",
    referer: "https://buzz-cut.ai/",
    "x-product-id": "3",
    "user-agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36"
  };
}

async function fetchJson(url, options, timeoutMs) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs || 30000);
  let res;
  try {
    res = await fetch(url, { ...options, signal: controller.signal });
  } catch (err) {
    if (err && err.name === "AbortError") throw httpError(504, "Proses Img to Img timeout, coba lagi sebentar lagi.");
    throw httpError(502, "Gagal menghubungi layanan AI Image, coba lagi sebentar lagi.");
  } finally {
    clearTimeout(timer);
  }
  const text = await res.text().catch(() => "");
  let body = null;
  try {
    body = JSON.parse(text);
  } catch {}
  return { status: res.status, ok: res.ok, body };
}

function upstreamError(result, fallback) {
  const raw = String((result.body && (result.body.message || result.body.msg)) || "").toLowerCase();
  if (result.status === 429 || /quota|limit|credit|insufficient|exhaust/.test(raw)) {
    return httpError(503, "Kuota layanan AI Image lagi habis, coba lagi nanti.");
  }
  return httpError(502, fallback);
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

function outputFile(id, ext) {
  const file = path.join(RESULT_DIR, id + "." + ext);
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

async function acquire() {
  if (running < MAX_RUNNING) {
    running += 1;
    return;
  }
  if (waiters.length >= MAX_WAITING) throw httpError(429, "Antrian Img to Img lagi penuh, coba lagi sebentar lagi.");
  await new Promise((resolve) => waiters.push(resolve));
  running += 1;
}

function release() {
  running -= 1;
  const next = waiters.shift();
  if (next) next();
}

async function processImage(buf, detected, prompt) {
  const started = Date.now();
  const form = new FormData();
  form.append("image", new Blob([buf], { type: detected.mime }), "gambar." + detected.ext);
  const uploaded = await fetchJson(API + "/api/v2/image/upload", { method: "POST", headers: headers(), body: form });
  const imgUrl = uploaded.body && uploaded.body.data && uploaded.body.data.img_url;
  if (!uploaded.ok || !uploaded.body || uploaded.body.code !== 200 || !imgUrl) {
    throw upstreamError(uploaded, "Upload gambar ke layanan AI Image gagal, coba gambar lain.");
  }
  const created = await fetchJson(API + "/api/v2/img-generate/create", {
    method: "POST",
    headers: { ...headers(), "content-type": "application/json" },
    body: JSON.stringify({ img_url: imgUrl, prompt, aspect_ratio: "default" })
  });
  const jobId = created.body && created.body.data && created.body.data.job_id;
  if (!created.ok || !created.body || created.body.code !== 200 || !jobId) {
    throw upstreamError(created, "Gagal membuat job Img to Img, coba lagi sebentar lagi.");
  }
  const deadline = Date.now() + TIMEOUT_MS;
  let resultUrl = null;
  for (;;) {
    await new Promise((resolve) => setTimeout(resolve, POLL_MS));
    const polled = await fetchJson(API + "/api/v2/task/result?job_id=" + encodeURIComponent(jobId), { method: "GET", headers: headers() });
    if (!polled.ok || !polled.body || polled.body.code !== 200) {
      throw upstreamError(polled, "Gagal mengecek hasil Img to Img, coba lagi sebentar lagi.");
    }
    const data = polled.body.data || {};
    if (data.status === "success") {
      const raw = data.task_result;
      resultUrl = typeof raw === "string" ? raw : raw && (raw.url || raw.image_url || raw.img_url);
      break;
    }
    if (data.status !== "running" && data.status !== "pending" && data.status !== "processing") {
      throw httpError(502, "Proses Img to Img gagal di layanan AI, coba prompt atau gambar lain.");
    }
    if (Date.now() > deadline) throw httpError(504, "Proses Img to Img timeout 180 detik, coba lagi sebentar lagi.");
  }
  if (!resultUrl || !/^https?:\/\//i.test(resultUrl)) {
    throw httpError(502, "Hasil Img to Img tidak terbaca, coba lagi sebentar lagi.");
  }
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 60000);
  let out;
  try {
    const res = await fetch(resultUrl, { signal: controller.signal });
    if (!res.ok) throw httpError(502, "Gagal mengambil hasil Img to Img, coba lagi sebentar lagi.");
    out = Buffer.from(await res.arrayBuffer());
  } catch (err) {
    if (err && err.statusCode) throw err;
    throw httpError(502, "Gagal mengambil hasil Img to Img, coba lagi sebentar lagi.");
  } finally {
    clearTimeout(timer);
  }
  const outDetected = hd.detectImage(out);
  if (!out.length || !outDetected) throw httpError(502, "Hasil Img to Img bukan gambar, coba lagi sebentar lagi.");
  cleanupOld();
  const id = crypto.randomBytes(12).toString("hex");
  const outName = id + "." + outDetected.ext;
  fs.mkdirSync(RESULT_DIR, { recursive: true });
  fs.writeFileSync(path.join(RESULT_DIR, outName), out);
  const image = config.baseUrl + "/ai/imgtoimg/image/" + outName;
  return {
    image,
    result: image,
    downloadUrl: image,
    prompt,
    mime: outDetected.mime,
    size: out.length,
    originalSize: buf.length,
    filename: "reycode-imgtoimg." + outDetected.ext,
    processingMs: Date.now() - started,
    expiresIn: "24 jam"
  };
}

async function create(fields, file) {
  const prompt = String((fields && fields.prompt) || "").trim();
  if (!prompt) throw httpError(400, "Parameter prompt wajib diisi.");
  if (prompt.length > 1000) throw httpError(400, "Prompt maksimal 1000 karakter.");
  const buf = file && file.data;
  if (!Buffer.isBuffer(buf) || !buf.length) throw httpError(400, "File gambar wajib diupload. Pakai form-data field file.");
  if (buf.length > MAX_BYTES) throw httpError(413, "Gambar maksimal 10 MB.");
  const detected = hd.detectImage(buf);
  if (!detected) throw httpError(400, "Format gambar harus JPG, PNG, atau WebP.");
  await acquire();
  try {
    return await processImage(buf, detected, prompt);
  } finally {
    release();
  }
}

module.exports = { create, outputFile, MAX_BYTES };
