const fs = require("fs");
const path = require("path");
const crypto = require("crypto");
const config = require("../config");

const PAGE_URL = "https://www.iloveimg.com/id/tingkatkan-gambar";
const UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36";
const RESULT_DIR = path.join(__dirname, "..", "results", "hd");
const KEEP_MS = 24 * 60 * 60 * 1000;
const MAX_BYTES = 10 * 1024 * 1024;

function httpError(statusCode, message) {
  const err = new Error(message);
  err.statusCode = statusCode;
  return err;
}

function detectImage(buf) {
  if (!Buffer.isBuffer(buf) || buf.length < 12) return null;
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return { ext: "jpg", mime: "image/jpeg" };
  if (buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47) return { ext: "png", mime: "image/png" };
  if (buf.toString("ascii", 0, 4) === "RIFF" && buf.toString("ascii", 8, 12) === "WEBP") return { ext: "webp", mime: "image/webp" };
  return null;
}

async function fetchWithTimeout(url, options, timeoutMs) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs || 30000);
  try {
    return await fetch(url, { ...options, signal: controller.signal });
  } catch (err) {
    if (err && err.name === "AbortError") throw httpError(504, "Proses HD timeout, coba lagi sebentar lagi.");
    throw httpError(502, "Gagal menghubungi layanan HD, coba lagi sebentar lagi.");
  } finally {
    clearTimeout(timer);
  }
}

async function loadPageConfig() {
  const res = await fetchWithTimeout(PAGE_URL, {
    headers: { "User-Agent": UA, "Accept-Language": "id-ID,id;q=0.9,en;q=0.8" }
  }, 25000);
  if (!res.ok) throw httpError(502, "Gagal memuat layanan HD: HTTP " + res.status);
  const html = await res.text();
  const cfgMatch = html.match(/var\s+ilovepdfConfig\s*=\s*(\{[\s\S]*?\});/);
  let cfg = {};
  if (cfgMatch) {
    try { cfg = JSON.parse(cfgMatch[1]); } catch {}
  }
  const token = cfg.token || (html.match(/"token"\s*:\s*"([^"]+)"/) || [])[1];
  const taskMatch = html.match(/ilovepdfConfig\.taskId\s*=\s*'([^']+)'/) || html.match(/"taskId"\s*:\s*"([^"]+)"/);
  const taskId = (taskMatch && taskMatch[1]) || cfg.taskId;
  let servers = ["api1g", "api2g", "api3g", "api11g"];
  const serversMatch = html.match(/"servers"\s*:\s*\[([^\]]+)\]/);
  if (serversMatch) {
    try {
      const parsed = JSON.parse("[" + serversMatch[1] + "]").filter((item) => /^[a-z0-9]+$/i.test(String(item)));
      if (parsed.length) servers = [...new Set(parsed)];
    } catch {}
  }
  if (!token || !taskId) throw httpError(502, "Layanan HD lagi tidak tersedia, coba lagi sebentar lagi.");
  const setCookies = typeof res.headers.getSetCookie === "function" ? res.headers.getSetCookie() : [];
  const cookies = setCookies.map((item) => String(item).split(";")[0]).join("; ");
  return { token, taskId, servers, cookies };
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

async function upscale(file, multiplier) {
  const buf = file && file.data;
  if (!Buffer.isBuffer(buf) || !buf.length) throw httpError(400, "File gambar wajib diupload. Pakai form-data field file.");
  if (buf.length > MAX_BYTES) throw httpError(413, "Gambar maksimal 10 MB.");
  const detected = detectImage(buf);
  if (!detected) throw httpError(400, "Format gambar harus JPG, PNG, atau WebP.");
  const scale = Number(multiplier || 2);
  if (![2, 4].includes(scale)) throw httpError(400, "Parameter multiplier cuma boleh 2 atau 4.");
  const rawName = String(file.filename || "gambar." + detected.ext).replace(/[^\w.\- ]+/g, "_").slice(0, 80);
  const filename = /\.(jpe?g|png|webp)$/i.test(rawName) ? rawName : rawName + "." + detected.ext;
  const { token, taskId, servers, cookies } = await loadPageConfig();
  const baseApi = "https://" + servers[0] + ".iloveimg.com/v1";
  const authHeaders = {
    Authorization: "Bearer " + token,
    "User-Agent": UA,
    Referer: "https://www.iloveimg.com/",
    Origin: "https://www.iloveimg.com",
    ...(cookies ? { Cookie: cookies } : {})
  };
  const form = new FormData();
  form.append("task", taskId);
  form.append("file", new Blob([buf], { type: detected.mime }), filename);
  const uploadRes = await fetchWithTimeout(baseApi + "/upload", { method: "POST", headers: authHeaders, body: form }, 60000);
  const uploadData = await uploadRes.json().catch(() => null);
  if (!uploadRes.ok || !uploadData || !uploadData.server_filename) {
    throw httpError(502, "Upload gambar ke layanan HD gagal, coba lagi sebentar lagi.");
  }
  const processRes = await fetchWithTimeout(baseApi + "/process", {
    method: "POST",
    headers: { ...authHeaders, "Content-Type": "application/json" },
    body: JSON.stringify({
      task: taskId,
      tool: "upscaleimage",
      multiplier: scale,
      files: [{ server_filename: uploadData.server_filename, filename }]
    })
  }, 120000);
  const processData = await processRes.json().catch(() => null);
  if (!processRes.ok || !processData || processData.status === "TaskError") {
    throw httpError(502, "Proses HD gambar gagal, coba gambar lain atau coba lagi sebentar lagi.");
  }
  const downloadRes = await fetchWithTimeout(baseApi + "/download/" + taskId, { headers: authHeaders }, 60000);
  if (!downloadRes.ok) throw httpError(502, "Unduh hasil HD gagal, coba lagi sebentar lagi.");
  const out = Buffer.from(await downloadRes.arrayBuffer());
  const outDetected = detectImage(out);
  if (!out.length || !outDetected) throw httpError(502, "Hasil HD tidak terbaca, coba lagi sebentar lagi.");
  cleanupOld();
  const id = crypto.randomBytes(12).toString("hex");
  const outName = id + "." + outDetected.ext;
  fs.mkdirSync(RESULT_DIR, { recursive: true });
  fs.writeFileSync(path.join(RESULT_DIR, outName), out);
  const image = config.baseUrl + "/tools/hd/image/" + outName;
  return {
    image,
    downloadUrl: image,
    multiplier: scale,
    mime: outDetected.mime,
    size: out.length,
    originalSize: buf.length,
    filename: "reycode-hd-" + scale + "x." + outDetected.ext,
    expiresIn: "24 jam"
  };
}

module.exports = { upscale, outputFile, detectImage, MAX_BYTES };
