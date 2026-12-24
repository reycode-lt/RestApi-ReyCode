#!/usr/bin/env node
// Poster Lagu — satu file .mjs berisi kode program (tanpa binari/model/font).
// Jalankan: node poster.mjs <perintah> [opsi]
// Dependensi npm, model ONNX, dan font diunduh otomatis sekali ke cache saat pertama dibutuhkan.
import { createRequire as __plCreateRequire } from 'node:module';
import { fileURLToPath as __plFileURLToPath } from 'node:url';
import { dirname as __plDirname } from 'node:path';

const __plFile = __plFileURLToPath(import.meta.url);
const __plRequire = __plCreateRequire(import.meta.url);
const __plModule = { exports: {} };
globalThis.__POSTER_SINGLE_FILE__ = __plFile;
(function (exports, require, module, __filename, __dirname) {
var __create = Object.create;
var __getProtoOf = Object.getPrototypeOf;
var __defProp = Object.defineProperty;
var __getOwnPropNames = Object.getOwnPropertyNames;
var __hasOwnProp = Object.prototype.hasOwnProperty;
function __accessProp(key) {
  return this[key];
}
var __toESMCache_node;
var __toESMCache_esm;
var __toESM = (mod, isNodeMode, target) => {
  var canCache = mod != null && typeof mod === "object";
  if (canCache) {
    var cache = isNodeMode ? __toESMCache_node ??= new WeakMap : __toESMCache_esm ??= new WeakMap;
    var cached = cache.get(mod);
    if (cached)
      return cached;
  }
  target = mod != null ? __create(__getProtoOf(mod)) : {};
  const to = isNodeMode || !mod || !mod.__esModule || !__hasOwnProp.call(mod, "default") ? __defProp(target, "default", { value: mod, enumerable: true }) : target;
  if (mod && typeof mod === "object" || typeof mod === "function") {
    for (let key of __getOwnPropNames(mod))
      if (!__hasOwnProp.call(to, key))
        __defProp(to, key, {
          get: __accessProp.bind(mod, key),
          enumerable: true
        });
  }
  if (canCache)
    cache.set(mod, to);
  return to;
};
var __esm = (fn, res, err) => () => {
  if (fn)
    try {
      res = fn(fn = 0);
    } catch (e) {
      err = [e];
    }
  if (err)
    throw err[0];
  return res;
};

// src/util.mjs
function smoothstep(edge0, edge1, x) {
  if (edge0 === edge1)
    return x < edge0 ? 0 : 1;
  const t = clamp((x - edge0) / (edge1 - edge0));
  return t * t * (3 - 2 * t);
}
function hashString(str) {
  let h = 2166136261 >>> 0;
  for (let i = 0;i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619) >>> 0;
  }
  return h >>> 0;
}
function mulberry32(seed) {
  let a = seed >>> 0 || 1;
  return () => {
    a = a + 1831565813 >>> 0;
    let t = a;
    t = Math.imul(t ^ t >>> 15, t | 1);
    t ^= t + Math.imul(t ^ t >>> 7, t | 61);
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
}
function rngFor(seed, label = "") {
  return mulberry32(seed >>> 0 ^ hashString(label));
}
function hexToRgb(hex) {
  let s = String(hex || "").trim().replace(/^#/, "");
  if (s.length === 3)
    s = s.split("").map((c) => c + c).join("");
  if (!/^[0-9a-fA-F]{6}$/.test(s))
    return { r: 128, g: 128, b: 128 };
  return {
    r: parseInt(s.slice(0, 2), 16),
    g: parseInt(s.slice(2, 4), 16),
    b: parseInt(s.slice(4, 6), 16)
  };
}
function rgbToHex(r, g, b) {
  const c = (v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, "0");
  return `#${c(r)}${c(g)}${c(b)}`;
}
function mixHex(a, b, t) {
  const A = hexToRgb(a);
  const B = hexToRgb(b);
  return rgbToHex(lerp(A.r, B.r, t), lerp(A.g, B.g, t), lerp(A.b, B.b, t));
}
function luminance(hex) {
  const { r, g, b } = hexToRgb(hex);
  return (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;
}
function saturationOf(hex) {
  const { r, g, b } = hexToRgb(hex);
  const mx = Math.max(r, g, b);
  const mn = Math.min(r, g, b);
  return mx === 0 ? 0 : (mx - mn) / mx;
}
function roundRectPath(ctx, x, y, w, h, r) {
  const rr = Array.isArray(r) ? r : [r, r, r, r];
  const max = Math.min(Math.abs(w), Math.abs(h)) / 2;
  const [tl, tr, br, bl] = rr.map((v) => Math.max(0, Math.min(max, v)));
  ctx.beginPath();
  ctx.moveTo(x + tl, y);
  ctx.lineTo(x + w - tr, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + tr);
  ctx.lineTo(x + w, y + h - br);
  ctx.quadraticCurveTo(x + w, y + h, x + w - br, y + h);
  ctx.lineTo(x + bl, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - bl);
  ctx.lineTo(x, y + tl);
  ctx.quadraticCurveTo(x, y, x + tl, y);
  ctx.closePath();
}
function truncateToWidth(ctx, text, maxWidth) {
  const s = String(text ?? "");
  if (ctx.measureText(s).width <= maxWidth)
    return s;
  const ell = "…";
  const ellW = ctx.measureText(ell).width;
  if (ellW > maxWidth)
    return "";
  let lo = 0;
  let hi = s.length;
  while (lo < hi) {
    const mid = Math.ceil((lo + hi) / 2);
    if (ctx.measureText(s.slice(0, mid)).width + ellW <= maxWidth)
      lo = mid;
    else
      hi = mid - 1;
  }
  return s.slice(0, lo).trimEnd() + ell;
}
function fitText(ctx, text, maxWidth, sizes, fontForSize) {
  const s = String(text ?? "");
  for (let i = 0;i < sizes.length; i++) {
    ctx.font = fontForSize(sizes[i]);
    if (ctx.measureText(s).width <= maxWidth || i === sizes.length - 1) {
      return { text: truncateToWidth(ctx, s, maxWidth), size: sizes[i] };
    }
  }
  return { text: s, size: sizes[sizes.length - 1] };
}
function formatTime(seconds) {
  if (!Number.isFinite(seconds))
    return "0:00";
  const s = Math.max(0, Math.floor(seconds + 0.000001));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}
var clamp = (v, lo = 0, hi = 1) => Math.max(lo, Math.min(hi, v)), lerp = (a, b, t) => a + (b - a) * t, rgba = (hex, alpha = 1) => {
  const { r, g, b } = hexToRgb(hex);
  return `rgba(${r},${g},${b},${alpha})`;
};

// src/runtime.mjs
function standaloneRuntime() {
  return globalThis.__POSTER_LAGU_RUNTIME__ || null;
}
function isStandalone() {
  return Boolean(standaloneRuntime());
}
function projectRoot() {
  const info = standaloneRuntime();
  if (info)
    return info.root;
  if (!projectRootCache)
    projectRootCache = import_node_url.fileURLToPath(new URL("..", "file:///mnt/sdcard/Download/Botku/My%20scrape/PosterLagu/src/runtime.mjs"));
  return projectRootCache;
}
function modelsDir() {
  const info = standaloneRuntime();
  return info ? info.modelsDir : import_node_path2.default.join(projectRoot(), "models");
}
function fontsDir() {
  const info = standaloneRuntime();
  return info ? info.fontsDir : import_node_path2.default.join(projectRoot(), "assets", "fonts");
}
function defaultLookupCacheDir() {
  const info = standaloneRuntime();
  return info ? info.lookupCacheDir : import_node_path2.default.join(projectRoot(), "cache", "lookup");
}
var import_node_path2, import_node_url, projectRootCache = null;
var init_runtime = __esm(() => {
  import_node_path2 = __toESM(require("node:path"), 1);
  import_node_url = require("node:url");
});

// src/config.mjs
function resolveInput(baseDir, p, label) {
  if (typeof p !== "string" || !p.trim())
    fail(`${label} harus berupa path file.`);
  const full = import_node_path3.default.isAbsolute(p) ? p : import_node_path3.default.resolve(baseDir, p);
  if (!import_node_fs2.default.existsSync(full) || !import_node_fs2.default.statSync(full).isFile())
    fail(`${label} tidak ditemukan: ${full}`);
  return full;
}
function sanitizeName(name) {
  const s = String(name ?? "").trim().replace(/\s+/g, "-").replace(/[^A-Za-z0-9._-]/g, "");
  return s.replace(/^[.-]+/, "") || "poster";
}
function isPlainObject(v) {
  return v !== null && typeof v === "object" && !Array.isArray(v);
}
function parseLookup(raw, dir, warnings) {
  const defaults = {
    enabled: true,
    country: "ID",
    cacheDir: defaultLookupCacheDir(),
    refresh: false,
    ttlDays: 30
  };
  if (raw === undefined || raw === null || raw === true)
    return defaults;
  if (raw === false)
    return { ...defaults, enabled: false };
  if (!isPlainObject(raw)) {
    fail('"lookup" harus true/false atau objek { enabled?, country?, cacheDir?, refresh?, ttlDays? }.');
  }
  const known = new Set(["enabled", "country", "cacheDir", "refresh", "ttlDays"]);
  for (const key of Object.keys(raw)) {
    if (!known.has(key))
      warnings.push(`lookup.${key} tidak dikenal diabaikan.`);
  }
  if (raw.enabled !== undefined && typeof raw.enabled !== "boolean") {
    fail('"lookup.enabled" harus true/false.');
  }
  let country = defaults.country;
  if (raw.country !== undefined) {
    if (typeof raw.country !== "string" || !/^[A-Za-z]{2}$/.test(raw.country.trim())) {
      fail('"lookup.country" harus kode 2 huruf, contoh ID atau US.');
    }
    country = raw.country.trim().toUpperCase();
  }
  let cacheDir = defaults.cacheDir;
  if (raw.cacheDir !== undefined) {
    if (typeof raw.cacheDir !== "string" || !raw.cacheDir.trim()) {
      fail('"lookup.cacheDir" harus berupa path folder.');
    }
    cacheDir = import_node_path3.default.isAbsolute(raw.cacheDir) ? raw.cacheDir : import_node_path3.default.resolve(dir, raw.cacheDir);
  }
  if (raw.refresh !== undefined && typeof raw.refresh !== "boolean") {
    fail('"lookup.refresh" harus true/false.');
  }
  let ttlDays = defaults.ttlDays;
  if (raw.ttlDays !== undefined) {
    if (typeof raw.ttlDays !== "number" || !Number.isFinite(raw.ttlDays) || raw.ttlDays < 0) {
      fail('"lookup.ttlDays" harus angka >= 0.');
    }
    ttlDays = raw.ttlDays;
  }
  return {
    enabled: raw.enabled ?? true,
    country,
    cacheDir,
    refresh: raw.refresh ?? false,
    ttlDays
  };
}
function validateConfig(raw, { configDir, overrides = {} } = {}) {
  if (!isPlainObject(raw))
    fail("isi file harus objek JSON.");
  const dir = configDir || process.cwd();
  const warnings = [];
  for (const key of Object.keys(raw)) {
    if (!TOP_KEYS.has(key))
      warnings.push(`Key tidak dikenal diabaikan: ${key}`);
  }
  const cfg = { ...raw, ...overrides };
  cfg.dir = dir;
  if (typeof cfg.photo !== "string" || !cfg.photo.trim())
    fail('"photo" wajib diisi.');
  cfg.photo = resolveInput(dir, cfg.photo, "Foto");
  cfg.cutout = cfg.cutout ?? true;
  if (typeof cfg.cutout !== "boolean")
    fail('"cutout" harus true/false.');
  cfg.subjectScale = cfg.subjectScale ?? 1;
  if (typeof cfg.subjectScale !== "number" || !Number.isFinite(cfg.subjectScale) || cfg.subjectScale < 0.3 || cfg.subjectScale > 1.5) {
    fail('"subjectScale" harus angka 0.3 sampai 1.5.');
  }
  cfg.enhance = cfg.enhance ?? "sharp";
  if (!ENHANCES.includes(cfg.enhance))
    fail(`"enhance" harus salah satu dari: ${ENHANCES.join(", ")}.`);
  cfg.layout = cfg.layout ?? "auto";
  if (!LAYOUTS.includes(cfg.layout))
    fail(`"layout" harus salah satu dari: ${LAYOUTS.join(", ")}.`);
  cfg.seed = cfg.seed ?? 1;
  if (!Number.isInteger(cfg.seed) || cfg.seed < 0)
    fail('"seed" harus bilangan bulat >= 0.');
  cfg.ratio = cfg.ratio ?? "9:16";
  if (!RATIOS[cfg.ratio])
    fail(`"ratio" harus salah satu dari: ${Object.keys(RATIOS).join(", ")}.`);
  cfg.width = RATIOS[cfg.ratio].width;
  cfg.height = RATIOS[cfg.ratio].height;
  cfg.duration = cfg.duration ?? 8;
  if (typeof cfg.duration !== "number" || !Number.isFinite(cfg.duration) || cfg.duration < 8 || cfg.duration > 15) {
    fail('"duration" harus angka 8 sampai 15 detik.');
  }
  cfg.fps = cfg.fps ?? 30;
  if (!Number.isInteger(cfg.fps) || cfg.fps < 8 || cfg.fps > 60) {
    fail('"fps" harus bilangan bulat 8 sampai 60 (disarankan 24/30/60).');
  }
  cfg.grade = cfg.grade ?? "natural";
  if (!GRADES.includes(cfg.grade))
    fail(`"grade" harus salah satu dari: ${GRADES.join(", ")}.`);
  cfg.ground = cfg.ground ?? "mist";
  if (!GROUNDS.includes(cfg.ground))
    fail(`"ground" harus salah satu dari: ${GROUNDS.join(", ")}.`);
  cfg.film = cfg.film === undefined ? [...DEFAULT_FILM] : cfg.film;
  if (!Array.isArray(cfg.film))
    fail('"film" harus array.');
  cfg.film = [...new Set(cfg.film)];
  for (const f of cfg.film) {
    if (!FILMS.includes(f))
      fail(`"film" tidak dikenal: ${f}. Pilihan: ${FILMS.join(", ")}.`);
  }
  cfg.fade = cfg.fade ?? 0.6;
  if (typeof cfg.fade !== "number" || !Number.isFinite(cfg.fade) || cfg.fade < 0 || cfg.fade > 2) {
    fail('"fade" harus angka 0 sampai 2 detik.');
  }
  const text = cfg.text ?? {};
  if (!isPlainObject(text))
    fail('"text" harus objek { title?, subtitle?, credit? }.');
  cfg.text = {
    title: typeof text.title === "string" ? text.title.trim() : "",
    subtitle: typeof text.subtitle === "string" ? text.subtitle.trim() : "",
    credit: typeof text.credit === "string" ? text.credit.trim() : ""
  };
  if (!Array.isArray(cfg.songs) || cfg.songs.length < 1 || cfg.songs.length > 5) {
    fail('"songs" harus berisi 1 sampai 5 lagu.');
  }
  cfg.songs = cfg.songs.map((entry, i) => {
    const song = typeof entry === "string" ? { title: entry } : entry;
    if (!isPlainObject(song))
      fail(`songs[${i}] harus string judul atau objek.`);
    const title = typeof song.title === "string" ? song.title.trim() : "";
    if (!title)
      fail(`songs[${i}].title wajib diisi.`);
    if (title.length > 80)
      fail(`songs[${i}].title maksimal 80 karakter.`);
    const artist = typeof song.artist === "string" ? song.artist.trim() : "";
    if (artist.length > 60)
      fail(`songs[${i}].artist maksimal 60 karakter.`);
    let cover = null;
    if (song.cover !== undefined && song.cover !== null && song.cover !== "") {
      cover = resolveInput(dir, song.cover, `Cover songs[${i}]`);
    }
    let accent = null;
    if (song.accent !== undefined && song.accent !== null && song.accent !== "") {
      if (typeof song.accent !== "string" || !/^#[0-9a-fA-F]{6}$/.test(song.accent.trim())) {
        fail(`songs[${i}].accent harus hex 6 digit, contoh #6f8ca8.`);
      }
      accent = song.accent.trim().toLowerCase();
    }
    let duration = null;
    if (song.duration !== undefined && song.duration !== null) {
      if (typeof song.duration !== "number" || !Number.isFinite(song.duration) || song.duration <= 0) {
        fail(`songs[${i}].duration harus angka > 0 (detik).`);
      }
      duration = song.duration;
    }
    let start = song.start ?? 0;
    if (typeof start !== "number" || !Number.isFinite(start) || start < 0) {
      fail(`songs[${i}].start harus angka >= 0.`);
    }
    if (duration !== null && start >= duration)
      fail(`songs[${i}].start harus lebih kecil dari duration.`);
    return { title, artist, cover, accent, duration, start };
  });
  if (cfg.audio === undefined) {
    cfg.audio = { auto: true, start: 0, fadeOut: 0.8, volume: 1 };
  } else if (cfg.audio === null || cfg.audio === false) {
    cfg.audio = null;
  } else if (isPlainObject(cfg.audio)) {
    const rawAudio = cfg.audio;
    const hasFile = rawAudio.file !== undefined && rawAudio.file !== null && rawAudio.file !== "";
    const hasSong = rawAudio.song !== undefined && rawAudio.song !== null && rawAudio.song !== "";
    if (hasFile && hasSong)
      fail('"audio" tidak boleh berisi "file" dan "song" sekaligus.');
    const start = rawAudio.start ?? 0;
    if (typeof start !== "number" || !Number.isFinite(start) || start < 0)
      fail('"audio.start" harus angka >= 0.');
    const fadeOut = rawAudio.fadeOut ?? 0.8;
    if (typeof fadeOut !== "number" || !Number.isFinite(fadeOut) || fadeOut < 0)
      fail('"audio.fadeOut" harus angka >= 0.');
    const volume = rawAudio.volume ?? 1;
    if (typeof volume !== "number" || !Number.isFinite(volume) || volume < 0 || volume > 2)
      fail('"audio.volume" harus 0 sampai 2.');
    if (hasFile) {
      const file = resolveInput(dir, rawAudio.file, "Audio");
      cfg.audio = { file, start, fadeOut, volume };
    } else if (hasSong) {
      if (!Number.isInteger(rawAudio.song) || rawAudio.song < 1 || rawAudio.song > cfg.songs.length) {
        fail(`"audio.song" harus nomor lagu 1 sampai ${cfg.songs.length}.`);
      }
      cfg.audio = { song: rawAudio.song, start, fadeOut, volume };
    } else {
      cfg.audio = { auto: true, start, fadeOut, volume };
    }
  } else {
    fail('"audio" harus objek { file } / { song } / null.');
  }
  cfg.lookup = parseLookup(cfg.lookup, dir, warnings);
  cfg.format = cfg.format ?? "both";
  if (!FORMATS.includes(cfg.format))
    fail(`"format" harus salah satu dari: ${FORMATS.join(", ")}.`);
  cfg.name = sanitizeName(cfg.name ?? "poster");
  cfg.outDir = import_node_path3.default.resolve(overrides.outDir ? process.cwd() : dir, cfg.outDir ?? "out");
  cfg.warnings = warnings;
  return cfg;
}
function loadConfig(filePath, overrides = {}) {
  const abs = import_node_path3.default.resolve(filePath);
  if (!import_node_fs2.default.existsSync(abs))
    throw new Error(`File config tidak ditemukan: ${abs}`);
  let raw;
  try {
    raw = JSON.parse(import_node_fs2.default.readFileSync(abs, "utf8"));
  } catch (err) {
    throw new Error(`Gagal membaca JSON config ${abs}: ${err.message}`);
  }
  return validateConfig(raw, { configDir: import_node_path3.default.dirname(abs), overrides });
}
var import_node_fs2, import_node_path3, RATIOS, LAYOUTS, GRADES, GROUNDS, FILMS, ENHANCES, FORMATS, DEFAULT_FILM, TOP_KEYS, fail = (msg) => {
  throw new Error(`Config tidak valid: ${msg}`);
};
var init_config = __esm(() => {
  init_runtime();
  import_node_fs2 = __toESM(require("node:fs"), 1);
  import_node_path3 = __toESM(require("node:path"), 1);
  RATIOS = {
    "9:16": { width: 1080, height: 1920 },
    "4:5": { width: 1080, height: 1350 },
    "1:1": { width: 1080, height: 1080 },
    "16:9": { width: 1920, height: 1080 }
  };
  LAYOUTS = ["auto", "hero", "halo", "pile", "grid"];
  GRADES = ["natural", "mono", "golden", "bluehour", "vivid", "faded"];
  GROUNDS = ["flat", "mesh", "mist", "duotone"];
  FILMS = ["bloom", "flare", "glints", "grain", "vignette"];
  ENHANCES = ["none", "sharp", "hd"];
  FORMATS = ["png", "mp4", "both"];
  DEFAULT_FILM = ["bloom", "glints", "grain", "vignette"];
  TOP_KEYS = new Set([
    "photo",
    "cutout",
    "subjectScale",
    "enhance",
    "layout",
    "seed",
    "ratio",
    "duration",
    "fps",
    "format",
    "grade",
    "ground",
    "film",
    "fade",
    "audio",
    "text",
    "outDir",
    "name",
    "songs",
    "lookup"
  ]);
});

// src/model-info.mjs
var MODELS;
var init_model_info = __esm(() => {
  MODELS = {
    modnet: {
      file: "modnet-v1.onnx",
      url: "https://huggingface.co/Xenova/modnet/resolve/main/onnx/model.onnx",
      sha256: "07c308cf0fc7e6e8b2065a12ed7fc07e1de8febb7dc7839d7b7f15dd66584df9",
      size: 25888640
    },
    realesr: {
      file: "realesr-general-x4v3-v1.onnx",
      url: "https://huggingface.co/CoderViking/realesr-general-x4v3-onnx/resolve/main/realesr-general-x4v3.onnx",
      sha256: "1940a93ee08283a0a7286183186357b1688fe9fa8ede74604b424586aaddf112",
      size: 4866417
    }
  };
});

// src/net.mjs
function downloadOnce(url, dest, onProgress, { redirects = 0, timeoutMs = 60000 } = {}) {
  if (redirects > 6)
    return Promise.reject(new Error("Terlalu banyak redirect saat mengunduh file."));
  return new Promise((resolve, reject) => {
    const req = import_node_https.default.get(url, {
      headers: { "user-agent": "poster-lagu/0.1" },
      autoSelectFamily: true,
      autoSelectFamilyAttemptTimeout: 1000
    }, (res) => {
      if (res.statusCode >= 300 && res.statusCode < 400 && res.headers.location) {
        res.resume();
        const next = new URL(res.headers.location, url).toString();
        downloadOnce(next, dest, onProgress, { redirects: redirects + 1, timeoutMs }).then(resolve, reject);
        return;
      }
      if (res.statusCode !== 200) {
        res.resume();
        reject(new Error(`HTTP ${res.statusCode} untuk ${url}`));
        return;
      }
      const total = Number(res.headers["content-length"]) || 0;
      let received = 0;
      let lastPct = -1;
      (async () => {
        const ws = import_node_fs3.default.createWriteStream(dest);
        try {
          for await (const chunk of res) {
            received += chunk.length;
            if (!ws.write(chunk))
              await import_node_events.once(ws, "drain");
            if (total) {
              const pct = Math.floor(received / total * 100);
              if (pct >= lastPct + 20) {
                lastPct = pct;
                onProgress?.(received, total);
              }
            }
          }
          ws.end();
          await import_node_events.once(ws, "close");
          resolve();
        } catch (err) {
          ws.destroy();
          reject(err);
        }
      })();
    });
    req.on("error", reject);
    req.setTimeout(timeoutMs, () => req.destroy(new Error("Timeout saat mengunduh file.")));
  });
}
function curlDownload(url, dest) {
  const res = import_node_child_process2.spawnSync("curl", [
    "-4",
    "-fsSL",
    "--retry",
    "5",
    "--retry-all-errors",
    "--retry-delay",
    "1",
    "--connect-timeout",
    "20",
    "--max-time",
    "300",
    "-o",
    dest,
    url
  ], { stdio: "ignore" });
  return !res.error && res.status === 0 && import_node_fs3.default.existsSync(dest);
}
async function downloadFile(url, dest, onProgress, { attempts = 3, timeoutMs = 60000 } = {}) {
  let lastErr = null;
  for (let attempt = 1;attempt <= attempts; attempt++) {
    try {
      await downloadOnce(url, dest, onProgress, { timeoutMs });
      return;
    } catch (err) {
      lastErr = err;
      try {
        import_node_fs3.default.rmSync(dest, { force: true });
      } catch {}
      if (attempt < attempts)
        await sleep(600 * attempt);
    }
  }
  if (curlDownload(url, dest))
    return;
  try {
    import_node_fs3.default.rmSync(dest, { force: true });
  } catch {}
  throw lastErr || new Error(`Gagal mengunduh ${url}`);
}
var import_node_fs3, import_node_https, import_node_events, import_node_child_process2, sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
var init_net = __esm(() => {
  import_node_fs3 = __toESM(require("node:fs"), 1);
  import_node_https = __toESM(require("node:https"), 1);
  import_node_events = require("node:events");
  import_node_child_process2 = require("node:child_process");
});

// src/models.mjs
function sha256File(file) {
  return import_node_crypto.default.createHash("sha256").update(import_node_fs4.default.readFileSync(file)).digest("hex");
}
function formatMb(bytes) {
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}
async function ensureModels({ log = () => {} } = {}) {
  const dir = modelsDir();
  import_node_fs4.default.mkdirSync(dir, { recursive: true });
  for (const [name, info] of Object.entries(MODELS)) {
    const dest = import_node_path4.default.join(dir, info.file);
    if (import_node_fs4.default.existsSync(dest) && sha256File(dest) === info.sha256) {
      log(`model ${name} ok`);
      continue;
    }
    const part = `${dest}.part`;
    try {
      import_node_fs4.default.rmSync(part, { force: true });
      log(`mengunduh ${name} (${formatMb(info.size)})…`);
      await downloadFile(info.url, part, (got, total) => {
        log(`  ${name} ${Math.floor(got / total * 100)}% (${formatMb(got)} / ${formatMb(total)})`);
      }, { timeoutMs: 60000 });
      const hash = sha256File(part);
      if (hash !== info.sha256) {
        throw new Error(`SHA-256 ${name} tidak cocok. Dapat ${hash}, harus ${info.sha256}.`);
      }
      import_node_fs4.default.renameSync(part, dest);
      log(`model ${name} siap`);
    } catch (err) {
      import_node_fs4.default.rmSync(part, { force: true });
      throw new Error(`Gagal menyiapkan model ${name}: ${err.message}
Coba unduh manual dari ${info.url} ke ${dest}`);
    }
  }
}
async function getSessions({ log = () => {} } = {}) {
  if (!sessionCache) {
    ort.env.logLevel = "error";
    await ensureModels({ log });
    const dir = modelsDir();
    const modnetPath = import_node_path4.default.join(dir, MODELS.modnet.file);
    const esrPath = import_node_path4.default.join(dir, MODELS.realesr.file);
    if (!import_node_fs4.default.existsSync(modnetPath) || !import_node_fs4.default.existsSync(esrPath)) {
      throw new Error("Model belum lengkap. Jalankan: node poster.mjs models");
    }
    sessionCache = (async () => {
      const modnet = await ort.InferenceSession.create(modnetPath, { executionProviders: ["cpu"] });
      const esr = await ort.InferenceSession.create(esrPath, { executionProviders: ["cpu"] });
      return { modnet, esr };
    })();
  }
  return sessionCache;
}
async function loadImageCanvas(filePath, { maxSide = 2000 } = {}) {
  let img;
  try {
    img = await import_canvas.loadImage(filePath);
  } catch (err) {
    throw new Error(`Gagal membuka gambar ${filePath}: ${err.message}`);
  }
  const scale = Math.min(1, maxSide / Math.max(img.width, img.height));
  const w = Math.max(1, Math.round(img.width * scale));
  const h = Math.max(1, Math.round(img.height * scale));
  const canvas = import_canvas.createCanvas(w, h);
  const ctx = canvas.getContext("2d");
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(img, 0, 0, w, h);
  return { canvas, originalWidth: img.width, originalHeight: img.height };
}
function sharpenCanvas(canvas, { amount = 0.55 } = {}) {
  const { width: w, height: h } = canvas;
  const ctx = canvas.getContext("2d");
  const img = ctx.getImageData(0, 0, w, h);
  const src = new Uint8ClampedArray(img.data);
  const dst = img.data;
  for (let y = 1;y < h - 1; y++) {
    for (let x = 1;x < w - 1; x++) {
      const i = (y * w + x) * 4;
      for (let c = 0;c < 3; c++) {
        const p = i + c;
        const blur = (src[p - w * 4 - 4] + 2 * src[p - w * 4] + src[p - w * 4 + 4] + 2 * src[p - 4] + 4 * src[p] + 2 * src[p + 4] + src[p + w * 4 - 4] + 2 * src[p + w * 4] + src[p + w * 4 + 4]) / 16;
        dst[p] = clamp(src[p] + amount * (src[p] - blur), 0, 255);
      }
    }
  }
  ctx.putImageData(img, 0, 0);
  return canvas;
}
function modelDims(w, h) {
  const scale = 512 / Math.min(w, h);
  let iw = Math.max(32, Math.round(w * scale / 32) * 32);
  let ih = Math.max(32, Math.round(h * scale / 32) * 32);
  const maxDim = 1024;
  if (Math.max(iw, ih) > maxDim) {
    const f = maxDim / Math.max(iw, ih);
    iw = Math.max(32, Math.floor(iw * f / 32) * 32);
    ih = Math.max(32, Math.floor(ih * f / 32) * 32);
  }
  return { iw, ih };
}
function fillMatteHoles(alpha, w, h, maxFraction = 0.012) {
  const n = w * h;
  const seen = new Uint8Array(n);
  const stack = [];
  const open = (i) => alpha[i] < 250;
  const floodFrom = (start) => {
    seen[start] = 1;
    stack.push(start);
    while (stack.length) {
      const i = stack.pop();
      const x = i % w;
      const y = i / w | 0;
      if (x > 0 && !seen[i - 1] && open(i - 1)) {
        seen[i - 1] = 1;
        stack.push(i - 1);
      }
      if (x < w - 1 && !seen[i + 1] && open(i + 1)) {
        seen[i + 1] = 1;
        stack.push(i + 1);
      }
      if (y > 0 && !seen[i - w] && open(i - w)) {
        seen[i - w] = 1;
        stack.push(i - w);
      }
      if (y < h - 1 && !seen[i + w] && open(i + w)) {
        seen[i + w] = 1;
        stack.push(i + w);
      }
    }
  };
  for (let x = 0;x < w; x++) {
    if (!seen[x] && open(x))
      floodFrom(x);
    const b = (h - 1) * w + x;
    if (!seen[b] && open(b))
      floodFrom(b);
  }
  for (let y = 0;y < h; y++) {
    const l = y * w;
    if (!seen[l] && open(l))
      floodFrom(l);
    const r = l + w - 1;
    if (!seen[r] && open(r))
      floodFrom(r);
  }
  const maxArea = Math.max(1, Math.floor(n * maxFraction));
  for (let i = 0;i < n; i++) {
    if (seen[i] || !open(i))
      continue;
    const comp = [i];
    seen[i] = 1;
    for (let k = 0;k < comp.length; k++) {
      const j = comp[k];
      const x = j % w;
      const y = j / w | 0;
      if (x > 0 && !seen[j - 1] && open(j - 1)) {
        seen[j - 1] = 1;
        comp.push(j - 1);
      }
      if (x < w - 1 && !seen[j + 1] && open(j + 1)) {
        seen[j + 1] = 1;
        comp.push(j + 1);
      }
      if (y > 0 && !seen[j - w] && open(j - w)) {
        seen[j - w] = 1;
        comp.push(j - w);
      }
      if (y < h - 1 && !seen[j + w] && open(j + w)) {
        seen[j + w] = 1;
        comp.push(j + w);
      }
    }
    if (comp.length <= maxArea)
      for (const j of comp)
        alpha[j] = 255;
  }
  return alpha;
}
async function runModnet(photoCanvas, sessions) {
  const sw = photoCanvas.width;
  const sh = photoCanvas.height;
  const { iw, ih } = modelDims(sw, sh);
  const small = import_canvas.createCanvas(iw, ih);
  const sctx = small.getContext("2d");
  sctx.imageSmoothingEnabled = true;
  sctx.imageSmoothingQuality = "high";
  sctx.drawImage(photoCanvas, 0, 0, iw, ih);
  const pixels = sctx.getImageData(0, 0, iw, ih).data;
  const n = iw * ih;
  const plane = new Float32Array(3 * n);
  for (let i = 0;i < n; i++) {
    plane[i] = (pixels[i * 4] / 255 - 0.5) / 0.5;
    plane[n + i] = (pixels[i * 4 + 1] / 255 - 0.5) / 0.5;
    plane[2 * n + i] = (pixels[i * 4 + 2] / 255 - 0.5) / 0.5;
  }
  const feeds = { input: new ort.Tensor("float32", plane, [1, 3, ih, iw]) };
  const out = await sessions.modnet.run(feeds);
  const alpha = out.output.data;
  const dims = out.output.dims;
  const outW = dims[dims.length - 1];
  const outH = dims[dims.length - 2];
  const smallMatte = import_canvas.createCanvas(outW, outH);
  const mctx = smallMatte.getContext("2d");
  const mimg = mctx.createImageData(outW, outH);
  const alpha8 = new Uint8Array(outW * outH);
  for (let i = 0;i < outW * outH; i++) {
    const raw = Number.isFinite(alpha[i]) ? alpha[i] : 0;
    const a = smoothstep(0.03, 0.94, clamp(raw, 0, 1));
    alpha8[i] = Math.round(a * 255);
  }
  fillMatteHoles(alpha8, outW, outH);
  let solid = 0;
  for (let i = 0;i < outW * outH; i++) {
    const a = alpha8[i];
    if (a > 127)
      solid++;
    mimg.data[i * 4] = 255;
    mimg.data[i * 4 + 1] = 255;
    mimg.data[i * 4 + 2] = 255;
    mimg.data[i * 4 + 3] = a;
  }
  mctx.putImageData(mimg, 0, 0);
  const matte = import_canvas.createCanvas(sw, sh);
  const fctx = matte.getContext("2d");
  fctx.imageSmoothingEnabled = true;
  fctx.imageSmoothingQuality = "high";
  fctx.drawImage(smallMatte, 0, 0, sw, sh);
  const cutout = import_canvas.createCanvas(sw, sh);
  const cctx = cutout.getContext("2d");
  cctx.drawImage(photoCanvas, 0, 0);
  cctx.globalCompositeOperation = "destination-in";
  cctx.imageSmoothingEnabled = true;
  cctx.imageSmoothingQuality = "high";
  cctx.drawImage(matte, 0, 0);
  cctx.globalCompositeOperation = "source-over";
  const coverage = solid / (outW * outH);
  const found = coverage >= 0.012 && coverage <= 0.985;
  return { cutout, matte, coverage, found };
}
async function enhanceHd(canvas, { sessions, log = () => {}, maxInputSide = 512, tile = 128, overlap = 12 } = {}) {
  const { width: srcW, height: srcH } = canvas;
  const s = Math.min(1, maxInputSide / Math.max(srcW, srcH));
  const iw = Math.max(32, Math.round(srcW * s));
  const ih = Math.max(32, Math.round(srcH * s));
  const input = import_canvas.createCanvas(iw, ih);
  const ictx = input.getContext("2d");
  ictx.imageSmoothingEnabled = true;
  ictx.imageSmoothingQuality = "high";
  ictx.drawImage(canvas, 0, 0, iw, ih);
  const pixels = ictx.getImageData(0, 0, iw, ih).data;
  const out = import_canvas.createCanvas(iw * 4, ih * 4);
  const octx = out.getContext("2d");
  const step = Math.max(16, tile - overlap);
  const nx = Math.max(1, Math.ceil(iw / step));
  const ny = Math.max(1, Math.ceil(ih / step));
  const total = nx * ny;
  let done = 0;
  log(`HD upscale ${iw}x${ih} -> ${iw * 4}x${ih * 4} (${total} tile, bisa lama di CPU)…`);
  for (let ty = 0;ty < ny; ty++) {
    for (let tx = 0;tx < nx; tx++) {
      const sx = tx * step;
      const sy = ty * step;
      const tw = Math.min(tile, iw - sx);
      const th = Math.min(tile, ih - sy);
      const n = tw * th;
      const plane = new Float32Array(3 * n);
      for (let y = 0;y < th; y++) {
        for (let x = 0;x < tw; x++) {
          const pi = ((sy + y) * iw + (sx + x)) * 4;
          const ti = y * tw + x;
          plane[ti] = pixels[pi] / 255;
          plane[n + ti] = pixels[pi + 1] / 255;
          plane[2 * n + ti] = pixels[pi + 2] / 255;
        }
      }
      const feeds = { input: new ort.Tensor("float32", plane, [1, 3, th, tw]) };
      const result = await sessions.esr.run(feeds);
      const data = result.output.data;
      const od = result.output.dims;
      const ow = od[od.length - 1];
      const oh = od[od.length - 2];
      const on = ow * oh;
      const tileCanvas = import_canvas.createCanvas(ow, oh);
      const tctx = tileCanvas.getContext("2d");
      const timg = tctx.createImageData(ow, oh);
      for (let i = 0;i < on; i++) {
        timg.data[i * 4] = Math.round(clamp(data[i], 0, 1) * 255);
        timg.data[i * 4 + 1] = Math.round(clamp(data[on + i], 0, 1) * 255);
        timg.data[i * 4 + 2] = Math.round(clamp(data[2 * on + i], 0, 1) * 255);
        timg.data[i * 4 + 3] = 255;
      }
      tctx.putImageData(timg, 0, 0);
      const cropL = tx === 0 ? 0 : overlap * 4;
      const cropT = ty === 0 ? 0 : overlap * 4;
      octx.drawImage(tileCanvas, cropL, cropT, ow - cropL, oh - cropT, Math.round((sx + cropL / 4) * 4), Math.round((sy + cropT / 4) * 4), ow - cropL, oh - cropT);
      done++;
      if (done % Math.max(1, Math.floor(total / 5)) === 0 || done === total) {
        log(`  HD ${done}/${total} tile`);
      }
    }
  }
  return out;
}
async function preparePhoto({ photoPath, cutout = true, enhance = "sharp", log = () => {} } = {}) {
  const sessions = cutout || enhance === "hd" ? await getSessions({ log }) : null;
  let { canvas: photoCanvas } = await loadImageCanvas(photoPath, { maxSide: 2000 });
  if (enhance === "sharp") {
    sharpenCanvas(photoCanvas, { amount: 0.55 });
  } else if (enhance === "hd") {
    const up = await enhanceHd(photoCanvas, { sessions, log });
    const s = Math.min(1, 2000 / Math.max(up.width, up.height));
    const capped = import_canvas.createCanvas(Math.round(up.width * s), Math.round(up.height * s));
    const cctx = capped.getContext("2d");
    cctx.imageSmoothingEnabled = true;
    cctx.imageSmoothingQuality = "high";
    cctx.drawImage(up, 0, 0, capped.width, capped.height);
    photoCanvas = capped;
  }
  let cutoutCanvas = null;
  let found = false;
  let coverage = 0;
  if (cutout) {
    log("memotong latar (MODNet)…");
    const r = await runModnet(photoCanvas, sessions);
    coverage = r.coverage;
    if (r.found) {
      cutoutCanvas = r.cutout;
      found = true;
      log(`latar terpotong (objek ${(coverage * 100).toFixed(0)}%)`);
    } else {
      log("orang tidak terlihat; foto dipakai utuh sebagai latar");
    }
  }
  return { photoCanvas, cutoutCanvas, found, coverage };
}
var import_node_fs4, import_node_path4, import_node_crypto, import_canvas, ort, sessionCache = null;
var init_models = __esm(() => {
  init_runtime();
  init_model_info();
  init_net();
  import_node_fs4 = __toESM(require("node:fs"), 1);
  import_node_path4 = __toESM(require("node:path"), 1);
  import_node_crypto = __toESM(require("node:crypto"), 1);
  import_canvas = globalThis.__POSTER_REQUIRE__("@napi-rs/canvas");
  ort = __toESM(globalThis.__POSTER_REQUIRE__("onnxruntime-node"), 1);
});

// src/fonts.mjs
function sha256File2(file) {
  return import_node_crypto2.default.createHash("sha256").update(import_node_fs5.default.readFileSync(file)).digest("hex");
}
async function ensureFonts({ log = () => {} } = {}) {
  const fontDir = fontsDir();
  let missing = [];
  for (const meta of Object.values(FILES)) {
    const full = import_node_path5.default.join(fontDir, meta.file);
    if (!import_node_fs5.default.existsSync(full) || sha256File2(full) !== meta.sha256)
      missing.push(meta);
  }
  if (!missing.length)
    return true;
  try {
    import_node_fs5.default.mkdirSync(fontDir, { recursive: true });
  } catch (err) {
    log(`gagal membuat folder font ${fontDir}: ${err.message}; memakai font sistem`);
    return false;
  }
  for (const meta of missing) {
    const full = import_node_path5.default.join(fontDir, meta.file);
    const part = `${full}.part`;
    try {
      log(`mengunduh font ${meta.file}…`);
      import_node_fs5.default.rmSync(part, { force: true });
      await downloadFile(`${FONT_BASE_URL}${meta.file}`, part, undefined, { timeoutMs: 15000 });
      const hash = sha256File2(part);
      if (hash !== meta.sha256)
        throw new Error(`SHA-256 tidak cocok (${hash})`);
      import_node_fs5.default.renameSync(part, full);
    } catch (err) {
      import_node_fs5.default.rmSync(part, { force: true });
      log(`gagal mengunduh font ${meta.file}: ${err.message}; memakai font sistem`);
      return false;
    }
  }
  return true;
}
function registerFonts() {
  if (registered)
    return FONT;
  registered = true;
  const fontDir = fontsDir();
  for (const [weight, meta] of Object.entries(FILES)) {
    const full = import_node_path5.default.join(fontDir, meta.file);
    const alias = ALIASES[weight];
    if (import_node_fs5.default.existsSync(full)) {
      try {
        import_canvas2.GlobalFonts.registerFromPath(full, alias);
        FONT[weight] = alias;
        continue;
      } catch {}
    }
    FONT[weight] = "DejaVu Sans";
  }
  const fallback = "/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf";
  if (import_node_fs5.default.existsSync(fallback)) {
    try {
      import_canvas2.GlobalFonts.registerFromPath(fallback, "PL Fallback");
    } catch {}
  }
  return FONT;
}
var import_node_fs5, import_node_path5, import_node_crypto2, import_canvas2, FONT_BASE_URL = "https://raw.githubusercontent.com/tokotype/PlusJakartaSans/master/fonts/ttf/", FILES, ALIASES, FONT, registered = false, fontStr = (weight, size) => `${size}px "${FONT[weight] || FONT.regular}"`;
var init_fonts = __esm(() => {
  init_runtime();
  init_net();
  import_node_fs5 = __toESM(require("node:fs"), 1);
  import_node_path5 = __toESM(require("node:path"), 1);
  import_node_crypto2 = __toESM(require("node:crypto"), 1);
  import_canvas2 = globalThis.__POSTER_REQUIRE__("@napi-rs/canvas");
  FILES = {
    regular: {
      file: "PlusJakartaSans-Regular.ttf",
      sha256: "bd6276d4060e3b1ebc45047469e0bb86b08f301ba681cdf1ceb6245ea10478d2"
    },
    medium: {
      file: "PlusJakartaSans-Medium.ttf",
      sha256: "c77bab757d7402ec6d9341d5f7ddaafb2474e17026792697ba4624c7dc89caf7"
    },
    semibold: {
      file: "PlusJakartaSans-SemiBold.ttf",
      sha256: "65dbcedb6596a41c30869729eb31cb57d1f5edfe365684314bba8a1994eaa4cb"
    },
    bold: {
      file: "PlusJakartaSans-Bold.ttf",
      sha256: "5f5342ef76862b5b5365d1dff1a667629dfa484e388dd602552f647219c3870f"
    }
  };
  ALIASES = {
    regular: "PJS Regular",
    medium: "PJS Medium",
    semibold: "PJS SemiBold",
    bold: "PJS Bold"
  };
  FONT = { ...ALIASES };
});

// src/color.mjs
function gradeLightColor(grade) {
  switch (grade) {
    case "golden":
      return "#ffd7a3";
    case "bluehour":
      return "#b7d0ff";
    case "faded":
      return "#ffe3c2";
    case "mono":
      return "#f2f4ff";
    case "vivid":
      return "#fff4e6";
    default:
      return "#fff1dc";
  }
}
function gradeAmbientColor(grade) {
  switch (grade) {
    case "golden":
      return "#ff9e57";
    case "bluehour":
      return "#5b8cff";
    case "faded":
      return "#c9a88c";
    case "mono":
      return "#cfd4e6";
    case "vivid":
      return "#ff7d8f";
    default:
      return "#9fb6ff";
  }
}
function saturate(r, g, b, sat) {
  const lum = 0.2126 * r + 0.7152 * g + 0.0722 * b;
  return [lum + (r - lum) * sat, lum + (g - lum) * sat, lum + (b - lum) * sat];
}
function applyGrade(canvas, grade = "natural") {
  if (!grade || grade === "none")
    return canvas;
  const ctx = canvas.getContext("2d");
  const { width: w, height: h } = canvas;
  const img = ctx.getImageData(0, 0, w, h);
  const d = img.data;
  for (let i = 0;i < d.length; i += 4) {
    if (d[i + 3] === 0)
      continue;
    let r = d[i] / 255;
    let g = d[i + 1] / 255;
    let b = d[i + 2] / 255;
    const lum = 0.2126 * r + 0.7152 * g + 0.0722 * b;
    if (grade === "mono") {
      let v = lum;
      v = 0.5 + (v - 0.5) * 1.3;
      v = clamp(v);
      v = Math.pow(v, 1.14);
      r = v * 0.985 + 0.004;
      g = v * 0.997 + 0.006;
      b = v * 1.022 + 0.014;
    } else if (grade === "golden") {
      [r, g, b] = saturate(r, g, b, 1.1);
      r = (r - 0.5) * 1.07 + 0.5;
      g = (g - 0.5) * 1.06 + 0.5;
      b = (b - 0.5) * 1.03 + 0.5;
      r = r * 1.08 + 0.018;
      g = g * 1.025 + 0.012;
      b = b * 0.9;
      r += (lum - 0.5) * 0.05;
    } else if (grade === "bluehour") {
      [r, g, b] = saturate(r, g, b, 0.88);
      r = (r - 0.5) * 1.1 + 0.5;
      g = (g - 0.5) * 1.09 + 0.5;
      b = (b - 0.5) * 1.1 + 0.5;
      r = r * 0.87 - 0.005;
      g = g * 0.97;
      b = b * 1.13 + 0.035;
      r += (1 - lum) * 0.015;
      b += (1 - lum) * 0.035;
    } else if (grade === "vivid") {
      [r, g, b] = saturate(r, g, b, 1.36);
      r = (r - 0.5) * 1.14 + 0.5;
      g = (g - 0.5) * 1.14 + 0.5;
      b = (b - 0.5) * 1.14 + 0.5;
      r += 0.015 * (1 - lum);
      b += 0.015 * (1 - lum);
    } else if (grade === "faded") {
      [r, g, b] = saturate(r, g, b, 0.82);
      r = 0.068 + r * 0.88 + (lum - 0.5) * 0.02;
      g = 0.064 + g * 0.875;
      b = 0.075 + b * 0.86;
    } else {
      [r, g, b] = saturate(r, g, b, 1.05);
      r = (r - 0.5) * 1.055 + 0.5;
      g = (g - 0.5) * 1.05 + 0.5;
      b = (b - 0.5) * 1.05 + 0.5;
      r += 0.012 * lum;
      g += 0.006 * lum;
      b -= 0.01 * lum;
    }
    d[i] = clamp(r, 0, 1) * 255;
    d[i + 1] = clamp(g, 0, 1) * 255;
    d[i + 2] = clamp(b, 0, 1) * 255;
  }
  ctx.putImageData(img, 0, 0);
  return canvas;
}
function colorDistance(a, b) {
  const A = hexToRgb(a);
  const B = hexToRgb(b);
  return Math.hypot(A.r - B.r, A.g - B.g, A.b - B.b);
}
function extractColors(canvas, max = 4) {
  const sample = import_canvas3.createCanvas(64, 64);
  const sctx = sample.getContext("2d");
  sctx.imageSmoothingEnabled = true;
  sctx.imageSmoothingQuality = "high";
  sctx.drawImage(canvas, 0, 0, 64, 64);
  const d = sctx.getImageData(0, 0, 64, 64).data;
  const buckets = new Map;
  for (let i = 0;i < d.length; i += 4) {
    if (d[i + 3] < 200)
      continue;
    const r = d[i], g = d[i + 1], b = d[i + 2];
    const lum = (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;
    if (lum < 0.07 || lum > 0.96)
      continue;
    const key = r >> 4 << 8 | g >> 4 << 4 | b >> 4;
    let e = buckets.get(key);
    if (!e) {
      e = { n: 0, r: 0, g: 0, b: 0 };
      buckets.set(key, e);
    }
    e.n++;
    e.r += r;
    e.g += g;
    e.b += b;
  }
  const ranked = [];
  for (const e of buckets.values()) {
    const hex = rgbToHex(e.r / e.n, e.g / e.n, e.b / e.n);
    const sat = saturationOf(hex);
    const lum = luminance(hex);
    const score = e.n * (0.45 + sat * 1.7) * (0.45 + lum * 0.9);
    ranked.push({ hex, score });
  }
  ranked.sort((a, b) => b.score - a.score);
  const picked = [];
  for (const c of ranked) {
    if (picked.length >= max)
      break;
    if (picked.every((p) => colorDistance(p, c.hex) >= 54))
      picked.push(c.hex);
  }
  if (!picked.length)
    picked.push("#7f8ea3");
  return picked;
}
function normalizeAccent(hex, fallback = "#7d8da8") {
  if (!hex)
    return fallback;
  const lum = luminance(hex);
  const sat = saturationOf(hex);
  if (lum < 0.18)
    return rgbToHex(...Object.values(hexToRgb(hex)).map((v) => clamp(v + 58, 0, 255)));
  if (sat < 0.14)
    return fallback;
  return hex;
}
var import_canvas3;
var init_color = __esm(() => {
  import_canvas3 = globalThis.__POSTER_REQUIRE__("@napi-rs/canvas");
});

// src/layouts.mjs
function resolveLayoutName(requested, count, ratio) {
  if (requested && requested !== "auto")
    return requested;
  if (count === 1)
    return "hero";
  if (count === 2)
    return "halo";
  if (count >= 4 && ratio === "16:9")
    return "grid";
  return "pile";
}
function subjectFor(name, ratio, count) {
  const landscape = ratio === "16:9";
  const square = ratio === "1:1";
  const feed = ratio === "4:5";
  if (name === "hero") {
    return { cx: landscape ? 0.67 : 0.65, bottom: 1.03, height: square ? 0.98 : 0.99 };
  }
  if (name === "pile" || name === "grid") {
    const base = name === "grid" ? 0.94 : 0.94;
    return { cx: 0.5, bottom: 1.025, height: square ? base + 0.02 : landscape ? 0.99 : base };
  }
  const height = landscape ? 0.99 : square ? 1.04 : feed ? 0.99 : 1.02;
  const cx = count === 1 ? 0.6 : count >= 3 ? landscape ? 0.56 : 0.54 : 0.5;
  return { cx, bottom: 1.025, height };
}
function rawCards(name, count, unit) {
  if (name === "halo") {
    return HALO[count].cards.map((c) => ({ ...c }));
  }
  if (name === "hero") {
    const main = {
      x: 0.34,
      y: 0.5,
      w: count === 1 ? 0.55 : 0.52,
      rot: -4,
      z: "front"
    };
    if (count === 1)
      return [main];
    return [main, ...HERO_EXTRAS.slice(0, count - 1).map((c) => ({ ...c }))];
  }
  if (name === "pile") {
    return PILE[count].cards.map((c) => ({ ...c }));
  }
  if (count === 1) {
    return [{ x: 0.34, y: 0.5, w: 0.52, rot: -5, z: "back" }];
  }
  const cols = 2;
  const rows = Math.ceil(count / cols);
  const wFactor = count <= 2 ? 0.4 : count <= 4 ? 0.355 : 0.3;
  const ys = rows === 1 ? [0.36] : rows === 2 ? [0.26, 0.61] : [0.19, 0.45, 0.71];
  const xs = cols === 2 ? [0.29, 0.71] : [0.5];
  const cards = [];
  for (let i = 0;i < count; i++) {
    const row = Math.floor(i / cols);
    const col = i % cols;
    const isLastOdd = count % 2 === 1 && i === count - 1;
    const x = isLastOdd ? 0.5 : xs[col];
    const y = ys[Math.min(row, ys.length - 1)];
    const tilt = (col === 0 ? -1 : 1) * (isLastOdd ? 1 : 1) * ([4, 5, 3][row] ?? 4);
    cards.push({ x, y, w: wFactor, rot: tilt, z: "back" });
  }
  return cards;
}
function computeLayout({ layout, count, ratio, width: w, height: h, seed = 1 }) {
  const name = resolveLayoutName(layout, count, ratio);
  const unit = Math.min(w, h);
  const margin = Math.max(8, unit * 0.012);
  const subjBase = name === "halo" || name === "hero" ? subjectFor(name, ratio, count) : subjectFor(name, ratio, count);
  const subject = { ...subjBase };
  if (name === "halo" && HALO[count]) {
    subject.cx = HALO[count].subject.cx;
    subject.bottom = HALO[count].subject.bottom;
    subject.height = HALO[count].subject.height;
  }
  if (name === "pile" && PILE[count]) {
    subject.cx = PILE[count].subject.cx;
    subject.bottom = PILE[count].subject.bottom;
    subject.height = PILE[count].subject.height;
  }
  const raw = rawCards(name, count, unit);
  const cards = raw.map((c, i) => {
    let cw = c.w * unit;
    let ch = cw * CARD_ASPECT;
    const rad = Math.abs(c.rot) * Math.PI / 180;
    const halfW = cw / 2 * Math.cos(rad) + ch / 2 * Math.sin(rad);
    const halfH = cw / 2 * Math.sin(rad) + ch / 2 * Math.cos(rad);
    const maxW = w / 2 - margin;
    const maxH = h / 2 - margin;
    const fit = Math.min(1, maxW / halfW, maxH / halfH);
    if (fit < 1) {
      cw *= fit;
      ch *= fit;
    }
    const rx = cw / 2 * Math.cos(rad) + ch / 2 * Math.sin(rad);
    const ry = cw / 2 * Math.sin(rad) + ch / 2 * Math.cos(rad);
    const cx = Math.max(rx + margin, Math.min(w - rx - margin, c.x * w));
    const cy = Math.max(ry + margin, Math.min(h - ry - margin, c.y * h));
    const rnd = rngFor(seed, `${name}:${count}:${i}`);
    const baseAmp = Math.max(8, cw * 0.04);
    return {
      index: i,
      cx,
      cy,
      width: cw,
      height: ch,
      rotation: c.rot,
      z: c.z,
      phase: rnd() * Math.PI * 2,
      floatY: baseAmp * (0.7 + rnd() * 0.65),
      floatX: baseAmp * (0.22 + rnd() * 0.25),
      rotAmp: 0.7 + rnd() * 1.15,
      speed: 0.55 + rnd() * 0.4,
      enterDelay: 0.22 + i * 0.14,
      enterFromY: 46 + rnd() * 20
    };
  });
  return { name, requested: layout, ratio, width: w, height: h, subject, cards };
}
var CARD_ASPECT = 1.58, HALO, HERO_EXTRAS, PILE;
var init_layouts = __esm(() => {
  HALO = {
    1: {
      subject: { cx: 0.6, bottom: 1.025, height: 1.02 },
      cards: [{ x: 0.34, y: 0.5, w: 0.47, rot: -7, z: "back" }]
    },
    2: {
      subject: { cx: 0.5, bottom: 1.025, height: 1.02 },
      cards: [
        { x: 0.255, y: 0.49, w: 0.44, rot: -8, z: "back" },
        { x: 0.745, y: 0.47, w: 0.43, rot: 7, z: "back" }
      ]
    },
    3: {
      subject: { cx: 0.54, bottom: 1.025, height: 1.02 },
      cards: [
        { x: 0.235, y: 0.35, w: 0.385, rot: -8, z: "back" },
        { x: 0.79, y: 0.36, w: 0.375, rot: 7.5, z: "back" },
        { x: 0.24, y: 0.795, w: 0.325, rot: -4, z: "front" }
      ]
    },
    4: {
      subject: { cx: 0.54, bottom: 1.025, height: 1.02 },
      cards: [
        { x: 0.225, y: 0.36, w: 0.36, rot: -9, z: "back" },
        { x: 0.775, y: 0.37, w: 0.36, rot: 8, z: "back" },
        { x: 0.24, y: 0.74, w: 0.34, rot: -5, z: "front" },
        { x: 0.76, y: 0.75, w: 0.34, rot: 5, z: "front" }
      ]
    },
    5: {
      subject: { cx: 0.54, bottom: 1.025, height: 1.02 },
      cards: [
        { x: 0.215, y: 0.34, w: 0.33, rot: -9, z: "back" },
        { x: 0.785, y: 0.35, w: 0.33, rot: 8, z: "back" },
        { x: 0.22, y: 0.7, w: 0.31, rot: -6, z: "front" },
        { x: 0.78, y: 0.71, w: 0.31, rot: 5, z: "front" },
        { x: 0.5, y: 0.85, w: 0.27, rot: 1, z: "front" }
      ]
    }
  };
  HERO_EXTRAS = [
    { x: 0.76, y: 0.21, w: 0.33, rot: 9, z: "back" },
    { x: 0.22, y: 0.81, w: 0.31, rot: -7, z: "back" },
    { x: 0.82, y: 0.72, w: 0.3, rot: 6, z: "back" },
    { x: 0.2, y: 0.2, w: 0.29, rot: -10, z: "back" }
  ];
  PILE = {
    1: {
      subject: { cx: 0.6, bottom: 1.025, height: 0.98 },
      cards: [{ x: 0.34, y: 0.5, w: 0.55, rot: -4, z: "front" }]
    },
    2: {
      subject: { cx: 0.5, bottom: 1.025, height: 0.95 },
      cards: [
        { x: 0.25, y: 0.66, w: 0.45, rot: -8, z: "front" },
        { x: 0.75, y: 0.33, w: 0.43, rot: 7, z: "back" }
      ]
    },
    3: {
      subject: { cx: 0.5, bottom: 1.025, height: 0.94 },
      cards: [
        { x: 0.23, y: 0.31, w: 0.4, rot: -9, z: "back" },
        { x: 0.77, y: 0.61, w: 0.42, rot: 6, z: "front" },
        { x: 0.25, y: 0.79, w: 0.34, rot: -5, z: "front" }
      ]
    },
    4: {
      subject: { cx: 0.5, bottom: 1.025, height: 0.93 },
      cards: [
        { x: 0.22, y: 0.27, w: 0.36, rot: -9, z: "back" },
        { x: 0.78, y: 0.27, w: 0.36, rot: 8, z: "back" },
        { x: 0.24, y: 0.72, w: 0.39, rot: -5, z: "front" },
        { x: 0.76, y: 0.72, w: 0.39, rot: 5, z: "front" }
      ]
    },
    5: {
      subject: { cx: 0.5, bottom: 1.025, height: 0.93 },
      cards: [
        { x: 0.22, y: 0.26, w: 0.34, rot: -9, z: "back" },
        { x: 0.78, y: 0.26, w: 0.34, rot: 8, z: "back" },
        { x: 0.23, y: 0.69, w: 0.36, rot: -6, z: "front" },
        { x: 0.77, y: 0.69, w: 0.36, rot: 5, z: "front" },
        { x: 0.5, y: 0.85, w: 0.27, rot: 1, z: "front" }
      ]
    }
  };
});

// src/cards.mjs
async function loadCoverCanvas(file) {
  if (!file)
    return null;
  let img;
  try {
    img = await import_canvas4.loadImage(file);
  } catch (err) {
    throw new Error(`Gagal membuka cover ${file}: ${err.message}`);
  }
  const side = 640;
  const s = Math.min(1, side / Math.max(img.width, img.height));
  const w = Math.max(1, Math.round(img.width * s));
  const h = Math.max(1, Math.round(img.height * s));
  const c = import_canvas4.createCanvas(w, h);
  const ctx = c.getContext("2d");
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(img, 0, 0, w, h);
  return c;
}
function drawProceduralCover(ctx, x, y, w, h, accent, seed) {
  const rnd = rngFor(hashString(`${seed}:${accent}`), "cover");
  ctx.save();
  roundRectPath(ctx, x, y, w, h, Math.min(w, h) * 0.11);
  ctx.clip();
  const base = ctx.createLinearGradient(x, y, x + w, y + h);
  const dark = mixHex(accent, "#0b0c12", 0.62);
  const deep = mixHex(accent, "#05060a", 0.86);
  base.addColorStop(0, mixHex(accent, "#ffffff", 0.12));
  base.addColorStop(0.5, dark);
  base.addColorStop(1, deep);
  ctx.fillStyle = base;
  ctx.fillRect(x, y, w, h);
  const ox = x + w * (0.3 + rnd() * 0.4);
  const oy = y + h * (0.34 + rnd() * 0.22);
  const rad = w * (0.24 + rnd() * 0.12);
  const orb = ctx.createRadialGradient(ox - rad * 0.25, oy - rad * 0.25, rad * 0.05, ox, oy, rad);
  orb.addColorStop(0, rgba(mixHex(accent, "#ffffff", 0.72), 0.95));
  orb.addColorStop(0.55, rgba(mixHex(accent, "#ffffff", 0.2), 0.75));
  orb.addColorStop(1, rgba(accent, 0));
  ctx.fillStyle = orb;
  ctx.beginPath();
  ctx.arc(ox, oy, rad * 1.25, 0, Math.PI * 2);
  ctx.fill();
  for (let i = 0;i < 7; i++) {
    const ry = y + h * (0.56 + i * 0.062);
    ctx.fillStyle = rgba(i % 2 ? "#05060a" : mixHex(accent, "#ffffff", 0.25), i % 2 ? 0.34 : 0.2);
    ctx.beginPath();
    ctx.ellipse(x + w * 0.5, ry, w * 0.8, h * 0.03 + i * 1.1, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.strokeStyle = rgba("#ffffff", 0.5);
  ctx.lineWidth = Math.max(1, w * 0.008);
  ctx.beginPath();
  ctx.arc(ox, oy, rad * 0.72, -0.4, Math.PI * 1.15);
  ctx.stroke();
  ctx.strokeStyle = rgba(accent, 0.55);
  ctx.beginPath();
  ctx.arc(ox, oy, rad * 0.92, 0.9, Math.PI * 1.9);
  ctx.stroke();
  const v = ctx.createRadialGradient(x + w / 2, y + h / 2, w * 0.2, x + w / 2, y + h / 2, w * 0.72);
  v.addColorStop(0, "rgba(0,0,0,0)");
  v.addColorStop(1, "rgba(0,0,0,0.42)");
  ctx.fillStyle = v;
  ctx.fillRect(x, y, w, h);
  ctx.restore();
}
function drawCoverImage(ctx, cover, x, y, w, h, radius) {
  ctx.save();
  roundRectPath(ctx, x, y, w, h, radius);
  ctx.clip();
  if (cover) {
    const s = Math.max(w / cover.width, h / cover.height);
    const sw = w / s;
    const sh = h / s;
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(cover, (cover.width - sw) / 2, (cover.height - sh) / 2, sw, sh, x, y, w, h);
  }
  const gloss = ctx.createLinearGradient(0, y, 0, y + h * 0.42);
  gloss.addColorStop(0, "rgba(255,255,255,0.16)");
  gloss.addColorStop(1, "rgba(255,255,255,0)");
  ctx.fillStyle = gloss;
  ctx.fillRect(x, y, w, h * 0.42);
  const shade = ctx.createLinearGradient(0, y + h * 0.62, 0, y + h);
  shade.addColorStop(0, "rgba(0,0,0,0)");
  shade.addColorStop(1, "rgba(0,0,0,0.28)");
  ctx.fillStyle = shade;
  ctx.fillRect(x, y + h * 0.62, w, h * 0.38);
  ctx.restore();
  ctx.save();
  roundRectPath(ctx, x + 0.75, y + 0.75, w - 1.5, h - 1.5, radius);
  ctx.strokeStyle = "rgba(255,255,255,0.2)";
  ctx.lineWidth = 1.5;
  ctx.stroke();
  ctx.restore();
}
function drawPrev(ctx, cx, cy, s) {
  ctx.beginPath();
  ctx.roundRect(cx - s * 0.72, cy - s * 0.52, s * 0.2, s * 1.04, s * 0.08);
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(cx + s * 0.56, cy - s * 0.56);
  ctx.lineTo(cx + s * 0.56, cy + s * 0.56);
  ctx.lineTo(cx - s * 0.42, cy);
  ctx.closePath();
  ctx.fill();
}
function drawNext(ctx, cx, cy, s) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(-1, 1);
  drawPrev(ctx, 0, 0, s);
  ctx.restore();
}
function drawPause(ctx, cx, cy, s) {
  ctx.beginPath();
  ctx.roundRect(cx - s * 0.34, cy - s * 0.5, s * 0.24, s, s * 0.09);
  ctx.roundRect(cx + s * 0.1, cy - s * 0.5, s * 0.24, s, s * 0.09);
  ctx.fill();
}
function drawHeart(ctx, cx, cy, s) {
  ctx.beginPath();
  ctx.moveTo(cx, cy + s * 0.72);
  ctx.bezierCurveTo(cx - s * 1.25, cy - s * 0.05, cx - s * 0.72, cy - s * 0.95, cx, cy - s * 0.32);
  ctx.bezierCurveTo(cx + s * 0.72, cy - s * 0.95, cx + s * 1.25, cy - s * 0.05, cx, cy + s * 0.72);
  ctx.closePath();
  ctx.fill();
}
function songDuration(song) {
  return song.duration && song.duration > 0 ? song.duration : 204;
}
async function buildCardCache({ song, index, width: w, height: h, cover, accent, seed }) {
  const S = 1;
  const c = import_canvas4.createCanvas(Math.round(w * S), Math.round(h * S));
  const ctx = c.getContext("2d");
  ctx.scale(S, S);
  const mono = seed.mono;
  const R = 0.135 * w;
  const pad = 0.088 * w;
  const headerY = 0.062 * h;
  const coverTop = 0.105 * h;
  const coverW = 0.8 * w;
  const coverH = coverW;
  const coverX = (w - coverW) / 2;
  const coverR = 0.11 * w;
  if (cover) {
    drawCoverImage(ctx, cover, coverX, coverTop, coverW, coverH, coverR);
  } else {
    drawProceduralCover(ctx, coverX, coverTop, coverW, coverH, accent, `${seed.seed}:${index}`);
    ctx.save();
    roundRectPath(ctx, coverX + 0.75, coverTop + 0.75, coverW - 1.5, coverH - 1.5, coverR);
    ctx.strokeStyle = "rgba(255,255,255,0.18)";
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.restore();
  }
  const badgeR = 0.043 * w;
  const bx = coverX + coverW - badgeR - 0.045 * w;
  const by = coverTop + coverH - badgeR - 0.045 * w;
  ctx.save();
  ctx.fillStyle = "rgba(10,11,15,0.5)";
  ctx.beginPath();
  ctx.arc(bx, by, badgeR, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = "rgba(255,255,255,0.35)";
  ctx.lineWidth = Math.max(1, w * 0.003);
  ctx.stroke();
  ctx.fillStyle = "#ffffff";
  ctx.beginPath();
  ctx.moveTo(bx - badgeR * 0.24, by - badgeR * 0.38);
  ctx.lineTo(bx - badgeR * 0.24, by + badgeR * 0.38);
  ctx.lineTo(bx + badgeR * 0.42, by);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
  const headerFont = fontStr("semibold", 0.04 * w);
  ctx.textBaseline = "middle";
  ctx.font = headerFont;
  ctx.fillStyle = "rgba(255,255,255,0.82)";
  ctx.textAlign = "left";
  const brandX = pad + 0.062 * w;
  ctx.fillText("TRACK", brandX, headerY + 0.002 * w);
  const trackW = ctx.measureText("TRACK").width;
  ctx.fillStyle = rgba(accent, 0.98);
  ctx.fillText(`0${index + 1}`, brandX + trackW + 0.018 * w, headerY + 0.002 * w);
  ctx.fillStyle = "rgba(255,255,255,0.72)";
  for (let i = 0;i < 3; i++) {
    ctx.beginPath();
    ctx.arc(w - pad - 0.006 * w - (2 - i) * 0.026 * w, headerY + 0.001 * w, 0.0065 * w, 0, Math.PI * 2);
    ctx.fill();
  }
  const titleBase = 0.712 * h;
  const titleFit = fitText(ctx, song.title, w - pad * 2 - 0.1 * w, [0.104 * w, 0.094 * w, 0.084 * w, 0.072 * w], (size) => fontStr("bold", size));
  ctx.font = fontStr("bold", titleFit.size);
  ctx.textAlign = "left";
  ctx.textBaseline = "alphabetic";
  ctx.fillStyle = "rgba(255,255,255,0.97)";
  ctx.fillText(titleFit.text, pad, titleBase);
  const artistBase = 0.782 * h;
  const artistText = song.artist || "Tanpa artis";
  const artistFit = fitText(ctx, artistText, w - pad * 2 - 0.14 * w, [0.06 * w, 0.054 * w, 0.048 * w], (size) => fontStr("medium", size));
  ctx.font = fontStr("medium", artistFit.size);
  ctx.fillStyle = rgba(mixHex(accent, "#ffffff", 0.5), 0.92);
  ctx.fillText(artistFit.text, pad, artistBase);
  ctx.fillStyle = rgba(mixHex(accent, "#ffffff", 0.12), 0.96);
  drawHeart(ctx, w - pad - 0.036 * w, titleBase - 0.036 * w, 0.036 * w);
  const barX = pad;
  const barW = w - pad * 2;
  const barH = Math.max(4, 0.014 * w);
  const barY = 0.826 * h;
  ctx.fillStyle = "rgba(255,255,255,0.2)";
  ctx.beginPath();
  ctx.roundRect(barX, barY - barH / 2, barW, barH, barH / 2);
  ctx.fill();
  const ctrlY = 0.928 * h;
  ctx.fillStyle = "rgba(255,255,255,0.94)";
  const s = 0.036 * w;
  drawPrev(ctx, pad + 0.075 * w, ctrlY, s);
  drawNext(ctx, w - pad - 0.075 * w, ctrlY, s);
  const pr = 0.064 * w;
  const pcx = w / 2;
  const circ = ctx.createLinearGradient(pcx - pr, ctrlY - pr, pcx + pr, ctrlY + pr);
  circ.addColorStop(0, mixHex(accent, "#ffffff", 0.22));
  circ.addColorStop(1, accent);
  ctx.fillStyle = circ;
  ctx.beginPath();
  ctx.arc(pcx, ctrlY, pr, 0, Math.PI * 2);
  ctx.fill();
  ctx.save();
  ctx.strokeStyle = "rgba(255,255,255,0.4)";
  ctx.lineWidth = Math.max(1, w * 0.0032);
  ctx.beginPath();
  ctx.arc(pcx, ctrlY, pr - 0.8, Math.PI * 1.05, Math.PI * 1.9);
  ctx.stroke();
  ctx.restore();
  ctx.fillStyle = "#ffffff";
  drawPause(ctx, pcx, ctrlY, pr * 0.46);
  ctx.strokeStyle = "rgba(255,255,255,0.06)";
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(pad, headerY + 0.045 * w);
  ctx.lineTo(w - pad, headerY + 0.045 * w);
  ctx.stroke();
  return { canvas: c, S, geometry: { R, pad, barX, barY, barW, barH, timeBase: 0.872 * h, headerY, ctrlY } };
}
function buildGlassOverlay(w, h, accent, S = 1) {
  const c = import_canvas4.createCanvas(Math.round(w * S), Math.round(h * S));
  const ctx = c.getContext("2d");
  ctx.scale(S, S);
  const R = 0.135 * w;
  const tint = mixHex(accent, "#25252e", 0.6);
  const g = ctx.createLinearGradient(0, 0, w, h);
  g.addColorStop(0, rgba(mixHex(tint, "#ffffff", 0.34), 0.4));
  g.addColorStop(0.45, rgba(tint, 0.48));
  g.addColorStop(1, rgba(mixHex(tint, "#07070a", 0.4), 0.66));
  roundRectPath(ctx, 0, 0, w, h, R);
  ctx.fillStyle = g;
  ctx.fill();
  const veil = ctx.createLinearGradient(0, 0, 0, h);
  veil.addColorStop(0, "rgba(255,255,255,0.1)");
  veil.addColorStop(0.5, "rgba(255,255,255,0.035)");
  veil.addColorStop(1, "rgba(255,255,255,0.02)");
  ctx.fillStyle = veil;
  ctx.fill();
  ctx.save();
  roundRectPath(ctx, 0, 0, w, h, R);
  ctx.clip();
  const glow = ctx.createRadialGradient(w * 0.12, 0, 0, w * 0.12, 0, w * 0.85);
  glow.addColorStop(0, "rgba(255,255,255,0.2)");
  glow.addColorStop(0.4, "rgba(255,255,255,0.05)");
  glow.addColorStop(1, "rgba(255,255,255,0)");
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, w, h);
  ctx.save();
  ctx.rotate(-0.42);
  const streak = ctx.createLinearGradient(-w * 0.2, 0, w * 0.4, 0);
  streak.addColorStop(0, "rgba(255,255,255,0)");
  streak.addColorStop(0.45, "rgba(255,255,255,0.09)");
  streak.addColorStop(0.55, "rgba(255,255,255,0.035)");
  streak.addColorStop(1, "rgba(255,255,255,0)");
  ctx.fillStyle = streak;
  ctx.fillRect(-w * 0.6, -h * 0.6, w * 1.4, h * 1.2);
  ctx.restore();
  const shade = ctx.createLinearGradient(0, h * 0.55, 0, h);
  shade.addColorStop(0, "rgba(0,0,0,0)");
  shade.addColorStop(1, "rgba(0,0,0,0.24)");
  ctx.fillStyle = shade;
  ctx.fillRect(0, 0, w, h);
  ctx.restore();
  const stroke = ctx.createLinearGradient(0, 0, w, h);
  stroke.addColorStop(0, "rgba(255,255,255,0.55)");
  stroke.addColorStop(0.35, "rgba(255,255,255,0.16)");
  stroke.addColorStop(0.75, "rgba(255,255,255,0.08)");
  stroke.addColorStop(1, "rgba(255,255,255,0.26)");
  roundRectPath(ctx, 1.25, 1.25, w - 2.5, h - 2.5, R - 1.25);
  ctx.strokeStyle = stroke;
  ctx.lineWidth = Math.max(1.5, w * 0.0052);
  ctx.stroke();
  roundRectPath(ctx, 0.5, 0.5, w - 1, h - 1, R);
  ctx.strokeStyle = "rgba(0,0,0,0.38)";
  ctx.lineWidth = 1;
  ctx.stroke();
  return c;
}
function hexToRgbaString(hex, alpha) {
  return rgba(hex, alpha);
}
function buildCardShadow(w, h, R) {
  const pad = Math.ceil(w * 0.14);
  const c = import_canvas4.createCanvas(Math.round(w + pad * 2), Math.round(h + pad * 2));
  const ctx = c.getContext("2d");
  ctx.filter = `blur(${Math.max(6, w * 0.05)}px)`;
  ctx.fillStyle = "rgba(0,0,0,0.62)";
  roundRectPath(ctx, pad, pad, w, h, R);
  ctx.fill();
  ctx.filter = "none";
  return { canvas: c, pad, dx: 0.012 * w, dy: 0.03 * h };
}
async function createCards({ cfg, layout }) {
  const cards = [];
  for (let i = 0;i < layout.cards.length; i++) {
    const spec = layout.cards[i];
    const song = cfg.songs[i];
    const cover = await loadCoverCanvas(song.cover);
    let accent = song.accent;
    if (!accent) {
      let extracted = [];
      if (cover)
        extracted = extractColors(cover, 4);
      accent = normalizeAccent(extracted[0] || FALLBACK_ACCENTS[i % FALLBACK_ACCENTS.length]);
    } else {
      accent = normalizeAccent(accent);
    }
    const w = spec.width;
    const h = spec.height;
    const cache = await buildCardCache({
      song,
      index: i,
      width: w,
      height: h,
      cover,
      accent,
      seed: { seed: cfg.seed, mono: cfg.grade === "mono" }
    });
    const overlay = buildGlassOverlay(w, h, accent);
    const shadow = buildCardShadow(w, h, 0.135 * w);
    const rnd = rngFor(cfg.seed, `card:${i}`);
    const sprites = { accent };
    cards.push({
      ...spec,
      song,
      accent,
      cover,
      cache,
      overlay,
      shadow,
      duration: songDuration(song),
      startAt: song.start || 0,
      twinkleSpots: [
        { x: 0.08 + rnd() * 0.1, y: 0.1 + rnd() * 0.12, size: 0.16 + rnd() * 0.08, phase: rnd() * 6.28, speed: 0.7 + rnd() * 0.8 },
        { x: 0.82 + rnd() * 0.1, y: 0.02 + rnd() * 0.16, size: 0.1 + rnd() * 0.07, phase: rnd() * 6.28, speed: 0.6 + rnd() * 0.7 }
      ],
      glowSpriteColor: accent
    });
  }
  return cards;
}
function drawCard(ctx, card, { t, energy = 0, backdrop, backdropScale = 1, reveal = 1 }) {
  const { width: w, height: h, accent } = card;
  const { R, pad, barX, barW, barH, barY, timeBase, headerY } = card.cache.geometry;
  const eRaw = clamp((t - card.enterDelay) / 0.72);
  const entered = eRaw <= 0 ? 0 : 1 - Math.pow(1 - eRaw, 3);
  if (entered <= 0.001)
    return;
  const enterAlpha = clamp(eRaw * 1.25);
  const enterY = (1 - entered) * card.enterFromY;
  const enterRot = (1 - entered) * (card.rotation >= 0 ? 5 : -5);
  const enterScale = 0.94 + 0.06 * entered;
  const camY = Math.sin(t * card.speed * 0.9 + card.phase) * card.floatY - (1 - entered) * 0 + enterY;
  const camX = Math.sin(t * card.speed * 0.62 + card.phase * 1.7) * card.floatX;
  const rotDeg = card.rotation + Math.sin(t * card.speed * 0.85 + card.phase * 0.6) * card.rotAmp + enterRot + Math.sin(t * 0.35) * 0.4;
  const pulse = 1 + 0.01 * energy * (card.z === "front" ? 1 : 0.7);
  const cx = card.cx + camX;
  const cy = card.cy + camY;
  ctx.save();
  ctx.globalAlpha = enterAlpha * reveal;
  ctx.save();
  ctx.translate(cx + card.shadow.dx, cy + card.shadow.dy);
  ctx.rotate(rotDeg * Math.PI / 180);
  ctx.scale(enterScale * pulse, enterScale * pulse);
  ctx.drawImage(card.shadow.canvas, -w / 2 - card.shadow.pad, -h / 2 - card.shadow.pad);
  ctx.restore();
  ctx.translate(cx, cy);
  ctx.rotate(rotDeg * Math.PI / 180);
  ctx.scale(enterScale * pulse, enterScale * pulse);
  ctx.translate(-w / 2, -h / 2);
  ctx.save();
  roundRectPath(ctx, 0, 0, w, h, R);
  ctx.clip();
  ctx.save();
  ctx.setTransform(backdropScale, 0, 0, backdropScale, 0, 0);
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = "high";
  ctx.globalAlpha = 1;
  ctx.drawImage(backdrop, 0, 0);
  ctx.restore();
  ctx.restore();
  const sheen = ctx.createLinearGradient(0, 0, w, h);
  sheen.addColorStop(0, "rgba(255,255,255,0.07)");
  sheen.addColorStop(0.5, "rgba(255,255,255,0.02)");
  sheen.addColorStop(1, "rgba(0,0,0,0.06)");
  roundRectPath(ctx, 0, 0, w, h, R);
  ctx.fillStyle = sheen;
  ctx.fill();
  ctx.drawImage(card.overlay, 0, 0, w, h);
  ctx.drawImage(card.cache.canvas, 0, 0, w, h);
  const duration = card.duration;
  const elapsed = card.startAt + t;
  const cur = (elapsed % duration + duration) % duration;
  const frac = clamp(cur / duration, 0, 1);
  const fillW = Math.max(barH, barW * frac);
  const grad = ctx.createLinearGradient(barX, 0, barX + barW, 0);
  grad.addColorStop(0, mixHex(accent, "#ffffff", 0.28));
  grad.addColorStop(1, accent);
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.roundRect(barX, barY - barH / 2, fillW, barH, barH / 2);
  ctx.fill();
  const knobX = barX + fillW;
  ctx.save();
  ctx.shadowColor = hexToRgbaString(accent, 0.9);
  ctx.shadowBlur = 0.028 * w;
  ctx.fillStyle = mixHex(accent, "#ffffff", 0.45);
  ctx.beginPath();
  ctx.arc(knobX, barY, barH * 0.92, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
  ctx.fillStyle = "rgba(255,255,255,0.92)";
  ctx.beginPath();
  ctx.arc(knobX, barY, barH * 0.38, 0, Math.PI * 2);
  ctx.fill();
  const timeSize = 0.05 * w;
  ctx.font = fontStr("medium", timeSize);
  ctx.fillStyle = "rgba(255,255,255,0.66)";
  ctx.textBaseline = "alphabetic";
  ctx.textAlign = "left";
  ctx.fillText(formatTime(cur), pad, timeBase);
  ctx.textAlign = "right";
  ctx.fillText(`-${formatTime(Math.max(0, duration - cur))}`, w - pad, timeBase);
  ctx.textAlign = "left";
  const eqW = 0.014 * w;
  const eqGap = 0.013 * w;
  const baseY = headerY + 0.02 * w;
  for (let i = 0;i < 3; i++) {
    const ph = t * (4.2 + i * 0.7) + i * 1.9 + card.phase;
    const amp = 0.35 + 0.65 * (0.5 + 0.5 * Math.sin(ph)) * (0.55 + 0.45 * energy);
    const bh = 0.012 * w + 0.034 * w * amp;
    const x = pad + i * (eqW + eqGap);
    ctx.fillStyle = rgba(mixHex(accent, "#ffffff", i === 1 ? 0.45 : 0.15), 0.96);
    ctx.beginPath();
    ctx.roundRect(x, baseY - bh, eqW, bh, eqW / 2);
    ctx.fill();
  }
  if (energy > 0.02) {
    ctx.save();
    roundRectPath(ctx, 1, 1, w - 2, h - 2, R - 1);
    ctx.strokeStyle = hexToRgbaString(mixHex(accent, "#ffffff", 0.4), 0.06 + 0.2 * energy);
    ctx.lineWidth = Math.max(1.5, w * 0.004);
    ctx.stroke();
    ctx.restore();
  }
  ctx.restore();
}
var import_canvas4, FALLBACK_ACCENTS;
var init_cards = __esm(() => {
  init_color();
  init_fonts();
  import_canvas4 = globalThis.__POSTER_REQUIRE__("@napi-rs/canvas");
  FALLBACK_ACCENTS = ["#6f9bd8", "#e0875a", "#69b6a0", "#c777c2", "#d8b25a"];
});

// src/sprites.mjs
function makeGlowSprite(color, size = 256) {
  const { r, g, b } = hexToRgb(color);
  const c = import_canvas5.createCanvas(size, size);
  const ctx = c.getContext("2d");
  const h = size / 2;
  const grad = ctx.createRadialGradient(h, h, 0, h, h, h);
  grad.addColorStop(0, rgbaStr(r, g, b, 0.95));
  grad.addColorStop(0.22, rgbaStr(r, g, b, 0.62));
  grad.addColorStop(0.5, rgbaStr(r, g, b, 0.2));
  grad.addColorStop(0.78, rgbaStr(r, g, b, 0.045));
  grad.addColorStop(1, rgbaStr(r, g, b, 0));
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  return c;
}
function makeBeamSprite(color, { width = 192, height = 768, intensity = 0.55 } = {}) {
  const { r, g, b } = hexToRgb(color);
  const c = import_canvas5.createCanvas(width, height);
  const ctx = c.getContext("2d");
  const img = ctx.createImageData(width, height);
  const d = img.data;
  for (let y = 0;y < height; y++) {
    const v = y / (height - 1);
    const half = 0.055 + 0.36 * Math.pow(v, 1.04);
    const vert = Math.pow(1 - v, 1.45) * smoothstep(0, 0.015, v);
    for (let x = 0;x < width; x++) {
      const u = x / (width - 1) * 2 - 1;
      const e = 1 - smoothstep(half * 0.25, half, Math.abs(u));
      const hot = Math.exp(-(u * u) / (half * half * 0.11)) * 0.35;
      const a = clamp((e * (1 - hot * 0.25) + hot * e) * vert * intensity, 0, 1);
      const i = (y * width + x) * 4;
      d[i] = r;
      d[i + 1] = g;
      d[i + 2] = b;
      d[i + 3] = Math.round(a * 255);
    }
  }
  ctx.putImageData(img, 0, 0);
  return c;
}
function makeSparkleSprite(color = "#ffffff", size = 128) {
  const { r, g, b } = hexToRgb(color);
  const c = import_canvas5.createCanvas(size, size);
  const ctx = c.getContext("2d");
  const h = size / 2;
  ctx.globalCompositeOperation = "lighter";
  const ray = (len, thick, alpha) => {
    const grad = ctx.createRadialGradient(h, h, 0, h, h, h);
    grad.addColorStop(0, rgbaStr(r, g, b, alpha));
    grad.addColorStop(0.25, rgbaStr(r, g, b, alpha * 0.42));
    grad.addColorStop(0.62, rgbaStr(r, g, b, alpha * 0.1));
    grad.addColorStop(1, rgbaStr(r, g, b, 0));
    ctx.save();
    ctx.translate(h, h);
    ctx.scale(1, thick / len);
    ctx.translate(-h, -h);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);
    ctx.restore();
  };
  ray(1, 0.055, 0.95);
  ctx.save();
  ctx.translate(h, h);
  ctx.rotate(Math.PI / 2);
  ctx.translate(-h, -h);
  ray(1, 0.055, 0.95);
  ctx.restore();
  for (const ang of [Math.PI / 4, -Math.PI / 4]) {
    ctx.save();
    ctx.translate(h, h);
    ctx.rotate(ang);
    ctx.translate(-h, -h);
    ray(0.42, 0.045, 0.5);
    ctx.restore();
  }
  const core = ctx.createRadialGradient(h, h, 0, h, h, h * 0.24);
  core.addColorStop(0, rgbaStr(255, 255, 255, 1));
  core.addColorStop(0.35, rgbaStr(r, g, b, 0.85));
  core.addColorStop(1, rgbaStr(r, g, b, 0));
  ctx.fillStyle = core;
  ctx.fillRect(0, 0, size, size);
  return c;
}
function makeNoiseTile(size = 192, seed = 1234) {
  const c = import_canvas5.createCanvas(size, size);
  const ctx = c.getContext("2d");
  const img = ctx.createImageData(size, size);
  const d = img.data;
  let s = seed >>> 0 || 1;
  for (let i = 0;i < d.length; i += 4) {
    s ^= s << 13;
    s >>>= 0;
    s ^= s >>> 17;
    s ^= s << 5;
    s >>>= 0;
    const v = 96 + (s >>> 8 & 63);
    d[i] = d[i + 1] = d[i + 2] = v;
    d[i + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);
  return c;
}
function makeVignette(w, h, strength = 0.62) {
  const c = import_canvas5.createCanvas(w, h);
  const ctx = c.getContext("2d");
  const cx = w / 2;
  const cy = h * 0.47;
  const outer = Math.hypot(w / 2, h / 2) * 1.02;
  const grad = ctx.createRadialGradient(cx, cy, outer * 0.34, cx, cy, outer);
  grad.addColorStop(0, "rgba(0,0,0,0)");
  grad.addColorStop(0.55, `rgba(0,0,0,${strength * 0.34})`);
  grad.addColorStop(0.82, `rgba(0,0,0,${strength * 0.76})`);
  grad.addColorStop(1, `rgba(0,0,0,${strength})`);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);
  return c;
}
function makeDustSprite(color = "#ffffff", size = 64) {
  const { r, g, b } = hexToRgb(color);
  const c = import_canvas5.createCanvas(size, size);
  const ctx = c.getContext("2d");
  const h = size / 2;
  const grad = ctx.createRadialGradient(h, h, 0, h, h, h);
  grad.addColorStop(0, rgbaStr(r, g, b, 0.9));
  grad.addColorStop(0.4, rgbaStr(r, g, b, 0.5));
  grad.addColorStop(1, rgbaStr(r, g, b, 0));
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  return c;
}
var import_canvas5, rgbaStr = (r, g, b, a) => `rgba(${r},${g},${b},${a})`;
var init_sprites = __esm(() => {
  import_canvas5 = globalThis.__POSTER_REQUIRE__("@napi-rs/canvas");
});

// src/background.mjs
function drawSprite(ctx, sprite, x, y, rx, ry, alpha, rot = 0, comp = "screen") {
  if (alpha <= 0.001)
    return;
  ctx.save();
  ctx.globalCompositeOperation = comp;
  ctx.globalAlpha = clamp(alpha, 0, 1);
  ctx.translate(x, y);
  if (rot)
    ctx.rotate(rot);
  ctx.drawImage(sprite, -rx, -ry, rx * 2, ry * 2);
  ctx.restore();
}
function createStage({ cfg, layout, palette = [], seed = 1 }) {
  const { width: w, height: h, grade, ground } = cfg;
  const unit = Math.min(w, h);
  const mono = grade === "mono";
  const light = gradeLightColor(grade);
  const ambient = gradeAmbientColor(grade);
  const soft = (hex, amount) => mono ? mixHex(hex, "#aeb8cc", 0.72) : mixHex(hex, ambient, amount);
  const cA = soft(palette[0] || ambient, 0.35);
  const cB = soft(palette[1] || light, 0.35);
  const cC = mono ? mixHex(WARM, "#c8d0e0", 0.62) : mixHex(WARM, cA, 0.25);
  const sprites = {
    glowLight: makeGlowSprite(light, 256),
    glowAmbient: makeGlowSprite(ambient, 256),
    glowA: makeGlowSprite(cA, 256),
    glowB: makeGlowSprite(cB, 256),
    glowWarm: makeGlowSprite(cC, 256),
    beamLight: makeBeamSprite(light, { width: 192, height: 768, intensity: 0.72 }),
    beamA: makeBeamSprite(mixHex(cA, "#ffffff", 0.35), { width: 192, height: 768, intensity: 0.6 }),
    beamCool: makeBeamSprite(mixHex(ambient, "#ffffff", 0.3), { width: 192, height: 768, intensity: 0.68 }),
    dust: makeDustSprite(light, 64)
  };
  const rnd = rngFor(seed, "stage-particles");
  const particles = Array.from({ length: 18 }, () => ({
    x: rnd(),
    y: 0.08 + rnd() * 0.86,
    size: (0.006 + rnd() * 0.024) * unit,
    drift: 0.008 + rnd() * 0.018,
    sway: 0.01 + rnd() * 0.03,
    phase: rnd() * Math.PI * 2,
    twinkle: 0.5 + rnd() * 1.8,
    alpha: 0.1 + rnd() * 0.3
  }));
  const beams = [
    { x: 0.3, y: -0.07, angle: 0.21, len: 1.06, width: 0.62, sprite: "beamCool", base: 1 },
    { x: 0.72, y: -0.08, angle: -0.25, len: 1.04, width: 0.56, sprite: "beamLight", base: 0.92 },
    { x: 0.51, y: -0.1, angle: 0.015, len: 0.94, width: 0.42, sprite: "beamA", base: 0.5 }
  ];
  function drawBase(ctx) {
    const g = ctx.createLinearGradient(0, 0, 0, h);
    if (ground === "duotone") {
      g.addColorStop(0, mixHex("#0b0c10", cA, 0.42));
      g.addColorStop(0.55, "#08080b");
      g.addColorStop(1, mixHex("#07070a", cB, 0.36));
    } else {
      g.addColorStop(0, mixHex("#0c0d12", ambient, 0.07));
      g.addColorStop(0.45, "#08080b");
      g.addColorStop(1, "#040405");
    }
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
  }
  function drawGround(ctx, t) {
    if (ground === "flat") {
      drawSprite(ctx, sprites.glowAmbient, w * 0.5, h * 0.46, w * 0.78, h * 0.5, 0.34);
      drawSprite(ctx, sprites.glowA, w * 0.5, h * 0.3, w * 0.5, h * 0.3, 0.18);
      return;
    }
    if (ground === "duotone") {
      ctx.save();
      ctx.globalCompositeOperation = "screen";
      const a = ctx.createLinearGradient(0, 0, w, h);
      a.addColorStop(0, rgba(cA, 0.62));
      a.addColorStop(0.48, rgba(cA, 0.05));
      a.addColorStop(0.56, rgba(cB, 0.05));
      a.addColorStop(1, rgba(cB, 0.55));
      ctx.fillStyle = a;
      ctx.fillRect(0, 0, w, h);
      ctx.restore();
      drawSprite(ctx, sprites.glowA, w * (0.18 + Math.sin(t * 0.2) * 0.03), h * 0.2, w * 0.6, h * 0.38, 0.42);
      drawSprite(ctx, sprites.glowB, w * (0.84 + Math.cos(t * 0.17) * 0.03), h * 0.8, w * 0.62, h * 0.4, 0.42);
      return;
    }
    if (ground === "mist") {
      drawSprite(ctx, sprites.glowAmbient, w * 0.5, h * 0.36, w * 0.75, h * 0.4, 0.3);
      const layers = [
        { y: 0.62, rx: 3.4, ry: 0.2, sp: 0.11, off: 0, sprite: "glowLight", alpha: 0.3 },
        { y: 0.72, rx: 3.8, ry: 0.22, sp: -0.08, off: 1.7, sprite: "glowAmbient", alpha: 0.34 },
        { y: 0.83, rx: 4.2, ry: 0.24, sp: 0.06, off: 3.4, sprite: "glowWarm", alpha: 0.26 },
        { y: 0.93, rx: 4.5, ry: 0.2, sp: -0.05, off: 4.8, sprite: "glowAmbient", alpha: 0.36 }
      ];
      for (const l of layers) {
        const x = w * 0.5 + Math.sin(t * l.sp * 2 + l.off) * w * 0.14;
        drawSprite(ctx, sprites[l.sprite], x, h * l.y, w * l.rx, h * l.ry, l.alpha);
      }
      return;
    }
    drawSprite(ctx, sprites.glowAmbient, w * (0.24 + Math.sin(t * 0.2) * 0.045), h * 0.32, w * 0.64, h * 0.4, 0.34);
    drawSprite(ctx, sprites.glowLight, w * (0.8 + Math.sin(t * 0.16 + 1.2) * 0.035), h * 0.2, w * 0.46, h * 0.3, 0.18);
    drawSprite(ctx, sprites.glowB, w * (0.82 + Math.cos(t * 0.13 + 0.4) * 0.04), h * 0.72, w * 0.6, h * 0.4, 0.26);
    drawSprite(ctx, sprites.glowA, w * (0.16 + Math.cos(t * 0.19 + 2) * 0.04), h * 0.84, w * 0.6, h * 0.4, 0.3);
    drawSprite(ctx, sprites.glowWarm, w * 0.5, h * 0.98, w * 0.9, h * 0.2, 0.13 + 0.05 * Math.sin(t * 0.5));
  }
  function drawLights(ctx, t, energy, reveal) {
    const headX = layout.subject.cx * w + Math.sin(t * 0.42) * w * 0.012;
    const headY = h * 0.36;
    const haloA = (0.46 + energy * 0.34) * reveal;
    drawSprite(ctx, sprites.glowLight, headX, headY, w * (0.5 + energy * 0.035), h * (0.25 + energy * 0.018), haloA);
    drawSprite(ctx, sprites.glowAmbient, headX, headY + h * 0.03, w * 0.74, h * 0.34, 0.26 * reveal);
    ctx.save();
    ctx.globalCompositeOperation = "screen";
    for (let i = 0;i < beams.length; i++) {
      const b = beams[i];
      const sway = Math.sin(t * (0.5 + i * 0.13) + i * 1.9) * 0.045 + Math.sin(t * 0.21 + i) * 0.018;
      const angle = b.angle + sway;
      const alpha = clamp(b.base * (0.72 + energy * 0.34) * reveal, 0, 1);
      const bw = w * b.width;
      const bh = h * b.len;
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.translate(w * b.x, h * b.y);
      ctx.rotate(angle);
      ctx.drawImage(sprites[b.sprite], -bw / 2, 0, bw, bh);
      ctx.restore();
    }
    ctx.restore();
    drawSprite(ctx, sprites.glowAmbient, w * 0.5, h * 0.96, w * 0.78, h * 0.16, (0.3 + energy * 0.1) * reveal);
    drawSprite(ctx, sprites.glowLight, w * 0.5, h * 0.985, w * 0.5, h * 0.08, 0.2 * reveal);
  }
  function drawParticles(ctx, t, energy, reveal) {
    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    for (const p of particles) {
      const yy = ((p.y - t * p.drift) % 1 + 1) % 1;
      const xx = (p.x + Math.sin(t * 0.45 + p.phase) * p.sway + 1) % 1;
      const tw = 0.55 + 0.45 * Math.sin(t * p.twinkle + p.phase);
      const a = clamp(p.alpha * (0.55 + tw * 0.6) * (0.8 + energy * 0.35) * reveal, 0, 1);
      const r = p.size * (0.85 + 0.25 * tw);
      ctx.globalAlpha = a;
      ctx.drawImage(sprites.dust, xx * w - r, yy * h - r, r * 2, r * 2);
    }
    ctx.restore();
  }
  return {
    sprites,
    palette: { light, ambient, cA, cB, cC },
    draw(ctx, t, energy = 0, reveal = 1) {
      drawBase(ctx);
      drawGround(ctx, t);
      drawLights(ctx, t, energy, reveal);
      drawParticles(ctx, t, energy, reveal);
    }
  };
}
var WARM = "#ffb98a";
var init_background = __esm(() => {
  init_color();
  init_sprites();
});

// src/overlay.mjs
function drawTracked(ctx, text, x, y, tracking, align = "left") {
  const chars = [...String(text)];
  let total = 0;
  for (const ch of chars)
    total += ctx.measureText(ch).width + tracking;
  total -= tracking;
  let cx = align === "center" ? x - total / 2 : align === "right" ? x - total : x;
  ctx.textAlign = "left";
  for (const ch of chars) {
    ctx.fillText(ch, cx, y);
    cx += ctx.measureText(ch).width + tracking;
  }
  return total;
}
function measureTracked(ctx, text, tracking) {
  const chars = [...String(text)];
  let total = 0;
  for (const ch of chars)
    total += ctx.measureText(ch).width + tracking;
  return Math.max(0, total - tracking);
}
function createOverlay({ cfg, layout, cards, stage }) {
  const { width: w, height: h, duration, fps, film } = cfg;
  const unit = Math.min(w, h);
  const has = (f) => film.includes(f);
  const light = stage.palette.light;
  const noise = has("grain") ? makeNoiseTile(192, 9871 + cfg.seed) : null;
  const vignette = has("vignette") ? makeVignette(w, h, 0.6) : null;
  const sparkleWhite = has("glints") ? makeSparkleSprite("#ffffff", 128) : null;
  const sparkleLight = has("glints") ? makeSparkleSprite(light, 128) : null;
  const rnd = rngFor(cfg.seed, "overlay-glints");
  const glints = [];
  if (has("glints")) {
    for (const card of cards) {
      for (const spot of card.twinkleSpots) {
        glints.push({
          x: (card.cx + (spot.x - 0.5) * card.width) / w,
          y: (card.cy + (spot.y - 0.5) * card.height) / h,
          size: spot.size * card.width,
          phase: spot.phase,
          speed: spot.speed,
          color: rnd() > 0.45 ? sparkleWhite : sparkleLight,
          rot: rnd() * 0.6 - 0.3,
          drift: 0.004 + rnd() * 0.006
        });
      }
    }
    for (let i = 0;i < 5; i++) {
      glints.push({
        x: 0.08 + rnd() * 0.84,
        y: 0.08 + rnd() * 0.84,
        size: (0.045 + rnd() * 0.075) * unit,
        phase: rnd() * Math.PI * 2,
        speed: 0.5 + rnd() * 0.8,
        color: rnd() > 0.5 ? sparkleWhite : sparkleLight,
        rot: rnd() * 0.8 - 0.4,
        drift: 0.005 + rnd() * 0.007
      });
    }
  }
  function drawGlints(ctx, t, energy, reveal) {
    if (!has("glints"))
      return;
    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    for (const g of glints) {
      const tw = 0.5 + 0.5 * Math.sin(t * g.speed * 2.1 + g.phase);
      const glow = Math.pow(tw, 2.6);
      const a = clamp((0.18 + 0.82 * glow) * (0.6 + 0.5 * energy) * reveal, 0, 1);
      const size = g.size * (0.72 + 0.42 * glow);
      const x = g.x * w + Math.sin(t * 0.3 + g.phase) * g.drift * w;
      const y = g.y * h + Math.cos(t * 0.24 + g.phase * 1.3) * g.drift * h;
      ctx.save();
      ctx.globalAlpha = a;
      ctx.translate(x, y);
      ctx.rotate(g.rot + Math.sin(t * 0.2 + g.phase) * 0.12);
      ctx.drawImage(g.color, -size / 2, -size / 2, size, size);
      ctx.restore();
    }
    ctx.restore();
  }
  function drawFlare(ctx, t, energy, reveal) {
    if (!has("flare"))
      return;
    const pulse = 0.7 + 0.3 * Math.sin(t * 0.9) * 0.5 + energy * 0.35;
    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    const fx = w * (0.18 + Math.sin(t * 0.25) * 0.012);
    const fy = h * 0.15;
    ctx.globalAlpha = clamp(0.15 * pulse * reveal, 0, 1);
    ctx.drawImage(stage.sprites.glowLight, fx - w * 0.34, fy - h * 0.006, w * 0.68, h * 0.012);
    ctx.globalAlpha = clamp(0.13 * pulse * reveal, 0, 1);
    ctx.drawImage(stage.sprites.glowLight, fx - w * 0.17, fy - h * 0.028, w * 0.34, h * 0.056);
    const ghosts = [
      { dx: 0.3, dy: 0.16, r: 0.028, c: stage.sprites.glowWarm, a: 0.16 },
      { dx: 0.46, dy: 0.25, r: 0.052, c: stage.sprites.glowAmbient, a: 0.1 },
      { dx: 0.62, dy: 0.34, r: 0.02, c: stage.sprites.glowLight, a: 0.14 }
    ];
    for (const g of ghosts) {
      ctx.globalAlpha = clamp(g.a * pulse * reveal, 0, 1);
      const r = g.r * unit;
      ctx.drawImage(g.c, w * g.dx - r, h * g.dy - r, r * 2, r * 2);
    }
    ctx.restore();
  }
  function drawText(ctx, t, reveal) {
    const { title, subtitle, credit } = cfg.text;
    ctx.save();
    ctx.globalAlpha = reveal;
    if (title) {
      const padX = 0.072 * w;
      const top = 0.078 * h;
      const maxW = w - padX * 2;
      const fit = fitText(ctx, title, maxW, [0.086 * unit, 0.074 * unit, 0.062 * unit, 0.052 * unit], (s) => fontStr("bold", s));
      ctx.font = fontStr("bold", fit.size);
      ctx.textBaseline = "top";
      ctx.textAlign = "left";
      ctx.save();
      ctx.fillStyle = "rgba(0,0,0,0.55)";
      ctx.filter = "blur(6px)";
      ctx.fillText(fit.text, padX + 2, top + 4);
      ctx.restore();
      ctx.fillStyle = "rgba(255,255,255,0.97)";
      ctx.fillText(fit.text, padX, top);
      if (subtitle) {
        const subSize = 0.036 * unit;
        ctx.font = fontStr("medium", subSize);
        ctx.fillStyle = rgba(light, 0.86);
        const subFit = fitText(ctx, subtitle, maxW, [subSize, subSize * 0.88, subSize * 0.76], (s) => fontStr("medium", s));
        ctx.fillText(subFit.text, padX, top + fit.size * 1.16);
      }
    } else if (subtitle) {
      const padX = 0.072 * w;
      const fit = fitText(ctx, subtitle, w - padX * 2, [0.042 * unit, 0.036 * unit, 0.03 * unit], (s) => fontStr("semibold", s));
      ctx.font = fontStr("semibold", fit.size);
      ctx.textBaseline = "top";
      ctx.textAlign = "left";
      ctx.fillStyle = rgba(light, 0.9);
      ctx.fillText(fit.text, padX, 0.082 * h);
    }
    if (credit) {
      const size = Math.max(13, 0.027 * unit);
      const tracking = size * 0.14;
      const font = fontStr("semibold", size);
      ctx.font = font;
      const tw = measureTracked(ctx, credit, tracking);
      const padX = size * 1.15;
      const pillW = tw + padX * 2 + size * 0.45;
      const pillH = size * 2.35;
      const cx = w / 2;
      const cy = h - Math.max(0.042 * h, size * 2.2);
      const x = cx - pillW / 2;
      const y = cy - pillH / 2;
      ctx.save();
      ctx.fillStyle = "rgba(8,9,13,0.46)";
      ctx.beginPath();
      ctx.roundRect(x, y, pillW, pillH, pillH / 2);
      ctx.fill();
      ctx.strokeStyle = "rgba(255,255,255,0.16)";
      ctx.lineWidth = 1.2;
      ctx.stroke();
      ctx.fillStyle = rgba(light, 0.95);
      ctx.beginPath();
      ctx.arc(x + padX * 0.78, cy, size * 0.15, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "rgba(255,255,255,0.9)";
      ctx.textBaseline = "middle";
      drawTracked(ctx, credit, x + padX + size * 0.3, cy + size * 0.03, tracking, "left");
      ctx.restore();
    }
    ctx.restore();
  }
  function drawGrain(ctx, t) {
    if (!noise)
      return;
    const frame = Math.round(t * fps);
    const ox = Math.floor(frame * 73 % 192);
    const oy = Math.floor(frame * 131 % 192);
    ctx.save();
    ctx.globalCompositeOperation = "overlay";
    ctx.globalAlpha = 0.085;
    ctx.imageSmoothingEnabled = false;
    for (let y = -oy;y < h; y += 192) {
      for (let x = -ox;x < w; x += 192) {
        ctx.drawImage(noise, x, y);
      }
    }
    ctx.restore();
  }
  function drawVignette(ctx) {
    if (!vignette)
      return;
    ctx.drawImage(vignette, 0, 0);
  }
  return {
    drawFx(ctx, t, energy = 0, reveal = 1) {
      drawFlare(ctx, t, energy, reveal);
      drawGlints(ctx, t, energy, reveal);
    },
    drawOverlay(ctx, { t, energy = 0, reveal = 1 }) {
      drawText(ctx, t, reveal);
    },
    drawFilm(ctx, { t, fadeEnv = 1 }) {
      drawVignette(ctx);
      drawGrain(ctx, t);
      if (fadeEnv < 0.999) {
        ctx.save();
        ctx.fillStyle = `rgba(0,0,0,${clamp(1 - fadeEnv, 0, 1)})`;
        ctx.fillRect(0, 0, w, h);
        ctx.restore();
      }
    }
  };
}
function fadeEnvelope(t, duration, fade) {
  if (!fade || fade <= 0)
    return 1;
  const a = smoothstep(0, fade, t);
  const b = smoothstep(0, fade, duration - t);
  return clamp(Math.min(a, b));
}
var import_canvas6;
var init_overlay = __esm(() => {
  init_sprites();
  init_fonts();
  import_canvas6 = globalThis.__POSTER_REQUIRE__("@napi-rs/canvas");
});

// src/audio.mjs
function ensureBinary(bin) {
  const r = import_node_child_process3.spawnSync(bin, ["-version"], { encoding: "utf8" });
  if (r.error || r.status !== 0) {
    throw new Error(`${bin} tidak ditemukan atau tidak bisa dijalankan. Pasang ffmpeg dulu (ffmpeg + ffprobe).`);
  }
  return r.stdout.split(`
`)[0];
}
function probeAudioDuration(file) {
  const r = import_node_child_process3.spawnSync("ffprobe", [
    "-v",
    "error",
    "-show_entries",
    "format=duration",
    "-of",
    "default=nw=1:nk=1",
    file
  ], { encoding: "utf8" });
  if (r.error || r.status !== 0) {
    throw new Error(`Gagal membaca audio ${file}: ${(r.stderr || r.error?.message || "").trim()}`);
  }
  const dur = Number.parseFloat((r.stdout || "").trim());
  if (!Number.isFinite(dur) || dur <= 0)
    throw new Error(`Durasi audio tidak terbaca: ${file}`);
  return dur;
}
function validateAudioWindow(audio, duration) {
  if (!audio)
    return null;
  const total = probeAudioDuration(audio.file);
  if (audio.start >= total) {
    throw new Error(`audio.start (${audio.start}s) melebihi durasi audio (${total.toFixed(2)}s).`);
  }
  const remaining = total - audio.start;
  if (remaining + 0.05 < duration) {
    throw new Error(`Audio kurang panjang: sisa ${remaining.toFixed(2)}s dari start ${audio.start}s, butuh ${duration}s. ` + `Kurangi duration/start atau pakai audio lain.`);
  }
  return total;
}
function computeEnergy({ file, start = 0, duration, fps, frames }) {
  const sampleRate = 8000;
  const totalFrames = frames ?? Math.round(duration * fps);
  const r = import_node_child_process3.spawnSync("ffmpeg", [
    "-v",
    "error",
    "-ss",
    String(start),
    "-t",
    String(duration),
    "-i",
    file,
    "-vn",
    "-ac",
    "1",
    "-ar",
    String(sampleRate),
    "-f",
    "s16le",
    "pipe:1"
  ], { maxBuffer: 64 * 1024 * 1024 });
  if (r.error || r.status !== 0) {
    throw new Error(`Gagal menganalisis audio: ${(r.stderr?.toString() || r.error?.message || "").trim()}`);
  }
  const pcm = r.stdout;
  const samples = new Int16Array(pcm.buffer, pcm.byteOffset, Math.floor(pcm.byteLength / 2));
  const raw = new Float32Array(totalFrames);
  let peak = 0;
  for (let i = 0;i < totalFrames; i++) {
    const a = Math.min(samples.length, Math.floor(i * sampleRate / fps));
    const b = Math.min(samples.length, Math.floor((i + 1) * sampleRate / fps));
    let sum = 0;
    let n = 0;
    for (let j = a;j < b; j++) {
      const v = samples[j] / 32768;
      sum += v * v;
      n++;
    }
    const rms = n ? Math.sqrt(sum / n) : 0;
    raw[i] = rms;
    if (rms > peak)
      peak = rms;
  }
  const sorted = Array.from(raw).sort((x, y) => x - y);
  const ref = Math.max(peak * 0.75, sorted[Math.floor(sorted.length * 0.94)] || 0, 0.00001);
  const out = new Float32Array(totalFrames);
  let prev = 0;
  for (let i = 0;i < totalFrames; i++) {
    const cur = Math.pow(clamp(raw[i] / ref), 0.85);
    prev = prev * 0.5 + cur * 0.5;
    out[i] = clamp(prev);
  }
  return out;
}
var import_node_child_process3;
var init_audio = __esm(() => {
  import_node_child_process3 = require("node:child_process");
});

// src/scene.mjs
function cloneCanvas(src) {
  const c = import_canvas7.createCanvas(src.width, src.height);
  c.getContext("2d").drawImage(src, 0, 0);
  return c;
}
function energyAt(arr, t, fps) {
  if (!arr || !arr.length)
    return 0.35 + 0.2 * Math.sin(t * 1.7);
  const x = clamp(t * fps, 0, arr.length - 1);
  const i = Math.floor(x);
  const j = Math.min(arr.length - 1, i + 1);
  const f = x - i;
  return arr[i] * (1 - f) + arr[j] * f;
}
function styleCutout(srcCanvas, grade, light, scaleX, scaleY) {
  const W = Math.max(1, Math.round(srcCanvas.width * scaleX));
  const H = Math.max(1, Math.round(srcCanvas.height * scaleY));
  const base = import_canvas7.createCanvas(W, H);
  const bctx = base.getContext("2d");
  bctx.imageSmoothingEnabled = true;
  bctx.imageSmoothingQuality = "high";
  bctx.drawImage(srcCanvas, 0, 0, W, H);
  const keyLayer = import_canvas7.createCanvas(W, H);
  const kctx = keyLayer.getContext("2d");
  const face = findSubjectAnchor(base);
  const kg = kctx.createRadialGradient(W * face.x, H * face.y, 0, W * face.x, H * face.y, W * 0.34);
  kg.addColorStop(0, rgba(light, 0.5));
  kg.addColorStop(0.45, rgba(light, 0.2));
  kg.addColorStop(1, rgba(light, 0));
  kctx.fillStyle = kg;
  kctx.fillRect(0, 0, W, H);
  const rimA = import_canvas7.createCanvas(W, H);
  const ra = rimA.getContext("2d");
  ra.drawImage(base, 0, 0);
  ra.globalCompositeOperation = "source-in";
  ra.fillStyle = light;
  ra.fillRect(0, 0, W, H);
  ra.globalCompositeOperation = "destination-out";
  ra.drawImage(base, Math.round(W * 0.0045), Math.round(H * 0.003));
  const rimB = import_canvas7.createCanvas(W, H);
  const rb = rimB.getContext("2d");
  rb.drawImage(base, 0, 0);
  rb.globalCompositeOperation = "source-in";
  rb.fillStyle = "#ffc49b";
  rb.fillRect(0, 0, W, H);
  rb.globalCompositeOperation = "destination-out";
  rb.drawImage(base, -Math.round(W * 0.0035), Math.round(H * 0.0025));
  bctx.globalCompositeOperation = "source-atop";
  const shade = bctx.createLinearGradient(0, H * 0.48, 0, H);
  shade.addColorStop(0, "rgba(0,0,0,0)");
  shade.addColorStop(0.62, "rgba(0,0,0,0.16)");
  shade.addColorStop(1, "rgba(0,0,0,0.52)");
  bctx.fillStyle = shade;
  bctx.fillRect(0, 0, W, H);
  const key = bctx.createRadialGradient(W * 0.4, H * 0.2, 0, W * 0.4, H * 0.2, W * 0.62);
  key.addColorStop(0, rgba(light, 0.34));
  key.addColorStop(0.5, rgba(light, 0.1));
  key.addColorStop(1, rgba(light, 0));
  bctx.fillStyle = key;
  bctx.fillRect(0, 0, W, H);
  const cool = bctx.createRadialGradient(W * 0.85, H * 0.7, 0, W * 0.85, H * 0.7, W * 0.7);
  cool.addColorStop(0, "rgba(10,16,34,0.36)");
  cool.addColorStop(1, "rgba(10,16,34,0)");
  bctx.fillStyle = cool;
  bctx.fillRect(0, 0, W, H);
  bctx.globalAlpha = 0.42;
  bctx.drawImage(rimA, 0, 0);
  bctx.globalAlpha = 0.22;
  bctx.drawImage(rimB, 0, 0);
  bctx.globalAlpha = 0.85;
  bctx.drawImage(keyLayer, 0, 0);
  bctx.globalAlpha = 1;
  bctx.globalCompositeOperation = "source-over";
  return base;
}
function findSubjectAnchor(canvas) {
  const W = canvas.width;
  const H = canvas.height;
  const sw = 48;
  const sh = Math.max(1, Math.round(H / W * sw));
  const c = import_canvas7.createCanvas(sw, sh);
  const x = c.getContext("2d");
  x.drawImage(canvas, 0, 0, sw, sh);
  const d = x.getImageData(0, 0, sw, sh).data;
  let minX = sw, maxX = 0, minY = sh, maxY = 0, count = 0;
  for (let yy = 0;yy < sh; yy++) {
    for (let xx = 0;xx < sw; xx++) {
      if (d[(yy * sw + xx) * 4 + 3] > 140) {
        count++;
        if (xx < minX)
          minX = xx;
        if (xx > maxX)
          maxX = xx;
        if (yy < minY)
          minY = yy;
        if (yy > maxY)
          maxY = yy;
      }
    }
  }
  if (!count)
    return { x: 0.5, y: 0.35 };
  const boxH = Math.max(1, maxY - minY);
  return {
    x: (minX + maxX) / 2 / sw,
    y: (minY + boxH * 0.16) / sh
  };
}
function drawFullBleedPhoto(ctx, photo, { w, h, t, duration = 8, energy = 0 }) {
  const p = clamp(t / Math.max(0.001, duration));
  const zoom = 1.06 + 0.03 * p;
  const s = Math.max(w * zoom / photo.width, h * zoom / photo.height);
  const dw = photo.width * s;
  const dh = photo.height * s;
  const dx = clamp((w - dw) * 0.08, w - dw, 0);
  const dy = clamp((h - dh) * 0.32, h - dh, 0);
  ctx.save();
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = "high";
  ctx.filter = "brightness(0.92) saturate(0.95)";
  ctx.drawImage(photo, dx, dy, dw, dh);
  ctx.filter = "none";
  const side = ctx.createLinearGradient(0, 0, w, 0);
  side.addColorStop(0, "rgba(5,6,10,0.5)");
  side.addColorStop(0.38, "rgba(5,6,10,0.12)");
  side.addColorStop(0.7, "rgba(5,6,10,0.05)");
  side.addColorStop(1, "rgba(5,6,10,0.36)");
  ctx.fillStyle = side;
  ctx.fillRect(0, 0, w, h);
  const vertical = ctx.createLinearGradient(0, 0, 0, h);
  vertical.addColorStop(0, "rgba(5,6,10,0.42)");
  vertical.addColorStop(0.3, "rgba(5,6,10,0.02)");
  vertical.addColorStop(0.68, "rgba(4,4,7,0.16)");
  vertical.addColorStop(1, "rgba(3,3,6,0.78)");
  ctx.fillStyle = vertical;
  ctx.fillRect(0, 0, w, h);
  const glow = 0.08 + energy * 0.06;
  ctx.globalCompositeOperation = "screen";
  ctx.fillStyle = `rgba(255,225,200,${glow})`;
  ctx.fillRect(0, 0, w, h);
  ctx.restore();
}
async function createScene(cfg, { log = () => {} } = {}) {
  await ensureFonts({ log });
  registerFonts();
  const { width: w, height: h, duration, fps } = cfg;
  log(`memuat foto ${cfg.photo}`);
  const prep = await preparePhoto({
    photoPath: cfg.photo,
    cutout: cfg.cutout,
    enhance: cfg.enhance,
    log
  });
  const hasCutout = !!prep.cutoutCanvas;
  if (cfg.cutout && !hasCutout) {
    log("peringatan: orang tidak terdeteksi; memakai foto utuh sebagai latar.");
  }
  const palette = extractColors(prep.photoCanvas, 5);
  const light = gradeLightColor(cfg.grade);
  let subjectCanvas = null;
  if (hasCutout) {
    const gradedCut = cloneCanvas(prep.cutoutCanvas);
    applyGrade(gradedCut, cfg.grade);
    const sh = h * 1.02;
    const sw = gradedCut.width / gradedCut.height * sh;
    subjectCanvas = styleCutout(gradedCut, cfg.grade, light, sw / gradedCut.width, sh / gradedCut.height);
  }
  const gradedPhoto = cloneCanvas(prep.photoCanvas);
  applyGrade(gradedPhoto, cfg.grade);
  const layout = computeLayout({
    layout: cfg.layout,
    count: cfg.songs.length,
    ratio: cfg.ratio,
    width: w,
    height: h,
    seed: cfg.seed
  });
  log(`layout ${layout.name}, ${layout.cards.length} kartu`);
  const cards = await createCards({ cfg, layout });
  const stage = createStage({ cfg, layout, palette, seed: cfg.seed });
  const overlay = createOverlay({ cfg, layout, cards, stage });
  let energy = null;
  if (cfg.audio) {
    try {
      validateAudioWindow(cfg.audio, duration);
      log("menganalisis energi audio…");
      energy = computeEnergy({
        file: cfg.audio.file,
        start: cfg.audio.start || 0,
        duration,
        fps,
        frames: Math.round(duration * fps)
      });
    } catch (err) {
      if (cfg.wantsVideo)
        throw err;
      log(`audio diabaikan untuk PNG: ${err.message}`);
    }
  }
  const bk = 10;
  const bw = Math.max(1, Math.ceil(w / bk));
  const bh = Math.max(1, Math.ceil(h / bk));
  const backdrop = import_canvas7.createCanvas(bw, bh);
  const bctx = backdrop.getContext("2d");
  bctx.imageSmoothingEnabled = true;
  bctx.imageSmoothingQuality = "high";
  function refreshBackdrop(ctx) {
    bctx.save();
    bctx.setTransform(1, 0, 0, 1, 0, 0);
    bctx.globalAlpha = 1;
    bctx.globalCompositeOperation = "copy";
    bctx.drawImage(ctx.canvas, 0, 0, bw, bh);
    bctx.restore();
  }
  function renderFrame(ctx, t) {
    const time = clamp(t, 0, duration);
    const dur = Math.max(0.001, duration);
    const e = energyAt(energy, time, fps);
    const reveal = smoothstep(0, 0.32, time);
    const fadeEnv = fadeEnvelope(time, dur, cfg.fade);
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = "source-over";
    ctx.fillStyle = "#050507";
    ctx.fillRect(0, 0, w, h);
    const p = time / dur;
    const zoom = 1 + 0.042 * (p * p * 0.35 + p * 0.65);
    const panX = Math.sin(time * 0.34) * w * 0.0035;
    const panY = Math.cos(time * 0.27) * h * 0.0028;
    ctx.save();
    ctx.translate(w / 2 + panX, h / 2 + panY);
    ctx.scale(zoom, zoom);
    ctx.translate(-w / 2, -h / 2);
    stage.draw(ctx, time, e, reveal);
    if (!subjectCanvas)
      drawFullBleedPhoto(ctx, gradedPhoto, { w, h, t: time, duration, energy: e });
    refreshBackdrop(ctx);
    for (const card of cards) {
      if (card.z !== "front") {
        drawCard(ctx, card, { t: time, energy: e, backdrop, backdropScale: bk, reveal });
      }
    }
    if (subjectCanvas) {
      const subjAlpha = smoothstep(0, 0.5, time);
      const rise = (1 - smoothstep(0, 0.75, time)) * h * 0.018;
      const dh = h * 1.02 * (cfg.subjectScale ?? 1);
      const dw = subjectCanvas.width / subjectCanvas.height * dh;
      const dx = layout.subject.cx * w - dw / 2;
      const dy = layout.subject.bottom * h - dh + rise;
      ctx.save();
      ctx.globalAlpha = subjAlpha;
      ctx.drawImage(subjectCanvas, dx, dy, dw, dh);
      ctx.restore();
    }
    refreshBackdrop(ctx);
    if (cfg.film.includes("bloom")) {
      ctx.save();
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.globalCompositeOperation = "screen";
      ctx.globalAlpha = clamp((0.1 + 0.06 * e) * reveal, 0, 1);
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = "high";
      ctx.filter = "blur(2px) brightness(1.06) contrast(1.12)";
      ctx.drawImage(backdrop, 0, 0, w, h);
      ctx.restore();
    }
    for (const card of cards) {
      if (card.z === "front") {
        drawCard(ctx, card, { t: time, energy: e, backdrop, backdropScale: bk, reveal });
      }
    }
    overlay.drawFx(ctx, time, e, reveal);
    ctx.restore();
    overlay.drawOverlay(ctx, { t: time, energy: e, reveal: smoothstep(0.15, 0.7, time) });
    overlay.drawFilm(ctx, { t: time, fadeEnv });
    ctx.restore();
  }
  const heroT = clamp(duration * 0.3, 1.6, 2.6);
  return {
    cfg,
    layout,
    cards,
    stage,
    overlay,
    energy,
    subjectCanvas,
    palette,
    found: hasCutout,
    heroT,
    energyAt: (t) => energyAt(energy, t, fps),
    renderFrame,
    renderPNG(time = heroT) {
      const c = import_canvas7.createCanvas(w, h);
      const cctx = c.getContext("2d");
      renderFrame(cctx, time);
      return c;
    }
  };
}
var import_canvas7;
var init_scene = __esm(() => {
  init_config();
  init_fonts();
  init_models();
  init_color();
  init_layouts();
  init_cards();
  init_background();
  init_overlay();
  init_audio();
  import_canvas7 = globalThis.__POSTER_REQUIRE__("@napi-rs/canvas");
});

// src/encode.mjs
function tmpPath(finalPath) {
  const dir = import_node_path6.default.dirname(finalPath);
  const ext = import_node_path6.default.extname(finalPath);
  const base = import_node_path6.default.basename(finalPath, ext);
  return import_node_path6.default.join(dir, `.${base}.tmp-${process.pid}${ext}`);
}
function assertFfmpeg() {
  ensureBinary("ffmpeg");
}
function writePngAtomic(canvas, finalPath) {
  const tmp = tmpPath(finalPath);
  import_node_fs6.default.mkdirSync(import_node_path6.default.dirname(finalPath), { recursive: true });
  import_node_fs6.default.writeFileSync(tmp, canvas.toBuffer("image/png"));
  import_node_fs6.default.renameSync(tmp, finalPath);
}
function probeMedia(file) {
  const r = import_node_child_process4.spawnSync("ffprobe", [
    "-v",
    "error",
    "-print_format",
    "json",
    "-show_format",
    "-show_streams",
    file
  ], { encoding: "utf8" });
  if (r.error || r.status !== 0) {
    throw new Error(`ffprobe gagal untuk ${file}: ${(r.stderr || r.error?.message || "").trim()}`);
  }
  try {
    return JSON.parse(r.stdout);
  } catch (err) {
    throw new Error(`Output ffprobe tidak terbaca: ${err.message}`);
  }
}
function audioFilter(cfg) {
  const parts = [
    "asetpts=PTS-STARTPTS",
    `atrim=0:${cfg.duration}`,
    "afade=t=in:st=0:d=0.08"
  ];
  const fo = cfg.audio.fadeOut ?? 0.8;
  if (fo > 0) {
    const start = Math.max(0, cfg.duration - Math.min(fo, cfg.duration));
    parts.push(`afade=t=out:st=${start.toFixed(3)}:d=${Math.min(fo, cfg.duration).toFixed(3)}`);
  }
  parts.push(`volume=${cfg.audio.volume ?? 1}`);
  parts.push("apad");
  return parts.join(",");
}
async function renderVideo({ scene, cfg, outFile, log = () => {}, onProgress = () => {} }) {
  assertFfmpeg();
  const { width: w, height: h, fps, duration } = cfg;
  const frames = Math.round(duration * fps);
  const tmp = tmpPath(outFile);
  import_node_fs6.default.mkdirSync(import_node_path6.default.dirname(outFile), { recursive: true });
  import_node_fs6.default.rmSync(tmp, { force: true });
  const hasAudio = !!cfg.audio;
  let totalDuration = duration;
  const args = [
    "-y",
    "-hide_banner",
    "-loglevel",
    "error",
    "-f",
    "rawvideo",
    "-pix_fmt",
    "rgba",
    "-s",
    `${w}x${h}`,
    "-r",
    String(fps),
    "-i",
    "pipe:0"
  ];
  if (hasAudio) {
    const total = validateAudioWindow(cfg.audio, duration);
    const start = cfg.audio.start || 0;
    const take = Math.max(0, Math.min(duration, total - start));
    args.push("-ss", String(start), "-t", String(take), "-i", cfg.audio.file);
  }
  args.push("-map", "0:v:0");
  if (hasAudio) {
    args.push("-filter_complex", `[1:a:0]${audioFilter(cfg)}[a]`, "-map", "[a]", "-c:a", "aac", "-b:a", "192k", "-ar", "44100", "-ac", "2");
  }
  args.push("-c:v", "libx264", "-preset", "medium", "-crf", "18", "-pix_fmt", "yuv420p", "-profile:v", "high", "-g", String(fps * 2), "-r", String(fps), "-t", String(duration), "-movflags", "+faststart", tmp);
  log(`merender video ${frames} frame (${w}x${h} @ ${fps}fps, ${duration}s)…`);
  const ff = import_node_child_process4.spawn("ffmpeg", args, { stdio: ["pipe", "ignore", "pipe"] });
  let stderr = "";
  ff.stderr.on("data", (d) => {
    stderr += d.toString();
  });
  const canvas = import_canvas8.createCanvas(w, h);
  const ctx = canvas.getContext("2d");
  let stdinClosed = false;
  let ffDone = false;
  const exited = new Promise((resolve, reject) => {
    ff.on("error", reject);
    ff.on("close", (code) => {
      ffDone = true;
      resolve(code);
    });
  });
  ff.stdin.on("error", () => {
    stdinClosed = true;
  });
  try {
    for (let i = 0;i < frames; i++) {
      if (stdinClosed || ffDone)
        break;
      const t = i / fps;
      scene.renderFrame(ctx, t);
      const raw = canvas.data();
      let ok = false;
      try {
        ok = ff.stdin.write(raw);
      } catch {
        stdinClosed = true;
        break;
      }
      if (!ok) {
        const first = await Promise.race([
          import_node_events2.once(ff.stdin, "drain").then(() => "drain"),
          exited.then(() => "exit")
        ]).catch(() => "exit");
        if (first === "exit" || ffDone)
          break;
      }
      if (i % Math.max(1, Math.floor(frames / 20)) === 0 || i === frames - 1) {
        onProgress((i + 1) / frames);
      }
    }
  } catch (err) {
    ff.kill("SIGKILL");
    import_node_fs6.default.rmSync(tmp, { force: true });
    throw err;
  }
  try {
    ff.stdin.end();
  } catch {}
  const code = await exited;
  if (code !== 0 || stdinClosed) {
    import_node_fs6.default.rmSync(tmp, { force: true });
    throw new Error(`ffmpeg gagal (exit ${code}): ${stderr.trim().slice(-1200) || "tidak ada pesan stderr"}`);
  }
  if (!import_node_fs6.default.existsSync(tmp) || import_node_fs6.default.statSync(tmp).size < 1024) {
    import_node_fs6.default.rmSync(tmp, { force: true });
    throw new Error("ffmpeg selesai tetapi file video kosong/tidak ada.");
  }
  import_node_fs6.default.renameSync(tmp, outFile);
  onProgress(1);
  return { frames, duration: totalDuration, hasAudio };
}
var import_node_fs6, import_node_path6, import_node_child_process4, import_node_events2, import_canvas8;
var init_encode = __esm(() => {
  init_audio();
  init_overlay();
  import_node_fs6 = __toESM(require("node:fs"), 1);
  import_node_path6 = __toESM(require("node:path"), 1);
  import_node_child_process4 = require("node:child_process");
  import_node_events2 = require("node:events");
  import_canvas8 = globalThis.__POSTER_REQUIRE__("@napi-rs/canvas");
});

// src/lookup.mjs
function normalizeText(input) {
  return String(input ?? "").normalize("NFKD").replace(/[\u0300-\u036f]/g, "").replace(/&/g, " and ").toLowerCase().replace(/['’`]/g, "").replace(/[^\p{L}\p{N}]+/gu, " ").trim();
}
function baseTitle(raw) {
  let s = String(raw ?? "");
  s = s.replace(/[([{].*?[)\]}]/g, " ");
  s = s.replace(/\s[-–—]\s.*$/, " ");
  s = s.replace(/\s+(feat\.?|ft\.?|featuring)\s+.*$/i, " ");
  return normalizeText(s);
}
function hasVariant(raw) {
  return VARIANT_RE.test(String(raw ?? ""));
}
function textSimilarity(a, b) {
  if (!a || !b)
    return 0;
  if (a === b)
    return 100;
  if (a.startsWith(b) || b.startsWith(a)) {
    const ratio = Math.min(a.length, b.length) / Math.max(a.length, b.length);
    return 82 + 12 * ratio;
  }
  const A = new Set(a.split(" "));
  const B = new Set(b.split(" "));
  let inter = 0;
  for (const tok of A)
    if (B.has(tok))
      inter++;
  if (!inter)
    return 0;
  const containment = inter / Math.min(A.size, B.size);
  const jaccard = inter / (A.size + B.size - inter);
  return 70 * (0.6 * containment + 0.4 * jaccard);
}
function titleSimilarity(queryTitle, candTitle) {
  const qFull = normalizeText(queryTitle);
  const qBase = baseTitle(queryTitle);
  const cFull = normalizeText(candTitle);
  const cBase = baseTitle(candTitle);
  let best = 0;
  for (const [a, b, weight] of [
    [qFull, cFull, 1],
    [qFull, cBase, 0.96],
    [qBase, cBase, 0.97],
    [qBase, cFull, 0.93]
  ]) {
    if (a && b)
      best = Math.max(best, textSimilarity(a, b) * weight);
  }
  if (!hasVariant(queryTitle) && hasVariant(candTitle))
    best *= 0.86;
  return best;
}
function scoreCandidate(query, cand) {
  const titleScore = titleSimilarity(query.title, cand.title || "");
  let artistScore = null;
  if (query.artist) {
    artistScore = textSimilarity(normalizeText(query.artist), normalizeText(cand.artist || ""));
  }
  let score = titleScore;
  if (artistScore !== null)
    score += 0.32 * artistScore;
  if (cand.previewUrl)
    score += 6;
  if (Array.isArray(cand.artworkUrls) && cand.artworkUrls.length)
    score += 4;
  return { score, titleScore, artistScore };
}
function pickBestCandidate(query, candidates) {
  let best = null;
  for (const cand of candidates) {
    const meta = scoreCandidate(query, cand);
    if (meta.titleScore < MIN_TITLE_SCORE)
      continue;
    const scored = { ...cand, ...meta };
    if (!best || scored.score > best.score + 0.000000001)
      best = scored;
  }
  return best;
}
function safeHttpsUrl(value) {
  if (typeof value !== "string" || !value.trim())
    return null;
  try {
    const u = new URL(value.trim());
    if (u.protocol !== "https:" && u.protocol !== "http:")
      return null;
    if (u.protocol === "http:")
      u.protocol = "https:";
    return u.toString();
  } catch {
    return null;
  }
}
function itunesArtworkUrls(url) {
  const raw = safeHttpsUrl(url);
  if (!raw)
    return [];
  const big = raw.replace(/\/\d+x\d+(?:bb|sr)?\.(jpg|jpeg|png|webp)$/i, "/600x600bb.$1");
  const out = [];
  for (const u of [big, raw]) {
    if (u && !out.includes(u))
      out.push(u);
  }
  return out;
}
function parseItunes(data) {
  const results = Array.isArray(data?.results) ? data.results : [];
  const out = [];
  for (const r of results) {
    if (!r || typeof r !== "object")
      continue;
    const title = clean(r.trackName);
    const artist = clean(r.artistName);
    if (!title || !artist)
      continue;
    const durMs = r.trackTimeMillis ?? r.trackTime;
    const duration = Number.isFinite(Number(durMs)) && Number(durMs) > 0 ? Number(durMs) / 1000 : null;
    out.push({
      source: "itunes",
      id: r.trackId != null ? String(r.trackId) : null,
      title,
      artist,
      album: clean(r.collectionName),
      duration,
      artworkUrls: itunesArtworkUrls(r.artworkUrl100 || r.artworkUrl60 || r.artworkUrl30),
      previewUrl: safeHttpsUrl(r.previewUrl),
      previewExt: "m4a",
      url: safeHttpsUrl(r.trackViewUrl)
    });
  }
  return out;
}
function parseDeezer(data) {
  const rows = Array.isArray(data?.data) ? data.data : [];
  const out = [];
  for (const r of rows) {
    if (!r || typeof r !== "object")
      continue;
    if (r.type && r.type !== "track")
      continue;
    const title = clean(r.title);
    const artist = clean(r.artist?.name);
    if (!title || !artist)
      continue;
    const duration = Number.isFinite(Number(r.duration)) && Number(r.duration) > 0 ? Number(r.duration) : null;
    const artworkUrls = [];
    for (const u of [r.album?.cover_xl, r.album?.cover_big, r.album?.cover_medium]) {
      const safe = safeHttpsUrl(u);
      if (safe && !artworkUrls.includes(safe))
        artworkUrls.push(safe);
    }
    const id = r.id != null ? String(r.id) : null;
    out.push({
      source: "deezer",
      id,
      title,
      artist,
      album: clean(r.album?.title),
      duration,
      artworkUrls,
      previewUrl: safeHttpsUrl(r.preview),
      previewExt: "mp3",
      url: safeHttpsUrl(r.link) || (id ? `https://www.deezer.com/track/${id}` : null)
    });
  }
  return out;
}
function itunesSearchUrl(query, country = "ID") {
  const params = new URLSearchParams({
    term: [query.title, query.artist].filter(Boolean).join(" "),
    entity: "song",
    limit: "25",
    country: (country || "ID").toUpperCase()
  });
  return `https://itunes.apple.com/search?${params}`;
}
function deezerSearchUrl(query) {
  const params = new URLSearchParams({
    q: [query.title, query.artist].filter(Boolean).join(" "),
    limit: "25"
  });
  return `https://api.deezer.com/search?${params}`;
}
async function fetchJson(fetchImpl, url) {
  const res = await fetchImpl(url, {
    headers: { "user-agent": USER_AGENT, accept: "application/json" },
    signal: AbortSignal.timeout(SOURCE_TIMEOUT_MS)
  });
  if (!res.ok)
    throw new Error(`HTTP ${res.status}`);
  const text = await res.text();
  try {
    return JSON.parse(text);
  } catch {
    throw new Error("respons bukan JSON");
  }
}
function cleanMatch(match) {
  return {
    source: match.source,
    id: match.id ?? null,
    title: match.title || "",
    artist: match.artist || "",
    album: match.album || "",
    duration: Number.isFinite(Number(match.duration)) && Number(match.duration) > 0 ? Math.round(Number(match.duration) * 1000) / 1000 : null,
    artworkUrls: Array.isArray(match.artworkUrls) ? [...new Set(match.artworkUrls)] : [],
    previewUrl: match.previewUrl || null,
    previewExt: match.previewExt || "m4a",
    url: match.url || null
  };
}
async function findMatch(query, { fetchImpl = globalThis.fetch } = {}) {
  if (typeof fetchImpl !== "function") {
    throw new Error("fetch tidak tersedia (butuh Node.js >= 20).");
  }
  const errors = [];
  let bestItunes = null;
  let bestDeezer = null;
  try {
    const data = await fetchJson(fetchImpl, itunesSearchUrl(query, query.country));
    bestItunes = pickBestCandidate(query, parseItunes(data));
  } catch (err) {
    errors.push(`iTunes: ${err.message}`);
  }
  const itunesComplete = bestItunes && bestItunes.artworkUrls?.length && bestItunes.previewUrl;
  if (!itunesComplete) {
    try {
      const data = await fetchJson(fetchImpl, deezerSearchUrl(query));
      bestDeezer = pickBestCandidate(query, parseDeezer(data));
    } catch (err) {
      errors.push(`Deezer: ${err.message}`);
    }
  }
  let match = bestItunes;
  if (match && bestDeezer) {
    const compatible = bestDeezer.titleScore >= 75 && (!query.artist || bestDeezer.artistScore >= 55);
    if (compatible) {
      if (!match.artworkUrls?.length && bestDeezer.artworkUrls?.length) {
        match = { ...match, artworkUrls: bestDeezer.artworkUrls };
      }
      if (!match.previewUrl && bestDeezer.previewUrl) {
        match = { ...match, previewUrl: bestDeezer.previewUrl, previewExt: bestDeezer.previewExt };
      }
    }
  } else if (!match && bestDeezer) {
    match = bestDeezer;
  }
  if (!match) {
    const label = query.artist ? `"${query.title}" oleh ${query.artist}` : `"${query.title}"`;
    const detail = errors.length ? ` (${errors.join("; ")})` : "";
    throw new Error(`lagu ${label} tidak ditemukan di iTunes/Deezer${detail}. Periksa ejaan atau tambah "artist" untuk memperjelas.`);
  }
  return cleanMatch(match);
}
function cacheKey(query, country) {
  return import_node_crypto3.default.createHash("sha256").update(`${normalizeText(query.title)}|${normalizeText(query.artist || "")}|${country}`).digest("hex").slice(0, 16);
}
function readJson(file) {
  try {
    return JSON.parse(import_node_fs7.default.readFileSync(file, "utf8"));
  } catch {
    return null;
  }
}
function writeAtomic(file, data) {
  import_node_fs7.default.mkdirSync(import_node_path7.default.dirname(file), { recursive: true });
  const tmp = import_node_path7.default.join(import_node_path7.default.dirname(file), `.${import_node_path7.default.basename(file)}.tmp-${process.pid}`);
  try {
    import_node_fs7.default.writeFileSync(tmp, data);
    import_node_fs7.default.renameSync(tmp, file);
  } catch (err) {
    import_node_fs7.default.rmSync(tmp, { force: true });
    throw err;
  }
}
function existingFile(dir, name) {
  if (typeof name !== "string" || !name)
    return null;
  const file = import_node_path7.default.join(dir, import_node_path7.default.basename(name));
  try {
    const st = import_node_fs7.default.statSync(file);
    return st.isFile() && st.size > 0 ? file : null;
  } catch {
    return null;
  }
}
function loadEntry(dir, query) {
  const info = readJson(import_node_path7.default.join(dir, "info.json"));
  if (!info || info.v !== INFO_VERSION || !info.match)
    return null;
  const q = info.query || {};
  if (q.titleKey !== normalizeText(query.title) || q.artistKey !== normalizeText(query.artist || "") || q.country !== query.country) {
    return null;
  }
  const coverFile = existingFile(dir, info.files?.cover);
  const previewFile = existingFile(dir, info.files?.preview);
  const coverExpected = Array.isArray(info.match.artworkUrls) && info.match.artworkUrls.length > 0;
  const previewExpected = !!info.match.previewUrl;
  const complete = (!coverExpected || !!coverFile) && (!previewExpected || !!previewFile);
  const fetchedMs = Date.parse(info.fetchedAt || "");
  const ageMs = Number.isFinite(fetchedMs) ? Math.max(0, Date.now() - fetchedMs) : Infinity;
  return { dir, info, coverFile, previewFile, complete, ageMs };
}
function detectImageExt(buf) {
  if (!Buffer.isBuffer(buf))
    return null;
  if (buf.length >= 3 && buf[0] === 255 && buf[1] === 216 && buf[2] === 255)
    return "jpg";
  if (buf.length >= 8 && buf.subarray(0, 8).equals(PNG_SIG))
    return "png";
  if (buf.length >= 12 && buf.subarray(0, 4).toString("ascii") === "RIFF" && buf.subarray(8, 12).toString("ascii") === "WEBP")
    return "webp";
  return null;
}
async function downloadCover(urls, fetchImpl) {
  let lastErr = new Error("URL cover kosong");
  for (const url of urls) {
    const safe = safeHttpsUrl(url);
    if (!safe)
      continue;
    try {
      const res = await fetchImpl(safe, {
        headers: { "user-agent": USER_AGENT, accept: "image/*" },
        signal: AbortSignal.timeout(DOWNLOAD_TIMEOUT_MS)
      });
      if (!res.ok)
        throw new Error(`HTTP ${res.status}`);
      const declared = Number(res.headers?.get?.("content-length") || 0);
      if (declared > MAX_COVER_BYTES)
        throw new Error("gambar terlalu besar");
      const buf = Buffer.from(await res.arrayBuffer());
      if (buf.length < 64)
        throw new Error("gambar kosong/terlalu kecil");
      if (buf.length > MAX_COVER_BYTES)
        throw new Error("gambar terlalu besar");
      const ext = detectImageExt(buf);
      if (!ext)
        throw new Error("format gambar tidak dikenali");
      return { buf, ext };
    } catch (err) {
      lastErr = err;
    }
  }
  throw lastErr;
}
async function downloadPreview(url, fetchImpl) {
  const safe = safeHttpsUrl(url);
  if (!safe)
    throw new Error("URL preview kosong");
  const res = await fetchImpl(safe, {
    headers: { "user-agent": USER_AGENT },
    signal: AbortSignal.timeout(DOWNLOAD_TIMEOUT_MS)
  });
  if (!res.ok)
    throw new Error(`HTTP ${res.status}`);
  const declared = Number(res.headers?.get?.("content-length") || 0);
  if (declared > MAX_PREVIEW_BYTES)
    throw new Error("preview terlalu besar");
  const buf = Buffer.from(await res.arrayBuffer());
  if (buf.length < 1024)
    throw new Error("preview kosong/terlalu kecil");
  if (buf.length > MAX_PREVIEW_BYTES)
    throw new Error("preview terlalu besar");
  return buf;
}
function cleanupDir(dir, keep) {
  let names;
  try {
    names = import_node_fs7.default.readdirSync(dir);
  } catch {
    return;
  }
  for (const name of names) {
    if (keep.has(name))
      continue;
    if (/^(cover|preview)\.(jpg|jpeg|png|webp|m4a|mp3)$/i.test(name)) {
      try {
        import_node_fs7.default.unlinkSync(import_node_path7.default.join(dir, name));
      } catch {}
    }
  }
}
async function lookupSong(query, {
  cacheRoot = defaultLookupCacheDir(),
  fetchImpl = globalThis.fetch,
  refresh = false,
  ttlDays = 30,
  warn = () => {}
} = {}) {
  const country = (query.country || "ID").toUpperCase();
  const q = { title: query.title, artist: query.artist || "", country };
  const dir = import_node_path7.default.join(cacheRoot, cacheKey(q, country));
  const old = loadEntry(dir, q);
  const ttlMs = Math.max(0, Number(ttlDays) || 0) * 24 * 60 * 60 * 1000;
  const oldResult = () => ({
    match: old.info.match,
    coverFile: old.coverFile,
    previewFile: old.previewFile,
    cached: true
  });
  if (!refresh && old && old.complete && old.ageMs <= ttlMs)
    return oldResult();
  let match;
  try {
    match = await findMatch(q, { fetchImpl });
  } catch (err) {
    if (old && old.info.match) {
      warn(`lookup "${q.title}" gagal (${err.message}); memakai cache lama.`);
      return { ...oldResult(), stale: true };
    }
    throw err;
  }
  import_node_fs7.default.mkdirSync(dir, { recursive: true });
  let coverName = null;
  if (match.artworkUrls.length) {
    try {
      const got = await downloadCover(match.artworkUrls, fetchImpl);
      coverName = `cover.${got.ext}`;
      writeAtomic(import_node_path7.default.join(dir, coverName), got.buf);
    } catch (err) {
      if (old?.coverFile) {
        coverName = import_node_path7.default.basename(old.coverFile);
        warn(`gagal mengunduh cover "${q.title}" (${err.message}); memakai cover cache lama.`);
      } else {
        warn(`gagal mengunduh cover "${q.title}": ${err.message}; memakai cover prosedural.`);
      }
    }
  }
  let previewName = null;
  if (match.previewUrl) {
    try {
      const buf = await downloadPreview(match.previewUrl, fetchImpl);
      previewName = `preview.${match.previewExt || "m4a"}`;
      writeAtomic(import_node_path7.default.join(dir, previewName), buf);
    } catch (err) {
      if (old?.previewFile) {
        previewName = import_node_path7.default.basename(old.previewFile);
        warn(`gagal mengunduh preview audio "${q.title}" (${err.message}); memakai preview cache lama.`);
      } else {
        warn(`gagal mengunduh preview audio "${q.title}": ${err.message}; tanpa preview.`);
      }
    }
  }
  const info = {
    v: INFO_VERSION,
    query: {
      title: q.title,
      artist: q.artist,
      country,
      titleKey: normalizeText(q.title),
      artistKey: normalizeText(q.artist)
    },
    fetchedAt: new Date().toISOString(),
    match,
    files: { cover: coverName, preview: previewName }
  };
  writeAtomic(import_node_path7.default.join(dir, "info.json"), JSON.stringify(info, null, 2) + `
`);
  cleanupDir(dir, new Set(["info.json", coverName, previewName].filter(Boolean)));
  return {
    match,
    coverFile: coverName ? import_node_path7.default.join(dir, coverName) : null,
    previewFile: previewName ? import_node_path7.default.join(dir, previewName) : null,
    cached: false
  };
}
async function resolveSongs(cfg, {
  log = () => {},
  warn = () => {},
  fetchImpl = globalThis.fetch,
  noLookup = false,
  refresh = false,
  cacheRoot
} = {}) {
  const fallbackCache = defaultLookupCacheDir();
  const lookup = cfg.lookup || {
    enabled: true,
    country: "ID",
    cacheDir: fallbackCache,
    refresh: false,
    ttlDays: 30
  };
  const enabled = lookup.enabled !== false && !noLookup;
  const doRefresh = refresh || !!lookup.refresh;
  const root = cacheRoot || lookup.cacheDir || fallbackCache;
  const country = (lookup.country || "ID").toUpperCase();
  const ttlDays = lookup.ttlDays ?? 30;
  const forced = new Set;
  if (cfg.audio && Number.isInteger(cfg.audio.song))
    forced.add(cfg.audio.song - 1);
  const stats = { lookedUp: 0, cached: 0, skipped: 0 };
  for (let i = 0;i < cfg.songs.length; i++) {
    const song = cfg.songs[i];
    const forcedPreview = forced.has(i);
    const needs = !song.artist || !song.cover || song.duration == null || forcedPreview;
    if (!needs)
      continue;
    if (!enabled) {
      if (forcedPreview) {
        throw new Error(`Audio preview lagu ke-${i + 1} ("${song.title}") butuh lookup internet, tapi lookup dimatikan.`);
      }
      stats.skipped++;
      log(`lookup dilewati (nonaktif): "${song.title}" memakai data manual/cover prosedural.`);
      continue;
    }
    if (typeof fetchImpl !== "function") {
      throw new Error("fetch tidak tersedia (butuh Node.js >= 20).");
    }
    const query = { title: song.title, artist: song.artist || "", country };
    let r;
    try {
      r = await lookupSong(query, {
        cacheRoot: root,
        fetchImpl,
        refresh: doRefresh,
        ttlDays,
        warn
      });
    } catch (err) {
      throw new Error(`Lookup lagu ke-${i + 1} ("${song.title}") gagal: ${err.message}`);
    }
    if (r.cached)
      stats.cached++;
    else
      stats.lookedUp++;
    if (!song.artist && r.match.artist)
      song.artist = r.match.artist;
    if (!song.cover && r.coverFile)
      song.cover = r.coverFile;
    if (song.duration == null && Number.isFinite(r.match.duration) && r.match.duration > 0) {
      song.duration = Math.max(1, Math.round(r.match.duration));
    }
    if (r.previewFile)
      song.previewFile = r.previewFile;
    else if (song.previewFile === undefined)
      song.previewFile = null;
    song.lookup = {
      source: r.match.source,
      id: r.match.id ?? null,
      title: r.match.title || "",
      artist: r.match.artist || "",
      album: r.match.album || "",
      url: r.match.url || null,
      cached: !!r.cached
    };
    if (song.duration != null && song.start >= song.duration) {
      throw new Error(`songs[${i}].start (${song.start}) harus lebih kecil dari durasi lagu "${song.title}" (${song.duration} dtk).`);
    }
    const from = query.artist ? `${song.title} / ${query.artist}` : song.title;
    log(`lookup "${from}" → ${r.match.artist || "?"} — ${r.match.title || "?"} (${r.match.source}${r.cached ? ", cache" : ""})`);
  }
  return stats;
}
function finalizeAudio(cfg, { warn = () => {} } = {}) {
  const audio = cfg.audio;
  if (!audio || audio.file)
    return audio;
  if (Number.isInteger(audio.song)) {
    const song = cfg.songs[audio.song - 1];
    if (!song || !song.previewFile || !import_node_fs7.default.existsSync(song.previewFile)) {
      throw new Error(`Preview audio lagu ke-${audio.song} ("${song?.title || "?"}") tidak tersedia. ` + "Pastikan lookup aktif, atau pakai audio.file manual.");
    }
    cfg.audio = { file: song.previewFile, start: audio.start, fadeOut: audio.fadeOut, volume: audio.volume };
    return cfg.audio;
  }
  if (audio.auto) {
    const song = cfg.songs.find((s) => s.previewFile && import_node_fs7.default.existsSync(s.previewFile));
    if (song) {
      cfg.audio = { file: song.previewFile, start: audio.start, fadeOut: audio.fadeOut, volume: audio.volume };
      return cfg.audio;
    }
    cfg.audio = null;
    if (cfg.songs.some((s) => s.lookup)) {
      warn("Tidak ada preview audio dari hasil lookup; video dibuat tanpa suara.");
    }
  }
  return cfg.audio;
}
var import_node_fs7, import_node_path7, import_node_crypto3, INFO_VERSION = 1, USER_AGENT = "PosterLagu/0.1 (local poster renderer)", SOURCE_TIMEOUT_MS = 20000, DOWNLOAD_TIMEOUT_MS = 45000, MAX_COVER_BYTES, MAX_PREVIEW_BYTES, MIN_TITLE_SCORE = 55, VARIANT_RE, PNG_SIG, clean = (v) => typeof v === "string" ? v.trim() : "";
var init_lookup = __esm(() => {
  init_runtime();
  import_node_fs7 = __toESM(require("node:fs"), 1);
  import_node_path7 = __toESM(require("node:path"), 1);
  import_node_crypto3 = __toESM(require("node:crypto"), 1);
  MAX_COVER_BYTES = 10 * 1024 * 1024;
  MAX_PREVIEW_BYTES = 12 * 1024 * 1024;
  VARIANT_RE = /\b(acoustic|live|remix|karaoke|instrumental|cover|slowed|reverb|sped\s*up|nightcore|lo-?fi|demo)\b/i;
  PNG_SIG = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
});

// poster.mjs
function parseArgs(argv) {
  const out = { _: [] };
  for (let i = 0;i < argv.length; i++) {
    const a = argv[i];
    if (!a.startsWith("--")) {
      out._.push(a);
      continue;
    }
    const key = a.slice(2);
    if (key === "help") {
      out.help = true;
      continue;
    }
    if (key === "no-cutout") {
      out.noCutout = true;
      continue;
    }
    if (key === "no-lookup") {
      out.noLookup = true;
      continue;
    }
    if (key === "refresh") {
      out.refresh = true;
      continue;
    }
    const next = argv[i + 1];
    if (next === undefined || next.startsWith("--")) {
      throw new Error(`Opsi --${key} butuh nilai.`);
    }
    out[key] = next;
    i++;
  }
  return out;
}
function cmdPresets() {
  const block = (title, items) => `${title}:
  ${items.join(`
  `)}`;
  console.log([
    "Nilai config yang tersedia",
    "",
    `ratio   : ${Object.entries(RATIOS).map(([k, v]) => `${k} (${v.width}x${v.height})`).join(", ")}`,
    `layout  : ${LAYOUTS.join(", ")}`,
    `grade   : ${GRADES.join(", ")}`,
    `ground  : ${GROUNDS.join(", ")}`,
    `film    : ${FILMS.join(", ")}`,
    `enhance : ${ENHANCES.join(", ")}`,
    `format  : ${FORMATS.join(", ")}`,
    "",
    "Keterangan singkat:",
    "  layout  auto = pilih otomatis dari jumlah lagu & rasio",
    "  grade   natural | mono | golden | bluehour | vivid | faded",
    "  ground  flat | mesh | mist | duotone  (jenis latar panggung)",
    "  film    bloom | flare | glints | grain | vignette",
    "  enhance none | sharp (unsharp) | hd (Real-ESRGAN x4, lambat di CPU)",
    "  songs   string judul saja, atau objek { title, artist?, cover?, ... }",
    "  audio   kosong = preview lagu pertama hasil lookup; { song: 1 } pilih lagu;",
    '          { file: "..." } manual; null/false = tanpa suara',
    '  lookup  true/false atau { country: "ID", cacheDir?, refresh?, ttlDays? }',
    "",
    "Mulai: isi foto & songs di config, lalu jalankan render."
  ].join(`
`));
}
function starterConfig() {
  return {
    photo: "foto.jpg",
    cutout: true,
    enhance: "sharp",
    layout: "auto",
    seed: 7,
    ratio: "9:16",
    duration: 8,
    fps: 30,
    format: "both",
    grade: "mono",
    ground: "mesh",
    film: ["bloom", "flare", "glints", "grain", "vignette"],
    fade: 0.6,
    lookup: { country: "ID" },
    text: {
      title: "",
      subtitle: "",
      credit: "@namakamu"
    },
    songs: ["Judul Lagu Pertama", "Judul Lagu Kedua"],
    outDir: "out",
    name: "poster"
  };
}
function cmdInit(file) {
  const dest = import_node_path8.default.resolve(file || "poster.json");
  if (import_node_fs8.default.existsSync(dest)) {
    throw new Error(`File sudah ada, tidak ditimpa: ${dest}`);
  }
  import_node_fs8.default.mkdirSync(import_node_path8.default.dirname(dest), { recursive: true });
  import_node_fs8.default.writeFileSync(dest, JSON.stringify(starterConfig(), null, 2) + `
`);
  console.log(`Config awal ditulis ke ${dest}`);
  console.log("Langkah berikutnya: taruh foto (foto.jpg) di folder yang sama, lalu:");
  console.log(`  ${USAGE} render ${import_node_path8.default.relative(process.cwd(), dest) || dest}`);
  console.log('Cukup tulis judul lagu di "songs" — artis, cover, durasi & preview dicari otomatis.');
  console.log("Tanpa internet: tambah --no-lookup (cover dibuat prosedural).");
}
async function cmdModels() {
  console.log("Menyiapkan model ONNX (verifikasi SHA-256)…");
  await ensureModels({
    log: (m) => console.log(m)
  });
  for (const [, info] of Object.entries(MODELS)) {
    const p = import_node_path8.default.join(modelsDir(), info.file);
    console.log(`  ok ${info.file} (${import_node_fs8.default.statSync(p).size} byte)`);
  }
  console.log("Model siap.");
}
async function cmdRender(args) {
  const configPath = args._[1];
  if (!configPath)
    throw new Error(`Sebutkan file config: ${USAGE} render <config.json>`);
  const overrides = {};
  if (args.format) {
    if (!FORMATS.includes(args.format))
      throw new Error(`--format harus salah satu dari: ${FORMATS.join(", ")}`);
    overrides.format = args.format;
  }
  if (args.name)
    overrides.name = args.name;
  if (args["out-dir"])
    overrides.outDir = args["out-dir"];
  if (args.seed !== undefined) {
    const n = Number(args.seed);
    if (!Number.isInteger(n) || n < 0)
      throw new Error("--seed harus bilangan bulat >= 0.");
    overrides.seed = n;
  }
  if (args.noCutout)
    overrides.cutout = false;
  const cfg = loadConfig(configPath, overrides);
  const wantsPng = cfg.format === "png" || cfg.format === "both";
  const wantsMp4 = cfg.format === "mp4" || cfg.format === "both";
  cfg.wantsVideo = wantsMp4;
  if (wantsMp4)
    assertFfmpeg();
  for (const wmsg of cfg.warnings)
    console.warn(`Peringatan: ${wmsg}`);
  const log = (m) => console.log(`• ${m}`);
  const warn = (m) => console.warn(`Peringatan: ${m}`);
  console.log(`Poster Lagu ${VERSION} — ${cfg.width}x${cfg.height} ${cfg.ratio}, ${cfg.duration}s @${cfg.fps}fps, format ${cfg.format}`);
  if (cfg.lookup.enabled && !args.noLookup) {
    log(`lookup lagu aktif (${cfg.lookup.country}, cache ${cfg.lookup.cacheDir})`);
  } else {
    log("lookup lagu nonaktif");
  }
  await resolveSongs(cfg, {
    log,
    warn,
    noLookup: Boolean(args.noLookup),
    refresh: Boolean(args.refresh)
  });
  finalizeAudio(cfg, { warn });
  const t0 = Date.now();
  const scene = await createScene(cfg, { log });
  import_node_fs8.default.mkdirSync(cfg.outDir, { recursive: true });
  const results = [];
  if (wantsPng) {
    const pngPath = import_node_path8.default.join(cfg.outDir, `${cfg.name}.png`);
    const heroT = args.time !== undefined ? Number(args.time) : scene.heroT;
    if (!Number.isFinite(heroT) || heroT < 0 || heroT > cfg.duration) {
      throw new Error(`--time harus di antara 0 dan ${cfg.duration}.`);
    }
    log(`merender PNG (frame t=${heroT.toFixed(2)}s)…`);
    const canvas = scene.renderPNG(heroT);
    writePngAtomic(canvas, pngPath);
    results.push({ type: "png", file: pngPath, bytes: import_node_fs8.default.statSync(pngPath).size });
  }
  if (wantsMp4) {
    const mp4Path = import_node_path8.default.join(cfg.outDir, `${cfg.name}.mp4`);
    let lastPct = -1;
    const tVideo = Date.now();
    const r = await renderVideo({
      scene,
      cfg,
      outFile: mp4Path,
      log,
      onProgress: (p) => {
        const pct = Math.floor(p * 100);
        if (pct >= lastPct + 20 || pct === 100) {
          lastPct = pct;
          log(`video ${pct}%`);
        }
      }
    });
    const info = probeMedia(mp4Path);
    const v = info.streams.find((s) => s.codec_type === "video");
    const a = info.streams.find((s) => s.codec_type === "audio");
    if (!v)
      throw new Error("File video tidak memiliki stream video.");
    if (cfg.audio && !a)
      throw new Error("Stream audio hilang dari video.");
    results.push({
      type: "mp4",
      file: mp4Path,
      bytes: import_node_fs8.default.statSync(mp4Path).size,
      duration: Number(info.format.duration),
      video: v.codec_name,
      audio: a ? a.codec_name : null,
      width: v.width,
      height: v.height,
      fps: v.r_frame_rate
    });
    log(`video selesai dalam ${((Date.now() - tVideo) / 1000).toFixed(1)}s`);
  }
  console.log("");
  console.log(`Selesai dalam ${((Date.now() - t0) / 1000).toFixed(1)}s:`);
  for (const r of results) {
    const mb = (r.bytes / 1024 / 1024).toFixed(2);
    if (r.type === "png")
      console.log(`  PNG : ${r.file} (${mb} MB)`);
    else
      console.log(`  MP4 : ${r.file} (${mb} MB, ${r.duration.toFixed(2)}s, ${r.width}x${r.height} ${r.video}${r.audio ? " + " + r.audio : ""})`);
  }
}
async function main() {
  const argv = process.argv.slice(2);
  if (!argv.length) {
    console.log(HELP);
    return;
  }
  const args = parseArgs(argv);
  if (args.help || args._[0] === "help") {
    console.log(HELP);
    return;
  }
  const cmd = args._[0];
  if (cmd === "render")
    return cmdRender(args);
  if (cmd === "models")
    return cmdModels();
  if (cmd === "presets")
    return cmdPresets();
  if (cmd === "init")
    return cmdInit(args._[1]);
  throw new Error(`Perintah tidak dikenal: ${cmd}

${HELP}`);
}
var import_node_fs8, import_node_path8, VERSION = "0.1.0", SCRIPT_NAME, USAGE, CACHE_LABEL, HELP;
var init_poster = __esm(() => {
  init_config();
  init_models();
  init_scene();
  init_encode();
  init_lookup();
  init_runtime();
  import_node_fs8 = __toESM(require("node:fs"), 1);
  import_node_path8 = __toESM(require("node:path"), 1);
  SCRIPT_NAME = import_node_path8.default.basename(process.argv[1] || "poster.mjs");
  USAGE = SCRIPT_NAME.endsWith(".mjs") ? `node ${SCRIPT_NAME}` : "poster-lagu";
  CACHE_LABEL = isStandalone() ? "~/.cache/poster-lagu/lookup/" : "cache/lookup/";
  HELP = `Poster Lagu ${VERSION} — ubah foto + kartu lagu jadi poster PNG / video MP4.

Pemakaian:
  ${USAGE} render <config.json> [opsi]
  ${USAGE} models
  ${USAGE} presets
  ${USAGE} init [file.json]
  ${USAGE} --help

Opsi render:
  --format png|mp4|both   Pilih keluaran (menimpa config; default ikut config / both)
  --name <nama>           Nama file keluaran tanpa ekstensi (default: poster)
  --out-dir <folder>      Folder keluaran (default: out di samping config)
  --time <detik>          Waktu frame untuk PNG (default: frame hero ~2 dtk)
  --seed <angka>          Seed tata letak/partikel
  --no-cutout             Matikan pemisahan orang (foto utuh full-bleed)
  --no-lookup             Jangan cari lagu ke internet (judul saja -> cover prosedural)
  --refresh               Paksa ambil ulang info/cover/preview lagu dari internet
  --help                  Bantuan ini

Cukup tulis judul lagu di "songs", misalnya:
  "songs": ["Tak Segampang Itu", "Sial"]
Artis, cover, durasi, dan preview audio dicari otomatis (iTunes, fallback Deezer)
lalu di-cache di ${CACHE_LABEL} Tanpa internet: tambah --no-lookup.

Contoh:
  ${USAGE} init poster.json
  ${USAGE} render poster.json --format png
  ${USAGE} models
`;
  main().catch((err) => {
    console.error(`Gagal: ${err.message}`);
    process.exitCode = 1;
  });
});

// src/single-runtime.mjs
var import_node_fs = __toESM(require("node:fs"), 1);
var import_node_os = __toESM(require("node:os"), 1);
var import_node_path = __toESM(require("node:path"), 1);
var import_node_module = __toESM(require("node:module"), 1);
var import_node_child_process = require("node:child_process");
var DEPENDENCIES = {
  "@napi-rs/canvas": "1.2.1",
  "onnxruntime-node": "1.31.1"
};
var DEP_NAMES = Object.keys(DEPENDENCIES);
function singleCacheBase(env = process.env) {
  if (env.POSTER_LAGU_CACHE)
    return import_node_path.default.resolve(env.POSTER_LAGU_CACHE);
  const base = env.XDG_CACHE_HOME || import_node_path.default.join(import_node_os.default.homedir(), ".cache");
  return import_node_path.default.join(base, "poster-lagu");
}
function canResolveAll(req) {
  try {
    for (const name of DEP_NAMES)
      req.resolve(name);
    return true;
  } catch {
    return false;
  }
}
function runNpmInstall({ depsDir }) {
  const npm = process.platform === "win32" ? "npm.cmd" : "npm";
  const res = import_node_child_process.spawnSync(npm, ["install", "--no-audit", "--no-fund", "--loglevel=error"], {
    cwd: depsDir,
    stdio: "inherit",
    env: { ...process.env, npm_config_update_notifier: "false" }
  });
  if (res.error) {
    throw new Error(`npm tidak bisa dijalankan (${res.error.message}). Pasang Node.js + npm, atau sediakan node_modules berisi ${DEP_NAMES.join(" dan ")}.`);
  }
  if (res.status !== 0) {
    throw new Error(`npm install gagal (kode ${res.status}). Periksa koneksi internet lalu coba lagi.`);
  }
}
function resolveDependencies({
  cacheBase = singleCacheBase(),
  file = globalThis.__POSTER_SINGLE_FILE__,
  log = () => {},
  runInstall
} = {}) {
  if (!file)
    throw new Error("File .mjs ini harus dijalankan sebagai file utama: node poster.mjs ...");
  const singleFile = import_node_path.default.resolve(file);
  const localReq = import_node_module.default.createRequire(singleFile);
  if (canResolveAll(localReq)) {
    return { require: localReq, mode: "lokal", depsDir: null };
  }
  const depsDir = import_node_path.default.join(cacheBase, "deps");
  const packagePath = import_node_path.default.join(depsDir, "package.json");
  const cacheReq = import_node_module.default.createRequire(packagePath);
  if (canResolveAll(cacheReq)) {
    return { require: cacheReq, mode: "cache", depsDir };
  }
  import_node_fs.default.mkdirSync(depsDir, { recursive: true });
  import_node_fs.default.writeFileSync(packagePath, JSON.stringify({
    name: "poster-lagu-runtime",
    private: true,
    dependencies: DEPENDENCIES
  }, null, 2) + `
`);
  log(`mengunduh dependensi (${DEP_NAMES.join(", ")}) sekali saja ke ${depsDir}…`);
  try {
    (runInstall || runNpmInstall)({ depsDir });
  } catch (err) {
    throw new Error(`Gagal menyiapkan dependensi: ${err.message}`);
  }
  if (!canResolveAll(cacheReq)) {
    throw new Error(`Dependensi tidak ditemukan setelah instalasi di ${depsDir}.`);
  }
  return { require: cacheReq, mode: "cache", depsDir };
}
function initSingleRuntime({
  cacheBase = singleCacheBase(),
  file = globalThis.__POSTER_SINGLE_FILE__,
  log = (msg) => console.log(`• ${msg}`),
  runInstall
} = {}) {
  const deps = resolveDependencies({ cacheBase, file, log, runInstall });
  const info = {
    standalone: true,
    cacheBase,
    root: cacheBase,
    depsDir: deps.depsDir,
    depsMode: deps.mode,
    dependencies: DEPENDENCIES,
    modelsDir: import_node_path.default.join(cacheBase, "models"),
    fontsDir: import_node_path.default.join(cacheBase, "fonts"),
    lookupCacheDir: import_node_path.default.join(cacheBase, "lookup")
  };
  globalThis.__POSTER_LAGU_RUNTIME__ = info;
  globalThis.__POSTER_REQUIRE__ = deps.require;
  return info;
}

// scripts/single-entry.mjs
try {
  initSingleRuntime();
} catch (err) {
  console.error(`Gagal: ${err?.message || err}`);
  process.exit(1);
}
Promise.resolve().then(() => (init_poster(), {})).catch((err) => {
  console.error(`Gagal: ${err?.message || err}`);
  process.exitCode = 1;
});

})(__plModule.exports, __plRequire, __plModule, __plFile, __plDirname(__plFile));
