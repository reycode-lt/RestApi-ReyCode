const fs = require("fs");
const path = require("path");
const crypto = require("crypto");
const http = require("http");
const https = require("https");
const tls = require("tls");
const config = require("../config");
const hd = require("./hd");

const BASE_API = "https://api.easemate.ai";
const SITE_URL = "https://www.easemate.ai";
const PRODUCT_CODE = "888";
const PROXY_API_URL = process.env.NANOBANANA_PROXY_API_URL || "https://api.ikyyxd.my.id/v2l/proxy-free/ikyy-xsample";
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
const RESULT_DIR = path.join(__dirname, "..", "results", "nanobanana");
const KEEP_MS = 24 * 60 * 60 * 1000;
const MAX_BYTES = 10 * 1024 * 1024;
const MODELS = {
  "nano-banana": 10041,
  "nano-banana-pro": 10093,
  "nano-banana-2": 10171,
  "nano-banana-2-lite": 10500,
  "nano-banana-2.1": 10520,
  "nano-banana-3": 10894
};
const ASPECT_RATIOS = ["1:1", "16:9", "9:16", "4:3", "3:4", "3:2", "2:3"];
const QUALITIES = ["1K", "2K", "4K"];

let wasmCtx = null;

function httpError(statusCode, message) {
  const err = new Error(message);
  err.statusCode = statusCode;
  return err;
}

let proxyCache = { at: 0, list: [] };
const badProxyHosts = new Map();

function proxyHostKey(proxy) {
  return proxy.host + ":" + proxy.port;
}

function markProxyBad(proxy) {
  badProxyHosts.set(proxyHostKey(proxy), Date.now() + BAD_PROXY_COOLDOWN_MS);
}

function isProxyBad(proxy) {
  const until = badProxyHosts.get(proxyHostKey(proxy)) || 0;
  if (until && until <= Date.now()) badProxyHosts.delete(proxyHostKey(proxy));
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

function orderedProxies(list) {
  const fresh = list.filter((proxy) => !isProxyBad(proxy));
  const bad = list.filter((proxy) => isProxyBad(proxy));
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
      console.error("[NANOBANANA PROXY SOURCE] " + name + " gagal: " + String((result.reason && result.reason.message) || result.reason).slice(0, 140));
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
    throw httpError(502, "Daftar proxy NanoBanana lagi kosong, coba lagi sebentar lagi.");
  }
  proxyCache = { at: Date.now(), list: merged };
  console.error("[NANOBANANA PROXY SOURCES] " + JSON.stringify(stats) + " total unik " + merged.length);
  return merged;
}


function probeProxy(proxy) {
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
    const headers = { Host: "api.easemate.ai:443" };
    if (proxy.user) headers["Proxy-Authorization"] = "Basic " + Buffer.from(proxy.user + ":" + proxy.pass).toString("base64");
    const connReq = http.request({ host: proxy.host, port: proxy.port, method: "CONNECT", path: "api.easemate.ai:443", headers });
    connReq.on("connect", (res, socket) => {
      socket.destroy();
      finish(res.statusCode === 200);
    });
    connReq.on("error", () => finish(false));
    connReq.end();
  });
}

async function probeProxies(list) {
  const candidates = list.slice(0, PROXY_PROBE_COUNT);
  const alive = [];
  let index = 0;
  async function worker() {
    while (index < candidates.length) {
      const proxy = candidates[index++];
      if (await probeProxy(proxy)) alive.push(proxy);
    }
  }
  await Promise.all(Array.from({ length: Math.min(PROXY_PROBE_CONCURRENCY, candidates.length) }, worker));
  const order = new Map(candidates.map((proxy, i) => [proxyHostKey(proxy), i]));
  alive.sort((a, b) => order.get(proxyHostKey(a)) - order.get(proxyHostKey(b)));
  console.error("[NANOBANANA PROXY PROBE] hidup " + alive.length + "/" + candidates.length);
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
    let timer = setTimeout(() => finish(reject, httpError(504, "Proxy NanoBanana timeout, lagi ganti proxy lain.")), Math.min(timeoutMs, PROXY_CONNECT_TIMEOUT_MS));
    const connectHeaders = { Host: url.hostname + ":" + targetPort };
    if (proxy.user) connectHeaders["Proxy-Authorization"] = "Basic " + Buffer.from(proxy.user + ":" + proxy.pass).toString("base64");
    const connReq = http.request({ host: proxy.host, port: proxy.port, method: "CONNECT", path: url.hostname + ":" + targetPort, headers: connectHeaders });
    connReq.on("connect", (res, socket) => {
      clearTimeout(timer);
      timer = setTimeout(() => finish(reject, httpError(504, "Proxy NanoBanana timeout, lagi ganti proxy lain.")), timeoutMs);
      if (res.statusCode !== 200) {
        socket.destroy();
        return finish(reject, httpError(502, "Proxy NanoBanana gagal tersambung, lagi ganti proxy lain."));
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
        req.on("error", () => finish(reject, httpError(502, "Proxy NanoBanana putus, lagi ganti proxy lain.")));
        if (body) req.write(body);
        req.end();
      };
      if (isHttps) {
        const tlsSocket = tls.connect({ socket, servername: url.hostname }, () => sendHttp(tlsSocket));
        tlsSocket.on("error", () => finish(reject, httpError(502, "Proxy NanoBanana gagal TLS, lagi ganti proxy lain.")));
      } else {
        sendHttp(socket);
      }
    });
    connReq.on("error", () => finish(reject, httpError(502, "Proxy NanoBanana gagal tersambung, lagi ganti proxy lain.")));
    connReq.end();
  });
}

function isRetryableProxyError(err) {
  const message = String((err && err.message) || err || "");
  return Boolean(err && (err.code === 6101 || err.statusCode === 502 || err.statusCode === 504)) || /free tokens|used all your|token.*habis|proxy|timeout|ECONNRESET|ETIMEDOUT|socket/i.test(message);
}

async function fetchWithTimeout(url, options, timeoutMs) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs || 30000);
  try {
    return await fetch(url, { ...options, signal: controller.signal });
  } catch (err) {
    if (err && err.name === "AbortError") throw httpError(504, "Proses NanoBanana timeout, coba lagi sebentar lagi.");
    throw httpError(502, "Gagal menghubungi layanan NanoBanana, coba lagi sebentar lagi.");
  } finally {
    clearTimeout(timer);
  }
}

async function initWasm(visitorId) {
  if (wasmCtx && wasmCtx.visitorId === visitorId) return wasmCtx;
  const htmlRes = await fetchWithTimeout(SITE_URL + "/nano-banana-ai", {}, 30000);
  const html = await htmlRes.text();
  const wasmVer = (html.match(/wasmVersion:"([^"]+)"/) || [])[1] || String(Date.now());
  const wasmRes = await fetchWithTimeout(SITE_URL + "/_wasm/chat_generator.wasm?v=" + encodeURIComponent(wasmVer), {}, 30000);
  if (!wasmRes.ok) throw httpError(502, "Layanan NanoBanana lagi tidak tersedia, coba lagi sebentar lagi.");
  const wasmBuf = await wasmRes.arrayBuffer();
  const fakeWindow = {
    location: { origin: SITE_URL },
    localStorage: {
      getItem: (k) => (k === "app-main" ? JSON.stringify({ visitorId }) : null)
    }
  };
  let rt = null;
  let ha = null;
  let ho = null;
  let sa = 0;
  const dec = new TextDecoder("utf-8", { ignoreBOM: true, fatal: true });
  const enc = new TextEncoder();
  const memU8 = () => (!ha || ha.byteLength === 0 ? (ha = new Uint8Array(rt.memory.buffer)) : ha);
  const memDV = () => (!ho || ho.buffer.detached || ho.buffer !== rt.memory.buffer ? (ho = new DataView(rt.memory.buffer)) : ho);
  const readStr = (ptr, len) => dec.decode(memU8().subarray(ptr >>> 0, (ptr >>> 0) + len));
  const isNil = (v) => v == null;
  const addRef = (v) => {
    const idx = rt.__externref_table_alloc();
    rt.__wbindgen_export_2.set(idx, v);
    return idx;
  };
  const tryWrap = (fn, args) => {
    try {
      return fn.apply(null, args);
    } catch (err) {
      rt.__wbindgen_exn_store(addRef(err));
    }
  };
  const writeStr = (str, malloc, realloc) => {
    if (realloc === undefined) {
      const bytes = enc.encode(str);
      const ptr = malloc(bytes.length, 1) >>> 0;
      memU8().subarray(ptr, ptr + bytes.length).set(bytes);
      sa = bytes.length;
      return ptr;
    }
    let len = str.length;
    let ptr = malloc(len, 1) >>> 0;
    const u8 = memU8();
    let i = 0;
    for (; i < len; i++) {
      const c = str.charCodeAt(i);
      if (c > 127) break;
      u8[ptr + i] = c;
    }
    if (i !== len) {
      if (i !== 0) str = str.slice(i);
      ptr = realloc(ptr, len, (len = i + str.length * 3), 1) >>> 0;
      const slice = memU8().subarray(ptr + i, ptr + len);
      const res = enc.encodeInto(str, slice);
      i += res.written || 0;
      ptr = realloc(ptr, len, i, 1) >>> 0;
    }
    sa = i;
    return ptr;
  };
  const wbg = {
    __wbg_call_13410aac570ffff7: (...a) => tryWrap((fn, ctx) => fn.call(ctx), a),
    __wbg_getItem_9fc74b31b896f95a: (...a) => tryWrap((outPtr, storage, kPtr, kLen) => {
      const val = storage.getItem(readStr(kPtr, kLen));
      const ptr = isNil(val) ? 0 : writeStr(val, rt.__wbindgen_malloc, rt.__wbindgen_realloc);
      const len = sa;
      memDV().setInt32(outPtr + 4, len, true);
      memDV().setInt32(outPtr + 0, ptr, true);
    }, a),
    __wbg_instanceof_Window_12d20d558ef92592: () => true,
    __wbg_localStorage_9330af8bf39365ba: (...a) => tryWrap((w) => (isNil(w.localStorage) ? 0 : addRef(w.localStorage)), a),
    __wbg_location_92d89c32ae076cab: (w) => w.location,
    __wbg_log_6c7b5f4f00b8ce3f: () => {},
    __wbg_newnoargs_254190557c45b4ec: (ptr, len) => new Function(readStr(ptr, len)),
    __wbg_origin_00892013881c6e2b: (...a) => tryWrap((outPtr, loc) => {
      const ptr = writeStr(loc.origin, rt.__wbindgen_malloc, rt.__wbindgen_realloc);
      memDV().setInt32(outPtr + 4, sa, true);
      memDV().setInt32(outPtr + 0, ptr, true);
    }, a),
    __wbg_static_accessor_GLOBAL_8921f820c2ce3f12: () => addRef(fakeWindow),
    __wbg_static_accessor_GLOBAL_THIS_f0a4409105898184: () => addRef(fakeWindow),
    __wbg_static_accessor_SELF_995b214ae681ff99: () => addRef(fakeWindow),
    __wbg_static_accessor_WINDOW_cde3890479c675ea: () => addRef(fakeWindow),
    __wbg_stringify_b98c93d0a190446a: (...a) => tryWrap((v) => JSON.stringify(v), a),
    __wbg_wbindgenisnull_f3037694abe4d97a: (v) => v === null,
    __wbg_wbindgenisobject_307a53c6bd97fbf8: (v) => typeof v === "object" && v !== null,
    __wbg_wbindgenisstring_d4fa939789f003b0: (v) => typeof v === "string",
    __wbg_wbindgenisundefined_c4b71d073b92f3c5: (v) => v === undefined,
    __wbg_wbindgenstringget_0f16a6ddddef376f: (outPtr, val) => {
      const s = typeof val === "string" ? val : undefined;
      let ptr = 0;
      let len = 0;
      if (!isNil(s)) {
        ptr = writeStr(s, rt.__wbindgen_malloc, rt.__wbindgen_realloc);
        len = sa;
      }
      memDV().setInt32(outPtr + 4, len, true);
      memDV().setInt32(outPtr + 0, ptr, true);
    },
    __wbg_wbindgenthrow_451ec1a8469d7eb6: (ptr, len) => {
      throw new Error(readStr(ptr, len));
    },
    __wbindgen_cast_2241b6af4c4b2941: (ptr, len) => readStr(ptr, len),
    __wbindgen_init_externref_table: () => {
      const tbl = rt.__wbindgen_export_2;
      const base = tbl.grow(4);
      tbl.set(0, undefined);
      tbl.set(base + 0, undefined);
      tbl.set(base + 1, null);
      tbl.set(base + 2, true);
      tbl.set(base + 3, false);
    }
  };
  const { instance } = await WebAssembly.instantiate(wasmBuf, { wbg });
  rt = instance.exports;
  if (rt.__wbindgen_start) rt.__wbindgen_start();
  function sign(body) {
    const ts = String(BigInt(Date.now()) * 1000000n);
    const ptr = writeStr(ts, rt.__wbindgen_malloc, rt.__wbindgen_realloc);
    const res = rt.get_signs(body, ptr, sa);
    try {
      return JSON.parse(readStr(res[0], res[1]));
    } finally {
      rt.__wbindgen_free(res[0], res[1], 1);
    }
  }
  wasmCtx = { visitorId, sign };
  return wasmCtx;
}

class NanoBananaClient {
  constructor(proxy) {
    this.visitorId = crypto.randomUUID().replace(/-/g, "");
    this.identityId = "";
    this.proxy = proxy || null;
  }
  async _post(endpoint, body) {
    const ctx = await initWasm(this.visitorId);
    const signed = ctx.sign(body || {});
    const headers = {
      "Content-Type": "application/json",
      Site: "www.easemate.ai",
      Lang: "en",
      Language: "en",
      "client-type": "web",
      "client-name": "chatpdf",
      "product-code": PRODUCT_CODE,
      "device-identifier": this.visitorId,
      "device-uuid": this.visitorId,
      "device-type": "web",
      "device-platform": "Linux",
      sign: String(signed.sign),
      timestamp: String(signed.timestamp),
      Origin: SITE_URL,
      Referer: SITE_URL + "/"
    };
    if (this.identityId) headers["identity-id"] = this.identityId;
    const res = await proxiedRequest(BASE_API + endpoint, {
      method: "POST",
      headers,
      body: JSON.stringify(body || {}),
      proxy: this.proxy,
      timeoutMs: 45000
    });
    const json = await res.json().catch(() => null);
    if (!json || json.code !== 200) {
      const message = json && json.message ? String(json.message) : "HTTP " + res.status;
      const err = httpError(502, "NanoBanana gagal: " + message.slice(0, 180));
      err.code = json && json.code;
      err.upstreamMessage = message;
      throw err;
    }
    return json.data;
  }
  async ensureIdentity() {
    if (this.identityId) return this.identityId;
    const data = await this._post("/api2/task/identity_id", {});
    this.identityId = (data && data.identity_id) || data || "";
    return this.identityId;
  }
  async uploadImage(file) {
    await this.ensureIdentity();
    const buf = file.data;
    const detected = hd.detectImage(buf);
    const sha256 = crypto.createHash("sha256").update(buf).digest("hex");
    const key = "upload/" + this.visitorId + "/" + sha256 + "_" + Date.now() + "." + detected.ext;
    const up = await this._post("/api2/task/query_upload_url", { key, value: sha256 });
    if (up && up.upload_url && up.action === 0) {
      const putRes = await fetchWithTimeout(up.upload_url, {
        method: "PUT",
        headers: { "Content-Type": detected.mime },
        body: buf
      }, 60000);
      if (!putRes.ok) throw httpError(502, "Upload gambar ke NanoBanana gagal, coba lagi sebentar lagi.");
    }
    return {
      img_info: {
        s3_name: key,
        s3_url: up && up.download_url,
        size: buf.length,
        origin_name: String(file.filename || "gambar." + detected.ext).replace(/[^\w.\- ]+/g, "_").slice(0, 80)
      }
    };
  }
  async pollResult(taskId, taskType) {
    await this.ensureIdentity();
    const start = Date.now();
    while (Date.now() - start < 180000) {
      let res;
      try {
        res = await this._post("/api2/async/query_generate_image", { taskId, task_type: taskType });
      } catch (err) {
        if (err && (err.statusCode === 504 || err.statusCode === 502)) {
          await new Promise((resolve) => setTimeout(resolve, 2500));
          continue;
        }
        throw err;
      }
      if (res && res.status === "SUCCESS") {
        let finalUrl = res.url;
        try {
          const signed = await this._post("/api2/task/url_sign", { key: res.url });
          if (signed && signed.url) finalUrl = signed.url;
        } catch {}
        if (!finalUrl) throw httpError(502, "Hasil NanoBanana tidak terbaca, coba lagi sebentar lagi.");
        return finalUrl;
      }
      if (res && res.status === "FAILED") {
        throw httpError(502, "NanoBanana gagal membuat gambar: " + String(res.msg || "coba prompt lain yaa.").slice(0, 180));
      }
      await new Promise((resolve) => setTimeout(resolve, 2500));
    }
    throw httpError(504, "NanoBanana masih proses terlalu lama, coba lagi sebentar lagi.");
  }
  async startGenerate(prompt, file, options) {
    await this.ensureIdentity();
    const objectInfo = file ? [await this.uploadImage(file)] : [];
    const task = await this._post("/api2/async/create_generate_image", {
      model_id: MODELS[options.model],
      operation_info: { id: 419, operation: "IMAGE_GENERATION" },
      object_info: objectInfo,
      parameters: JSON.stringify({ prompt, aspectRatio: options.aspectRatio, quality: options.quality })
    });
    if (!task || !task.taskId) throw httpError(502, "NanoBanana gagal memulai proses, coba lagi sebentar lagi.");
    return task;
  }
  async generate(prompt, file, options) {
    const task = await this.startGenerate(prompt, file, options);
    return this.pollResult(task.taskId, task.task_type);
  }
}

function cleanupOld() {
  try {
    fs.mkdirSync(RESULT_DIR, { recursive: true });
    const now = Date.now();
    for (const name of fs.readdirSync(RESULT_DIR)) {
      const file = path.join(RESULT_DIR, name);
      try {
        if (now - fs.statSync(file).mtimeMs > KEEP_MS) fs.unlinkSync(file);
      } catch {}
    }
  } catch {}
}

function outputFile(id, ext) {
  const file = path.join(RESULT_DIR, id + "." + ext);
  try {
    const stat = fs.statSync(file);
    if (Date.now() - stat.mtimeMs > KEEP_MS) {
      fs.unlinkSync(file);
      return null;
    }
    return file;
  } catch {
    return null;
  }
}

async function create(fields, file) {
  const prompt = String((fields && (fields.prompt || fields.text)) || "").trim();
  if (!prompt) throw httpError(400, "Parameter prompt wajib diisi.");
  if (prompt.length > 2000) throw httpError(400, "Prompt maksimal 2000 karakter.");
  let mode = String((fields && fields.mode) || "").trim().toLowerCase();
  if (!mode) mode = file ? "editimg" : "text2img";
  if (!["text2img", "editimg"].includes(mode)) throw httpError(400, "Parameter mode cuma boleh text2img atau editimg.");
  if (mode === "editimg") {
    if (!file || !Buffer.isBuffer(file.data) || !file.data.length) throw httpError(400, "Mode editimg wajib upload gambar. Pakai form-data field file.");
    if (file.data.length > MAX_BYTES) throw httpError(413, "Gambar maksimal 10 MB.");
    if (!hd.detectImage(file.data)) throw httpError(400, "Format gambar harus JPG, PNG, atau WebP.");
  }
  const model = String((fields && fields.model) || "nano-banana").trim().toLowerCase();
  if (!MODELS[model]) throw httpError(400, "Model tidak dikenal. Pilihan: " + Object.keys(MODELS).join(", ") + ".");
  const aspectRatio = String((fields && (fields.aspectRatio || fields.aspect_ratio || fields.ratio)) || "1:1").trim();
  if (!ASPECT_RATIOS.includes(aspectRatio)) throw httpError(400, "Parameter aspectRatio cuma boleh " + ASPECT_RATIOS.join(", ") + ".");
  const quality = String((fields && fields.quality) || "1K").trim().toUpperCase();
  if (!QUALITIES.includes(quality)) throw httpError(400, "Parameter quality cuma boleh 1K, 2K, atau 4K.");
  let resultUrl = null;
  let lastError = null;
  const triedHosts = new Set();
  const proxyDeadline = Date.now() + PROXY_TOTAL_BUDGET_MS;
  for (let round = 0; round < 2 && !resultUrl && triedHosts.size < MAX_PROXY_TRIES && Date.now() < proxyDeadline; round++) {
    const fetched = orderedProxies(await fetchProxyList(round > 0)).filter((proxy) => round === 0 || !triedHosts.has(proxyHostKey(proxy)));
    const probed = await probeProxies(fetched);
    const proxies = probed.length ? probed.concat(fetched.filter((proxy) => !probed.some((alive) => proxyHostKey(alive) === proxyHostKey(proxy)))) : fetched;
    const tries = Math.min(MAX_PROXY_TRIES - triedHosts.size, proxies.length);
    for (let attempt = 0; attempt < tries && Date.now() < proxyDeadline; attempt++) {
      const proxy = proxies[attempt];
      triedHosts.add(proxyHostKey(proxy));
      const client = new NanoBananaClient(proxy);
      try {
        const task = await client.startGenerate(prompt, mode === "editimg" ? file : null, { model, aspectRatio, quality });
        resultUrl = await client.pollResult(task.taskId, task.task_type);
        badProxyHosts.delete(proxyHostKey(proxy));
        console.error("[NANOBANANA PROXY OK] sumber " + (proxy.source || "tidak diketahui"));
        break;
      } catch (err) {
        lastError = err;
        const started = /membuat gambar|masih proses|tidak terbaca/i.test(String((err && err.message) || ""));
        if (started || !isRetryableProxyError(err)) throw err;
        markProxyBad(proxy);
        console.error("[NANOBANANA PROXY ROTATE] round " + (round + 1) + " attempt " + (attempt + 1) + "/" + tries + " gagal: " + String((err && err.message) || err).slice(0, 160));
      }
    }
  }
  if (!resultUrl) {
    if (lastError && /free tokens|used all your/i.test(String(lastError.message || ""))) {
      throw httpError(502, "Token gratis NanoBanana habis di semua proxy yang dicoba (" + triedHosts.size + " proxy), coba lagi nanti ya.");
    }
    throw lastError || httpError(502, "NanoBanana gagal, coba lagi sebentar lagi.");
  }
  let downloadRes = null;
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      downloadRes = await fetchWithTimeout(resultUrl, {}, 60000);
      if (downloadRes.ok) break;
    } catch {
      downloadRes = null;
    }
    if (attempt < 2) await new Promise((resolve) => setTimeout(resolve, 2000));
  }
  if (!downloadRes || !downloadRes.ok) throw httpError(502, "Unduh hasil NanoBanana gagal, coba lagi sebentar lagi.");
  const out = Buffer.from(await downloadRes.arrayBuffer());
  if (out.length > 25 * 1024 * 1024) throw httpError(502, "Hasil NanoBanana terlalu besar, coba quality lebih kecil yaa.");
  const detected = hd.detectImage(out);
  if (!out.length || !detected) throw httpError(502, "Hasil NanoBanana tidak terbaca, coba lagi sebentar lagi.");
  cleanupOld();
  const id = crypto.randomBytes(12).toString("hex");
  const outName = id + "." + detected.ext;
  fs.mkdirSync(RESULT_DIR, { recursive: true });
  fs.writeFileSync(path.join(RESULT_DIR, outName), out);
  const image = config.baseUrl + "/canvas/nanobanana/image/" + outName;
  return {
    image,
    downloadUrl: image,
    mode,
    prompt,
    model,
    aspectRatio,
    quality,
    mime: detected.mime,
    size: out.length,
    filename: "reycode-nanobanana." + detected.ext,
    expiresIn: "24 jam"
  };
}

module.exports = { create, outputFile, MODELS, ASPECT_RATIOS, QUALITIES, MAX_BYTES, fetchProxyList, proxyStats: () => lastProxyStats };
