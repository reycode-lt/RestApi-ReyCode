const fs = require("fs");
const path = require("path");
const crypto = require("crypto");
const config = require("./config");

try {
  const envText = fs.readFileSync(path.join(__dirname, ".env"), "utf8");
  for (const line of envText.split(/\r?\n/)) {
    const match = line.match(/^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)\s*$/);
    if (match && match[2] && !process.env[match[1]]) process.env[match[1]] = match[2].replace(/^["']|["']$/g, "");
  }
} catch {}
const telegram = require("./telegram");

const plans = {
  free: { name: "Free", quota: 250, maxKeys: 1, custom: false, price: 0, period: "selamanya" },
  premium: { name: "Premium", quota: 1000, maxKeys: 3, custom: true, price: 7000, period: "bulan" },
  vip: { name: "VIP", quota: 10000, maxKeys: 10, custom: true, price: 20000, period: "bulan" }
};
const usersFile = path.join(__dirname, "database", "users.json");
let db = { users: [], grants: [], orders: [], limitGrants: [], ownerAudit: [], dailyStats: {}, coupons: [], revokedSessions: [] };
try {
  db = JSON.parse(fs.readFileSync(usersFile, "utf8")) || { users: [], grants: [], orders: [], limitGrants: [], ownerAudit: [], dailyStats: {}, coupons: [], revokedSessions: [] };
  if (!Array.isArray(db.users)) db.users = [];
  if (!Array.isArray(db.grants)) db.grants = [];
  if (!Array.isArray(db.orders)) db.orders = [];
  if (!Array.isArray(db.limitGrants)) db.limitGrants = [];
  if (!Array.isArray(db.ownerAudit)) db.ownerAudit = [];
  if (!db.dailyStats || typeof db.dailyStats !== "object" || Array.isArray(db.dailyStats)) db.dailyStats = {};
  if (!Array.isArray(db.coupons)) db.coupons = [];
  if (!Array.isArray(db.revokedSessions)) db.revokedSessions = [];
} catch {}
function saveDb() {
  fs.mkdirSync(path.dirname(usersFile), { recursive: true });
  const tmp = usersFile + ".tmp";
  fs.writeFileSync(tmp, JSON.stringify(db, null, 2));
  fs.renameSync(tmp, usersFile);
}
function sessionSecret() {
  if (process.env.SESSION_SECRET) return process.env.SESSION_SECRET;
  const file = path.join(__dirname, "database", ".session-secret");
  try {
    const existing = fs.readFileSync(file, "utf8").trim();
    if (existing) return existing;
  } catch {}
  const created = crypto.randomBytes(32).toString("hex");
  try {
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, created, { mode: 0o600 });
  } catch {}
  return created;
}
const secret = sessionSecret();
function clientIp(req) {
  const cf = req && req.headers && req.headers["cf-connecting-ip"];
  if (cf) return String(cf).split(",")[0].trim();
  const xff = req && req.headers && req.headers["x-forwarded-for"];
  if (xff) return String(xff).split(",")[0].trim();
  return String((req && req.socket && req.socket.remoteAddress) || "");
}
function logAuth(event, fields) {
  try { console.log("[auth] " + JSON.stringify({ event, at: new Date().toISOString(), ...(fields || {}) })); } catch {}
}
const failBuckets = new Map();
function bucketPrune(key, windowMs) {
  const now = Date.now();
  const kept = (failBuckets.get(key) || []).filter((time) => now - time < windowMs);
  if (kept.length) failBuckets.set(key, kept);
  else failBuckets.delete(key);
  return kept;
}
function bucketCount(key, windowMs) {
  return bucketPrune(key, windowMs).length;
}
function bucketHit(key, windowMs) {
  const kept = bucketPrune(key, windowMs);
  kept.push(Date.now());
  failBuckets.set(key, kept);
  if (failBuckets.size > 10000) {
    for (const [name] of failBuckets) bucketPrune(name, windowMs);
    if (failBuckets.size > 10000) failBuckets.clear();
  }
  return kept.length;
}
function hashApiKey(key) {
  return crypto.createHmac("sha256", secret).update("reycode-apikey-v1:" + String(key)).digest("hex");
}
function maskedApiKey(key) {
  const value = String(key || "");
  const prefix = value.startsWith("reycode_key") ? "reycode_key" : value.startsWith("reycode_") ? "reycode_" : value.slice(0, 4);
  const suffix = value.length >= 20 ? value.slice(-4) : value.slice(-2);
  return prefix + "••••••" + suffix;
}
function encryptApiKey(key) {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv("aes-256-gcm", crypto.createHash("sha256").update("reycode-apikey-vault-v1:" + secret).digest(), iv);
  const data = Buffer.concat([cipher.update(String(key), "utf8"), cipher.final()]);
  return [iv.toString("base64url"), cipher.getAuthTag().toString("base64url"), data.toString("base64url")].join(".");
}
function decryptApiKey(value) {
  try {
    const [iv, tag, data] = String(value || "").split(".");
    const decipher = crypto.createDecipheriv("aes-256-gcm", crypto.createHash("sha256").update("reycode-apikey-vault-v1:" + secret).digest(), Buffer.from(iv, "base64url"));
    decipher.setAuthTag(Buffer.from(tag, "base64url"));
    return Buffer.concat([decipher.update(Buffer.from(data, "base64url")), decipher.final()]).toString("utf8");
  } catch { return ""; }
}
function storedApiKey(item) {
  return item.key || decryptApiKey(item.keyCipher) || "";
}
function newKeyItem(key, name, custom, hashed) {
  const item = { id: crypto.randomBytes(8).toString("hex"), name, active: true, custom: Boolean(custom), createdAt: new Date().toISOString(), lastUsed: null };
  item.keyHash = hashApiKey(key);
  item.keyMasked = maskedApiKey(key);
  item.keyCipher = encryptApiKey(key);
  if (hashed) item.migratedAt = new Date().toISOString();
  return item;
}
function migrateKeyItem(item, key) {
  item.keyHash = hashApiKey(key);
  item.keyMasked = maskedApiKey(key);
  item.keyCipher = encryptApiKey(key);
  item.migratedAt = new Date().toISOString();
  delete item.key;
}
function safeEqualText(a, b) {
  const left = Buffer.from(String(a || ""));
  const right = Buffer.from(String(b || ""));
  return left.length === right.length && crypto.timingSafeEqual(left, right);
}
function findApiKey(key) {
  const hashed = hashApiKey(key);
  for (const user of db.users) {
    for (const item of (user.keys || [])) {
      if (item.keyHash && safeEqualText(item.keyHash, hashed)) return { user, item, legacy: false };
      if (item.key && safeEqualText(item.key, key)) return { user, item, legacy: true };
    }
  }
  return null;
}
function ensureKeyIds() {
  let changed = false;
  for (const user of db.users) {
    for (const item of (user.keys || [])) {
      if (!item.id) {
        item.id = crypto.randomBytes(8).toString("hex");
        changed = true;
      }
      if (!item.keyMasked && item.key) {
        item.keyMasked = maskedApiKey(item.key);
        changed = true;
      }
    }
  }
  const before = (db.revokedSessions || []).length;
  db.revokedSessions = (db.revokedSessions || []).filter((entry) => entry && entry.jtiHash && Number(entry.exp) > Date.now());
  if (db.revokedSessions.length !== before) changed = true;
  if (changed) saveDb();
}
ensureKeyIds();
function todayWIB() {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Jakarta", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
}
function dateWIB(value) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Jakarta", year: "numeric", month: "2-digit", day: "2-digit" }).format(date);
}
function wibDateOffset(days) {
  return dateWIB(Date.now() + days * 86400000);
}
function recordDaily(delta) {
  if (!db.dailyStats || typeof db.dailyStats !== "object" || Array.isArray(db.dailyStats)) db.dailyStats = {};
  const today = todayWIB();
  db.dailyStats[today] = Math.max(0, Number(db.dailyStats[today] || 0) + delta);
  const cutoff = wibDateOffset(-60);
  for (const key of Object.keys(db.dailyStats)) if (key < cutoff) delete db.dailyStats[key];
}
function resetQuota(user) {
  const today = todayWIB();
  if (user.quotaDate !== today) {
    user.quotaDate = today;
    user.quotaUsed = 0;
  }
}
function randomString(length) {
  const chars = "abcdefghijklmnopqrstuvwxyz0123456789";
  let result = "";
  while (result.length < length) {
    for (const byte of crypto.randomBytes(length)) {
      if (byte < 252 && result.length < length) result += chars[byte % chars.length];
    }
  }
  return result;
}
function keyTaken(key) {
  return Boolean(findApiKey(key));
}
function freeKey() {
  let key = "reycode_key" + randomString(24);
  while (keyTaken(key)) key = "reycode_key" + randomString(24);
  return key;
}
const customKeyPattern = /^(?=.*[a-z])(?=.*\d)[a-z0-9_]{8,32}$/;
const customKeyMessage = "Custom key harus 8-32 karakter huruf kecil, angka, atau underscore, dan wajib ada huruf + angka. Contoh: sayang123.";
function meldapayConfigured() {
  return Boolean(String(process.env.MELDAPAY_APIKEY || "").trim());
}
function limitPrice(limit) {
  return Math.round(Number(limit || 0) / 50) * 1000;
}
function planDaysPrice(plan, days) {
  if (!plans[plan] || plan === "free") return 0;
  return Math.ceil(plans[plan].price * Number(days || 0) / 30 / 500) * 500;
}
function checkoutPricing() {
  return { limitPer1000: 50, limitStep: 50, limitMax: 5000, durationMinDays: 7, durationMaxDays: 90, premiumMonthly: plans.premium.price, vipMonthly: plans.vip.price };
}

const couponDefs = [
  { code: "KAMI-DARI-REYCODE-MENGUCAPKAN-SELAMAT-MALAM-TAHUN-BARU", discountPercent: 100, quota: 7, planOnly: null, label: "Diskon 100% semua produk" },
  { code: "REYCODE-DGTL-MENGUCAPKAN-SELAMAT-MALAM-TAHUN-BARU", discountPercent: 30, quota: 20, planOnly: "premium", label: "Diskon 30% khusus Premium" }
];
const couponCheckHits = new Map();
function normalizeCouponCode(value) {
  return String(value || "").trim().toUpperCase().replace(/\s+/g, "");
}
function releaseExpiredCoupons() {
  if (!Array.isArray(db.coupons)) db.coupons = [];
  const now = Date.now();
  let changed = false;
  for (const entry of db.coupons) {
    if (entry.status === "reserved" && entry.expiresAt && Date.parse(entry.expiresAt) <= now) {
      entry.status = "released";
      entry.releasedAt = new Date().toISOString();
      entry.releaseReason = "expired";
      const order = (db.orders || []).find((item) => item.id === entry.orderId);
      if (order && !order.appliedAt && order.status === "pending") order.status = "expired";
      changed = true;
    }
  }
  if (changed) saveDb();
  return changed;
}
function couponUsedCount(code) {
  return (db.coupons || []).filter((entry) => entry.code === code && (entry.status === "redeemed" || entry.status === "reserved")).length;
}
function couponQuote(user, rawCode, limit, plan, days, amount) {
  const code = normalizeCouponCode(rawCode);
  if (!code) return { coupon: null };
  const def = couponDefs.find((item) => item.code === code);
  if (!def) return { error: "Kode kupon tidak ditemukan. Cek lagi tulisannya yaa.", code: 400 };
  if (def.planOnly && plan !== def.planOnly) return { error: "Kupon ini khusus buat paket Premium. Pilih paket Premium dulu yaa, kupon ini tidak bisa buat VIP atau beli limit saja.", code: 400 };
  releaseExpiredCoupons();
  const mine = (db.coupons || []).find((entry) => entry.code === code && entry.userId === user.id && (entry.status === "redeemed" || entry.status === "reserved"));
  if (mine && mine.status === "redeemed") return { error: "Kupon ini sudah pernah kamu pakai. Satu akun cuma bisa pakai satu kali yaa.", code: 400 };
  if (mine && mine.status === "reserved") return { error: "Kupon ini lagi kamu pakai di order yang belum dibayar. Selesaikan atau tunggu QRIS-nya kedaluwarsa dulu yaa.", code: 400 };
  const used = couponUsedCount(code);
  if (used >= def.quota) return { error: "Kuota kupon ini sudah habis, yang tercepat sudah ambil semua. Coba kupon lain atau beli harga normal yaa.", code: 400 };
  const base = def.planOnly ? planDaysPrice(plan, days) : amount;
  const discountAmount = Math.min(amount, Math.round(base * def.discountPercent / 100));
  const finalAmount = Math.max(0, amount - discountAmount);
  return { coupon: { code: def.code, label: def.label, discountPercent: def.discountPercent, quota: def.quota, quotaLeft: Math.max(0, def.quota - used), originalAmount: amount, discountAmount, finalAmount } };
}
function reserveCoupon(user, quote, orderId) {
  const entry = { code: quote.code, userId: user.id, email: String(user.email || "").toLowerCase(), status: "reserved", orderId: orderId || null, discountPercent: quote.discountPercent, originalAmount: quote.originalAmount, discountAmount: quote.discountAmount, finalAmount: quote.finalAmount, reservedAt: new Date().toISOString(), expiresAt: new Date(Date.now() + 10 * 60000).toISOString(), redeemedAt: null, releasedAt: null, releaseReason: null };
  db.coupons.push(entry);
  saveDb();
  return entry;
}
function releaseCouponEntry(entry, reason) {
  if (!entry || entry.status !== "reserved") return false;
  entry.status = "released";
  entry.releasedAt = new Date().toISOString();
  entry.releaseReason = reason || "released";
  saveDb();
  return true;
}
function redeemCouponForOrder(order) {
  if (!order || !order.couponCode) return false;
  const entry = (db.coupons || []).find((item) => item.code === order.couponCode && item.userId === order.userId && item.orderId === order.id && item.status !== "redeemed");
  if (!entry) return false;
  entry.status = "redeemed";
  entry.redeemedAt = new Date().toISOString();
  entry.releasedAt = null;
  entry.releaseReason = null;
  return true;
}
function checkoutSelection(user, body) {
  const limit = Number(body.limit || 0);
  const plan = body.plan ? String(body.plan).trim().toLowerCase() : null;
  const days = plan ? Number(body.days || 30) : 0;
  if (!Number.isInteger(limit) || limit < 0 || limit > 5000 || limit % 50 !== 0) return { error: "Limit harus kelipatan 50, maksimal 5.000. Rp1.000 dapat 50 limit.", code: 400 };
  if (plan && !["premium", "vip"].includes(plan)) return { error: "Paket harus Premium atau VIP.", code: 400 };
  if (plan && (!Number.isInteger(days) || days < 7 || days > 90)) return { error: "Durasi paket harus 7-90 hari.", code: 400 };
  if (!limit && !plan) return { error: "Pilih tambah limit atau paket Premium/VIP dulu yaa.", code: 400 };
  if (plan && isOwnerEmail(user.email)) return { error: "Akun owner sudah VIP selamanya, beli limit saja yaa.", code: 400 };
  if (plan === "premium" && user.plan === "vip" && user.planExpiresAt && Date.parse(user.planExpiresAt) > Date.now()) return { error: "VIP kamu masih aktif, tidak perlu turun ke Premium. Pilih VIP buat perpanjang.", code: 400 };
  const amount = limitPrice(limit) + planDaysPrice(plan, days);
  if (amount < 1000) return { error: "Total pembayaran minimal Rp1.000.", code: 400 };
  return { limit, plan, days, amount };
}
function couponRateLimited(user) {
  const now = Date.now();
  const key = String(user.id);
  const hits = (couponCheckHits.get(key) || []).filter((time) => now - time < 60000);
  hits.push(now);
  couponCheckHits.set(key, hits);
  if (couponCheckHits.size > 5000) couponCheckHits.clear();
  return hits.length > 15;
}
async function meldapayRequest(endpoint, params) {
  const apikey = String(process.env.MELDAPAY_APIKEY || "").trim();
  if (!apikey) throw new Error("Pembayaran MeldaPay belum dipasang pemilik situs. Isi MELDAPAY_APIKEY di file .env server REST API lalu restart.");
  const query = new URLSearchParams({ apikey, ...params });
  const response = await fetch("https://meldapay.com/api" + endpoint + "?" + query.toString(), { headers: { Accept: "application/json" } });
  const text = await response.text();
  let json = {};
  try { json = text ? JSON.parse(text) : {}; } catch { throw new Error("Respons MeldaPay tidak valid (HTTP " + response.status + ")."); }
  if (!response.ok || json.error) throw new Error(json.error || json.message || ("MeldaPay HTTP " + response.status));
  return json;
}
function publicOrder(order) {
  return { id: order.id, limit: order.limit, plan: order.plan, planName: order.plan ? plans[order.plan].name : null, days: order.days, amount: order.amount, originalAmount: order.originalAmount === undefined ? order.amount : order.originalAmount, discountAmount: order.discountAmount || 0, finalAmount: order.finalAmount === undefined ? order.amount : order.finalAmount, couponCode: order.couponCode || null, couponDiscountPercent: order.couponDiscountPercent || 0, paymentMethod: order.paymentMethod || "meldapay", fee: order.fee || 0, total: order.total === undefined || order.total === null ? order.amount : order.total, status: order.status, invoiceId: order.invoiceId || null, qrisImage: order.qrisImage || "", qrString: order.qrString || "", paymentLink: order.paymentLink || "", expiredAt: order.expiredAt || null, createdAt: order.createdAt, paidAt: order.paidAt || null, appliedAt: order.appliedAt || null };
}
function applyPaidOrder(order) {
  if (!order || order.appliedAt) return false;
  const user = db.users.find((item) => item.id === order.userId);
  if (!user) return false;
  normalizeUser(user);
  if (order.limit > 0) user.extraLimit = Math.max(0, Number(user.extraLimit || 0)) + order.limit;
  if (order.plan && plans[order.plan] && order.days > 0 && !isOwnerEmail(user.email)) {
    const existing = grantForEmail(user.email);
    const sameActive = existing && existing.plan === order.plan && Date.parse(existing.expiresAt) > Date.now();
    const base = sameActive ? new Date(existing.expiresAt) : new Date();
    const startedAt = sameActive ? existing.startedAt : new Date().toISOString();
    const expiresAt = new Date(base.getTime() + order.days * 86400000).toISOString();
    db.grants = (db.grants || []).filter((item) => item.email !== String(user.email || "").toLowerCase());
    db.grants.push({ email: String(user.email || "").toLowerCase(), plan: order.plan, days: order.days, startedAt, expiresAt, updatedAt: new Date().toISOString(), source: order.couponCode && Number(order.finalAmount || 0) === 0 ? "coupon" : order.couponCode ? "meldapay+coupon" : "meldapay", orderId: order.id });
    user.plan = order.plan;
    user.planStartedAt = startedAt;
    user.planExpiresAt = expiresAt;
  }
  order.status = "paid";
  order.paidAt = order.paidAt || new Date().toISOString();
  order.appliedAt = new Date().toISOString();
  const couponRedeemed = redeemCouponForOrder(order);
  saveDb();
  const nominal = order.finalAmount === undefined || order.finalAmount === null ? order.amount : order.finalAmount;
  const pembeli = "User: " + (user.name || "-") + " (" + (user.email || order.email || "-") + ")";
  if (order.plan && plans[order.plan]) {
    telegram.logTelegram("Beli paket " + plans[order.plan].name + " sukses", [pembeli, "Paket: " + plans[order.plan].name + " " + order.days + " hari", order.limit > 0 ? "Tambah limit: +" + Number(order.limit).toLocaleString("id-ID") : "", "Nominal: " + telegram.rupiah(nominal), "Order: " + order.id]);
  } else if (order.limit > 0) {
    telegram.logTelegram("Topup limit sukses", [pembeli, "Tambah limit: +" + Number(order.limit).toLocaleString("id-ID"), "Nominal: " + telegram.rupiah(nominal), "Order: " + order.id]);
  }
  if (couponRedeemed) {
    telegram.logTelegram("Kupon redeem sukses", [pembeli, "Kupon: " + order.couponCode, "Diskon: " + Number(order.couponDiscountPercent || 0) + "% (" + telegram.rupiah(order.discountAmount || 0) + ")", order.plan && plans[order.plan] ? "Paket: " + plans[order.plan].name + " " + order.days + " hari" : "", order.limit > 0 ? "Tambah limit: +" + Number(order.limit).toLocaleString("id-ID") : "", "Nominal dibayar: " + telegram.rupiah(nominal), "Order: " + order.id]);
  }
  return true;
}
async function refreshOrder(order) {
  if (!order || order.appliedAt || order.status === "paid") return order;
  if (!order.invoiceId) return order;
  const data = await meldapayRequest("/invoice/status", { invoice_id: order.invoiceId });
  order.status = String(data.status || order.status || "pending").toLowerCase();
  if (data.total) order.total = Number(data.total);
  if (data.fee !== undefined) order.fee = Number(data.fee || 0);
  if (data.expired_at) order.expiredAt = data.expired_at;
  if (order.status === "paid") applyPaidOrder(order);
  else {
    if (order.status === "pending" && order.expiredAt && Date.parse(order.expiredAt) <= Date.now()) order.status = "expired";
    if (["expired", "failed", "cancelled", "canceled", "cancel"].includes(order.status)) {
      const entry = (db.coupons || []).find((item) => item.orderId === order.id && item.status === "reserved");
      if (entry) {
        entry.status = "released";
        entry.releasedAt = new Date().toISOString();
        entry.releaseReason = order.status;
      }
    }
    saveDb();
  }
  return order;
}
function googleConfigured() {
  return Boolean(process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET);
}
function planForEmail(email) {
  const clean = String(email || "").toLowerCase();
  const owners = String(process.env.OWNER_EMAILS || "").split(",").map((item) => item.trim().toLowerCase()).filter(Boolean);
  const premiums = String(process.env.PREMIUM_EMAILS || "").split(",").map((item) => item.trim().toLowerCase()).filter(Boolean);
  if (owners.includes(clean)) return "vip";
  if (premiums.includes(clean)) return "premium";
  return null;
}
function emailList(name) {
  return String(process.env[name] || "").split(",").map((item) => item.trim().toLowerCase()).filter(Boolean);
}
function isOwnerEmail(email) {
  return emailList("OWNER_EMAILS").includes(String(email || "").toLowerCase());
}
function grantForEmail(email) {
  const clean = String(email || "").toLowerCase();
  return (db.grants || []).find((item) => item.email === clean) || null;
}
function addMonths(date, months) {
  const result = new Date(date);
  const day = result.getUTCDate();
  result.setUTCDate(1);
  result.setUTCMonth(result.getUTCMonth() + months);
  const lastDay = new Date(Date.UTC(result.getUTCFullYear(), result.getUTCMonth() + 1, 0)).getUTCDate();
  result.setUTCDate(Math.min(day, lastDay));
  return result;
}
function quotaResetAt() {
  const parts = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Jakarta", year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(new Date());
  const value = Object.fromEntries(parts.map((part) => [part.type, Number(part.value)]));
  return new Date(Date.UTC(value.year, value.month - 1, value.day + 1) - 7 * 60 * 60 * 1000).toISOString();
}
function avatarHash(user) {
  return crypto.createHash("sha256").update(String(user.id)).digest("hex").slice(0, 32);
}
function avatarPath(user, ext) {
  return path.join(__dirname, "database", "avatars", avatarHash(user) + "." + (ext || user.avatarExt || "jpg"));
}
function applyPendingLimit(user) {
  if (!user || !Array.isArray(db.limitGrants) || !db.limitGrants.length) return;
  const email = String(user.email || "").toLowerCase();
  const pending = db.limitGrants.filter((item) => item.email === email);
  if (!pending.length) return;
  const amount = pending.reduce((sum, item) => sum + Math.max(0, Number(item.amount || 0)), 0);
  if (amount > 0) user.extraLimit = Math.max(0, Number(user.extraLimit || 0)) + amount;
  db.limitGrants = db.limitGrants.filter((item) => item.email !== email);
  saveDb();
}
function normalizeUser(user) {
  if (!user) return user;
  applyPendingLimit(user);
  if (!plans[user.plan]) user.plan = "free";
  if (!user.googleName) user.googleName = user.name || "";
  if (!user.googlePicture) user.googlePicture = user.customPicture ? "" : user.picture || "";
  if (!user.createdAt) user.createdAt = new Date().toISOString();
  if (!user.lastLoginAt) user.lastLoginAt = user.createdAt;
  if (!user.planStartedAt) user.planStartedAt = user.createdAt;
  if (user.planExpiresAt === undefined) user.planExpiresAt = null;
  if (!Number.isFinite(user.totalRequests)) user.totalRequests = 0;
  if (!Number.isFinite(user.extraLimit) || user.extraLimit < 0) user.extraLimit = 0;
  const owner = isOwnerEmail(user.email);
  const grant = grantForEmail(user.email);
  if (owner) {
    if (user.plan !== "vip" || user.planExpiresAt) {
      user.plan = "vip";
      user.planStartedAt = user.planStartedAt || new Date().toISOString();
      user.planExpiresAt = null;
    }
  } else if (grant && plans[grant.plan] && grant.plan !== "free" && Date.parse(grant.expiresAt) > Date.now()) {
    if (user.plan !== grant.plan || user.planExpiresAt !== grant.expiresAt) {
      user.plan = grant.plan;
      user.planStartedAt = grant.startedAt || user.planStartedAt || new Date().toISOString();
      user.planExpiresAt = grant.expiresAt;
    }
  } else {
    if (grant && Date.parse(grant.expiresAt) <= Date.now()) {
      db.grants = db.grants.filter((item) => item !== grant);
      if (user.plan !== "free" && user.planExpiresAt === grant.expiresAt) {
        user.lastPlanExpiredAt = grant.expiresAt;
        user.plan = "free";
        user.planStartedAt = new Date().toISOString();
        user.planExpiresAt = null;
      }
      saveDb();
    }
    const forcedPlan = planForEmail(user.email);
    if (forcedPlan && user.plan !== forcedPlan) {
      user.plan = forcedPlan;
      user.planStartedAt = new Date().toISOString();
      user.planExpiresAt = null;
    } else if (user.plan !== "free" && user.planExpiresAt && Date.parse(user.planExpiresAt) <= Date.now() && !forcedPlan) {
      user.lastPlanExpiredAt = user.planExpiresAt;
      user.plan = "free";
      user.planStartedAt = new Date().toISOString();
      user.planExpiresAt = null;
      saveDb();
    }
  }
  return user;
}
function pictureFor(user) {
  if (user.customPicture) {
    try {
      const stat = fs.statSync(avatarPath(user));
      return "/avatar/" + avatarHash(user) + "." + (user.avatarExt || "jpg") + "?v=" + Math.floor(stat.mtimeMs);
    } catch {}
  }
  return user.googlePicture || user.picture || "";
}
function publicUser(user, reveal) {
  normalizeUser(user);
  resetQuota(user);
  const plan = plans[user.plan] || plans.free;
  const expiresAt = user.plan === "free" ? null : user.planExpiresAt || null;
  const daysLeft = expiresAt ? Math.max(0, Math.ceil((Date.parse(expiresAt) - Date.now()) / 86400000)) : null;
  return {
    accountId: "RC-" + avatarHash(user).slice(0, 8).toUpperCase(),
    name: user.name,
    googleName: user.googleName || user.name,
    customName: Boolean(user.customName),
    email: user.email,
    picture: pictureFor(user),
    googlePicture: user.googlePicture || "",
    customPicture: Boolean(user.customPicture),
    plan: user.plan,
    planName: plan.name,
    planActive: true,
    planStartedAt: user.planStartedAt,
    planExpiresAt: expiresAt,
    planDaysLeft: daysLeft,
    planStatus: expiresAt ? "Aktif sampai " + new Date(expiresAt).toLocaleDateString("id-ID", { timeZone: "Asia/Jakarta", day: "numeric", month: "long", year: "numeric" }) : user.plan === "free" ? "Aktif selamanya" : isOwnerEmail(user.email) ? "Aktif selamanya (owner)" : "Aktif selamanya",
    planPrice: plan.price,
    planPeriod: plan.period,
    isOwner: isOwnerEmail(user.email),
    lastPlanExpiredAt: user.lastPlanExpiredAt || null,
    createdAt: user.createdAt,
    lastLoginAt: user.lastLoginAt || null,
    totalRequests: user.totalRequests || 0,
    quota: plan.quota,
    quotaUsed: user.quotaUsed || 0,
    quotaLeft: Math.max(0, plan.quota - (user.quotaUsed || 0)),
    extraLimit: Math.max(0, Number(user.extraLimit || 0)),
    totalQuotaLeft: Math.max(0, plan.quota - (user.quotaUsed || 0)) + Math.max(0, Number(user.extraLimit || 0)),
    quotaResetAt: quotaResetAt(),
    maxKeys: plan.maxKeys,
    customKey: plan.custom,
    keys: (user.keys || []).map((item) => {
      const revealed = reveal && reveal.id === item.id ? reveal.key : null;
      const fullKey = revealed || storedApiKey(item); return { id: item.id || null, key: fullKey || item.keyMasked || "••••••", masked: !fullKey, legacy: Boolean(item.key), revealed: Boolean(revealed), name: item.name, active: item.active !== false, custom: Boolean(item.custom), createdAt: item.createdAt, lastUsed: item.lastUsed || null };
    })
  };
}
function signSession(user) {
  const payload = Buffer.from(JSON.stringify({ sub: user.id, exp: Date.now() + 30 * 24 * 60 * 60 * 1000, jti: crypto.randomBytes(12).toString("hex"), sv: Number(user.sessionVersion || 0) })).toString("base64url");
  const signature = crypto.createHmac("sha256", secret).update(payload).digest("base64url");
  return payload + "." + signature;
}
function parseCookies(req) {
  const result = {};
  for (const part of String(req.headers.cookie || "").split(";")) {
    const index = part.indexOf("=");
    if (index > 0) try { result[part.slice(0, index).trim()] = decodeURIComponent(part.slice(index + 1).trim()); } catch { result[part.slice(0, index).trim()] = part.slice(index + 1).trim(); }
  }
  return result;
}
function sessionUser(req) {
  const value = parseCookies(req).rc_session || "";
  const [payload, signature] = value.split(".");
  if (!payload || !signature) return null;
  const expected = crypto.createHmac("sha256", secret).update(payload).digest("base64url");
  if (signature.length !== expected.length || !crypto.timingSafeEqual(Buffer.from(signature), Buffer.from(expected))) return null;
  try {
    const data = JSON.parse(Buffer.from(payload, "base64url").toString("utf8"));
    if (!data.sub || data.exp < Date.now()) return null;
    const user = db.users.find((item) => item.id === data.sub) || null;
    if (!user) return null;
    if (Number(data.sv || 0) !== Number(user.sessionVersion || 0)) return null;
    if (data.jti) {
      const jtiHash = crypto.createHash("sha256").update(String(data.jti)).digest("hex");
      if ((db.revokedSessions || []).some((entry) => entry.jtiHash === jtiHash && Number(entry.exp) > Date.now())) return null;
    }
    return user;
  } catch {
    return null;
  }
}
function readBody(req, limit) {
  const max = limit || 65536;
  return new Promise((resolve) => {
    let text = "";
    req.on("data", (chunk) => {
      text += chunk;
      if (text.length > max) req.destroy();
    });
    req.on("end", () => {
      try { resolve(JSON.parse(text || "{}")); } catch { resolve({}); }
    });
    req.on("error", () => resolve({}));
    req.on("close", () => resolve({}));
  });
}
function redirect(res, location, cookies) {
  const headers = { Location: location };
  if (cookies) headers["Set-Cookie"] = cookies;
  res.writeHead(302, headers);
  res.end();
}
async function handle(req, res, url, sendJSON, ok, fail) {
  const avatarMatch = url.pathname.match(/^\/avatar\/([a-f0-9]{32})\.(jpg|png|webp)$/);
  if (avatarMatch) {
    const file = path.join(__dirname, "database", "avatars", avatarMatch[1] + "." + avatarMatch[2]);
    try {
      const stat = fs.statSync(file);
      const type = avatarMatch[2] === "png" ? "image/png" : avatarMatch[2] === "webp" ? "image/webp" : "image/jpeg";
      res.writeHead(200, { "Content-Type": type, "Content-Length": stat.size, "Cache-Control": "public, max-age=86400", "Access-Control-Allow-Origin": "*" });
      return fs.createReadStream(file).pipe(res);
    } catch {
      return fail(res, 404, "Foto profile tidak ditemukan.");
    }
  }
  if (url.pathname === "/api/me" || url.pathname === "/api/profile") {
    const user = sessionUser(req);
    if (url.pathname === "/api/profile" && req.method === "POST") {
      if (!user) return fail(res, 401, "Login Google dulu yaa.");
      normalizeUser(user);
      const body = await readBody(req);
      if (body.resetName) {
        user.name = user.googleName || user.name;
        user.customName = false;
      } else {
        const name = String(body.name || "").trim().replace(/\s+/g, " ");
        if (name.length < 2 || name.length > 50 || /[<>\u0000-\u001f]/.test(name)) return fail(res, 400, "Nama harus 2-50 karakter dan tidak boleh pakai < >.");
        user.name = name;
        user.customName = name !== user.googleName;
      }
      user.updatedAt = new Date().toISOString();
      saveDb();
      return ok(res, publicUser(user));
    }
    let sessionExpiresAt = null;
    try {
      const payload = (parseCookies(req).rc_session || "").split(".")[0];
      if (payload) sessionExpiresAt = new Date(JSON.parse(Buffer.from(payload, "base64url").toString("utf8")).exp).toISOString();
    } catch {}
    return ok(res, { googleConfigured: googleConfigured(), meldapayConfigured: meldapayConfigured(), pricing: checkoutPricing(), loggedIn: Boolean(user), user: user ? publicUser(user) : null, plans, sessionExpiresAt: user ? sessionExpiresAt : null });
  }
  if (url.pathname === "/api/profile/photo" && req.method === "POST") {
    const user = sessionUser(req);
    if (!user) return fail(res, 401, "Login Google dulu yaa.");
    normalizeUser(user);
    const body = await readBody(req, 1200000);
    const match = String(body.image || "").match(/^data:image\/(jpeg|png|webp);base64,([A-Za-z0-9+/=]+)$/);
    if (!match) return fail(res, 400, "Foto harus JPG, PNG, atau WebP.");
    const buffer = Buffer.from(match[2], "base64");
    if (!buffer.length || buffer.length > 600000) return fail(res, 400, "Ukuran foto maksimal 600 KB setelah diperkecil.");
    const isJpeg = buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff;
    const isPng = buffer.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]));
    const isWebp = buffer.subarray(0, 4).toString() === "RIFF" && buffer.subarray(8, 12).toString() === "WEBP";
    const ext = isJpeg ? "jpg" : isPng ? "png" : isWebp ? "webp" : "";
    if (!ext) return fail(res, 400, "File itu bukan gambar JPG, PNG, atau WebP yang valid.");
    fs.mkdirSync(path.join(__dirname, "database", "avatars"), { recursive: true });
    for (const oldExt of ["jpg", "png", "webp"]) {
      try { fs.unlinkSync(avatarPath(user, oldExt)); } catch {}
    }
    const tmp = avatarPath(user, ext) + ".tmp";
    fs.writeFileSync(tmp, buffer);
    fs.renameSync(tmp, avatarPath(user, ext));
    user.avatarExt = ext;
    user.customPicture = true;
    user.updatedAt = new Date().toISOString();
    saveDb();
    return ok(res, publicUser(user));
  }
  if (url.pathname === "/api/profile/photo" && req.method === "DELETE") {
    const user = sessionUser(req);
    if (!user) return fail(res, 401, "Login Google dulu yaa.");
    normalizeUser(user);
    for (const ext of ["jpg", "png", "webp"]) {
      try { fs.unlinkSync(avatarPath(user, ext)); } catch {}
    }
    user.customPicture = false;
    delete user.avatarExt;
    user.updatedAt = new Date().toISOString();
    saveDb();
    return ok(res, publicUser(user));
  }

  if (url.pathname === "/api/coupon/check" && req.method === "POST") {
    const user = sessionUser(req);
    if (!user) return fail(res, 401, "Login Google dulu yaa, biar kuponnya bisa dicek buat akun kamu.");
    normalizeUser(user);
    if (couponRateLimited(user)) return fail(res, 429, "Terlalu sering cek kupon, tunggu sebentar lagi yaa.");
    const body = await readBody(req);
    const selection = checkoutSelection(user, body);
    if (selection.error) return fail(res, selection.code, selection.error);
    const rawCode = body.couponCode || body.coupon || body.kodeKupon || "";
    if (!normalizeCouponCode(rawCode)) return fail(res, 400, "Isi kode kuponnya dulu yaa.");
    const quote = couponQuote(user, rawCode, selection.limit, selection.plan, selection.days, selection.amount);
    if (quote.error) return fail(res, quote.code, quote.error);
    return ok(res, { coupon: quote.coupon, message: quote.coupon.label + " berhasil dipakai. Sisa kuota kupon ini " + quote.coupon.quotaLeft + " lagi, buruan checkout yaa." });
  }
  if (url.pathname === "/api/checkout" && req.method === "POST") {
    const user = sessionUser(req);
    if (!user) return fail(res, 401, "Login Google dulu yaa, biar limit dan paketnya masuk ke akun kamu.");
    normalizeUser(user);
    const body = await readBody(req);
    const selection = checkoutSelection(user, body);
    if (selection.error) return fail(res, selection.code, selection.error);
    const { limit, plan, days, amount } = selection;
    const quote = couponQuote(user, body.couponCode || body.coupon || body.kodeKupon || "", limit, plan, days, amount);
    if (quote.error) return fail(res, quote.code, quote.error);
    const coupon = quote.coupon;
    const finalAmount = coupon ? coupon.finalAmount : amount;
    if (finalAmount > 0 && finalAmount < 1000) return fail(res, 400, "Total setelah diskon di bawah Rp1.000, tambah limit atau durasinya dulu yaa.");
    const orderId = "RC" + Date.now().toString(36).toUpperCase() + randomString(6).toUpperCase();
    if (coupon && finalAmount === 0) {
      const entry = reserveCoupon(user, coupon, orderId);
      entry.status = "redeemed";
      entry.redeemedAt = new Date().toISOString();
      entry.expiresAt = null;
      const order = { id: orderId, userId: user.id, email: user.email, limit, plan, days, amount, originalAmount: amount, discountAmount: coupon.discountAmount, finalAmount: 0, couponCode: coupon.code, couponDiscountPercent: coupon.discountPercent, paymentMethod: "coupon", fee: 0, total: 0, invoiceId: null, qrisImage: "", qrString: "", paymentLink: "", expiredAt: null, status: "pending", createdAt: new Date().toISOString(), paidAt: null, appliedAt: null };
      db.orders.push(order);
      if (db.orders.length > 1000) db.orders = db.orders.slice(-1000);
      applyPaidOrder(order);
      return ok(res, { order: publicOrder(order), user: publicUser(user), pricing: checkoutPricing(), message: "Kupon diskon 100% berhasil, limit/paket langsung masuk tanpa QRIS." });
    }
    let reservation = null;
    if (coupon) reservation = reserveCoupon(user, coupon, orderId);
    try {
      const invoice = await meldapayRequest("/invoice", { amount: finalAmount });
      if (!invoice.success && !invoice.invoice_id) {
        releaseCouponEntry(reservation, "invoice-failed");
        return fail(res, 502, "MeldaPay gagal membuat invoice, coba lagi sebentar lagi.");
      }
      const order = { id: orderId, userId: user.id, email: user.email, limit, plan, days, amount, originalAmount: amount, discountAmount: coupon ? coupon.discountAmount : 0, finalAmount, couponCode: coupon ? coupon.code : null, couponDiscountPercent: coupon ? coupon.discountPercent : 0, paymentMethod: "meldapay", fee: Number(invoice.fee || 0), total: Number(invoice.total || finalAmount), invoiceId: invoice.invoice_id, qrisImage: invoice.qris_image || "", qrString: invoice.qr_string || "", paymentLink: invoice.payment_link || "", expiredAt: invoice.expired_at || null, status: "pending", createdAt: new Date().toISOString(), paidAt: null, appliedAt: null };
      if (reservation) reservation.expiresAt = invoice.expired_at && !Number.isNaN(Date.parse(invoice.expired_at)) ? new Date(invoice.expired_at).toISOString() : new Date(Date.now() + 30 * 60000).toISOString();
      db.orders.push(order);
      if (db.orders.length > 1000) db.orders = db.orders.slice(-1000);
      saveDb();
      return ok(res, { order: publicOrder(order), user: publicUser(user), pricing: checkoutPricing() });
    } catch (error) {
      releaseCouponEntry(reservation, "invoice-failed");
      return fail(res, meldapayConfigured() ? 502 : 503, error.message || "Pembayaran MeldaPay lagi gangguan.");
    }
  }
  if (url.pathname === "/api/orders" && req.method === "GET") {
    const user = sessionUser(req);
    if (!user) return fail(res, 401, "Login Google dulu yaa.");
    return ok(res, { orders: db.orders.filter((item) => item.userId === user.id).slice(-20).reverse().map(publicOrder), pricing: checkoutPricing(), meldapayConfigured: meldapayConfigured() });
  }
  const checkoutMatch = url.pathname.match(/^\/api\/checkout\/([A-Za-z0-9_-]+)$/);
  if (checkoutMatch && req.method === "GET") {
    const user = sessionUser(req);
    if (!user) return fail(res, 401, "Login Google dulu yaa.");
    const order = db.orders.find((item) => item.id === checkoutMatch[1] && item.userId === user.id);
    if (!order) return fail(res, 404, "Order tidak ditemukan.");
    try { await refreshOrder(order); } catch (error) { if (!order.appliedAt) return fail(res, meldapayConfigured() ? 502 : 503, error.message || "Status MeldaPay belum terbaca."); }
    normalizeUser(user);
    return ok(res, { order: publicOrder(order), user: publicUser(user) });
  }
  if (url.pathname === "/api/payment/callback") {
    let invoiceId = url.searchParams.get("invoice_id") || url.searchParams.get("invoiceId") || "";
    if (!invoiceId && req.method === "POST") {
      const body = await readBody(req);
      invoiceId = String(body.invoice_id || body.invoiceId || body.id || "");
    }
    const order = db.orders.find((item) => String(item.invoiceId) === String(invoiceId));
    if (!order) return fail(res, 404, "Invoice tidak ditemukan.");
    try { await refreshOrder(order); } catch (error) { return fail(res, 502, error.message || "Status MeldaPay belum terbaca."); }
    return ok(res, { order: publicOrder(order) });
  }
  if (url.pathname === "/api/owner/stats" && req.method === "GET") {
    const user = sessionUser(req);
    if (!user) return fail(res, 401, "Login Google dulu yaa.");
    if (!isOwnerEmail(user.email)) return fail(res, 403, "Panel owner khusus pemilik situs.");
    const today = todayWIB();
    const planCounts = { free: 0, premium: 0, vip: 0 };
    let newToday = 0;
    let loginToday = 0;
    let activeToday = 0;
    let totalRequests = 0;
    let totalExtraLimit = 0;
    for (const item of db.users) {
      normalizeUser(item);
      if (planCounts[item.plan] === undefined) planCounts.free += 1;
      else planCounts[item.plan] += 1;
      if (dateWIB(item.createdAt) === today) newToday += 1;
      if (dateWIB(item.lastLoginAt) === today) loginToday += 1;
      if (item.requestDate === today && Number(item.requestsToday || 0) > 0) activeToday += 1;
      totalRequests += Math.max(0, Number(item.totalRequests || 0));
      totalExtraLimit += Math.max(0, Number(item.extraLimit || 0));
    }
    const registered = new Set(db.users.map((item) => String(item.email || "").toLowerCase()));
    const pendingEmails = new Set();
    const pendingPlans = { premium: 0, vip: 0 };
    for (const item of (db.grants || [])) {
      if (registered.has(item.email)) continue;
      pendingEmails.add(item.email);
      if (pendingPlans[item.plan] !== undefined && Date.parse(item.expiresAt) > Date.now()) pendingPlans[item.plan] += 1;
    }
    for (const item of (db.limitGrants || [])) {
      if (registered.has(item.email)) continue;
      pendingEmails.add(item.email);
      totalExtraLimit += Math.max(0, Number(item.amount || 0));
    }
    let hitStats = {};
    try {
      hitStats = JSON.parse(fs.readFileSync(path.join(__dirname, "database", "hits.json"), "utf8")) || {};
    } catch {}
    const topEndpoints = Object.entries(hitStats)
      .filter(([pathname]) => pathname.startsWith("/") && pathname !== "/status" && pathname !== "/riwayat")
      .map(([pathname, stat]) => ({ path: pathname, total: Math.max(0, Number(stat && stat.total || 0)), lastHit: stat && stat.lastHit || null }))
      .filter((item) => item.total > 0)
      .sort((a, b) => b.total - a.total || a.path.localeCompare(b.path))
      .slice(0, 5);
    const daily = db.dailyStats && typeof db.dailyStats === "object" ? db.dailyStats : {};
    const recordedDates = Object.keys(daily).filter((key) => /^\d{4}-\d{2}-\d{2}$/.test(key)).sort();
    const last7Days = [];
    for (let offset = -6; offset <= 0; offset += 1) {
      const date = wibDateOffset(offset);
      if (daily[date] !== undefined || date === today) last7Days.push({ date, total: Math.max(0, Number(daily[date] || 0)) });
    }
    return ok(res, {
      date: today,
      totalUsers: db.users.length,
      newToday,
      loginToday,
      activeToday,
      requestsToday: Math.max(0, Number(daily[today] || 0)),
      totalRequests,
      plans: planCounts,
      pendingUsers: pendingEmails.size,
      pendingPlans,
      totalExtraLimit,
      topEndpoints,
      last7Days,
      recordingSince: recordedDates[0] || today
    });
  }
  if (url.pathname === "/api/owner/users" && req.method === "GET") {
    const user = sessionUser(req);
    if (!user) return fail(res, 401, "Login Google dulu yaa.");
    if (!isOwnerEmail(user.email)) return fail(res, 403, "Panel owner khusus pemilik situs.");
    const users = db.users.map((item) => {
      const data = publicUser(item);
      delete data.keys;
      return data;
    }).sort((a, b) => String(a.email).localeCompare(String(b.email)));
    const registered = new Set(db.users.map((item) => String(item.email || "").toLowerCase()));
    const pendingByEmail = new Map();
    for (const item of (db.grants || [])) {
      if (registered.has(item.email)) continue;
      pendingByEmail.set(item.email, {
        email: item.email,
        plan: item.plan,
        planName: plans[item.plan] ? plans[item.plan].name : item.plan,
        planStartedAt: item.startedAt,
        planExpiresAt: item.expiresAt,
        planDaysLeft: Math.max(0, Math.ceil((Date.parse(item.expiresAt) - Date.now()) / 86400000)),
        extraLimit: 0,
        pending: true
      });
    }
    for (const item of (db.limitGrants || [])) {
      if (registered.has(item.email)) continue;
      const entry = pendingByEmail.get(item.email) || { email: item.email, plan: "free", planName: plans.free.name, planStartedAt: null, planExpiresAt: null, planDaysLeft: null, extraLimit: 0, pending: true };
      entry.extraLimit += Math.max(0, Number(item.amount || 0));
      pendingByEmail.set(item.email, entry);
    }
    const grants = [...pendingByEmail.values()].sort((a, b) => String(a.email).localeCompare(String(b.email)));
    const audit = (db.ownerAudit || []).slice(-10).reverse();
    return ok(res, { users, grants, plans, audit });
  }
  if (url.pathname === "/api/owner/plan" && req.method === "POST") {
    const user = sessionUser(req);
    if (!user) return fail(res, 401, "Login Google dulu yaa.");
    if (!isOwnerEmail(user.email)) return fail(res, 403, "Panel owner khusus pemilik situs.");
    const body = await readBody(req);
    const email = String(body.email || "").trim().toLowerCase();
    const plan = String(body.plan || "").trim().toLowerCase();
    const months = Number(body.months);
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return fail(res, 400, "Email pembeli tidak valid.");
    if (!plans[plan]) return fail(res, 400, "Paket harus Free, Premium, atau VIP.");
    if (isOwnerEmail(email)) return fail(res, 400, "Akun owner otomatis VIP selamanya, tidak perlu diatur masa aktifnya.");
    const target = db.users.find((item) => String(item.email || "").toLowerCase() === email) || null;
    if (plan === "free") {
      db.grants = (db.grants || []).filter((item) => item.email !== email);
      if (target) {
        target.plan = planForEmail(email) || "free";
        target.planStartedAt = new Date().toISOString();
        target.planExpiresAt = null;
      }
      saveDb();
      telegram.logTelegram("Owner revoke paket", ["User: " + (target && target.name ? target.name + " (" + email + ")" : email), "Paket sekarang: Free", "Oleh owner: " + String(user.email || "").toLowerCase()]);
      return ok(res, { email, plan: target ? target.plan : "free", planName: plans[target ? target.plan : "free"].name, planExpiresAt: null, pending: !target, message: "Paket " + email + " dicabut, sekarang Free." });
    }
    if (!Number.isInteger(months) || months < 1 || months > 36) return fail(res, 400, "Masa aktif harus 1-36 bulan.");
    const existing = grantForEmail(email);
    const currentExpiry = existing && existing.plan === plan && Date.parse(existing.expiresAt) > Date.now() ? new Date(existing.expiresAt) : target && target.plan === plan && target.planExpiresAt && Date.parse(target.planExpiresAt) > Date.now() ? new Date(target.planExpiresAt) : new Date();
    const startedAt = existing && existing.plan === plan && Date.parse(existing.expiresAt) > Date.now() ? existing.startedAt : new Date().toISOString();
    const expiresAt = addMonths(currentExpiry, months).toISOString();
    const grant = { email, plan, months, startedAt, expiresAt, updatedAt: new Date().toISOString() };
    db.grants = (db.grants || []).filter((item) => item.email !== email);
    db.grants.push(grant);
    if (target) {
      target.plan = plan;
      target.planStartedAt = startedAt;
      target.planExpiresAt = expiresAt;
    }
    saveDb();
    telegram.logTelegram("Owner grant paket", ["User: " + (target && target.name ? target.name + " (" + email + ")" : email), "Paket: " + plans[plan].name + " " + months + " bulan", "Aktif sampai: " + expiresAt, target ? "" : "Status: pending, berlaku pas login Google", "Oleh owner: " + String(user.email || "").toLowerCase()]);
    return ok(res, { email, plan, planName: plans[plan].name, months, price: plans[plan].price, totalPrice: plans[plan].price * months, planStartedAt: startedAt, planExpiresAt: expiresAt, pending: !target, message: plans[plan].name + " " + months + " bulan aktif buat " + email + (target ? "." : ", berlaku pas dia login Google.") });
  }
  if (url.pathname === "/api/owner/limit" && req.method === "POST") {
    const user = sessionUser(req);
    if (!user) return fail(res, 401, "Login Google dulu yaa.");
    if (!isOwnerEmail(user.email)) return fail(res, 403, "Panel owner khusus pemilik situs.");
    const body = await readBody(req);
    const email = String(body.email || "").trim().toLowerCase();
    const amount = Number(body.amount);
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return fail(res, 400, "Email pembeli tidak valid.");
    if (!Number.isInteger(amount) || amount < 1 || amount > 100000) return fail(res, 400, "Jumlah limit harus angka bulat 1-100.000.");
    const target = db.users.find((item) => String(item.email || "").toLowerCase() === email) || null;
    let extraLimit;
    if (target) {
      normalizeUser(target);
      target.extraLimit = Math.max(0, Number(target.extraLimit || 0)) + amount;
      extraLimit = target.extraLimit;
    } else {
      if (!Array.isArray(db.limitGrants)) db.limitGrants = [];
      const existing = db.limitGrants.find((item) => item.email === email);
      if (existing) {
        existing.amount = Math.max(0, Number(existing.amount || 0)) + amount;
        existing.updatedAt = new Date().toISOString();
        extraLimit = existing.amount;
      } else {
        db.limitGrants.push({ email, amount, updatedAt: new Date().toISOString() });
        extraLimit = amount;
      }
    }
    if (!Array.isArray(db.ownerAudit)) db.ownerAudit = [];
    db.ownerAudit.push({ id: crypto.randomBytes(8).toString("hex"), type: "owner_limit", email, amount, pending: !target, by: String(user.email || "").toLowerCase(), createdAt: new Date().toISOString() });
    if (db.ownerAudit.length > 200) db.ownerAudit = db.ownerAudit.slice(-200);
    saveDb();
    return ok(res, { email, amount, extraLimit, pending: !target, message: "Limit +" + amount.toLocaleString("id-ID") + " masuk ke " + email + (target ? "." : ", berlaku pas dia login Google.") + " Saldo limit sekarang " + extraLimit.toLocaleString("id-ID") + "." });
  }
  if (url.pathname === "/auth/google") {
    if (!googleConfigured()) return fail(res, 503, "Login Google belum dipasang pemilik situs. Isi GOOGLE_CLIENT_ID dan GOOGLE_CLIENT_SECRET di file .env lalu restart.");
    if (bucketHit("google-start:" + clientIp(req), 10 * 60000) > 30) {
      logAuth("google_login_rate_limited", { ip: clientIp(req), stage: "start" });
      return fail(res, 429, "Terlalu sering mencoba login Google, tunggu 10 menit lalu coba lagi yaa.");
    }
    const state = crypto.randomBytes(18).toString("hex");
    const params = new URLSearchParams({
      client_id: process.env.GOOGLE_CLIENT_ID,
      redirect_uri: config.baseUrl + "/auth/google/callback",
      response_type: "code",
      scope: "openid email profile",
      state,
      prompt: "select_account"
    });
    return redirect(res, "https://accounts.google.com/o/oauth2/v2/auth?" + params.toString(), "rc_oauth_state=" + state + "; HttpOnly; Path=/; Max-Age=600; SameSite=Lax; Secure");
  }
  if (url.pathname === "/auth/google/callback") {
    if (!googleConfigured()) return fail(res, 503, "Login Google belum dipasang pemilik situs.");
    const googleFail = (codeStatus, message, reason) => {
      bucketHit("google-fail:" + clientIp(req), 10 * 60000);
      logAuth("google_login_failed", { ip: clientIp(req), reason });
      return fail(res, codeStatus, message);
    };
    if (bucketCount("google-fail:" + clientIp(req), 10 * 60000) >= 15) {
      logAuth("google_login_rate_limited", { ip: clientIp(req), stage: "callback" });
      return fail(res, 429, "Terlalu banyak login Google yang gagal, tunggu 10 menit lalu coba lagi yaa.");
    }
    const code = url.searchParams.get("code") || "";
    const state = url.searchParams.get("state") || "";
    if (!code || !state || state !== parseCookies(req).rc_oauth_state) return googleFail(400, "Login Google gagal, state tidak cocok. Coba login lagi.", "state_mismatch");
    try {
      const tokenResponse = await fetch("https://oauth2.googleapis.com/token", {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body: new URLSearchParams({
          code,
          client_id: process.env.GOOGLE_CLIENT_ID,
          client_secret: process.env.GOOGLE_CLIENT_SECRET,
          redirect_uri: config.baseUrl + "/auth/google/callback",
          grant_type: "authorization_code"
        })
      });
      const token = await tokenResponse.json();
      if (!token.access_token) return googleFail(401, "Login Google gagal ditukar token.", "token_exchange");
      const profileResponse = await fetch("https://openidconnect.googleapis.com/v1/userinfo", { headers: { Authorization: "Bearer " + token.access_token } });
      const profile = await profileResponse.json();
      if (!profile.sub || !profile.email) return googleFail(401, "Profil Google tidak terbaca.", "profile_missing");
      if (profile.email_verified !== true && profile.email_verified !== "true") return googleFail(403, "Email Google kamu belum terverifikasi, jadi login ditolak demi keamanan akun. Verifikasi email di akun Google kamu dulu yaa, lalu login lagi.", "email_unverified");
      profile.email = String(profile.email).trim().toLowerCase();
      let user = db.users.find((item) => item.id === profile.sub);
      const isNewUser = !user;
      if (!user) {
        user = {
          id: profile.sub,
          name: profile.name || profile.email,
          googleName: profile.name || profile.email,
          customName: false,
          email: profile.email,
          picture: profile.picture || "",
          googlePicture: profile.picture || "",
          customPicture: false,
          plan: planForEmail(profile.email) || "free",
          planStartedAt: new Date().toISOString(),
          planExpiresAt: null,
          lastLoginAt: new Date().toISOString(),
          totalRequests: 0,
          quotaDate: todayWIB(),
          quotaUsed: 0,
          keys: [newKeyItem(freeKey(), "Default", false, false)],
          createdAt: new Date().toISOString()
        };
        db.users.push(user);
      } else {
        normalizeUser(user);
        user.googleName = profile.name || user.googleName || user.name;
        if (!user.customName) user.name = user.googleName;
        user.email = profile.email;
        user.googlePicture = profile.picture || user.googlePicture || "";
        if (!user.customPicture) user.picture = user.googlePicture;
        user.lastLoginAt = new Date().toISOString();
        const forcedPlan = planForEmail(profile.email);
        if (forcedPlan && user.plan !== forcedPlan) {
          user.plan = forcedPlan;
          user.planStartedAt = new Date().toISOString();
          user.planExpiresAt = null;
        }
        if (!user.keys || !user.keys.length) user.keys = [newKeyItem(freeKey(), "Default", false, false)];
      }
      normalizeUser(user);
      resetQuota(user);
      saveDb();
      if (isNewUser) telegram.logTelegram("User baru register/login Google", ["User: " + (user.name || "-") + " (" + user.email + ")", "Paket: " + (plans[user.plan] ? plans[user.plan].name : user.plan)]);
      logAuth("google_login_success", { ip: clientIp(req), account: avatarHash(user).slice(0, 8), plan: user.plan, owner: isOwnerEmail(user.email) });
      return redirect(res, "/dashboard", [
        "rc_session=" + signSession(user) + "; HttpOnly; Path=/; Max-Age=" + 30 * 24 * 60 * 60 + "; SameSite=Lax; Secure",
        "rc_oauth_state=; HttpOnly; Path=/; Max-Age=0; SameSite=Lax; Secure"
      ]);
    } catch {
      return googleFail(502, "Login Google lagi gangguan, coba lagi sebentar lagi.", "upstream_error");
    }
  }
  if (url.pathname === "/auth/logout") {
    const user = sessionUser(req);
    if (user) {
      let data = null;
      try { data = JSON.parse(Buffer.from((parseCookies(req).rc_session || "").split(".")[0], "base64url").toString("utf8")); } catch {}
      if (data && data.jti) {
        if (!Array.isArray(db.revokedSessions)) db.revokedSessions = [];
        db.revokedSessions = db.revokedSessions.filter((entry) => entry && Number(entry.exp) > Date.now());
        db.revokedSessions.push({ jtiHash: crypto.createHash("sha256").update(String(data.jti)).digest("hex"), exp: Number(data.exp) || Date.now() + 30 * 24 * 60 * 60 * 1000 });
      } else {
        user.sessionVersion = Number(user.sessionVersion || 0) + 1;
      }
      saveDb();
      logAuth("logout", { ip: clientIp(req), account: avatarHash(user).slice(0, 8), revoked: data && data.jti ? "session" : "all_sessions" });
    }
    return redirect(res, "/docs", "rc_session=; HttpOnly; Path=/; Max-Age=0; SameSite=Lax; Secure");
  }
  if (url.pathname === "/api/keys" && req.method === "POST") {
    const user = sessionUser(req);
    if (!user) return fail(res, 401, "Login Google dulu yaa.");
    normalizeUser(user);
    const plan = plans[user.plan] || plans.free;
    if (!plan.custom) return fail(res, 403, "Custom API key khusus Premium/VIP. Paket Free dapat key otomatis reycode_key + 24 karakter.");
    if ((user.keys || []).length >= plan.maxKeys) return fail(res, 400, "Batas API key paket " + plan.name + " sudah penuh (" + plan.maxKeys + ").");
    const body = await readBody(req);
    const custom = String(body.custom || "").trim().toLowerCase();
    if (!customKeyPattern.test(custom)) return fail(res, 400, customKeyMessage);
    const key = "reycode_" + custom;
    if (keyTaken(key)) return fail(res, 409, "Custom key itu sudah dipakai, pilih kata lain.");
    const item = newKeyItem(key, String(body.name || "Custom").slice(0, 40), true, true);
    user.keys.push(item);
    saveDb();
    logAuth("apikey_created", { ip: clientIp(req), account: avatarHash(user).slice(0, 8), key: item.keyMasked, custom: true });
    return ok(res, { ...publicUser(user, { id: item.id, key }), revealedKey: key, revealedKeyId: item.id, message: "Custom key berhasil dibuat. Key-nya tampil di profile kamu." });
  }
  if (url.pathname === "/api/keys" && req.method === "DELETE") {
    const user = sessionUser(req);
    if (!user) return fail(res, 401, "Login Google dulu yaa.");
    const id = url.searchParams.get("id") || "";
    const key = url.searchParams.get("key") || "";
    const target = (user.keys || []).find((item) => (id && item.id === id) || (key && ((item.key && safeEqualText(item.key, key)) || (item.keyHash && safeEqualText(item.keyHash, hashApiKey(key))))));
    if (!target) return fail(res, 404, "API key tidak ditemukan.");
    if ((user.keys || []).length <= 1) return fail(res, 400, "Minimal harus ada 1 API key aktif.");
    user.keys = user.keys.filter((item) => item !== target);
    logAuth("apikey_deleted", { ip: clientIp(req), account: avatarHash(user).slice(0, 8), key: target.keyMasked || "••••••" });
    saveDb();
    return ok(res, publicUser(user));
  }
  if (url.pathname === "/api/keys/regenerate" && req.method === "POST") {
    const user = sessionUser(req);
    if (!user) return fail(res, 401, "Login Google dulu yaa.");
    const body = await readBody(req);
    const item = (user.keys || []).find((entry) => (body.id && entry.id === body.id) || (body.key && ((entry.key && safeEqualText(entry.key, body.key)) || (entry.keyHash && safeEqualText(entry.keyHash, hashApiKey(body.key))))));
    if (!item) return fail(res, 404, "API key tidak ditemukan.");
    if (item.custom) return fail(res, 400, "Custom key tidak bisa diacak ulang, hapus lalu buat baru.");
    const key = freeKey();
    item.id = crypto.randomBytes(8).toString("hex");
    migrateKeyItem(item, key);
    item.lastUsed = null;
    saveDb();
    logAuth("apikey_regenerated", { ip: clientIp(req), account: avatarHash(user).slice(0, 8), key: item.keyMasked });
    return ok(res, { ...publicUser(user, { id: item.id, key }), revealedKey: key, revealedKeyId: item.id, message: "API key baru berhasil dibuat dan tampil di profile kamu. Key lama langsung tidak bisa dipakai." });
  }
  if (url.pathname === "/api/keys/check") {
    const custom = String(url.searchParams.get("custom") || "").trim().toLowerCase();
    if (!customKeyPattern.test(custom)) return ok(res, { available: false, message: customKeyMessage });
    const key = "reycode_" + custom;
    return ok(res, { available: !keyTaken(key), key });
  }
  return null;
}
const apikeySuccessLogAt = new Map();
function requireApiKey(req, url, charge) {
  const headerKey = String((req.headers && req.headers["x-api-key"]) || "").trim();
  const queryKey = String(url.searchParams.get("apikey") || "").trim();
  const key = headerKey || queryKey;
  const source = headerKey ? "header" : queryKey ? "query" : "none";
  if (!key) return { ok: false, code: 401, message: "API key wajib diisi. Login Google di " + config.baseUrl + " buat dapat key gratis, lalu kirim lewat header x-api-key. Cara lama ?apikey=KEY_KAMU masih jalan, tapi tidak disarankan karena bisa tercatat di log dan history." };
  const found = findApiKey(key);
  if (!found || found.item.active === false) {
    const ip = clientIp(req);
    const presentedHash = crypto.createHash("sha256").update(key).digest("hex").slice(0, 16);
    const ipFails = bucketHit("apikey-fail-ip:" + ip, 10 * 60000);
    const pairFails = bucketHit("apikey-fail-pair:" + ip + ":" + presentedHash, 10 * 60000);
    logAuth("apikey_failed", { ip, source, path: url.pathname, keyKind: key.startsWith("reycode_key") ? "reycode_key" : key.startsWith("reycode_") ? "reycode_custom" : "other", keyLength: key.length, ipFails });
    if (ipFails > 20 || pairFails > 10) return { ok: false, code: 429, message: "Terlalu banyak API key salah dari koneksi ini, tunggu 10 menit lalu coba lagi yaa. Cek lagi key kamu di dashboard, jangan menebak-nebak key." };
    return { ok: false, code: 401, message: "API key tidak valid atau nonaktif." };
  }
  const { user, item } = found;
  if (found.legacy || !item.keyCipher) {
    migrateKeyItem(item, key);
    saveDb();
    logAuth("apikey_migrated_to_hash", { ip: clientIp(req), account: avatarHash(user).slice(0, 8), key: item.keyMasked, source });
  }
  normalizeUser(user);
  resetQuota(user);
  const plan = plans[user.plan] || plans.free;
  const dailyLeft = Math.max(0, plan.quota - (user.quotaUsed || 0));
  const extraLimit = Math.max(0, Number(user.extraLimit || 0));
  if (dailyLeft + extraLimit <= 0) {
    saveDb();
    return { ok: false, code: 429, message: "Limit " + plan.name + " hari ini habis (" + plan.quota + "/hari) dan saldo limit tambahan kosong. Reset jam 00:00 WIB atau beli limit di /harga." };
  }
  const lastLog = apikeySuccessLogAt.get(item.id) || 0;
  if (Date.now() - lastLog > 60 * 60000) {
    apikeySuccessLogAt.set(item.id, Date.now());
    if (apikeySuccessLogAt.size > 10000) apikeySuccessLogAt.clear();
    logAuth("apikey_success", { ip: clientIp(req), account: avatarHash(user).slice(0, 8), key: item.keyMasked || "••••••", source, plan: user.plan });
  }
  const check = { ok: true, user, item, plan: user.plan, quota: plan.quota, quotaUsed: user.quotaUsed || 0, quotaLeft: dailyLeft + extraLimit, extraLimit, keySource: source };
  if (charge !== false) {
    const charged = chargeApiKey(check);
    if (!charged.ok) return charged;
  }
  return check;
}
function chargeApiKey(check) {
  if (!check || !check.ok || !check.user) return { ok: false, code: 401, message: "API key tidak valid atau nonaktif." };
  const user = check.user;
  normalizeUser(user);
  resetQuota(user);
  const plan = plans[user.plan] || plans.free;
  const dailyLeft = Math.max(0, plan.quota - (user.quotaUsed || 0));
  const extraLimit = Math.max(0, Number(user.extraLimit || 0));
  if (dailyLeft + extraLimit <= 0) return { ok: false, code: 429, message: "Limit " + plan.name + " hari ini habis dan saldo limit tambahan kosong. Reset jam 00:00 WIB atau beli limit di /harga." };
  if (dailyLeft > 0) {
    user.quotaUsed = (user.quotaUsed || 0) + 1;
    check.chargedSource = "daily";
  } else {
    user.extraLimit = extraLimit - 1;
    check.chargedSource = "extra";
  }
  user.totalRequests = (user.totalRequests || 0) + 1;
  const today = todayWIB();
  if (user.requestDate !== today) {
    user.requestDate = today;
    user.requestsToday = 0;
  }
  user.requestsToday = (user.requestsToday || 0) + 1;
  user.lastRequestAt = new Date().toISOString();
  recordDaily(1);
  if (check.item) check.item.lastUsed = new Date().toISOString();
  saveDb();
  return { ok: true, quota: plan.quota, quotaUsed: user.quotaUsed || 0, quotaLeft: Math.max(0, plan.quota - (user.quotaUsed || 0)) + Math.max(0, Number(user.extraLimit || 0)), extraLimit: Math.max(0, Number(user.extraLimit || 0)) };
}
function refundApiKey(check) {
  if (!check || !check.ok || !check.user) return false;
  const user = check.user;
  normalizeUser(user);
  resetQuota(user);
  if (check.chargedSource === "extra") user.extraLimit = Math.max(0, Number(user.extraLimit || 0)) + 1;
  else if ((user.quotaUsed || 0) > 0) user.quotaUsed -= 1;
  if ((user.totalRequests || 0) > 0) user.totalRequests -= 1;
  if (user.requestDate === todayWIB() && (user.requestsToday || 0) > 0) user.requestsToday -= 1;
  recordDaily(-1);
  saveDb();
  return true;
}
function addInstallHistory(userId, entry) {
  const user = db.users.find((item) => item.id === userId);
  if (!user) return false;
  if (!Array.isArray(user.installHistory)) user.installHistory = [];
  user.installHistory.unshift({
    id: String(entry.id || ""),
    date: String(entry.date || new Date().toISOString()),
    domainPanel: String(entry.domainPanel || ""),
    domainNode: String(entry.domainNode || ""),
    eggs: Array.isArray(entry.eggs) ? entry.eggs.map(String).slice(0, 11) : [],
    usernamePanel: String(entry.usernamePanel || ""),
    status: entry.status === "done" ? "done" : "failed",
    durationSec: Math.max(0, Math.round(Number(entry.durationSec) || 0)),
    location: String(entry.location || ""),
    ram: Math.max(0, Math.round(Number(entry.ram) || 0))
  });
  user.installHistory = user.installHistory.slice(0, 50);
  saveDb();
  return true;
}
function getInstallHistory(userId) {
  const user = db.users.find((item) => item.id === userId);
  if (!user || !Array.isArray(user.installHistory)) return [];
  return user.installHistory.slice(0, 50);
}
function addSubdomainHistory(userId, entry) {
  const user = db.users.find((item) => item.id === userId);
  if (!user) return false;
  if (!Array.isArray(user.subdomainHistory)) user.subdomainHistory = [];
  user.subdomainHistory.unshift({
    date: String(entry.date || new Date().toISOString()),
    panel: String(entry.panel || ""),
    node: String(entry.node || ""),
    ip: String(entry.ip || ""),
    status: entry.status === "aktif" ? "aktif" : "gagal"
  });
  user.subdomainHistory = user.subdomainHistory.slice(0, 50);
  saveDb();
  return true;
}
function getSubdomainHistory(userId) {
  const user = db.users.find((item) => item.id === userId);
  if (!user || !Array.isArray(user.subdomainHistory)) return [];
  return user.subdomainHistory.slice(0, 50);
}
module.exports = { handle, sessionUser, publicUser, couponQuote, releaseExpiredCoupons, couponDefs, addInstallHistory, getInstallHistory, addSubdomainHistory, getSubdomainHistory, requireApiKey, chargeApiKey, refundApiKey, googleConfigured, meldapayConfigured, checkoutPricing, plans, isOwnerEmail };
