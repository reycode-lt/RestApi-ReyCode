const DOMAINS = ["reycode.loc.cc", "reycode.my.id", "reycode.web.id", "monikalabs.web.id", "web-api.my.id"];
const RESERVED = new Set(["www", "api", "restapi", "warungpanel", "panel", "node", "mail", "ftp", "admin", "owner", "dashboard", "login", "harga", "beli", "profile", "system", "riwayat", "tempmail", "workflow", "mc", "installpanel", "subdomain", "reycode", "monika", "support", "help", "ns1", "ns2", "mx", "smtp", "pop", "imap", "webmail", "cpanel", "whm", "autodiscover", "email", "dev", "staging", "test"]);
const attempts = new Map();
const zoneCache = new Map();

function cfToken() {
  return process.env.CF_API_TOKEN || process.env.CLOUDFLARE_API_TOKEN || "";
}

function validIp(value) {
  const parts = String(value || "").trim().split(".");
  return parts.length === 4 && parts.every((part) => /^\d{1,3}$/.test(part) && Number(part) <= 255);
}

function validate(body) {
  const ip = String(body.ip || "").trim();
  const name = String(body.name || "").trim().toLowerCase();
  const domain = String(body.domain || "").trim().toLowerCase();
  if (!validIp(ip)) return { error: "IP VPS tidak valid, isi IPv4 yang benar ya." };
  if (!/^[a-z0-9]([a-z0-9-]{0,28}[a-z0-9])?$/.test(name)) return { error: "Nama subdomain huruf kecil/angka/strip, 1-30 karakter, tidak diawali atau diakhiri strip." };
  if (RESERVED.has(name) || RESERVED.has("node" + name)) return { error: "Nama itu reserved/sudah dipakai sistem, pilih nama lain ya." };
  if (!DOMAINS.includes(domain)) return { error: "Pilih domain dari daftar ya." };
  return { value: { ip, name, domain, panel: name + "." + domain, node: "node" + name + "." + domain } };
}

async function cfFetch(pathname, options, token) {
  const res = await fetch("https://api.cloudflare.com/client/v4" + pathname, {
    method: options && options.method ? options.method : "GET",
    headers: { Authorization: "Bearer " + token, "Content-Type": "application/json" },
    body: options && options.body ? JSON.stringify(options.body) : undefined
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || data.success === false) {
    const message = data.errors && data.errors[0] ? data.errors[0].message : "Cloudflare menolak request.";
    throw new Error(message);
  }
  return data.result;
}

function realCf(token) {
  return {
    async zoneId(domain) {
      if (zoneCache.has(domain)) return zoneCache.get(domain);
      const zones = await cfFetch("/zones?name=" + encodeURIComponent(domain), null, token);
      const zone = (zones || []).find((item) => String(item.name || "").toLowerCase() === domain);
      if (!zone) throw new Error("Zone " + domain + " tidak ditemukan di Cloudflare.");
      zoneCache.set(domain, zone.id);
      return zone.id;
    },
    async existing(zoneId, fqdn) {
      const records = await cfFetch("/zones/" + zoneId + "/dns_records?name=" + encodeURIComponent(fqdn), null, token);
      return records || [];
    },
    async createA(zoneId, fqdn, ip) {
      return cfFetch("/zones/" + zoneId + "/dns_records", { method: "POST", body: { type: "A", name: fqdn, content: ip, ttl: 1, proxied: false } }, token);
    }
  };
}

async function createSubdomain(userId, body, auth, cf) {
  const checked = validate(body || {});
  if (checked.error) return { code: 400, error: checked.error };
  const value = checked.value;
  const history = auth.getSubdomainHistory(userId);
  const active = history.filter((item) => item.status === "aktif");
  if (active.length >= 5) return { code: 429, error: "Kamu sudah punya 5 pasang subdomain, batas maksimal ya." };
  if (active.some((item) => item.panel === value.panel || item.node === value.node)) return { code: 409, error: "Subdomain itu sudah kamu buat sebelumnya." };
  const now = Date.now();
  const recent = (attempts.get(userId) || []).filter((time) => now - time < 60 * 60 * 1000);
  if (recent.length >= 5) return { code: 429, error: "Terlalu sering buat subdomain, tunggu dulu ya." };
  const token = cfToken();
  if (!cf && !token) return { code: 503, error: "Fitur subdomain belum aktif, token Cloudflare belum diisi di server.", notConfigured: true };
  recent.push(now);
  attempts.set(userId, recent);
  const client = cf || realCf(token);
  try {
    const zoneId = await client.zoneId(value.domain);
    for (const fqdn of [value.panel, value.node]) {
      const existing = await client.existing(zoneId, fqdn);
      if (existing && existing.length) return { code: 409, error: "Subdomain " + fqdn + " sudah ada record-nya, pilih nama lain ya." };
    }
    await client.createA(zoneId, value.panel, value.ip);
    try {
      await client.createA(zoneId, value.node, value.ip);
    } catch (err) {
      auth.addSubdomainHistory(userId, { date: new Date().toISOString(), panel: value.panel, node: value.node, ip: value.ip, status: "gagal" });
      return { code: 502, error: "Panel berhasil dibuat tapi node gagal: " + err.message };
    }
    const entry = { date: new Date().toISOString(), panel: value.panel, node: value.node, ip: value.ip, status: "aktif" };
    auth.addSubdomainHistory(userId, entry);
    return { code: 200, result: entry };
  } catch (err) {
    auth.addSubdomainHistory(userId, { date: new Date().toISOString(), panel: value.panel, node: value.node, ip: value.ip, status: "gagal" });
    return { code: 502, error: String(err.message || "Gagal membuat subdomain.").slice(0, 300) };
  }
}

function readBody(req) {
  return new Promise((resolve) => {
    let text = "";
    req.on("data", (chunk) => {
      text += chunk;
      if (text.length > 16384) req.destroy();
    });
    req.on("end", () => {
      try { resolve(JSON.parse(text || "{}")); } catch { resolve({}); }
    });
    req.on("error", () => resolve({}));
  });
}

async function handle(req, res, url, auth, ok, fail) {
  const user = auth.sessionUser(req);
  if (!user) return fail(res, 401, "Login Google dulu ya.");
  if (url.pathname === "/api/subdomain/status" && req.method === "GET") {
    return ok(res, { configured: Boolean(cfToken()), domains: DOMAINS });
  }
  if (url.pathname === "/api/subdomain/history" && req.method === "GET") {
    return ok(res, { history: auth.getSubdomainHistory(user.id) });
  }
  if (url.pathname === "/api/subdomain/create" && req.method === "POST") {
    const body = await readBody(req);
    const created = await createSubdomain(user.id, body, auth);
    if (created.error) return fail(res, created.code, created.error);
    return ok(res, { subdomain: created.result });
  }
  return fail(res, 404, "Endpoint subdomain tidak ditemukan.");
}

module.exports = { handle, createSubdomain, validate, DOMAINS, RESERVED, configured: () => Boolean(cfToken()) };
