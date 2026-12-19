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

const plans = {
  free: { name: "Free", quota: 250, maxKeys: 1, custom: false },
  premium: { name: "Premium", quota: 1000, maxKeys: 3, custom: true },
  vip: { name: "VIP", quota: 10000, maxKeys: 10, custom: true }
};
const usersFile = path.join(__dirname, "database", "users.json");
let db = { users: [] };
try {
  db = JSON.parse(fs.readFileSync(usersFile, "utf8")) || { users: [] };
  if (!Array.isArray(db.users)) db.users = [];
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
function todayWIB() {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Jakarta", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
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
  const bytes = crypto.randomBytes(length);
  return Array.from(bytes, (byte) => chars[byte % chars.length]).join("");
}
function keyTaken(key) {
  return db.users.some((user) => (user.keys || []).some((item) => item.key === key));
}
function freeKey() {
  let key = "reycode_key" + randomString(8);
  while (keyTaken(key)) key = "reycode_key" + randomString(8);
  return key;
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
function publicUser(user) {
  resetQuota(user);
  const plan = plans[user.plan] || plans.free;
  return {
    name: user.name,
    email: user.email,
    picture: user.picture || "",
    plan: user.plan,
    planName: plan.name,
    quota: plan.quota,
    quotaUsed: user.quotaUsed || 0,
    quotaLeft: Math.max(0, plan.quota - (user.quotaUsed || 0)),
    maxKeys: plan.maxKeys,
    customKey: plan.custom,
    keys: (user.keys || []).map((item) => ({ key: item.key, name: item.name, active: item.active !== false, custom: Boolean(item.custom), createdAt: item.createdAt, lastUsed: item.lastUsed || null }))
  };
}
function signSession(user) {
  const payload = Buffer.from(JSON.stringify({ sub: user.id, exp: Date.now() + 30 * 24 * 60 * 60 * 1000 })).toString("base64url");
  const signature = crypto.createHmac("sha256", secret).update(payload).digest("base64url");
  return payload + "." + signature;
}
function parseCookies(req) {
  const result = {};
  for (const part of String(req.headers.cookie || "").split(";")) {
    const index = part.indexOf("=");
    if (index > 0) result[part.slice(0, index).trim()] = decodeURIComponent(part.slice(index + 1).trim());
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
    return db.users.find((user) => user.id === data.sub) || null;
  } catch {
    return null;
  }
}
function readBody(req) {
  return new Promise((resolve) => {
    let text = "";
    req.on("data", (chunk) => {
      text += chunk;
      if (text.length > 65536) req.destroy();
    });
    req.on("end", () => {
      try { resolve(JSON.parse(text || "{}")); } catch { resolve({}); }
    });
    req.on("error", () => resolve({}));
  });
}
function redirect(res, location, cookies) {
  const headers = { Location: location };
  if (cookies) headers["Set-Cookie"] = cookies;
  res.writeHead(302, headers);
  res.end();
}
async function handle(req, res, url, sendJSON, ok, fail) {
  if (url.pathname === "/api/me") {
    const user = sessionUser(req);
    return ok(res, { googleConfigured: googleConfigured(), loggedIn: Boolean(user), user: user ? publicUser(user) : null, plans });
  }
  if (url.pathname === "/auth/google") {
    if (!googleConfigured()) return fail(res, 503, "Login Google belum dipasang pemilik situs. Isi GOOGLE_CLIENT_ID dan GOOGLE_CLIENT_SECRET di file .env lalu restart.");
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
    const code = url.searchParams.get("code") || "";
    const state = url.searchParams.get("state") || "";
    if (!code || !state || state !== parseCookies(req).rc_oauth_state) return fail(res, 400, "Login Google gagal, state tidak cocok. Coba login lagi.");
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
      if (!token.access_token) return fail(res, 401, "Login Google gagal ditukar token.");
      const profileResponse = await fetch("https://openidconnect.googleapis.com/v1/userinfo", { headers: { Authorization: "Bearer " + token.access_token } });
      const profile = await profileResponse.json();
      if (!profile.sub || !profile.email) return fail(res, 401, "Profil Google tidak terbaca.");
      let user = db.users.find((item) => item.id === profile.sub);
      if (!user) {
        user = {
          id: profile.sub,
          name: profile.name || profile.email,
          email: profile.email,
          picture: profile.picture || "",
          plan: planForEmail(profile.email) || "free",
          quotaDate: todayWIB(),
          quotaUsed: 0,
          keys: [{ key: freeKey(), name: "Default", active: true, custom: false, createdAt: new Date().toISOString(), lastUsed: null }],
          createdAt: new Date().toISOString()
        };
        db.users.push(user);
      } else {
        user.name = profile.name || user.name;
        user.email = profile.email;
        user.picture = profile.picture || user.picture;
        const forcedPlan = planForEmail(profile.email);
        if (forcedPlan) user.plan = forcedPlan;
        if (!user.keys || !user.keys.length) user.keys = [{ key: freeKey(), name: "Default", active: true, custom: false, createdAt: new Date().toISOString(), lastUsed: null }];
      }
      resetQuota(user);
      saveDb();
      return redirect(res, "/dashboard", [
        "rc_session=" + signSession(user) + "; HttpOnly; Path=/; Max-Age=" + 30 * 24 * 60 * 60 + "; SameSite=Lax; Secure",
        "rc_oauth_state=; HttpOnly; Path=/; Max-Age=0; SameSite=Lax; Secure"
      ]);
    } catch {
      return fail(res, 502, "Login Google lagi gangguan, coba lagi sebentar lagi.");
    }
  }
  if (url.pathname === "/auth/logout") {
    return redirect(res, "/", "rc_session=; HttpOnly; Path=/; Max-Age=0; SameSite=Lax; Secure");
  }
  if (url.pathname === "/api/keys" && req.method === "POST") {
    const user = sessionUser(req);
    if (!user) return fail(res, 401, "Login Google dulu yaa.");
    const plan = plans[user.plan] || plans.free;
    if (!plan.custom) return fail(res, 403, "Custom API key khusus Premium/VIP. Paket Free dapat key otomatis reycode_key + 8 karakter.");
    if ((user.keys || []).length >= plan.maxKeys) return fail(res, 400, "Batas API key paket " + plan.name + " sudah penuh (" + plan.maxKeys + ").");
    const body = await readBody(req);
    const custom = String(body.custom || "").trim().toLowerCase();
    if (!/^[a-z0-9_]{4,24}$/.test(custom)) return fail(res, 400, "Custom key harus 4-24 karakter huruf kecil, angka, atau underscore.");
    const key = "reycode_" + custom;
    if (keyTaken(key)) return fail(res, 409, "API key " + key + " sudah dipakai, pilih kata lain.");
    user.keys.push({ key, name: String(body.name || "Custom").slice(0, 40), active: true, custom: true, createdAt: new Date().toISOString(), lastUsed: null });
    saveDb();
    return ok(res, publicUser(user));
  }
  if (url.pathname === "/api/keys" && req.method === "DELETE") {
    const user = sessionUser(req);
    if (!user) return fail(res, 401, "Login Google dulu yaa.");
    const key = url.searchParams.get("key") || "";
    if ((user.keys || []).length <= 1) return fail(res, 400, "Minimal harus ada 1 API key aktif.");
    user.keys = user.keys.filter((item) => item.key !== key);
    saveDb();
    return ok(res, publicUser(user));
  }
  if (url.pathname === "/api/keys/regenerate" && req.method === "POST") {
    const user = sessionUser(req);
    if (!user) return fail(res, 401, "Login Google dulu yaa.");
    const body = await readBody(req);
    const item = (user.keys || []).find((entry) => entry.key === body.key);
    if (!item) return fail(res, 404, "API key tidak ditemukan.");
    if (item.custom) return fail(res, 400, "Custom key tidak bisa diacak ulang, hapus lalu buat baru.");
    item.key = freeKey();
    item.lastUsed = null;
    saveDb();
    return ok(res, publicUser(user));
  }
  if (url.pathname === "/api/keys/check") {
    const custom = String(url.searchParams.get("custom") || "").trim().toLowerCase();
    if (!/^[a-z0-9_]{4,24}$/.test(custom)) return ok(res, { available: false, message: "4-24 karakter huruf kecil, angka, atau underscore." });
    const key = "reycode_" + custom;
    return ok(res, { available: !keyTaken(key), key });
  }
  return null;
}
function requireApiKey(req, url) {
  const key = String(url.searchParams.get("apikey") || req.headers["x-api-key"] || "").trim();
  if (!key) return { ok: false, code: 401, message: "API key wajib diisi. Login Google di " + config.baseUrl + " buat dapat key gratis, lalu pakai ?apikey=KEY_KAMU atau header x-api-key." };
  for (const user of db.users) {
    const item = (user.keys || []).find((entry) => entry.key === key && entry.active !== false);
    if (!item) continue;
    resetQuota(user);
    const plan = plans[user.plan] || plans.free;
    if ((user.quotaUsed || 0) >= plan.quota) {
      saveDb();
      return { ok: false, code: 429, message: "Kuota " + plan.name + " hari ini habis (" + plan.quota + "/hari). Reset jam 00:00 WIB." };
    }
    user.quotaUsed = (user.quotaUsed || 0) + 1;
    item.lastUsed = new Date().toISOString();
    saveDb();
    return { ok: true, user, plan: user.plan, quota: plan.quota, quotaUsed: user.quotaUsed, quotaLeft: plan.quota - user.quotaUsed };
  }
  return { ok: false, code: 401, message: "API key tidak valid atau nonaktif." };
}
module.exports = { handle, requireApiKey, googleConfigured, plans };
