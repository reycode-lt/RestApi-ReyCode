/*
 * shortlink — Pemendek link + statistik klik
 * Creator: ReyCode
 * Ganti BASE_URL dengan domain kamu
 */
const fs = require("fs");
const path = require("path");
const crypto = require("crypto");
const BASE_URL = "https://example.com";

const DB_FILE = path.join(__dirname, "database", "shortlinks.json");
const RESERVED = new Set(["api", "auth", "avatar", "beli", "canvas", "dashboard", "docs", "download", "eggs", "harga", "installpanel", "login", "owner", "profile", "riwayat", "s", "search", "stalker", "status", "subdomain", "system", "tools"]);

let links = {};
try {
  links = JSON.parse(fs.readFileSync(DB_FILE, "utf8")) || {};
} catch {
  links = {};
}

function httpError(statusCode, message) {
  const err = new Error(message);
  err.statusCode = statusCode;
  return err;
}

function save() {
  fs.mkdirSync(path.dirname(DB_FILE), { recursive: true });
  const tmp = DB_FILE + ".tmp";
  fs.writeFileSync(tmp, JSON.stringify(links, null, 2));
  fs.renameSync(tmp, DB_FILE);
}

function isPrivateHost(hostname) {
  const host = String(hostname || "").toLowerCase().replace(/^\[|\]$/g, "");
  if (!host || host === "localhost" || host.endsWith(".localhost") || host.endsWith(".local") || host.endsWith(".internal")) return true;
  if (host === "::1" || host.startsWith("fe80:") || host.startsWith("fc") || host.startsWith("fd")) return true;
  const parts = host.split(".");
  if (parts.length === 4 && parts.every((part) => /^\d+$/.test(part))) {
    const [a, b] = parts.map(Number);
    if (a === 10 || a === 127 || a === 0) return true;
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 192 && b === 168) return true;
    if (a === 169 && b === 254) return true;
    if (a === 100 && b >= 64 && b <= 127) return true;
  }
  return false;
}

function validateUrl(raw) {
  const value = String(raw || "").trim();
  if (!value) throw httpError(400, "Parameter url wajib diisi.");
  if (value.length > 2048) throw httpError(400, "URL terlalu panjang, maksimal 2048 karakter.");
  let parsed;
  try {
    parsed = new URL(value);
  } catch {
    throw httpError(400, "URL tidak valid. Contoh https://id.wikipedia.org/wiki/Node.js.");
  }
  if (!["http:", "https:"].includes(parsed.protocol)) throw httpError(400, "URL cuma boleh http atau https.");
  if (parsed.username || parsed.password) throw httpError(400, "URL tidak boleh berisi username atau password.");
  if (isPrivateHost(parsed.hostname)) throw httpError(400, "URL localhost atau IP private tidak boleh dipendekkan.");
  let ownHost = "";
  try {
    ownHost = new URL(BASE_URL).hostname.toLowerCase();
  } catch {}
  if (ownHost && parsed.hostname.toLowerCase() === ownHost) throw httpError(400, "URL domain sendiri tidak boleh dipendekkan.");
  return parsed.href;
}

function validateCustom(raw) {
  const code = String(raw || "").trim();
  if (!code) return "";
  if (!/^[A-Za-z0-9-]{3,20}$/.test(code)) throw httpError(400, "Custom code harus 3-20 karakter huruf, angka, atau strip.");
  if (RESERVED.has(code.toLowerCase())) throw httpError(400, "Custom code itu sudah dipakai sistem, pilih yang lain.");
  return code;
}

function randomCode() {
  const chars = "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789";
  for (let attempt = 0; attempt < 50; attempt++) {
    const bytes = crypto.randomBytes(6);
    let code = "";
    for (const byte of bytes) code += chars[byte % chars.length];
    if (!links[code]) return code;
  }
  throw httpError(500, "Gagal membuat kode pendek, coba lagi.");
}

function view(code, item) {
  return {
    code,
    shortUrl: BASE_URL + "/s/" + code,
    url: item.url,
    clicks: Number(item.clicks || 0),
    createdAt: item.createdAt,
    lastClickAt: item.lastClickAt || null
  };
}

function create(input) {
  const url = validateUrl(input && input.url);
  const custom = validateCustom(input && input.custom);
  if (custom && links[custom]) throw httpError(409, "Custom code sudah dipakai, pilih yang lain.");
  const code = custom || randomCode();
  links[code] = { url, clicks: 0, createdAt: new Date().toISOString(), lastClickAt: null };
  try {
    save();
  } catch {
    delete links[code];
    throw httpError(500, "Gagal menyimpan shortlink, coba lagi.");
  }
  return view(code, links[code]);
}

function stats(code) {
  const key = String(code || "").trim();
  if (!key) throw httpError(400, "Parameter code wajib diisi.");
  if (!links[key]) throw httpError(404, "Shortlink tidak ditemukan.");
  return view(key, links[key]);
}

function resolve(code) {
  const key = String(code || "").trim();
  const item = links[key];
  if (!item) return null;
  item.clicks = Number(item.clicks || 0) + 1;
  item.lastClickAt = new Date().toISOString();
  try {
    save();
  } catch {}
  return item.url;
}

module.exports = { create, stats, resolve };

if (require.main === module) {
  const result = create({ url: process.argv[2] || "https://id.wikipedia.org/wiki/Node.js" });
  console.log(result);
  console.log(stats(result.code));
}
