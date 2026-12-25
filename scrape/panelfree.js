const fs = require("fs");
const path = require("path");
const crypto = require("crypto");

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
    ram: 1024,
    cpu: 100,
    disk: 5120,
    enabled: true,
    lockedEggs: []
  };
}
function load() {
  let data = { settings: {}, panels: {} };
  try {
    const parsed = JSON.parse(fs.readFileSync(dataFile, "utf8"));
    if (parsed && typeof parsed === "object") data = parsed;
  } catch {}
  if (!data.settings || typeof data.settings !== "object") data.settings = {};
  if (!data.panels || typeof data.panels !== "object" || Array.isArray(data.panels)) data.panels = {};
  data.settings = { ...defaults(), ...data.settings };
  if (!Array.isArray(data.settings.lockedEggs)) data.settings.lockedEggs = [];
  data.settings.lockedEggs = data.settings.lockedEggs.map(Number).filter((item) => Number.isInteger(item) && item > 0);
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
function publicPanel(panel, settings) {
  if (!panel) return null;
  return {
    name: panel.name,
    identifier: panel.identifier,
    eggId: panel.eggId,
    eggName: panel.eggName,
    username: panel.username,
    email: panel.email,
    domain: cleanDomain(settings.domain),
    allocation: panel.allocation || null,
    ram: settings.ram,
    cpu: settings.cpu,
    disk: settings.disk,
    price: 0,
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
function makePassword() {
  return crypto.randomBytes(12).toString("base64url") + "A1!";
}
function usernameFor(user) {
  const base = String(user.email || "user").split("@")[0].toLowerCase().replace(/[^a-z0-9]/g, "").slice(0, 16) || "user";
  const suffix = crypto.createHash("sha256").update(String(user.id)).digest("hex").slice(0, 6);
  return (base + suffix).slice(0, 24);
}
async function ensurePteroUser(settings, user, password) {
  const email = String(user.email || "").toLowerCase();
  const found = await ptero(settings, "/api/application/users?filter[email]=" + encodeURIComponent(email));
  const existing = (found.data || []).map((item) => item.attributes).find((item) => String(item.email || "").toLowerCase() === email);
  const names = String(user.name || usernameFor(user)).trim().split(/\s+/);
  if (existing) {
    await ptero(settings, "/api/application/users/" + existing.id, {
      method: "PATCH",
      body: { email, username: existing.username, first_name: names[0] || existing.username, last_name: names.slice(1).join(" ") || "ReyCode", password, root_admin: Boolean(existing.root_admin), language: "en" }
    });
    return { id: existing.id, username: existing.username };
  }
  const username = usernameFor(user);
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
  const name = String(body.name || "").trim().slice(0, 60);
  if (!/^[A-Za-z0-9][A-Za-z0-9 _.-]{2,59}$/.test(name)) return { code: 400, error: "Nama server 3-60 karakter, huruf/angka/spasi/strip/titik ya." };
  const eggId = Number(body.eggId);
  const eggs = await listEggs(settings);
  const egg = eggs.find((item) => Number(item.id) === eggId);
  if (!egg) return { code: 400, error: "Pilih egg dari daftar ya." };
  if (settings.lockedEggs.map(Number).includes(eggId)) return { code: 403, error: "Egg " + egg.name + " lagi dikunci creator, pilih egg lain ya." };
  creating.add(user.id);
  try {
    const password = makePassword();
    const pteroUser = await ensurePteroUser(settings, user, password);
    const eggDetail = await ptero(settings, "/api/application/nests/" + Number(settings.nestId) + "/eggs/" + eggId + "?include=variables");
    const attr = eggDetail.attributes || {};
    const environment = {};
    for (const item of (attr.relationships && attr.relationships.variables ? attr.relationships.variables.data || [] : [])) {
      environment[item.attributes.env_variable] = item.attributes.default_value ?? "";
    }
    const images = attr.docker_images ? Object.values(attr.docker_images) : [];
    const created = await ptero(settings, "/api/application/servers", {
      method: "POST",
      body: {
        name,
        user: pteroUser.id,
        egg: eggId,
        docker_image: images[0] || attr.docker_image || "",
        startup: attr.startup || "",
        environment,
        limits: { memory: Number(settings.ram) || 1024, swap: 0, disk: Number(settings.disk) || 5120, io: 500, cpu: Number(settings.cpu) || 100 },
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
      eggId,
      eggName: egg.name,
      allocation,
      createdAt: new Date().toISOString()
    };
    const fresh = load();
    fresh.panels[user.id] = panel;
    save(fresh);
    return { code: 200, result: { panel: publicPanel(panel, settings), password, message: "Panel Free Rp0 berhasil dibuat. Simpan password ini, tidak ditampilkan lagi." } };
  } catch (err) {
    return { code: err.statusCode || 502, error: String(err.message || "Gagal membuat Panel Free.").slice(0, 300) };
  } finally {
    creating.delete(user.id);
  }
}
async function handle(req, res, url, auth, ok, fail) {
  const user = auth.sessionUser(req);
  if (!user) return fail(res, 401, "Login Google dulu ya.");
  const data = load();
  const settings = data.settings;
  const isOwner = auth.isOwnerEmail(user.email);
  if (url.pathname === "/api/panelfree/status" && req.method === "GET") {
    const eggs = eggsWithLock(settings, await listEggs(settings));
    return ok(res, { configured: configured(settings), enabled: settings.enabled !== false, price: 0, domain: cleanDomain(settings.domain), ram: settings.ram, cpu: settings.cpu, disk: settings.disk, eggs, panel: publicPanel(data.panels[user.id], settings), isOwner });
  }
  if (url.pathname === "/api/panelfree/create" && req.method === "POST") {
    const body = await readBody(req);
    const created = await createPanel(user, body);
    if (created.error) return fail(res, created.code, created.error);
    return ok(res, created.result);
  }
  if (url.pathname === "/api/panelfree/power" && req.method === "POST") {
    const panel = data.panels[user.id];
    if (!panel) return fail(res, 404, "Kamu belum punya Panel Free.");
    const body = await readBody(req);
    const signal = String(body.signal || "");
    if (!["start", "stop", "restart"].includes(signal)) return fail(res, 400, "Signal harus start, stop, atau restart.");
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
      const password = makePassword();
      const names = String(user.name || panel.username).trim().split(/\s+/);
      await ptero(settings, "/api/application/users/" + panel.pteroUserId, {
        method: "PATCH",
        body: { email: panel.email, username: panel.username, first_name: names[0] || panel.username, last_name: names.slice(1).join(" ") || "ReyCode", password, root_admin: false, language: "en" }
      });
      return ok(res, { password, message: "Password panel diganti. Simpan password ini, tidak ditampilkan lagi." });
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
    return ok(res, { deleted: true, message: "Panel Free dihapus. Kamu bisa buat panel baru." });
  }
  if (url.pathname === "/api/panelfree/owner" && req.method === "GET") {
    if (!isOwner) return fail(res, 403, "Setting Panel Free khusus creator.");
    const eggs = eggsWithLock(settings, await listEggs(settings, url.searchParams.get("refresh") === "1"));
    return ok(res, { settings: publicSettings(settings), eggs, totalPanels: Object.keys(data.panels).length });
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
    next.ram = Math.max(128, Math.min(16384, Number(body.ram) || 1024));
    next.cpu = Math.max(10, Math.min(800, Number(body.cpu) || 100));
    next.disk = Math.max(512, Math.min(51200, Number(body.disk) || 5120));
    next.enabled = body.enabled !== false;
    next.lockedEggs = Array.isArray(body.lockedEggs) ? [...new Set(body.lockedEggs.map(Number).filter((item) => Number.isInteger(item) && item > 0))] : [];
    save(fresh);
    eggCache = { at: 0, eggs: null };
    const eggs = eggsWithLock(next, await listEggs(next, true));
    return ok(res, { settings: publicSettings(next), eggs, message: "Setting Panel Free tersimpan." });
  }
  return fail(res, 404, "Endpoint Panel Free tidak ditemukan.");
}
module.exports = { handle, createPanel, load, configured: () => configured(load().settings), DEFAULT_EGGS };
