const fs = require("fs");
const path = require("path");
const crypto = require("crypto");
const config = require("../config");

const RESULT_DIR = path.join(__dirname, "..", "results", "lyricdev");
const COOLDOWN_MS = 30000;
const MAX_QUEUE = 5;
const KEEP_MS = 24 * 60 * 60 * 1000;
const jobs = new Map();
const queue = [];
const cooldownUntil = new Map();
let rendering = false;

function ensureDir() {
  if (!fs.existsSync(RESULT_DIR)) fs.mkdirSync(RESULT_DIR, { recursive: true });
}

function parseClock(value) {
  const text = String(value || "").trim();
  if (!text) return null;
  const parts = text.split(":");
  if (parts.length > 3 || parts.some((p) => !/^\d{1,3}$/.test(p))) return NaN;
  return parts.reduce((total, p) => total * 60 + Number(p), 0);
}

function formatClock(sec) {
  if (sec === null || sec === undefined) return null;
  return Math.floor(sec / 60) + ":" + String(Math.floor(sec % 60)).padStart(2, "0");
}

function validate(title, startText, endText) {
  const query = String(title || "").trim().replace(/\s+/g, " ").slice(0, 160);
  if (!query) return { ok: false, statusCode: 400, message: "Parameter judul wajib diisi." };
  const hasStart = String(startText || "").trim() !== "";
  const hasEnd = String(endText || "").trim() !== "";
  if (hasStart !== hasEnd) return { ok: false, statusCode: 400, message: "Parameter start dan end harus diisi dua-duanya." };
  if (!hasStart) return { ok: true, input: query, query, start: null, end: null };
  const start = parseClock(startText);
  const end = parseClock(endText);
  if (!Number.isFinite(start) || !Number.isFinite(end)) return { ok: false, statusCode: 400, message: "Format start/end salah, contoh start=0:25&end=0:55." };
  if (end <= start) return { ok: false, statusCode: 400, message: "Parameter end harus lebih besar dari start." };
  if (end - start < 5) return { ok: false, statusCode: 400, message: "Rentang minimal 5 detik." };
  if (end - start > 60) return { ok: false, statusCode: 400, message: "Rentang maksimal 60 detik." };
  return { ok: true, input: query + " " + formatClock(start) + "-" + formatClock(end), query, start, end };
}

function publicJob(job) {
  const done = job.status === "done";
  return {
    id: job.id,
    status: job.status,
    position: job.status === "queued" ? queue.indexOf(job) + 1 : 0,
    query: job.query,
    title: job.title || job.query,
    artist: job.artist || job.query,
    start: formatClock(job.clipStart ?? job.requestStart ?? 0),
    end: formatClock(job.clipEnd ?? job.requestEnd ?? 30),
    duration: job.duration || ((job.clipEnd ?? job.requestEnd ?? 30) - (job.clipStart ?? job.requestStart ?? 0)),
    video: job.status === "error" ? null : config.baseUrl + "/canvas/lyricdev/video/" + job.id + "/hasil.mp4",
    statusUrl: config.baseUrl + "/canvas/lyricdev/" + job.id,
    message: job.message || null,
    createdAt: job.createdAt,
    finishedAt: job.finishedAt || null
  };
}

function cleanup() {
  ensureDir();
  const now = Date.now();
  for (const [id, job] of jobs) {
    if ((job.status === "done" || job.status === "error") && now - Date.parse(job.finishedAt || job.createdAt) > KEEP_MS) {
      if (job.file) fs.promises.rm(path.dirname(job.file), { recursive: true, force: true }).catch(() => {});
      jobs.delete(id);
    }
  }
  fs.readdir(RESULT_DIR, { withFileTypes: true }, (err, entries) => {
    if (err) return;
    for (const entry of entries) {
      const file = path.join(RESULT_DIR, entry.name);
      fs.stat(file, (statErr, stat) => {
        if (!statErr && now - stat.mtimeMs > KEEP_MS) fs.promises.rm(file, { recursive: true, force: true }).catch(() => {});
      });
    }
  });
}

async function processQueue() {
  if (rendering) return;
  const job = queue.shift();
  if (!job) return;
  rendering = true;
  job.status = "rendering";
  job.message = "Lagi cari lagu + lirik, terus render videonya.";
  try {
    ensureDir();
    fs.mkdirSync(path.dirname(job.file), { recursive: true });
    const result = await require("./lyricsmotion").renderLyricDev(job.input, job.file);
    const stat = await fs.promises.stat(job.file);
    if (!stat.size) throw new Error("Hasil render kosong, coba lagi.");
    job.title = result.title;
    job.artist = result.artist;
    job.clipStart = result.clipStart;
    job.clipEnd = result.clipEnd;
    job.duration = result.duration;
    job.status = "done";
    job.message = "Selesai, videonya siap diputar.";
  } catch (err) {
    job.status = "error";
    job.message = err.message || "Render lyricdev gagal, coba lagi.";
    fs.promises.unlink(job.file).catch(() => {});
  } finally {
    job.finishedAt = new Date().toISOString();
    if (job.status === "done") cooldownUntil.set(job.ip, Date.now() + COOLDOWN_MS);
    rendering = false;
    cleanup();
    processQueue();
  }
}

function startRender(ip, title, startText, endText) {
  const checked = validate(title, startText, endText);
  if (!checked.ok) return checked;
  for (const job of jobs.values()) {
    if (job.ip === ip && (job.status === "queued" || job.status === "rendering")) {
      return { ok: false, statusCode: 429, message: "Lyricdev kamu masih antre/render, tunggu selesai dulu.", data: publicJob(job) };
    }
  }
  const wait = (cooldownUntil.get(ip) || 0) - Date.now();
  if (wait > 0) return { ok: false, statusCode: 429, message: "Tunggu " + Math.ceil(wait / 1000) + " detik lagi." };
  if (queue.length >= MAX_QUEUE) return { ok: false, statusCode: 429, message: "Antrean lyricdev lagi penuh, coba lagi sebentar lagi." };
  ensureDir();
  const id = crypto.randomBytes(12).toString("hex");
  const job = {
    id,
    ip,
    input: checked.input,
    query: checked.query,
    title: checked.query,
    artist: checked.query,
    requestStart: checked.start ?? 0,
    requestEnd: checked.end ?? 30,
    clipStart: checked.start ?? 0,
    clipEnd: checked.end ?? 30,
    duration: (checked.end ?? 30) - (checked.start ?? 0),
    status: "queued",
    message: "Masuk antrean render.",
    file: path.join(RESULT_DIR, id, "hasil.mp4"),
    createdAt: new Date().toISOString()
  };
  jobs.set(id, job);
  queue.push(job);
  processQueue();
  return { ok: true, data: publicJob(job) };
}

function diskFile(id) {
  const clean = String(id || "");
  if (!/^[a-f0-9]{24}$/.test(clean)) return null;
  const file = path.join(RESULT_DIR, clean, "hasil.mp4");
  try {
    const stat = fs.statSync(file);
    return stat.size ? { file, stat } : null;
  } catch {
    return null;
  }
}

function getJob(id) {
  const job = jobs.get(String(id || ""));
  if (job) return publicJob(job);
  const found = diskFile(id);
  if (!found) return null;
  return {
    id: String(id),
    status: "done",
    position: 0,
    query: null,
    title: null,
    artist: null,
    start: null,
    end: null,
    duration: null,
    video: config.baseUrl + "/canvas/lyricdev/video/" + String(id) + "/hasil.mp4",
    statusUrl: config.baseUrl + "/canvas/lyricdev/" + String(id),
    message: "Selesai, videonya siap diputar.",
    createdAt: found.stat.birthtime.toISOString(),
    finishedAt: found.stat.mtime.toISOString()
  };
}

function outputFile(id) {
  const job = jobs.get(String(id || ""));
  if (job && job.status === "done" && fs.existsSync(job.file)) return job.file;
  const found = diskFile(id);
  return found ? found.file : null;
}

function waitJob(id, timeoutMs) {
  return new Promise((resolve) => {
    const started = Date.now();
    const tick = () => {
      const job = jobs.get(String(id || ""));
      if (!job || job.status === "done" || job.status === "error" || Date.now() - started > timeoutMs) {
        return resolve(job ? publicJob(job) : null);
      }
      setTimeout(tick, 2000);
    };
    tick();
  });
}

cleanup();
setInterval(cleanup, 60 * 60 * 1000).unref();

module.exports = { startRender, getJob, outputFile, waitJob, validate };
