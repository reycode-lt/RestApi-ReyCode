const fs = require("fs");
const path = require("path");
const crypto = require("crypto");
const config = require("../config");
const hd = require("./hd");
const { fetchProxyList, orderedProxies, probeProxies, proxiedRequest, markProxyBad, clearProxyBad, proxyHostKey } = require("./proxy");

const API = "https://api.longhair.ai";
const RESULT_DIR = path.join(__dirname, "..", "results", "imgtoimg");
const KEEP_MS = 24 * 60 * 60 * 1000;
const MAX_BYTES = 10 * 1024 * 1024;
const POLL_MS = 5000;
const TIMEOUT_MS = 180 * 1000;
const MAX_RUNNING = 2;
const MAX_WAITING = 5;
const MAX_PROXY_TRIES = 15;
const PROXY_PHASE_BUDGET_MS = 150 * 1000;
const UPSTREAM_HOST = "api.longhair.ai";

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

async function fetchJson(proxy, url, options, timeoutMs) {
  let res;
  try {
    res = await proxiedRequest(url, { ...options, proxy, timeoutMs: timeoutMs || 30000 });
  } catch (err) {
    if (err && err.statusCode) throw err;
    throw httpError(502, "Proxy gagal tersambung, lagi ganti proxy lain.");
  }
  const text = await res.text().catch(() => "");
  let body = null;
  try {
    body = JSON.parse(text);
  } catch {}
  return { status: res.status, ok: res.ok, body };
}

function multipartBody(buf, detected) {
  const boundary = "----ReyCodeBoundary" + crypto.randomBytes(12).toString("hex");
  const head = Buffer.from("--" + boundary + "\r\nContent-Disposition: form-data; name=\"image\"; filename=\"gambar." + detected.ext + "\"\r\nContent-Type: " + detected.mime + "\r\n\r\n");
  const tail = Buffer.from("\r\n--" + boundary + "--\r\n");
  return { body: Buffer.concat([head, buf, tail]), contentType: "multipart/form-data; boundary=" + boundary };
}

function isLimitResult(result) {
  const raw = String((result.body && (result.body.message || result.body.msg)) || "").toLowerCase();
  return result.status === 429 || /quota|limit|credit|insufficient|exhaust|too many/.test(raw);
}

function isRetryableResult(result) {
  return isLimitResult(result) || result.status >= 500;
}

async function proxyCandidates() {
  try {
    const fetched = orderedProxies(await fetchProxyList(false), "imgtoimg");
    const probed = await probeProxies(fetched, UPSTREAM_HOST, "IMGTOIMG");
    const rest = fetched.filter((proxy) => !probed.some((alive) => proxyHostKey(alive) === proxyHostKey(proxy)));
    return probed.concat(rest);
  } catch (err) {
    console.error("[IMGTOIMG PROXY] daftar proxy gagal: " + String((err && err.message) || err).slice(0, 140));
    return [null];
  }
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

async function startJob(proxy, buf, detected, prompt) {
  const multi = multipartBody(buf, detected);
  const uploaded = await fetchJson(proxy, API + "/api/v2/image/upload", {
    method: "POST",
    headers: { ...headers(), "content-type": multi.contentType },
    body: multi.body
  }, 60000);
  const imgUrl = uploaded.body && uploaded.body.data && uploaded.body.data.img_url;
  if (!uploaded.ok || !uploaded.body || uploaded.body.code !== 200 || !imgUrl) {
    const err = upstreamError(uploaded, "Upload gambar ke layanan AI Image gagal, coba gambar lain.");
    err.retryable = isRetryableResult(uploaded);
    throw err;
  }
  const created = await fetchJson(proxy, API + "/api/v2/img-generate/create", {
    method: "POST",
    headers: { ...headers(), "content-type": "application/json" },
    body: JSON.stringify({ img_url: imgUrl, prompt, aspect_ratio: "default" })
  }, 30000);
  const jobId = created.body && created.body.data && created.body.data.job_id;
  if (!created.ok || !created.body || created.body.code !== 200 || !jobId) {
    const err = upstreamError(created, "Gagal membuat job Img to Img, coba lagi sebentar lagi.");
    err.retryable = isRetryableResult(created);
    throw err;
  }
  return jobId;
}

async function pollJob(candidates, startIndex, jobId) {
  const deadline = Date.now() + TIMEOUT_MS;
  let index = startIndex;
  let switches = 0;
  for (;;) {
    await new Promise((resolve) => setTimeout(resolve, POLL_MS));
    const proxy = candidates[index % candidates.length];
    let polled;
    try {
      polled = await fetchJson(proxy, API + "/api/v2/task/result?job_id=" + encodeURIComponent(jobId), { method: "GET", headers: headers() }, 20000);
    } catch (err) {
      if (proxy) markProxyBad(proxy, "imgtoimg");
      if (switches < 10 && Date.now() < deadline) {
        switches += 1;
        index += 1;
        console.error("[IMGTOIMG PROXY ROTATE] poll ganti proxy: " + String((err && err.message) || err).slice(0, 140));
        continue;
      }
      throw err;
    }
    if (!polled.ok || !polled.body || polled.body.code !== 200) {
      if (isRetryableResult(polled) && switches < 10 && Date.now() < deadline) {
        if (proxy) markProxyBad(proxy, "imgtoimg");
        switches += 1;
        index += 1;
        console.error("[IMGTOIMG PROXY ROTATE] poll kena limit/error, ganti proxy");
        continue;
      }
      throw upstreamError(polled, "Gagal mengecek hasil Img to Img, coba lagi sebentar lagi.");
    }
    const data = polled.body.data || {};
    if (data.status === "success") {
      const raw = data.task_result;
      const resultUrl = typeof raw === "string" ? raw : raw && (raw.url || raw.image_url || raw.img_url);
      if (!resultUrl || !/^https?:\/\//i.test(resultUrl)) {
        throw httpError(502, "Hasil Img to Img tidak terbaca, coba lagi sebentar lagi.");
      }
      if (proxy) clearProxyBad(proxy, "imgtoimg");
      return { resultUrl, proxy };
    }
    if (data.status !== "running" && data.status !== "pending" && data.status !== "processing") {
      throw httpError(502, "Proses Img to Img gagal di layanan AI, coba prompt atau gambar lain.");
    }
    if (Date.now() > deadline) throw httpError(504, "Proses Img to Img timeout 180 detik, coba lagi sebentar lagi.");
  }
}

async function downloadResult(resultUrl, proxy) {
  const attempts = [null];
  if (proxy) attempts.push(proxy);
  for (const attemptProxy of attempts) {
    try {
      const res = await proxiedRequest(resultUrl, { method: "GET", headers: { "user-agent": headers()["user-agent"] }, proxy: attemptProxy, timeoutMs: 60000 });
      if (!res.ok) continue;
      const out = Buffer.from(await res.arrayBuffer());
      if (out.length) return out;
    } catch {}
  }
  throw httpError(502, "Gagal mengambil hasil Img to Img, coba lagi sebentar lagi.");
}

async function processImage(buf, detected, prompt) {
  const started = Date.now();
  const candidates = await proxyCandidates();
  const phaseDeadline = Date.now() + PROXY_PHASE_BUDGET_MS;
  let jobId = null;
  let jobIndex = 0;
  let lastError = null;
  const tries = Math.min(MAX_PROXY_TRIES, candidates.length);
  for (let attempt = 0; attempt < tries && Date.now() < phaseDeadline; attempt++) {
    const proxy = candidates[attempt];
    try {
      jobId = await startJob(proxy, buf, detected, prompt);
      jobIndex = attempt;
      console.error("[IMGTOIMG PROXY OK] job dibuat lewat proxy sumber " + ((proxy && proxy.source) || "langsung"));
      break;
    } catch (err) {
      lastError = err;
      const retryable = err.retryable || err.statusCode === 502 || err.statusCode === 503 || err.statusCode === 504;
      if (!retryable) throw err;
      if (proxy) markProxyBad(proxy, "imgtoimg");
      console.error("[IMGTOIMG PROXY ROTATE] attempt " + (attempt + 1) + "/" + tries + " gagal: " + String((err && err.message) || err).slice(0, 160));
    }
  }
  if (!jobId) {
    if (lastError && lastError.statusCode === 503) {
      throw httpError(503, "Kuota layanan AI Image lagi habis di proxy yang dicoba, coba lagi nanti.");
    }
    throw lastError || httpError(502, "Img to Img gagal, coba lagi sebentar lagi.");
  }
  const { resultUrl, proxy } = await pollJob(candidates, jobIndex, jobId);
  const out = await downloadResult(resultUrl, proxy);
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
