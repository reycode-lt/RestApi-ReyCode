const fs = require("fs");
const path = require("path");
const crypto = require("crypto");
const telegram = require("../telegram");

const dataFile = process.env.PANELFREE_FILE || path.join(__dirname, "..", "database", "panelfree.json");
const DEFAULT_EGGS = [
  { id: 15, name: "Node.js" },
  { id: 16, name: "Python" },
  { id: 17, name: "Golang" },
  { id: 18, name: "Java" },
  { id: 19, name: "Discord" }
];
let eggCache = { at: 0, eggs: null };
const creating = new Set();

function defaults() {
  return {
    domain: process.env.PANELFREE_DOMAIN || "https://public.reycode.my.id",
    apikey: process.env.PANELFREE_APIKEY || "",
    capikey: process.env.PANELFREE_CAPIKEY || "",
    nestId: Number(process.env.PANELFREE_NEST_ID || 5),
    locationId: Number(process.env.PANELFREE_LOCATION_ID || 1),
    ram: 4096,
    cpu: 100,
    disk: 2048,
    enabled: true,
    lockedEggs: [],
    tokenEnabled: true,
    tokenCost: 50,
    durationDays: 3,
    extendCost: 50,
    extendDays: 3,
    graceDays: 1,
    referralReward: 20,
    adReward: 20,
    adSeconds: 60,
    adDailyMax: 5
  };
}
function load() {
  let data = { settings: {}, panels: {}, tokens: {}, tokenHistory: [], referrals: {}, referralCodes: {}, adClaims: {}, adSessions: {}, pendingTokens: [] };
  try {
    const parsed = JSON.parse(fs.readFileSync(dataFile, "utf8"));
    if (parsed && typeof parsed === "object") data = parsed;
  } catch {}
  if (!data.settings || typeof data.settings !== "object") data.settings = {};
  if (!data.panels || typeof data.panels !== "object" || Array.isArray(data.panels)) data.panels = {};
  if (!data.tokens || typeof data.tokens !== "object" || Array.isArray(data.tokens)) data.tokens = {};
  if (!Array.isArray(data.tokenHistory)) data.tokenHistory = [];
  if (!data.referrals || typeof data.referrals !== "object" || Array.isArray(data.referrals)) data.referrals = {};
  if (!data.referralCodes || typeof data.referralCodes !== "object" || Array.isArray(data.referralCodes)) data.referralCodes = {};
  if (!data.adClaims || typeof data.adClaims !== "object" || Array.isArray(data.adClaims)) data.adClaims = {};
  if (!data.adSessions || typeof data.adSessions !== "object" || Array.isArray(data.adSessions)) data.adSessions = {};
  if (!Array.isArray(data.pendingTokens)) data.pendingTokens = [];
  data.settings = { ...defaults(), ...data.settings };
  if (!Array.isArray(data.settings.lockedEggs)) data.settings.lockedEggs = [];
  data.settings.lockedEggs = data.settings.lockedEggs.map(Number).filter((item) => Number.isInteger(item) && item > 0);
  if (!data.settings.tokenVersion) {
    data.settings.ram = 4096;
    data.settings.disk = 2048;
    data.settings.tokenVersion = 1;
  }
  for (const key of ["tokenCost", "durationDays", "extendCost", "extendDays", "graceDays", "referralReward", "adReward", "adSeconds", "adDailyMax"]) {
    data.settings[key] = Math.max(0, Number(data.settings[key]) || 0);
  }
  return data;
}
function save(data) {
  fs.mkdirSync(path.dirname(dataFile), { recursive: true });
  const tmp = dataFile + ".tmp";
  fs.writeFileSync(tmp, JSON.stringify(data, null, 2), { mode: 0o600 });
  fs.renameSync(tmp, dataFile);
  try { fs.chmodSync(dataFile, 0o600); } catch {}
}
function cleanDomain(value) {
  let domain = String(value || "").trim().replace(/\/+$/, "");
  if (!domain) return "";
  if (!/^https?:\/\//i.test(domain)) domain = "https://" + domain;
  try {
    const parsed = new URL(domain);
    if (!["http:", "https:"].includes(parsed.protocol) || !parsed.hostname.includes(".")) return "";
    return parsed.origin;
  } catch {
    return "";
  }
}
function masked(value) {
  const text = String(value || "");
  return text ? "••••••••" + text.slice(-4) : "";
}
function publicSettings(settings) {
  return {
    domain: settings.domain,
    apikeyConfigured: Boolean(settings.apikey),
    apikeyMasked: masked(settings.apikey),
    capikeyConfigured: Boolean(settings.capikey),
    capikeyMasked: masked(settings.capikey),
    nestId: settings.nestId,
    locationId: settings.locationId,
    ram: settings.ram,
    cpu: settings.cpu,
    disk: settings.disk,
    enabled: settings.enabled !== false,
    lockedEggs: settings.lockedEggs,
    tokenEnabled: settings.tokenEnabled !== false,
    tokenCost: settings.tokenCost,
    durationDays: settings.durationDays,
    extendCost: settings.extendCost,
    extendDays: settings.extendDays,
    graceDays: settings.graceDays,
    referralReward: settings.referralReward,
    adReward: settings.adReward,
    adSeconds: settings.adSeconds,
    adDailyMax: settings.adDailyMax,
    price: 0
  };
}
function configured(settings) {
  return Boolean(cleanDomain(settings.domain) && String(settings.apikey || "").trim());
}
async function ptero(settings, pathname, options) {
  const domain = cleanDomain(settings.domain);
  const key = options && options.client ? settings.capikey : settings.apikey;
  if (!domain || !key) {
    const err = new Error(options && options.client ? "Capikey Panel Free belum diisi creator." : "Panel Free belum aktif, apikey/domain belum diisi creator.");
    err.statusCode = 503;
    throw err;
  }
  let response;
  try {
    response = await fetch(domain + pathname, {
      method: options && options.method ? options.method : "GET",
      headers: {
        Authorization: "Bearer " + key,
        Accept: "application/json",
        "Content-Type": "application/json"
      },
      body: options && options.body ? JSON.stringify(options.body) : undefined,
      signal: AbortSignal.timeout(30000)
    });
  } catch {
    const err = new Error("Panel tidak bisa dihubungi, cek domain Panel Free ya.");
    err.statusCode = 502;
    throw err;
  }
  const text = await response.text();
  let json = {};
  try { json = text ? JSON.parse(text) : {}; } catch {}
  if (!response.ok) {
    const detail = json.errors && json.errors[0] ? json.errors[0].detail || json.errors[0].title : json.message;
    const err = new Error(detail ? String(detail).slice(0, 300) : "Panel menolak request (HTTP " + response.status + ").");
    err.statusCode = response.status === 401 || response.status === 403 ? 502 : response.status;
    if (response.status === 401 || response.status === 403) err.message = "Apikey Panel Free ditolak panel, creator cek apikey/domain ya.";
    throw err;
  }
  return json;
}
function cleanEggName(name) {
  return String(name || "Egg").replace(/^ReyCodeDGTL\s*[•·-]\s*/i, "").trim() || "Egg";
}
async function listEggs(settings, force) {
  if (!force && eggCache.eggs && Date.now() - eggCache.at < 5 * 60 * 1000) return eggCache.eggs;
  let eggs = null;
  if (configured(settings)) {
    try {
      const data = await ptero(settings, "/api/application/nests?include=eggs&per_page=100");
      const nests = (data.data || []).map((item) => item.attributes || {});
      const nest = nests.find((item) => Number(item.id) === Number(settings.nestId)) || nests[0];
      const list = nest && nest.relationships && nest.relationships.eggs ? nest.relationships.eggs.data || [] : [];
      if (list.length) eggs = list.map((item) => ({ id: Number(item.attributes.id), name: cleanEggName(item.attributes.name) })).filter((item) => item.id > 0);
    } catch {}
  }
  if (!eggs || !eggs.length) eggs = DEFAULT_EGGS;
  eggCache = { at: Date.now(), eggs };
  return eggs;
}
function eggsWithLock(settings, eggs) {
  const locked = new Set(settings.lockedEggs.map(Number));
  return eggs.map((egg) => ({ id: egg.id, name: egg.name, locked: locked.has(Number(egg.id)) }));
}
function todayWIB() {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Jakarta", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
}
function tokenBalance(data, userId) {
  return Math.max(0, Math.floor(Number(data.tokens[userId]) || 0));
}
function addTokenHistory(data, user, amount, type, note) {
  data.tokenHistory.unshift({
    id: crypto.randomBytes(8).toString("hex"),
    userId: user.id,
    email: String(user.email || "").toLowerCase(),
    amount,
    type,
    note: note || "",
    balance: tokenBalance(data, user.id),
    createdAt: new Date().toISOString()
  });
  data.tokenHistory = data.tokenHistory.slice(0, 500);
}
function changeTokens(data, user, amount, type, note) {
  const next = tokenBalance(data, user.id) + amount;
  if (next < 0) return false;
  data.tokens[user.id] = next;
  addTokenHistory(data, user, amount, type, note);
  return true;
}
function referralCodeFor(data, user) {
  for (const [code, userId] of Object.entries(data.referralCodes)) {
    if (userId === user.id) return code;
  }
  let code = "";
  do {
    code = crypto.createHash("sha256").update(String(user.id) + ":" + crypto.randomBytes(8).toString("hex")).digest("hex").slice(0, 10);
  } while (data.referralCodes[code]);
  data.referralCodes[code] = user.id;
  return code;
}
function applyPendingTokens(data, user) {
  const email = String(user.email || "").toLowerCase();
  const pending = data.pendingTokens.filter((item) => item.email === email);
  if (!pending.length) return false;
  let changed = false;
  for (const item of pending) {
    if (changeTokens(data, user, Math.floor(Number(item.amount) || 0), "creator", "Token dari creator")) changed = true;
  }
  data.pendingTokens = data.pendingTokens.filter((item) => item.email !== email);
  return changed;
}
function ensurePanelExpiry(data) {
  let changed = false;
  for (const panel of Object.values(data.panels)) {
    if (!panel.expiresAt) {
      panel.expiresAt = new Date(Date.now() + Math.max(1, data.settings.durationDays || 3) * 86400000).toISOString();
      panel.status = panel.status || "active";
      panel.ram = panel.ram || data.settings.ram;
      panel.cpu = panel.cpu || data.settings.cpu;
      panel.disk = panel.disk || data.settings.disk;
      changed = true;
    }
    if (!panel.status) {
      panel.status = "active";
      changed = true;
    }
  }
  return changed;
}
let expiryRunning = false;
let lastExpiryRun = 0;
async function processExpiry(force) {
  if (expiryRunning) return;
  if (!force && Date.now() - lastExpiryRun < 60000) return;
  expiryRunning = true;
  lastExpiryRun = Date.now();
  try {
    const data = load();
    let changed = ensurePanelExpiry(data);
    if (changed) save(data);
    if (!configured(data.settings)) return;
    for (const [userId, panel] of Object.entries(data.panels)) {
      if (panel.description) continue;
      try {
        const detail = await ptero(data.settings, "/api/application/servers/" + panel.pteroId);
        const attr = detail.attributes || {};
        const description = createDescription(panel.createdAt);
        if (String(attr.description || "") !== description) {
          await ptero(data.settings, "/api/application/servers/" + panel.pteroId + "/details", {
            method: "PATCH",
            body: { name: attr.name || panel.name, user: attr.user || panel.pteroUserId, external_id: attr.external_id || null, description }
          });
        }
        const fresh = load();
        if (fresh.panels[userId] && fresh.panels[userId].pteroId === panel.pteroId) {
          fresh.panels[userId].description = description;
          save(fresh);
        }
      } catch {}
    }
    const now = Date.now();
    for (const [userId, panel] of Object.entries(data.panels)) {
      const expires = Date.parse(panel.expiresAt || "");
      if (!Number.isFinite(expires)) continue;
      const graceEnd = expires + Math.max(0, data.settings.graceDays || 0) * 86400000;
      try {
        if (now >= graceEnd) {
          await ptero(data.settings, "/api/application/servers/" + panel.pteroId, { method: "DELETE" });
          const fresh = load();
          if (fresh.panels[userId] && fresh.panels[userId].pteroId === panel.pteroId) {
            delete fresh.panels[userId];
            save(fresh);
          }
        } else if (now >= expires && panel.status !== "suspended") {
          await ptero(data.settings, "/api/application/servers/" + panel.pteroId + "/suspend", { method: "POST" });
          const fresh = load();
          if (fresh.panels[userId] && fresh.panels[userId].pteroId === panel.pteroId) {
            fresh.panels[userId].status = "suspended";
            fresh.panels[userId].suspendedAt = new Date().toISOString();
            save(fresh);
          }
        }
      } catch (err) {
        if (now >= graceEnd && err.statusCode === 404) {
          const fresh = load();
          if (fresh.panels[userId] && fresh.panels[userId].pteroId === panel.pteroId) {
            delete fresh.panels[userId];
            save(fresh);
          }
        }
      }
    }
  } finally {
    expiryRunning = false;
  }
}
const expiryTimer = setInterval(() => { processExpiry(true).catch(() => {}); }, 15 * 60 * 1000);
if (expiryTimer.unref) expiryTimer.unref();
function publicPanel(panel, settings) {
  if (!panel) return null;
  return {
    name: panel.name,
    description: panel.description || createDescription(panel.createdAt),
    identifier: panel.identifier,
    eggId: panel.eggId,
    eggName: panel.eggName,
    username: panel.username,
    email: panel.email,
    domain: cleanDomain(settings.domain),
    allocation: panel.allocation || null,
    ram: panel.ram || settings.ram,
    cpu: panel.cpu || settings.cpu,
    disk: panel.disk || settings.disk,
    price: 0,
    tokenCost: panel.tokenCost ?? settings.tokenCost,
    durationDays: settings.durationDays,
    extendCost: settings.extendCost,
    extendDays: settings.extendDays,
    graceDays: settings.graceDays,
    status: panel.status || "active",
    suspended: panel.status === "suspended",
    expiresAt: panel.expiresAt || null,
    graceEndsAt: panel.expiresAt ? new Date(Date.parse(panel.expiresAt) + Math.max(0, settings.graceDays || 0) * 86400000).toISOString() : null,
    createdAt: panel.createdAt
  };
}
function readBody(req) {
  return new Promise((resolve) => {
    let text = "";
    req.on("data", (chunk) => {
      text += chunk;
      if (text.length > 32768) req.destroy();
    });
    req.on("end", () => {
      try { resolve(JSON.parse(text || "{}")); } catch { resolve({}); }
    });
    req.on("error", () => resolve({}));
  });
}
function createDescription(value) {
  const date = value ? new Date(value) : new Date();
  const valid = Number.isFinite(date.getTime()) ? date : new Date();
  const tanggal = new Intl.DateTimeFormat("id-ID", { timeZone: "Asia/Jakarta", day: "numeric", month: "long", year: "numeric" }).format(valid);
  const jam = new Intl.DateTimeFormat("id-ID", { timeZone: "Asia/Jakarta", hour: "2-digit", minute: "2-digit", hour12: false }).format(valid);
  return "Dibuat: " + tanggal + ", " + jam + " WIB";
}
function makePassword(username) {
  return String(username) + "free" + crypto.randomInt(100000, 1000000);
}
function normalizeServerName(value) {
  return String(value || "").trim().toLowerCase();
}
function validServerName(name) {
  return /^[a-z0-9][a-z0-9_.-]{2,29}$/.test(name) && !name.endsWith(".") && !["admin", "root", "system", "pterodactyl"].includes(name);
}
async function findPteroUser(settings, field, value) {
  const found = await ptero(settings, "/api/application/users?filter[" + field + "]=" + encodeURIComponent(value));
  return (found.data || []).map((item) => item.attributes).find((item) => String(item[field] || "").toLowerCase() === String(value).toLowerCase()) || null;
}
async function assertUsernameFree(settings, username, email) {
  const owner = await findPteroUser(settings, "username", username);
  if (owner && String(owner.email || "").toLowerCase() !== String(email || "").toLowerCase()) {
    const err = new Error("Nama server " + username + " sudah dipakai jadi username panel orang lain. Ganti nama server lain ya, Token kamu tidak kepotong.");
    err.statusCode = 409;
    throw err;
  }
  return owner;
}
async function ensurePteroUser(settings, user, username, password) {
  const email = String(user.email || "").toLowerCase();
  await assertUsernameFree(settings, username, email);
  const existing = await findPteroUser(settings, "email", email);
  const names = String(user.name || username).trim().split(/\s+/);
  if (existing) {
    await ptero(settings, "/api/application/users/" + existing.id, {
      method: "PATCH",
      body: { email, username, first_name: names[0] || username, last_name: names.slice(1).join(" ") || "ReyCode", password, root_admin: Boolean(existing.root_admin), language: "en" }
    });
    return { id: existing.id, username };
  }
  const created = await ptero(settings, "/api/application/users", {
    method: "POST",
    body: { email, username, first_name: names[0] || username, last_name: names.slice(1).join(" ") || "ReyCode", password, root_admin: false, language: "en" }
  });
  return { id: created.attributes.id, username: created.attributes.username };
}
async function createPanel(user, body) {
  const data = load();
  const settings = data.settings;
  if (settings.enabled === false) return { code: 503, error: "Panel Free lagi ditutup creator, coba lagi nanti ya." };
  if (!configured(settings)) return { code: 503, error: "Panel Free belum aktif, creator belum isi apikey/domain di Panel Owner." };
  if (data.panels[user.id]) return { code: 409, error: "Kamu sudah punya 1 Panel Free. Hapus dulu kalau mau buat baru ya." };
  if (creating.has(user.id)) return { code: 429, error: "Panel kamu lagi dibuat, tunggu sebentar ya." };
  const tokenCost = settings.tokenEnabled === false ? 0 : Math.max(0, Math.floor(settings.tokenCost || 0));
  if (tokenBalance(data, user.id) < tokenCost) return { code: 402, error: "Token kamu kurang. Panel Free butuh " + tokenCost + " Token, saldo kamu " + tokenBalance(data, user.id) + " Token. Undang teman atau nonton promo buat dapat Token ya." };
  const name = normalizeServerName(body.name);
  if (!validServerName(name)) return { code: 400, error: "Nama server jadi username panel, isi 3-30 karakter huruf kecil/angka/strip/underscore/titik, tanpa spasi ya. Contoh: bot-saya" };
  const eggId = Number(body.eggId);
  const eggs = await listEggs(settings);
  const egg = eggs.find((item) => Number(item.id) === eggId);
  if (!egg) return { code: 400, error: "Pilih egg dari daftar ya." };
  if (settings.lockedEggs.map(Number).includes(eggId)) return { code: 403, error: "Egg " + egg.name + " lagi dikunci creator, pilih egg lain ya." };
  try {
    await assertUsernameFree(settings, name, user.email);
  } catch (err) {
    return { code: err.statusCode || 502, error: String(err.message || "Nama server tidak bisa dipakai.").slice(0, 300) };
  }
  creating.add(user.id);
  let charged = false;
  try {
    if (tokenCost > 0) {
      const chargeData = load();
      if (chargeData.panels[user.id]) return { code: 409, error: "Kamu sudah punya 1 Panel Free. Hapus dulu kalau mau buat baru ya." };
      if (!changeTokens(chargeData, user, -tokenCost, "panel_create", "Buat Panel Free " + settings.durationDays + " hari")) return { code: 402, error: "Token kamu kurang buat Panel Free." };
      save(chargeData);
      charged = true;
    }
    const password = makePassword(name);
    const pteroUser = await ensurePteroUser(settings, user, name, password);
    const eggDetail = await ptero(settings, "/api/application/nests/" + Number(settings.nestId) + "/eggs/" + eggId + "?include=variables");
    const attr = eggDetail.attributes || {};
    const environment = {};
    for (const item of (attr.relationships && attr.relationships.variables ? attr.relationships.variables.data || [] : [])) {
      environment[item.attributes.env_variable] = item.attributes.default_value ?? "";
    }
    const images = attr.docker_images ? Object.values(attr.docker_images) : [];
    const createdAt = new Date();
    const description = createDescription(createdAt);
    const created = await ptero(settings, "/api/application/servers", {
      method: "POST",
      body: {
        name,
        description,
        user: pteroUser.id,
        egg: eggId,
        docker_image: images[0] || attr.docker_image || "",
        startup: attr.startup || "",
        environment,
        limits: { memory: Number(settings.ram) || 4096, swap: 0, disk: Number(settings.disk) || 2048, io: 500, cpu: Number(settings.cpu) || 100 },
        feature_limits: { databases: 1, allocations: 1, backups: 1 },
        deploy: { locations: [Number(settings.locationId) || 1], dedicated_ip: false, port_range: [] },
        start_on_completion: true
      }
    });
    const server = created.attributes || {};
    let allocation = null;
    try {
      const detail = await ptero(settings, "/api/application/servers/" + server.id + "?include=allocations");
      const allocs = detail.attributes && detail.attributes.relationships && detail.attributes.relationships.allocations ? detail.attributes.relationships.allocations.data || [] : [];
      const primary = allocs.find((item) => item.attributes && item.attributes.is_default) || allocs[0];
      if (primary && primary.attributes) allocation = (primary.attributes.ip_alias || primary.attributes.ip || "") + ":" + primary.attributes.port;
    } catch {}
    const panel = {
      pteroId: server.id,
      identifier: server.identifier,
      pteroUserId: pteroUser.id,
      username: pteroUser.username,
      email: String(user.email || "").toLowerCase(),
      name,
      description,
      eggId,
      eggName: egg.name,
      allocation,
      ram: Number(settings.ram) || 4096,
      cpu: Number(settings.cpu) || 100,
      disk: Number(settings.disk) || 2048,
      tokenCost,
      status: "active",
      expiresAt: new Date(Date.now() + Math.max(1, settings.durationDays || 3) * 86400000).toISOString(),
      createdAt: createdAt.toISOString()
    };
    const fresh = load();
    fresh.panels[user.id] = panel;
    save(fresh);
    const after = load();
    return { code: 200, result: { panel: publicPanel(panel, settings), password, tokenBalance: tokenBalance(after, user.id), message: "Panel Free RAM " + Math.round(panel.ram / 1024) + "GB " + settings.durationDays + " hari berhasil dibuat" + (tokenCost ? " (" + tokenCost + " Token)" : "") + ". Simpan password ini, tidak ditampilkan lagi." } };
  } catch (err) {
    if (charged) {
      const refundData = load();
      changeTokens(refundData, user, tokenCost, "panel_refund", "Refund gagal buat Panel Free");
      save(refundData);
    }
    return { code: err.statusCode || 502, error: String(err.message || "Gagal membuat Panel Free.").slice(0, 300) };
  } finally {
    creating.delete(user.id);
  }
}
async function handle(req, res, url, auth, ok, fail) {
  const user = auth.sessionUser(req);
  if (!user) return fail(res, 401, "Login Google dulu ya.");
  processExpiry(false).catch(() => {});
  let data = load();
  if (ensurePanelExpiry(data) || applyPendingTokens(data, user)) {
    save(data);
    data = load();
  }
  const settings = data.settings;
  const isOwner = auth.isOwnerEmail(user.email);
  if (url.pathname === "/api/panelfree/status" && req.method === "GET") {
    const eggs = eggsWithLock(settings, await listEggs(settings));
    const fresh = load();
    const code = referralCodeFor(fresh, user);
    save(fresh);
    const adToday = fresh.adClaims[user.id] && fresh.adClaims[user.id].date === todayWIB() ? Number(fresh.adClaims[user.id].count || 0) : 0;
    return ok(res, {
      configured: configured(settings),
      enabled: settings.enabled !== false,
      price: 0,
      domain: cleanDomain(settings.domain),
      ram: settings.ram,
      cpu: settings.cpu,
      disk: settings.disk,
      eggs,
      panel: publicPanel(fresh.panels[user.id], settings),
      isOwner,
      token: {
        balance: tokenBalance(fresh, user.id),
        enabled: settings.tokenEnabled !== false,
        cost: settings.tokenCost,
        durationDays: settings.durationDays,
        extendCost: settings.extendCost,
        extendDays: settings.extendDays,
        graceDays: settings.graceDays,
        referralReward: settings.referralReward,
        referralCode: code,
        referralPath: "/panelfree?ref=" + code,
        referralCount: Object.values(fresh.referrals).filter((item) => item.referrerId === user.id).length,
        referred: Boolean(fresh.referrals[user.id]),
        adReward: settings.adReward,
        adSeconds: settings.adSeconds,
        adDailyMax: settings.adDailyMax,
        adToday,
        adLeft: Math.max(0, settings.adDailyMax - adToday),
        history: fresh.tokenHistory.filter((item) => item.userId === user.id).slice(0, 20)
      }
    });
  }
  if (url.pathname === "/api/panelfree/referral" && req.method === "POST") {
    const body = await readBody(req);
    const code = String(body.code || body.ref || "").trim().toLowerCase();
    if (!code) return fail(res, 400, "Kode undangan kosong.");
    const fresh = load();
    const referrerId = fresh.referralCodes[code];
    if (!referrerId) return fail(res, 404, "Kode undangan tidak ditemukan.");
    if (referrerId === user.id) return fail(res, 400, "Tidak bisa pakai kode undangan sendiri ya.");
    if (fresh.referrals[user.id]) return fail(res, 409, "Kamu sudah pernah pakai undangan, reward hanya sekali ya.");
    const reward = Math.max(0, Math.floor(fresh.settings.referralReward || 0));
    fresh.referrals[user.id] = { referrerId, code, reward, email: String(user.email || "").toLowerCase(), createdAt: new Date().toISOString() };
    if (reward > 0) changeTokens(fresh, { id: referrerId, email: "" }, reward, "referral", "Undang teman Panel Free");
    save(fresh);
    return ok(res, { reward, message: "Undangan berhasil, teman kamu dapat " + reward + " Token." });
  }
  if (url.pathname === "/api/panelfree/token/ad/start" && req.method === "POST") {
    if (settings.tokenEnabled === false) return fail(res, 503, "System Token lagi dimatikan creator.");
    const fresh = load();
    const today = todayWIB();
    const claim = fresh.adClaims[user.id] && fresh.adClaims[user.id].date === today ? fresh.adClaims[user.id] : { date: today, count: 0 };
    if (claim.count >= fresh.settings.adDailyMax) return fail(res, 429, "Jatah nonton promo hari ini sudah habis, balik lagi besok ya.");
    for (const [id, session] of Object.entries(fresh.adSessions)) {
      if (session.userId === user.id || Date.now() - Date.parse(session.startedAt || "") > 10 * 60 * 1000) delete fresh.adSessions[id];
    }
    const id = crypto.randomBytes(16).toString("hex");
    fresh.adSessions[id] = { userId: user.id, email: String(user.email || "").toLowerCase(), startedAt: new Date().toISOString(), claimed: false };
    save(fresh);
    return ok(res, { id, seconds: fresh.settings.adSeconds, reward: fresh.settings.adReward, adLeft: Math.max(0, fresh.settings.adDailyMax - claim.count), message: "Tonton promo sampai selesai ya." });
  }
  if (url.pathname === "/api/panelfree/token/ad/claim" && req.method === "POST") {
    const body = await readBody(req);
    const fresh = load();
    const session = fresh.adSessions[String(body.id || "")];
    if (!session || session.userId !== user.id) return fail(res, 404, "Sesi promo tidak ditemukan, mulai lagi ya.");
    if (session.claimed) return fail(res, 409, "Token promo ini sudah diklaim.");
    const elapsed = Math.floor((Date.now() - Date.parse(session.startedAt || "")) / 1000);
    if (elapsed < fresh.settings.adSeconds) return fail(res, 400, "Tunggu " + (fresh.settings.adSeconds - elapsed) + " detik lagi ya.");
    const today = todayWIB();
    const claim = fresh.adClaims[user.id] && fresh.adClaims[user.id].date === today ? fresh.adClaims[user.id] : { date: today, count: 0 };
    if (claim.count >= fresh.settings.adDailyMax) return fail(res, 429, "Jatah nonton promo hari ini sudah habis, balik lagi besok ya.");
    claim.count += 1;
    fresh.adClaims[user.id] = claim;
    session.claimed = true;
    delete fresh.adSessions[String(body.id || "")];
    const reward = Math.max(0, Math.floor(fresh.settings.adReward || 0));
    if (reward > 0) changeTokens(fresh, user, reward, "ad", "Nonton promo Panel Free");
    save(fresh);
    return ok(res, { reward, tokenBalance: tokenBalance(fresh, user.id), adToday: claim.count, adLeft: Math.max(0, fresh.settings.adDailyMax - claim.count), message: "+" + reward + " Token masuk." });
  }
  if (url.pathname === "/api/panelfree/extend" && req.method === "POST") {
    const fresh = load();
    ensurePanelExpiry(fresh);
    const panel = fresh.panels[user.id];
    if (!panel) return fail(res, 404, "Kamu belum punya Panel Free.");
    const cost = fresh.settings.tokenEnabled === false ? 0 : Math.max(0, Math.floor(fresh.settings.extendCost || 0));
    const days = Math.max(1, Math.floor(fresh.settings.extendDays || 3));
    if (tokenBalance(fresh, user.id) < cost) return fail(res, 402, "Token kamu kurang. Perpanjang butuh " + cost + " Token, saldo kamu " + tokenBalance(fresh, user.id) + " Token.");
    const wasSuspended = panel.status === "suspended";
    const originalExpiresAt = panel.expiresAt;
    if (cost > 0 && !changeTokens(fresh, user, -cost, "panel_extend", "Perpanjang Panel Free " + days + " hari")) return fail(res, 402, "Token kamu kurang buat perpanjang.");
    const base = Math.max(Date.now(), Date.parse(panel.expiresAt || "") || 0);
    panel.expiresAt = new Date(base + days * 86400000).toISOString();
    panel.status = "active";
    delete panel.suspendedAt;
    save(fresh);
    if (wasSuspended) {
      try {
        await ptero(fresh.settings, "/api/application/servers/" + panel.pteroId + "/unsuspend", { method: "POST" });
      } catch (err) {
        const rollback = load();
        if (rollback.panels[user.id] && rollback.panels[user.id].pteroId === panel.pteroId) {
          rollback.panels[user.id].status = "suspended";
          rollback.panels[user.id].expiresAt = originalExpiresAt;
          if (cost > 0) changeTokens(rollback, user, cost, "panel_extend_refund", "Refund gagal unsuspend Panel Free");
          save(rollback);
        }
        return fail(res, err.statusCode || 502, "Panel belum bisa diaktifkan lagi, Token kamu dikembalikan. " + err.message);
      }
    }
    const after = load();
    telegram.logTelegram("Panel Free extend sukses", ["User: " + (user.name || "-") + " (" + (user.email || "-") + ")", "Server: " + panel.name, "Perpanjang: +" + days + " hari" + (cost ? " (" + cost + " Token)" : ""), "Aktif sampai: " + panel.expiresAt]);
    return ok(res, { panel: publicPanel(after.panels[user.id], after.settings), tokenBalance: tokenBalance(after, user.id), message: "Panel Free diperpanjang " + days + " hari" + (cost ? " (" + cost + " Token)" : "") + "." });
  }
  if (url.pathname === "/api/panelfree/create" && req.method === "POST") {
    const body = await readBody(req);
    const created = await createPanel(user, body);
    if (created.error) return fail(res, created.code, created.error);
    const panelBaru = created.result && created.result.panel ? created.result.panel : {};
    telegram.logTelegram("Panel Free create sukses", ["User: " + (user.name || "-") + " (" + (user.email || "-") + ")", "Server: " + (panelBaru.name || body.name || "-"), panelBaru.eggName ? "Egg: " + panelBaru.eggName : "", panelBaru.tokenCost ? "Token: " + panelBaru.tokenCost : "", panelBaru.expiresAt ? "Aktif sampai: " + panelBaru.expiresAt : ""]);
    return ok(res, created.result);
  }
  if (url.pathname === "/api/panelfree/power" && req.method === "POST") {
    const panel = data.panels[user.id];
    if (!panel) return fail(res, 404, "Kamu belum punya Panel Free.");
    const body = await readBody(req);
    const signal = String(body.signal || "");
    if (!["start", "stop", "restart"].includes(signal)) return fail(res, 400, "Signal harus start, stop, atau restart.");
    if (panel.status === "suspended" && signal !== "stop") return fail(res, 403, "Panel lagi suspend karena masa aktif habis. Perpanjang pakai Token dulu ya.");
    try {
      await ptero(settings, "/api/client/servers/" + encodeURIComponent(panel.identifier) + "/power", { method: "POST", client: true, body: { signal } });
      return ok(res, { signal, message: "Signal " + signal + " terkirim ke panel kamu." });
    } catch (err) {
      return fail(res, err.statusCode || 502, err.message);
    }
  }
  if (url.pathname === "/api/panelfree/resources" && req.method === "GET") {
    const panel = data.panels[user.id];
    if (!panel) return fail(res, 404, "Kamu belum punya Panel Free.");
    if (!settings.capikey) return ok(res, { available: false, message: "Capikey belum diisi creator, status realtime belum tampil." });
    try {
      const resources = await ptero(settings, "/api/client/servers/" + encodeURIComponent(panel.identifier) + "/resources", { client: true });
      const attr = resources.attributes || {};
      return ok(res, { available: true, state: attr.current_state || "offline", resources: attr.resources || {} });
    } catch (err) {
      return ok(res, { available: false, message: err.message });
    }
  }
  if (url.pathname === "/api/panelfree/reset-password" && req.method === "POST") {
    const panel = data.panels[user.id];
    if (!panel) return fail(res, 404, "Kamu belum punya Panel Free.");
    try {
      const desired = normalizeServerName(panel.name);
      const username = validServerName(desired) ? desired : panel.username;
      await assertUsernameFree(settings, username, panel.email);
      let rootAdmin = false;
      try {
        const current = await ptero(settings, "/api/application/users/" + panel.pteroUserId);
        rootAdmin = Boolean(current.attributes && current.attributes.root_admin);
      } catch {}
      const password = makePassword(username);
      const names = String(user.name || username).trim().split(/\s+/);
      await ptero(settings, "/api/application/users/" + panel.pteroUserId, {
        method: "PATCH",
        body: { email: panel.email, username, first_name: names[0] || username, last_name: names.slice(1).join(" ") || "ReyCode", password, root_admin: rootAdmin, language: "en" }
      });
      const fresh = load();
      if (fresh.panels[user.id] && fresh.panels[user.id].pteroId === panel.pteroId) {
        fresh.panels[user.id].username = username;
        if (validServerName(desired)) fresh.panels[user.id].name = desired;
        save(fresh);
      }
      telegram.logTelegram("Panel Free reset password sukses", ["User: " + (user.name || "-") + " (" + (user.email || "-") + ")", "Server: " + panel.name, "Username panel: " + username]);
      return ok(res, { password, username, panel: publicPanel(load().panels[user.id], settings), message: "Password panel diganti. Simpan password ini, tidak ditampilkan lagi." });
    } catch (err) {
      return fail(res, err.statusCode || 502, err.message);
    }
  }
  if (url.pathname === "/api/panelfree/delete" && req.method === "POST") {
    const panel = data.panels[user.id];
    if (!panel) return fail(res, 404, "Kamu belum punya Panel Free.");
    try {
      await ptero(settings, "/api/application/servers/" + panel.pteroId, { method: "DELETE" });
    } catch (err) {
      if (err.statusCode !== 404) return fail(res, err.statusCode || 502, err.message);
    }
    const fresh = load();
    delete fresh.panels[user.id];
    save(fresh);
    telegram.logTelegram("Panel Free delete sukses", ["User: " + (user.name || "-") + " (" + (user.email || "-") + ")", "Server: " + panel.name]);
    return ok(res, { deleted: true, message: "Panel Free dihapus. Kamu bisa buat panel baru." });
  }
  if (url.pathname === "/api/panelfree/owner" && req.method === "GET") {
    if (!isOwner) return fail(res, 403, "Setting Panel Free khusus creator.");
    const eggs = eggsWithLock(settings, await listEggs(settings, url.searchParams.get("refresh") === "1"));
    return ok(res, {
      settings: publicSettings(settings),
      eggs,
      totalPanels: Object.keys(data.panels).length,
      activePanels: Object.values(data.panels).filter((panel) => panel.status !== "suspended").length,
      suspendedPanels: Object.values(data.panels).filter((panel) => panel.status === "suspended").length,
      totalTokens: Object.values(data.tokens).reduce((sum, value) => sum + Math.max(0, Number(value) || 0), 0),
      totalReferrals: Object.keys(data.referrals).length,
      tokenHistory: data.tokenHistory.slice(0, 30)
    });
  }
  if (url.pathname === "/api/panelfree/owner" && req.method === "POST") {
    if (!isOwner) return fail(res, 403, "Setting Panel Free khusus creator.");
    const body = await readBody(req);
    const domain = cleanDomain(body.domain);
    if (!domain) return fail(res, 400, "Domain panel tidak valid, contoh https://public.reycode.my.id");
    const fresh = load();
    const next = fresh.settings;
    next.domain = domain;
    if (body.clearApikey) next.apikey = "";
    else if (String(body.apikey || "").trim()) next.apikey = String(body.apikey).trim();
    if (body.clearCapikey) next.capikey = "";
    else if (String(body.capikey || "").trim()) next.capikey = String(body.capikey).trim();
    if (next.apikey && !next.apikey.startsWith("ptla_")) return fail(res, 400, "Apikey harus Application API Key ptla_ ya.");
    if (next.capikey && !next.capikey.startsWith("ptlc_")) return fail(res, 400, "Capikey harus Client API Key ptlc_ ya.");
    next.nestId = Math.max(1, Math.min(9999, Number(body.nestId) || 5));
    next.locationId = Math.max(1, Math.min(9999, Number(body.locationId) || 1));
    next.ram = Math.max(128, Math.min(16384, Number(body.ram) || 4096));
    next.cpu = Math.max(10, Math.min(800, Number(body.cpu) || 100));
    next.disk = Math.max(512, Math.min(51200, Number(body.disk) || 2048));
    next.enabled = body.enabled !== false;
    next.lockedEggs = Array.isArray(body.lockedEggs) ? [...new Set(body.lockedEggs.map(Number).filter((item) => Number.isInteger(item) && item > 0))] : [];
    next.tokenEnabled = body.tokenEnabled !== false;
    next.tokenCost = Math.max(0, Math.min(100000, Math.floor(Number(body.tokenCost ?? next.tokenCost) || 0)));
    next.durationDays = Math.max(1, Math.min(365, Math.floor(Number(body.durationDays ?? next.durationDays) || 3)));
    next.extendCost = Math.max(0, Math.min(100000, Math.floor(Number(body.extendCost ?? next.extendCost) || 0)));
    next.extendDays = Math.max(1, Math.min(365, Math.floor(Number(body.extendDays ?? next.extendDays) || 3)));
    next.graceDays = Math.max(0, Math.min(30, Math.floor(Number(body.graceDays ?? next.graceDays) || 0)));
    next.referralReward = Math.max(0, Math.min(100000, Math.floor(Number(body.referralReward ?? next.referralReward) || 0)));
    next.adReward = Math.max(0, Math.min(100000, Math.floor(Number(body.adReward ?? next.adReward) || 0)));
    next.adSeconds = Math.max(5, Math.min(600, Math.floor(Number(body.adSeconds ?? next.adSeconds) || 60)));
    next.adDailyMax = Math.max(0, Math.min(100, Math.floor(Number(body.adDailyMax ?? next.adDailyMax) || 0)));
    save(fresh);
    eggCache = { at: 0, eggs: null };
    const eggs = eggsWithLock(next, await listEggs(next, true));
    return ok(res, { settings: publicSettings(next), eggs, message: "Setting Panel Free tersimpan." });
  }
  if (url.pathname === "/api/panelfree/owner/token" && req.method === "POST") {
    if (!isOwner) return fail(res, 403, "Kasih Token khusus creator.");
    const body = await readBody(req);
    const email = String(body.email || "").trim().toLowerCase();
    const amount = Math.floor(Number(body.amount) || 0);
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return fail(res, 400, "Isi email Google user yang valid ya.");
    if (!amount || amount < -100000 || amount > 100000) return fail(res, 400, "Jumlah Token harus -100000 sampai 100000, tidak boleh 0.");
    const fresh = load();
    const knownPanel = Object.entries(fresh.panels).find(([, panel]) => String(panel.email || "").toLowerCase() === email);
    const knownHistory = fresh.tokenHistory.find((item) => item.email === email && item.userId);
    const targetId = knownPanel ? knownPanel[0] : knownHistory ? knownHistory.userId : null;
    if (targetId) {
      if (!changeTokens(fresh, { id: targetId, email }, amount, "creator", "Token dari creator")) return fail(res, 400, "Saldo Token user kurang buat dikurangi segitu.");
      save(fresh);
      return ok(res, { email, amount, tokenBalance: tokenBalance(fresh, targetId), pending: false, message: (amount > 0 ? "+" : "") + amount + " Token buat " + email + "." });
    }
    fresh.pendingTokens.push({ email, amount, createdAt: new Date().toISOString() });
    save(fresh);
    return ok(res, { email, amount, pending: true, message: amount + " Token buat " + email + " masuk pas dia buka /panelfree." });
  }
  return fail(res, 404, "Endpoint Panel Free tidak ditemukan.");
}
module.exports = { handle, createPanel, load, processExpiry, configured: () => configured(load().settings), DEFAULT_EGGS };
