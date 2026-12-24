const fs = require("fs");
const path = require("path");
const crypto = require("crypto");
const { spawn } = require("child_process");
const config = require("../config");
const RESULT_DIR = path.join(__dirname, "..", "results", "posterlagu");
const CACHE_DIR = path.join(__dirname, "posterlagu-cache");
const DEPS_DIR = path.join(CACHE_DIR, "deps");
const BIN_DIR = path.join(CACHE_DIR, "bin");
const POSTER_MJS = path.join(__dirname, "posterlagu", "poster.mjs");
const FFPROBE_SHIM = path.join(__dirname, "posterlagu-bin", "ffprobe");
const KEEP_MS = 24 * 60 * 60 * 1000;
const MAX_QUEUE = 3;
const jobs = new Map();
let queue = Promise.resolve();
let queued = 0;
let depsPromise = null;
function httpError(statusCode, message) {
  const err = new Error(message);
  err.statusCode = statusCode;
  return err;
}
function cleanOld() {
  try {
    fs.mkdirSync(RESULT_DIR, { recursive: true });
    for (const name of fs.readdirSync(RESULT_DIR)) {
      const full = path.join(RESULT_DIR, name);
      try {
        if (Date.now() - fs.statSync(full).mtimeMs > KEEP_MS) fs.rmSync(full, { recursive: true, force: true });
      } catch {}
    }
  } catch {}
}
function depsReady() {
  return fs.existsSync(path.join(DEPS_DIR, "node_modules", "@napi-rs", "canvas", "package.json")) && fs.existsSync(path.join(DEPS_DIR, "node_modules", "onnxruntime-node", "package.json"));
}
function run(cmd, args, options) {
  return new Promise((resolve, reject) => {
    const child = spawn(cmd, args, options || {});
    let out = "";
    let err = "";
    const timer = setTimeout(() => {
      try { child.kill("SIGKILL"); } catch {}
      reject(httpError(504, "Render Poster Lagu timeout, coba lagi sebentar lagi yaa."));
    }, (options && options.timeoutMs) || 8 * 60 * 1000);
    if (child.stdout) child.stdout.on("data", (d) => { out += d; if (out.length > 200000) out = out.slice(-200000); });
    if (child.stderr) child.stderr.on("data", (d) => { err += d; if (err.length > 200000) err = err.slice(-200000); });
    child.on("error", (e) => { clearTimeout(timer); reject(e); });
    child.on("close", (code) => { clearTimeout(timer); resolve({ code, out, err }); });
  });
}
async function ensureDeps() {
  if (depsReady()) return;
  if (!depsPromise) {
    depsPromise = (async () => {
      fs.mkdirSync(DEPS_DIR, { recursive: true });
      fs.writeFileSync(path.join(DEPS_DIR, "package.json"), JSON.stringify({ name: "poster-lagu-runtime", private: true, dependencies: { "@napi-rs/canvas": "1.2.1", "onnxruntime-node": "1.31.1" } }, null, 2) + "\n");
      const npm = process.platform === "win32" ? "npm.cmd" : "npm";
      const res = await run(npm, ["install", "--ignore-scripts", "--no-audit", "--no-fund", "--loglevel=error"], { cwd: DEPS_DIR, env: { ...process.env, ONNXRUNTIME_NODE_INSTALL: "skip", npm_config_update_notifier: "false" }, timeoutMs: 6 * 60 * 1000 });
      if (res.code !== 0 || !depsReady()) throw httpError(503, "Dependensi Poster Lagu gagal disiapkan, coba lagi sebentar lagi yaa.");
    })().catch((e) => { depsPromise = null; throw e; });
  }
  return depsPromise;
}
function ensureBin() {
  fs.mkdirSync(BIN_DIR, { recursive: true });
  try {
    const ff = require("@ffmpeg-installer/ffmpeg").path;
    const dest = path.join(BIN_DIR, "ffmpeg");
    if (ff && fs.existsSync(ff) && !fs.existsSync(dest)) fs.symlinkSync(ff, dest);
  } catch {}
  try {
    const dest = path.join(BIN_DIR, "ffprobe");
    if (!fs.existsSync(dest)) fs.symlinkSync(FFPROBE_SHIM, dest);
    fs.chmodSync(FFPROBE_SHIM, 0o755);
  } catch {}
}
function parseSongs(fields) {
  const raw = String(fields.songs || fields.lagu || fields.song || fields.judul || "").trim();
  if (!raw) throw httpError(400, "Parameter lagu wajib diisi, pisahkan pakai koma atau baris baru, maksimal 5 lagu.");
  let list = null;
  if (raw.startsWith("[")) {
    try { list = JSON.parse(raw); } catch { throw httpError(400, "Format songs JSON tidak valid."); }
  } else {
    list = raw.split(/[\n;,]+/).map((s) => s.trim()).filter(Boolean);
  }
  const songs = list.slice(0, 5).map((item) => {
    if (item && typeof item === "object") {
      const title = String(item.title || item.judul || "").trim().slice(0, 80);
      const song = { title };
      if (item.artist || item.artis) song.artist = String(item.artist || item.artis).trim().slice(0, 60);
      if (Number(item.duration) > 0) song.duration = Number(item.duration);
      return song;
    }
    const text = String(item).trim();
    const split = text.split(/\s+-\s+/);
    if (split.length >= 2) return { title: split[0].trim().slice(0, 80), artist: split.slice(1).join(" - ").trim().slice(0, 60) };
    return { title: text.slice(0, 80) };
  }).filter((s) => s.title);
  if (!songs.length) throw httpError(400, "Parameter lagu wajib diisi, maksimal 5 lagu.");
  const artist = String(fields.artist || fields.artis || "").trim().slice(0, 60);
  if (artist && !songs[0].artist) songs[0].artist = artist;
  return songs;
}
function pick(value, allowed, fallback) {
  const v = String(value || "").trim().toLowerCase();
  return allowed.includes(v) ? v : fallback;
}
function buildConfig(fields, photoName) {
  const format = pick(fields.format, ["png", "mp4", "both"], "png");
  const cfg = {
    photo: photoName,
    cutout: !["0", "false", "no", "off"].includes(String(fields.cutout ?? "1").trim().toLowerCase()),
    enhance: pick(fields.enhance, ["none", "sharp"], "sharp"),
    layout: pick(fields.layout, ["auto", "hero", "halo", "pile", "grid"], "auto"),
    ratio: pick(fields.ratio, ["9:16", "4:5", "1:1", "16:9"], "9:16"),
    duration: Math.min(15, Math.max(8, Number(fields.duration) || 8)),
    fps: Math.min(30, Math.max(8, Number(fields.fps) || 24)),
    format,
    grade: pick(fields.grade, ["natural", "mono", "golden", "bluehour", "vivid", "faded"], "natural"),
    ground: pick(fields.ground, ["flat", "mesh", "mist", "duotone"], "mist"),
    lookup: !["0", "false", "no", "off"].includes(String(fields.lookup ?? "1").trim().toLowerCase()) ? { country: "ID" } : false,
    text: {
      title: String(fields.title || "").trim().slice(0, 60),
      subtitle: String(fields.subtitle || "").trim().slice(0, 80),
      credit: String(fields.credit || "").trim().slice(0, 40)
    },
    songs: parseSongs(fields),
    outDir: "out",
    name: "poster"
  };
  if (fields.seed !== undefined && Number.isFinite(Number(fields.seed))) cfg.seed = Math.max(0, Math.floor(Number(fields.seed)));
  return cfg;
}
function photoBuffer(file) {
  return file ? (file.buffer || file.data || null) : null;
}
function photoExt(file) {
  const buffer = photoBuffer(file);
  if (!buffer || !buffer.length) throw httpError(400, "File foto wajib diupload. Pakai form-data field file.");
  if (buffer.length > 10 * 1024 * 1024) throw httpError(400, "Foto maksimal 10 MB yaa.");
  const b = buffer;
  if (b[0] === 0xff && b[1] === 0xd8) return "jpg";
  if (b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47) return "png";
  if (b.toString("ascii", 0, 4) === "RIFF" && b.toString("ascii", 8, 12) === "WEBP") return "webp";
  throw httpError(400, "Foto harus JPG, PNG, atau WebP yaa.");
}
async function renderJob(job, cfg, photoBuffer, ext) {
  const dir = path.join(RESULT_DIR, job.id);
  fs.mkdirSync(dir, { recursive: true });
  const photoName = "foto." + ext;
  fs.writeFileSync(path.join(dir, photoName), photoBuffer);
  await ensureDeps();
  ensureBin();
  const env = { ...process.env, POSTER_LAGU_CACHE: CACHE_DIR, ONNXRUNTIME_NODE_INSTALL: "skip", PATH: BIN_DIR + path.delimiter + (process.env.PATH || "") };
  let current = cfg;
  for (let attempt = 0; attempt < 2; attempt++) {
    fs.writeFileSync(path.join(dir, "poster.json"), JSON.stringify(current, null, 2));
    const res = await run(process.execPath, [POSTER_MJS, "render", "poster.json", "--format", current.format], { cwd: dir, env, timeoutMs: 8 * 60 * 1000 });
    if (res.code === 0) {
      job.lookupFallback = attempt > 0;
      return;
    }
    const output = (res.out + "\n" + res.err).trim();
    if (attempt === 0 && current.lookup && /lookup|tidak ditemukan di iTunes/i.test(output)) {
      current = { ...current, lookup: false, audio: null, songs: current.songs.map((s) => ({ duration: 204, ...s })) };
      continue;
    }
    const line = output.split("\n").filter(Boolean).pop() || "Render gagal.";
    throw httpError(502, line.replace(/^Gagal:\s*/, "").slice(0, 300));
  }
}
function publicJob(job) {
  const base = config.baseUrl + "/canvas/posterlagu/file/" + job.id;
  const result = {
    id: job.id,
    status: job.status,
    credit: "renxdev",
    format: job.format,
    ratio: job.ratio,
    songs: job.songs,
    statusUrl: config.baseUrl + "/canvas/posterlagu/" + job.id,
    createdAt: job.createdAt
  };
  if (job.status === "done") {
    if (job.format === "png" || job.format === "both") result.image = base + ".png";
    if (job.format === "mp4" || job.format === "both") result.video = base + ".mp4";
    result.lookupFallback = !!job.lookupFallback;
  }
  if (job.status === "error") result.message = job.message;
  return result;
}
function start(fields, file) {
  cleanOld();
  const ext = photoExt(file);
  const cfg = buildConfig(fields || {}, "foto." + ext);
  if (queued >= MAX_QUEUE) throw httpError(429, "Antrian Poster Lagu lagi penuh, coba lagi sebentar lagi yaa.");
  const id = crypto.randomBytes(8).toString("hex");
  const job = { id, status: "queued", format: cfg.format, ratio: cfg.ratio, songs: cfg.songs, createdAt: new Date().toISOString(), lookupFallback: false, message: null };
  jobs.set(id, job);
  queued++;
  queue = queue.then(async () => {
    job.status = "rendering";
    try {
      await renderJob(job, cfg, photoBuffer(file), ext);
      job.status = "done";
    } catch (err) {
      job.status = "error";
      job.message = err.message || "Render gagal.";
    } finally {
      queued--;
      setTimeout(() => jobs.delete(id), KEEP_MS).unref();
    }
  });
  return publicJob(job);
}
function getJob(id) {
  const job = jobs.get(String(id || ""));
  if (job) return publicJob(job);
  const dir = path.join(RESULT_DIR, String(id || ""));
  const hasPng = fs.existsSync(path.join(dir, "out", "poster.png"));
  const hasMp4 = fs.existsSync(path.join(dir, "out", "poster.mp4"));
  if (!hasPng && !hasMp4) return null;
  const base = config.baseUrl + "/canvas/posterlagu/file/" + id;
  const result = { id, status: "done", credit: "renxdev", statusUrl: config.baseUrl + "/canvas/posterlagu/" + id };
  if (hasPng) result.image = base + ".png";
  if (hasMp4) result.video = base + ".mp4";
  return result;
}
async function waitJob(id, ms) {
  const startAt = Date.now();
  while (Date.now() - startAt < ms) {
    const job = getJob(id);
    if (!job || job.status === "done" || job.status === "error") return job;
    await new Promise((r) => setTimeout(r, 2000));
  }
  return getJob(id);
}
function resultFile(id, ext) {
  if (!/^[a-f0-9]{16}$/.test(String(id || ""))) return null;
  const full = path.join(RESULT_DIR, id, "out", "poster." + ext);
  return fs.existsSync(full) ? full : null;
}
module.exports = { start, getJob, waitJob, resultFile };
