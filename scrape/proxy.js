const http = require("http");
const https = require("https");
const tls = require("tls");

const PROXY_API_URL = process.env.PROXY_API_URL || process.env.NANOBANANA_PROXY_API_URL || "https://api.ikyyxd.my.id/v2l/proxy-free/ikyy-xsample";
const MAX_PROXY_TRIES = 40;
const PROXY_CACHE_MS = 45 * 60 * 1000;
const PROXY_SOURCE_TIMEOUT_MS = 12000;
const PROXY_CONNECT_TIMEOUT_MS = 7000;
const PROXY_TOTAL_BUDGET_MS = 150000;
const PROXY_PROBE_COUNT = 80;
const PROXY_PROBE_CONCURRENCY = 24;
const PROXY_PROBE_TIMEOUT_MS = 3000;
const PROXY_PER_SOURCE_MAX = 250;
const BAD_PROXY_COOLDOWN_MS = 30 * 60 * 1000;

function httpError(statusCode, message) {
  const err = new Error(message);
  err.statusCode = statusCode;
  return err;
}

async function fetchWithTimeout(url, options, timeoutMs) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs || 30000);
  try {
    return await fetch(url, { ...options, signal: controller.signal });
  } catch (err) {
    if (err && err.name === "AbortError") throw httpError(504, "Proses timeout, coba lagi sebentar lagi.");
    throw httpError(502, "Gagal menghubungi layanan, coba lagi sebentar lagi.");
  } finally {
    clearTimeout(timer);
  }
}


let proxyCache = { at: 0, list: [] };
const badProxyHosts = new Map();

function proxyHostKey(proxy) {
  return proxy.host + ":" + proxy.port;
}

function badKey(proxy, scope) {
  return (scope || "default") + "|" + proxyHostKey(proxy);
}

function markProxyBad(proxy, scope) {
  badProxyHosts.set(badKey(proxy, scope), Date.now() + BAD_PROXY_COOLDOWN_MS);
}

function clearProxyBad(proxy, scope) {
  badProxyHosts.delete(badKey(proxy, scope));
}

function isProxyBad(proxy, scope) {
  const key = badKey(proxy, scope);
  const until = badProxyHosts.get(key) || 0;
  if (until && until <= Date.now()) badProxyHosts.delete(key);
  return until > Date.now();
}

function isPublicHost(host) {
  const text = String(host || "").trim().toLowerCase();
  if (!text || text === "localhost" || text.endsWith(".local") || text.endsWith(".internal")) return false;
  const ip = text.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
  if (ip) {
    const a = Number(ip[1]);
    const b = Number(ip[2]);
    if (ip.slice(1).some((part) => Number(part) > 255)) return false;
    if (a === 0 || a === 10 || a === 127 || a >= 224) return false;
    if (a === 169 && b === 254) return false;
    if (a === 172 && b >= 16 && b <= 31) return false;
    if (a === 192 && b === 168) return false;
    if (a === 100 && b >= 64 && b <= 127) return false;
    return true;
  }
  return /^[a-z0-9]([a-z0-9-]*[a-z0-9])?(\.[a-z0-9]([a-z0-9-]*[a-z0-9])?)+$/.test(text);
}

function parseProxy(entry) {
  if (!entry) return null;
  if (typeof entry === "object") {
    const host = String(entry.host || entry.ip || entry.hostname || "").trim();
    const port = Number(entry.port);
    if (!isPublicHost(host) || !port || port < 1 || port > 65535) return null;
    return { host, port, user: String(entry.user || entry.username || ""), pass: String(entry.pass || entry.password || "") };
  }
  const text = String(entry).trim();
  if (/^https?:\/\//i.test(text)) {
    try {
      const url = new URL(text);
      const port = Number(url.port || (url.protocol === "https:" ? 443 : 80));
      if (!isPublicHost(url.hostname) || !port || port > 65535) return null;
      return { host: url.hostname, port, user: decodeURIComponent(url.username || ""), pass: decodeURIComponent(url.password || "") };
    } catch {
      return null;
    }
  }
  const parts = text.split(":");
  if (parts.length >= 2) {
    const port = Number(parts[1]);
    if (!isPublicHost(parts[0]) || !port || port < 1 || port > 65535) return null;
    return { host: parts[0], port, user: parts[2] || "", pass: parts.slice(3).join(":") || "" };
  }
  return null;
}

function parseProxyText(text) {
  const list = [];
  const seen = new Set();
  const pattern = /\b(\d{1,3}(?:\.\d{1,3}){3})\s*[:\s]\s*(\d{2,5})\b/g;
  let match;
  while ((match = pattern.exec(String(text || ""))) && list.length < PROXY_PER_SOURCE_MAX) {
    const proxy = parseProxy(match[1] + ":" + match[2]);
    if (!proxy || seen.has(proxyHostKey(proxy))) continue;
    seen.add(proxyHostKey(proxy));
    list.push(proxy);
  }
  return list;
}

function parseProxyTableHtml(html) {
  const list = [];
  const seen = new Set();
  const pattern = /<td[^>]*>\s*(\d{1,3}(?:\.\d{1,3}){3})\s*<\/td>\s*<td[^>]*>\s*(\d{2,5})\s*<\/td>/gi;
  let match;
  while ((match = pattern.exec(String(html || ""))) && list.length < PROXY_PER_SOURCE_MAX) {
    const proxy = parseProxy(match[1] + ":" + match[2]);
    if (!proxy || seen.has(proxyHostKey(proxy))) continue;
    seen.add(proxyHostKey(proxy));
    list.push(proxy);
  }
  for (const proxy of parseProxyText(html)) {
    if (list.length >= PROXY_PER_SOURCE_MAX) break;
    if (seen.has(proxyHostKey(proxy))) continue;
    seen.add(proxyHostKey(proxy));
    list.push(proxy);
  }
  return list;
}

async function fetchSourceText(url, accept) {
  const res = await fetchWithTimeout(url, {
    headers: {
      Accept: accept || "text/plain,application/json,text/html,*/*",
      "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36"
    }
  }, PROXY_SOURCE_TIMEOUT_MS);
  if (!res.ok) throw httpError(502, "Sumber proxy HTTP " + res.status);
  return res.text();
}

async function fetchProxyscrape() {
  const urls = [
    "https://api.proxyscrape.com/v2/?request=displayproxies&protocol=http&timeout=10000&country=all&ssl=all&anonymity=all",
    "https://api.proxyscrape.com/v4/free-proxy-list/get?request=display_proxies&proxy_format=ipport&format=text&protocol=http"
  ];
  let lastError = null;
  for (const url of urls) {
    try {
      const list = parseProxyText(await fetchSourceText(url));
      if (list.length) return list;
    } catch (err) {
      lastError = err;
    }
  }
  throw lastError || httpError(502, "Sumber proxy kosong");
}

async function fetchGeonode() {
  const url = "https://proxylist.geonode.com/api/proxy-list?limit=100&page=1&sort_by=lastChecked&sort_type=desc&protocols=http%2Chttps";
  const data = JSON.parse(await fetchSourceText(url, "application/json"));
  const raw = Array.isArray(data && data.data) ? data.data : [];
  return raw.map(parseProxy).filter(Boolean).slice(0, PROXY_PER_SOURCE_MAX);
}

async function fetchFreeProxyList() {
  const urls = ["https://free-proxy-list.net/", "https://www.sslproxies.org/"];
  const merged = [];
  const seen = new Set();
  let lastError = null;
  for (const url of urls) {
    try {
      for (const proxy of parseProxyTableHtml(await fetchSourceText(url, "text/html"))) {
        if (seen.has(proxyHostKey(proxy))) continue;
        seen.add(proxyHostKey(proxy));
        merged.push(proxy);
      }
    } catch (err) {
      lastError = err;
    }
  }
  if (!merged.length && lastError) throw lastError;
  return merged.slice(0, PROXY_PER_SOURCE_MAX);
}

async function fetchProxyListDownload() {
  const urls = [
    "https://www.proxy-list.download/api/v1/get?type=http",
    "https://www.proxy-list.download/api/v1/get?type=https"
  ];
  const merged = [];
  const seen = new Set();
  let lastError = null;
  for (const url of urls) {
    try {
      for (const proxy of parseProxyText(await fetchSourceText(url))) {
        if (seen.has(proxyHostKey(proxy))) continue;
        seen.add(proxyHostKey(proxy));
        merged.push(proxy);
      }
    } catch (err) {
      lastError = err;
    }
  }
  if (!merged.length && lastError) throw lastError;
  return merged.slice(0, PROXY_PER_SOURCE_MAX);
}

async function fetchLegacyProxyApi() {
  const data = JSON.parse(await fetchSourceText(PROXY_API_URL, "application/json"));
  const raw = Array.isArray(data) ? data : data && (data.data || data.proxies || data.result);
  return (Array.isArray(raw) ? raw : []).map(parseProxy).filter(Boolean).slice(0, PROXY_PER_SOURCE_MAX);
}

const PROXY_SOURCES = [
  { name: "geonode", fetch: fetchGeonode },
  { name: "proxyscrape", fetch: fetchProxyscrape },
  { name: "proxy-list.download", fetch: fetchProxyListDownload },
  { name: "free-proxy-list", fetch: fetchFreeProxyList },
  { name: "legacy", fetch: fetchLegacyProxyApi }
];

let lastProxyStats = { at: 0, sources: {}, total: 0 };

function orderedProxies(list, scope) {
  const fresh = list.filter((proxy) => !isProxyBad(proxy, scope));
  const bad = list.filter((proxy) => isProxyBad(proxy, scope));
  return fresh.concat(bad);
}

async function fetchProxyList(force) {
  const age = Date.now() - proxyCache.at;
  if (proxyCache.list.length && age < PROXY_CACHE_MS && (!force || age < 5 * 60 * 1000)) return proxyCache.list;
  const settled = await Promise.allSettled(PROXY_SOURCES.map((source) => source.fetch()));
  const perSource = [];
  const stats = {};
  settled.forEach((result, index) => {
    const name = PROXY_SOURCES[index].name;
    if (result.status === "fulfilled") {
      stats[name] = result.value.length;
      perSource.push(result.value.map((proxy) => ({ ...proxy, source: name })));
    } else {
      stats[name] = 0;
      perSource.push([]);
      console.error("[PROXY SOURCE] " + name + " gagal: " + String((result.reason && result.reason.message) || result.reason).slice(0, 140));
    }
  });
  const merged = [];
  const seen = new Set();
  const longest = Math.max(0, ...perSource.map((list) => list.length));
  for (let i = 0; i < longest && merged.length < 1000; i++) {
    for (const list of perSource) {
      const proxy = list[i];
      if (!proxy || seen.has(proxyHostKey(proxy))) continue;
      seen.add(proxyHostKey(proxy));
      merged.push(proxy);
      if (merged.length >= 1000) break;
    }
  }
  lastProxyStats = { at: Date.now(), sources: stats, total: merged.length };
  if (!merged.length) {
    if (proxyCache.list.length) return proxyCache.list;
    throw httpError(502, "Daftar proxy lagi kosong, coba lagi sebentar lagi.");
  }
  proxyCache = { at: Date.now(), list: merged };
  console.error("[PROXY SOURCES] " + JSON.stringify(stats) + " total unik " + merged.length);
  return merged;
}


function probeProxy(proxy, targetHost) {
  return new Promise((resolve) => {
    let done = false;
    const finish = (value) => {
      if (done) return;
      done = true;
      clearTimeout(timer);
      resolve(value);
    };
    const timer = setTimeout(() => {
      connReq.destroy();
      finish(false);
    }, PROXY_PROBE_TIMEOUT_MS);
    const host = targetHost || "api.easemate.ai";
    const headers = { Host: host + ":443" };
    if (proxy.user) headers["Proxy-Authorization"] = "Basic " + Buffer.from(proxy.user + ":" + proxy.pass).toString("base64");
    const connReq = http.request({ host: proxy.host, port: proxy.port, method: "CONNECT", path: host + ":443", headers });
    connReq.on("connect", (res, socket) => {
      socket.destroy();
      finish(res.statusCode === 200);
    });
    connReq.on("error", () => finish(false));
    connReq.end();
  });
}

async function probeProxies(list, targetHost, label) {
  const candidates = list.slice(0, PROXY_PROBE_COUNT);
  const alive = [];
  let index = 0;
  async function worker() {
    while (index < candidates.length) {
      const proxy = candidates[index++];
      if (await probeProxy(proxy, targetHost)) alive.push(proxy);
    }
  }
  await Promise.all(Array.from({ length: Math.min(PROXY_PROBE_CONCURRENCY, candidates.length) }, worker));
  const order = new Map(candidates.map((proxy, i) => [proxyHostKey(proxy), i]));
  alive.sort((a, b) => order.get(proxyHostKey(a)) - order.get(proxyHostKey(b)));
  console.error("[" + (label || "PROXY") + " PROXY PROBE] hidup " + alive.length + "/" + candidates.length);
  return alive;
}

function proxiedRequest(targetUrl, options) {
  const proxy = options.proxy;
  const timeoutMs = options.timeoutMs || 30000;
  if (!proxy) return fetchWithTimeout(targetUrl, options, timeoutMs);
  const url = new URL(targetUrl);
  const isHttps = url.protocol === "https:";
  const targetPort = Number(url.port || (isHttps ? 443 : 80));
  return new Promise((resolve, reject) => {
    let done = false;
    const finish = (fn, value) => {
      if (done) return;
      done = true;
      clearTimeout(timer);
      fn(value);
    };
    let timer = setTimeout(() => finish(reject, httpError(504, "Proxy timeout, lagi ganti proxy lain.")), Math.min(timeoutMs, PROXY_CONNECT_TIMEOUT_MS));
    const connectHeaders = { Host: url.hostname + ":" + targetPort };
    if (proxy.user) connectHeaders["Proxy-Authorization"] = "Basic " + Buffer.from(proxy.user + ":" + proxy.pass).toString("base64");
    const connReq = http.request({ host: proxy.host, port: proxy.port, method: "CONNECT", path: url.hostname + ":" + targetPort, headers: connectHeaders });
    connReq.on("connect", (res, socket) => {
      clearTimeout(timer);
      timer = setTimeout(() => finish(reject, httpError(504, "Proxy timeout, lagi ganti proxy lain.")), timeoutMs);
      if (res.statusCode !== 200) {
        socket.destroy();
        return finish(reject, httpError(502, "Proxy gagal tersambung, lagi ganti proxy lain."));
      }
      const sendHttp = (transportSocket) => {
        const headers = { ...(options.headers || {}), Host: url.host, "Accept-Encoding": "identity", Connection: "close" };
        const body = options.body == null ? null : Buffer.isBuffer(options.body) ? options.body : Buffer.from(String(options.body));
        if (body && !headers["Content-Length"] && !headers["content-length"]) headers["Content-Length"] = String(body.length);
        const mod = isHttps ? https : http;
        const req = mod.request({ hostname: url.hostname, port: targetPort, path: url.pathname + url.search, method: options.method || "GET", headers, createConnection: () => transportSocket }, (resp) => {
          const chunks = [];
          resp.on("data", (chunk) => chunks.push(chunk));
          resp.on("end", () => {
            const raw = Buffer.concat(chunks);
            finish(resolve, {
              ok: resp.statusCode >= 200 && resp.statusCode < 300,
              status: resp.statusCode,
              text: async () => raw.toString("utf8"),
              json: async () => JSON.parse(raw.toString("utf8")),
              arrayBuffer: async () => raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.byteLength)
            });
          });
        });
        req.on("error", () => finish(reject, httpError(502, "Proxy putus, lagi ganti proxy lain.")));
        if (body) req.write(body);
        req.end();
      };
      if (isHttps) {
        const tlsSocket = tls.connect({ socket, servername: url.hostname }, () => sendHttp(tlsSocket));
        tlsSocket.on("error", () => finish(reject, httpError(502, "Proxy gagal TLS, lagi ganti proxy lain.")));
      } else {
        sendHttp(socket);
      }
    });
    connReq.on("error", () => finish(reject, httpError(502, "Proxy gagal tersambung, lagi ganti proxy lain.")));
    connReq.end();
  });
}


module.exports = {
  fetchProxyList,
  orderedProxies,
  probeProxies,
  proxiedRequest,
  fetchWithTimeout,
  markProxyBad,
  clearProxyBad,
  isProxyBad,
  proxyHostKey,
  proxyStats: () => lastProxyStats,
  MAX_PROXY_TRIES,
  PROXY_TOTAL_BUDGET_MS
};
