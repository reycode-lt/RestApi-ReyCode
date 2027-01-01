const http = require("http");
const fs = require("fs");
const path = require("path");
const os = require("os");
const config = require("./config");
const tiktok = require("./scrape/tiktok");
const instagram = require("./scrape/instagram");
const lyricdev = require("./scrape/lyricdev");
const amfinder = require("./scrape/amfinder");
const tempmail = require("./scrape/tempmail");
const cardisplay = require("./scrape/cardisplay");
const camqc = require("./scrape/camqc");
const tvqc = require("./scrape/tvqc");
const pixeltext = require("./scrape/pixeltext");
const fakeff = require("./scrape/fakeff");
const tiktokstalker = require("./scrape/tiktokstalker");
const stalkx = require("./scrape/stalkx");
const stalkthreads = require("./scrape/stalkthreads");
const stalkig = require("./scrape/stalkig");
const stalkgame = require("./scrape/stalkgame");
const stalkroblox = require("./scrape/stalkroblox");
const stalkml = require("./scrape/stalkml");
const hd = require("./scrape/hd");
const removebg = require("./scrape/removebg");
const shortlink = require("./scrape/shortlink");
const nanobanana = require("./scrape/nanobanana");
const imgtoimg = require("./scrape/imgtoimg");
const ktj = require("./scrape/ktj");
const fakecall = require("./scrape/fakecall");
const igqc = require("./scrape/igqc");
const postig = require("./scrape/postig");
const ttqc = require("./scrape/ttqc");
const igstory = require("./scrape/igstory");
const spotifycover = require("./scrape/spotifycover");
const profileyt = require("./scrape/profileyt");
const posterlagu = require("./scrape/posterlagu");
const memehamburger = require("./scrape/memehamburger");
const lirikvid = require("./scrape/lirikvid");
const youtube = require("./scrape/youtube");
const spotify = require("./scrape/spotify");
const templateviral = require("./scrape/templateviral");
const auralys = require("./scrape/auralys");
const pinterest = require("./scrape/pinterest");
const auth = require("./auth");
const installpaneljob = require("./scrape/installpaneljob");
const subdomain = require("./scrape/subdomain");
const panelfree = require("./scrape/panelfree");
const snippets = require("./scrape/snippets");

const startTime = Date.now();
const hits = new Map();
const faviconSVG = "<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 64 64'><rect x='4' y='4' width='56' height='56' rx='14' fill='#ffd21f' stroke='#141414' stroke-width='5'/><text x='32' y='45' font-family='Arial Black,Arial' font-size='36' font-weight='900' text-anchor='middle' fill='#141414'>R</text></svg>";
const dokumenHTML = fs.readFileSync(path.join(__dirname, "public", "dokumen.html"), "utf8");
const loadingHTML = fs.readFileSync(path.join(__dirname, "public", "index.html"), "utf8");
const systemHTML = fs.readFileSync(path.join(__dirname, "public", "system.html"), "utf8");
const profileHTML = fs.readFileSync(path.join(__dirname, "public", "profile.html"), "utf8");
const ownerHTML = fs.readFileSync(path.join(__dirname, "public", "owner.html"), "utf8");
const riwayatHTML = fs.readFileSync(path.join(__dirname, "public", "riwayat.html"), "utf8");
const installpanelHTML = fs.readFileSync(path.join(__dirname, "public", "installpanel.html"), "utf8");
const subdomainHTML = fs.readFileSync(path.join(__dirname, "public", "subdomain.html"), "utf8");
const panelfreeHTML = fs.readFileSync(path.join(__dirname, "public", "panelfree.html"), "utf8");
const snippetsHTML = fs.readFileSync(path.join(__dirname, "public", "snippets.html"), "utf8");
const eggDownloads = {
  "/eggs/egg-golang.json": ["public/eggs/egg-golang.json", "application/json"],
  "/eggs/egg-node.js.json": ["public/eggs/egg-node.js.json", "application/json"],
  "/eggs/egg-python.json": ["public/eggs/egg-python.json", "application/json"],
  "/eggs/egg-bun.json": ["public/eggs/egg-bun.json", "application/json"],
  "/eggs/egg-deno.json": ["public/eggs/egg-deno.json", "application/json"],
  "/eggs/egg-java.json": ["public/eggs/egg-java.json", "application/json"],
  "/eggs/egg-php.json": ["public/eggs/egg-php.json", "application/json"],
  "/eggs/egg-rust.json": ["public/eggs/egg-rust.json", "application/json"],
  "/eggs/egg-discord.json": ["public/eggs/egg-discord.json", "application/json"],
  "/eggs/egg-minecraft-java.json": ["public/eggs/egg-minecraft-java.json", "application/json"],
  "/eggs/egg-minecraft-bedrock.json": ["public/eggs/egg-minecraft-bedrock.json", "application/json"],
  "/eggs/installpanel.js": ["scrape/installpanel.js", "text/javascript"]
};
const trackedEndpoints = [
  { method: "GET", path: "/download/tiktok", category: "Download", name: "TikTok Download" },
  { method: "GET", path: "/download/instagram", category: "Download", name: "Instagram Download" },
  { method: "GET", path: "/download/ytdownload", category: "Download", name: "YouTube Download" },
  { method: "GET", path: "/download/ytmusik", category: "Download", name: "YouTube Musik" },
  { method: "GET", path: "/downloader/lirikvid", category: "Download", name: "Lirikvid" },
  { method: "GET", path: "/search/ytsearch", category: "Search", name: "YouTube Search" },
  { method: "GET", path: "/search/spotify", category: "Search", name: "Spotify Search" },
  { method: "GET", path: "/search/auralys", category: "Search", name: "Auralys" },
  { method: "GET", path: "/search/pinterest", category: "Search", name: "Pinterest" },
  { method: "GET", path: "/search/templateviral", category: "Search", name: "Template Viral" },
  { method: "GET", path: "/tools/amfinder", category: "Tools", name: "AM Finder" },
  { method: "GET", path: "/tools/tempmail", category: "Tools", name: "TempMail" },
  { method: "POST", path: "/tools/hd", category: "Tools", name: "HD Gambar" },
  { method: "POST", path: "/tools/removebg", category: "Tools", name: "Remove BG" },
  { method: "POST", path: "/tools/shortlink", category: "Tools", name: "Shortlink" },
  { method: "GET", path: "/canvas/lyricdev", category: "Canvas", name: "Lyricdev" },
  { method: "GET", path: "/canvas/cardisplay", category: "Canvas", name: "Car Display" },
  { method: "GET", path: "/canvas/camqc", category: "Canvas", name: "Cam QC" },
  { method: "GET", path: "/canvas/tvqc", category: "Canvas", name: "TV QC" },
  { method: "GET", path: "/canvas/pixeltext", category: "Canvas", name: "Pixel Text" },
  { method: "GET", path: "/canvas/fakeff", category: "Canvas", name: "Fake FF Lobby" },
  { method: "POST", path: "/canvas/nanobanana", category: "AI Image", name: "NanoBanana" },
  { method: "POST", path: "/ai/imgtoimg", category: "AI Image", name: "Img to Img" },
  { method: "POST", path: "/canvas/ktj", category: "Canvas", name: "KTJ Kartu Jomok" },
  { method: "POST", path: "/canvas/fakecallandro", category: "Canvas", name: "Fake Call Android" },
  { method: "POST", path: "/canvas/fakecallios", category: "Canvas", name: "Fake Call iOS" },
  { method: "POST", path: "/canvas/igqc", category: "Canvas", name: "IG Quote Chat" },
  { method: "POST", path: "/canvas/postig", category: "Canvas", name: "Post IG" },
  { method: "POST", path: "/canvas/ttqc", category: "Canvas", name: "TT Quote Chat" },
  { method: "POST", path: "/canvas/igstory", category: "Canvas", name: "IG Story" },
  { method: "GET", path: "/canvas/spotifycover", category: "Canvas", name: "Spotify Cover" },
  { method: "GET", path: "/canvas/profile-yt", category: "Canvas", name: "Profile YT" },
  { method: "POST", path: "/canvas/posterlagu", category: "Canvas", name: "Poster Lagu" },
  { method: "POST", path: "/canvas/meme-hamburger", category: "Canvas", name: "Meme Hamburger" },
  { method: "GET", path: "/stalker/tiktok", category: "Stalker", name: "TikTok Stalker" },
  { method: "GET", path: "/stalker/x", category: "Stalker", name: "X Stalker" },
  { method: "GET", path: "/stalker/threads", category: "Stalker", name: "Threads Stalker" },
  { method: "GET", path: "/stalker/instagram", category: "Stalker", name: "Instagram Stalker" },
  { method: "GET", path: "/stalker/ff", category: "Stalker", name: "Free Fire Stalker" },
  { method: "GET", path: "/stalker/roblox", category: "Stalker", name: "Roblox Stalker" },
  { method: "GET", path: "/stalker/ml", category: "Stalker", name: "Mobile Legends Stalker" },
  { method: "GET", path: "/status", category: "System", name: "Status" }
];
const hitsFile = path.join(__dirname, "database", "hits.json");
let hitStats = {};
try {
  hitStats = JSON.parse(fs.readFileSync(hitsFile, "utf8")) || {};
} catch {
  hitStats = {};
}
function saveHits() {
  try {
    fs.mkdirSync(path.dirname(hitsFile), { recursive: true });
    const tmp = hitsFile + ".tmp";
    fs.writeFileSync(tmp, JSON.stringify(hitStats, null, 2));
    fs.renameSync(tmp, hitsFile);
  } catch {}
}
function recordHit(pathname) {
  const key = pathname === "/tools/lyricdev" ? "/canvas/lyricdev" : pathname;
  if (!trackedEndpoints.some((item) => item.path === key)) return;
  const current = hitStats[key] || { total: 0, lastHit: null };
  current.total = Number(current.total || 0) + 1;
  current.lastHit = new Date().toISOString();
  hitStats[key] = current;
  saveHits();
}
const detailEndpoints = [
  { method: "GET", path: "/download/tiktok", category: "Download", name: "TikTok Download" },
  { method: "GET", path: "/download/instagram", category: "Download", name: "Instagram Download" },
  { method: "GET", path: "/download/ytdownload", category: "Download", name: "YouTube Download" },
  { method: "GET", path: "/download/ytmusik", category: "Download", name: "YouTube Musik" },
  { method: "GET", path: "/downloader/lirikvid", category: "Download", name: "Lirikvid" },
  { method: "GET", path: "/search/ytsearch", category: "Search", name: "YouTube Search" },
  { method: "GET", path: "/search/spotify", category: "Search", name: "Spotify Search" },
  { method: "GET", path: "/search/auralys", category: "Search", name: "Auralys" },
  { method: "GET", path: "/search/pinterest", category: "Search", name: "Pinterest" },
  { method: "GET", path: "/search/templateviral", category: "Search", name: "Template Viral" },
  { method: "GET", path: "/tools/amfinder", category: "Tools", name: "AM Finder" },
  { method: "GET", path: "/tools/tempmail", category: "Tools", name: "TempMail" },
  { method: "POST", path: "/tools/hd", category: "Tools", name: "HD Gambar" },
  { method: "POST", path: "/tools/removebg", category: "Tools", name: "Remove BG" },
  { method: "POST", path: "/tools/shortlink", category: "Tools", name: "Shortlink" },
  { method: "GET", path: "/canvas/lyricdev", category: "Canvas", name: "Lyricdev" },
  { method: "GET", path: "/canvas/cardisplay", category: "Canvas", name: "Car Display" },
  { method: "GET", path: "/canvas/camqc", category: "Canvas", name: "Cam QC" },
  { method: "GET", path: "/canvas/tvqc", category: "Canvas", name: "TV QC" },
  { method: "GET", path: "/canvas/pixeltext", category: "Canvas", name: "Pixel Text" },
  { method: "GET", path: "/canvas/fakeff", category: "Canvas", name: "Fake FF Lobby" },
  { method: "POST", path: "/canvas/nanobanana", category: "AI Image", name: "NanoBanana" },
  { method: "POST", path: "/ai/imgtoimg", category: "AI Image", name: "Img to Img" },
  { method: "POST", path: "/canvas/ktj", category: "Canvas", name: "KTJ Kartu Jomok" },
  { method: "POST", path: "/canvas/fakecallandro", category: "Canvas", name: "Fake Call Android" },
  { method: "POST", path: "/canvas/fakecallios", category: "Canvas", name: "Fake Call iOS" },
  { method: "POST", path: "/canvas/igqc", category: "Canvas", name: "IG Quote Chat" },
  { method: "POST", path: "/canvas/postig", category: "Canvas", name: "Post IG" },
  { method: "POST", path: "/canvas/ttqc", category: "Canvas", name: "TT Quote Chat" },
  { method: "POST", path: "/canvas/igstory", category: "Canvas", name: "IG Story" },
  { method: "GET", path: "/canvas/spotifycover", category: "Canvas", name: "Spotify Cover" },
  { method: "GET", path: "/canvas/profile-yt", category: "Canvas", name: "Profile YT" },
  { method: "POST", path: "/canvas/posterlagu", category: "Canvas", name: "Poster Lagu" },
  { method: "POST", path: "/canvas/meme-hamburger", category: "Canvas", name: "Meme Hamburger" },
  { method: "GET", path: "/stalker/tiktok", category: "Stalker", name: "TikTok Stalker" },
  { method: "GET", path: "/stalker/x", category: "Stalker", name: "X Stalker" },
  { method: "GET", path: "/stalker/threads", category: "Stalker", name: "Threads Stalker" },
  { method: "GET", path: "/stalker/instagram", category: "Stalker", name: "Instagram Stalker" },
  { method: "GET", path: "/stalker/ff", category: "Stalker", name: "Free Fire Stalker" },
  { method: "GET", path: "/stalker/roblox", category: "Stalker", name: "Roblox Stalker" },
  { method: "GET", path: "/stalker/ml", category: "Stalker", name: "Mobile Legends Stalker" },
  { method: "GET", path: "/status", category: "System", name: "Status Server" },
  { method: "GET", path: "/riwayat", category: "System", name: "Riwayat Hit" }
];

function cleanCpuModel(value) {
  return String(value || "CPU Server").replace(/\((?:R|TM)\)/gi, "").replace(/\s+/g, " ").trim().slice(0, 64);
}
function serverDetail() {
  const cpus = os.cpus() || [];
  const load = os.loadavg();
  const totalMemory = os.totalmem();
  let freeMemory = os.freemem();
  try {
    const available = fs.readFileSync("/proc/meminfo", "utf8").match(/^MemAvailable:\s+(\d+)\s+kB/m);
    if (available) freeMemory = Number(available[1]) * 1024;
  } catch {}
  const processMemory = process.memoryUsage();
  let disk = null;
  try {
    const stat = fs.statfsSync(__dirname);
    const total = Number(stat.blocks) * Number(stat.bsize);
    const free = Number(stat.bavail) * Number(stat.bsize);
    if (total > 0) disk = { totalGB: Math.round(total / 1073741824 * 10) / 10, freeGB: Math.round(free / 1073741824 * 10) / 10, usedPercent: Math.max(0, Math.min(100, Math.round((total - free) / total * 100))) };
  } catch {}
  return {
    label: "VPS ReyCode",
    runtime: "Node.js • Pterodactyl",
    os: (os.type() === "Linux" ? "Linux" : os.type()) + " " + os.arch(),
    cpuModel: cleanCpuModel(cpus[0] && cpus[0].model),
    cpuCores: cpus.length || 1,
    cpuSpeedMHz: cpus[0] && cpus[0].speed ? cpus[0].speed : null,
    load1: Math.round((load[0] || 0) * 100) / 100,
    load5: Math.round((load[1] || 0) * 100) / 100,
    load15: Math.round((load[2] || 0) * 100) / 100,
    loadPercent: Math.max(0, Math.min(100, Math.round((load[0] || 0) / Math.max(1, cpus.length) * 100))),
    ramTotalMB: Math.round(totalMemory / 1048576),
    ramFreeMB: Math.round(freeMemory / 1048576),
    ramUsedPercent: totalMemory ? Math.max(0, Math.min(100, Math.round((totalMemory - freeMemory) / totalMemory * 100))) : 0,
    processMemoryMB: Math.round(processMemory.rss / 1048576),
    heapUsedMB: Math.round(processMemory.heapUsed / 1048576),
    heapTotalMB: Math.round(processMemory.heapTotal / 1048576),
    disk,
    systemUptime: Math.floor(os.uptime()),
    timezone: "Asia/Jakarta (WIB)",
    protection: "Cloudflare • HTTPS"
  };
}
function riwayatData() {
  const endpoints = trackedEndpoints.map((item) => {
    const stat = hitStats[item.path] || {};
    return { method: item.method, path: item.path, category: item.category, name: item.name, total: Number(stat.total || 0), lastHit: stat.lastHit || null };
  }).sort((a, b) => b.total - a.total || a.path.localeCompare(b.path));
  return { total: endpoints.reduce((sum, item) => sum + item.total, 0), endpoints };
}

function allow(ip, max, windowMs) {
  const now = Date.now();
  const kept = (hits.get(ip) || []).filter((t) => now - t < windowMs);
  if (kept.length >= max) {
    hits.set(ip, kept);
    return false;
  }
  kept.push(now);
  hits.set(ip, kept);
  return true;
}

function clientIP(req) {
  const cf = req.headers["cf-connecting-ip"];
  if (cf) return String(cf).split(",")[0].trim();
  const xff = req.headers["x-forwarded-for"];
  if (xff) return String(xff).split(",")[0].trim();
  return req.socket.remoteAddress || "";
}

function sendJSON(res, code, payload) {
  res.writeHead(code, {
    "Content-Type": "application/json; charset=utf-8",
    "Access-Control-Allow-Origin": "*"
  });
  res.end(JSON.stringify(payload, null, 2));
}

function ok(res, result) {
  sendJSON(res, 200, { status: true, creator: "ReyCode", result });
}

function fail(res, code, message) {
  sendJSON(res, code, { status: false, creator: "ReyCode", message });
}


function parseMultipart(req, maxTotal) {
  return new Promise((resolve, reject) => {
    const type = String(req.headers["content-type"] || "");
    const match = type.match(/boundary=(?:"([^"]+)"|([^;]+))/i);
    if (!/multipart\/form-data/i.test(type) || !match) {
      const err = new Error("Upload pakai form-data yaa.");
      err.statusCode = 400;
      return reject(err);
    }
    const boundary = Buffer.from("--" + (match[1] || match[2]).trim());
    const chunks = [];
    let total = 0;
    let settled = false;
    req.on("data", (chunk) => {
      total += chunk.length;
      if (total > (maxTotal || hd.MAX_BYTES + 1024 * 1024)) {
        if (!settled) {
          settled = true;
          const err = new Error("Gambar maksimal 10 MB.");
          err.statusCode = 413;
          reject(err);
        }
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on("end", () => {
      if (settled) return;
      settled = true;
      try {
        const body = Buffer.concat(chunks);
        const fields = {};
        const files = {};
        let file = null;
        let start = body.indexOf(boundary);
        while (start !== -1) {
          start += boundary.length;
          if (body[start] === 45 && body[start + 1] === 45) break;
          if (body[start] === 13 && body[start + 1] === 10) start += 2;
          const headerEnd = body.indexOf("\r\n\r\n", start);
          if (headerEnd === -1) break;
          const header = body.toString("utf8", start, headerEnd);
          const dataStart = headerEnd + 4;
          const next = body.indexOf(boundary, dataStart);
          if (next === -1) break;
          let dataEnd = next;
          if (body[dataEnd - 2] === 13 && body[dataEnd - 1] === 10) dataEnd -= 2;
          const nameMatch = header.match(/name="([^"]+)"/i);
          const filenameMatch = header.match(/filename="([^"]*)"/i);
          const name = nameMatch ? nameMatch[1] : "";
          const data = body.subarray(dataStart, dataEnd);
          if (filenameMatch && filenameMatch[1]) {
            if (name && !files[name]) {
              files[name] = { field: name, filename: filenameMatch[1], data: Buffer.from(data) };
            }
            if (!file || ["file", "image", "photo"].includes(name)) {
              file = { field: name, filename: filenameMatch[1], data: Buffer.from(data) };
            }
          } else if (name) {
            fields[name] = data.toString("utf8").trim();
          }
          start = next;
        }
        resolve({ fields, file, files });
      } catch {
        const err = new Error("Form upload tidak terbaca, coba lagi yaa.");
        err.statusCode = 400;
        reject(err);
      }
    });
    req.on("error", () => {
      if (settled) return;
      settled = true;
      const err = new Error("Upload terputus, coba lagi yaa.");
      err.statusCode = 400;
      reject(err);
    });
  });
}

function readJsonBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let total = 0;
    let settled = false;
    req.on("data", (chunk) => {
      total += chunk.length;
      if (total > 16384) {
        if (!settled) {
          settled = true;
          const err = new Error("Body terlalu besar.");
          err.statusCode = 413;
          reject(err);
        }
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on("end", () => {
      if (settled) return;
      settled = true;
      const text = Buffer.concat(chunks).toString("utf8").trim();
      if (!text) return resolve({});
      try {
        const parsed = JSON.parse(text);
        resolve(parsed && typeof parsed === "object" ? parsed : {});
      } catch {
        const err = new Error("Body harus JSON valid. Contoh {\"url\":\"https://example.com\"}");
        err.statusCode = 400;
        reject(err);
      }
    });
    req.on("error", () => {
      if (settled) return;
      settled = true;
      const err = new Error("Body tidak terbaca, coba lagi.");
      err.statusCode = 400;
      reject(err);
    });
  });
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, config.baseUrl);
  if (req.method === "OPTIONS") {
    res.writeHead(204, { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Methods": "GET, POST, DELETE, OPTIONS", "Access-Control-Allow-Headers": "Content-Type, x-api-key" });
    return res.end();
  }
  let quotaCheck = null;
  const okQ = (result) => {
    const charged = auth.chargeApiKey(quotaCheck);
    if (!charged.ok) return fail(res, charged.code, charged.message);
    res.setHeader("X-Quota-Limit", String(charged.quota));
    res.setHeader("X-Quota-Used", String(charged.quotaUsed));
    res.setHeader("X-Quota-Left", String(charged.quotaLeft));
    recordHit(url.pathname);
    return ok(res, result);
  };
  try {
    if (url.pathname === "/") {
      res.writeHead(200, { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-cache" });
      return res.end(loadingHTML);
    }
    if (["/docs", "/dashboard", "/login", "/harga", "/beli"].includes(url.pathname)) {
      res.writeHead(200, { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-cache" });
      return res.end(dokumenHTML);
    }
    if (url.pathname === "/installpanel") {
      if (!auth.sessionUser(req)) {
        res.writeHead(302, { Location: "/auth/google" });
        return res.end();
      }
      res.writeHead(200, { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-cache" });
      return res.end(installpanelHTML);
    }
    if (url.pathname.startsWith("/api/installpanel/")) {
      return installpaneljob.handle(req, res, url, auth, ok, fail);
    }
    if (url.pathname === "/subdomain") {
      if (!auth.sessionUser(req)) {
        res.writeHead(302, { Location: "/auth/google" });
        return res.end();
      }
      res.writeHead(200, { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-cache" });
      return res.end(subdomainHTML);
    }
    if (url.pathname.startsWith("/api/subdomain/")) {
      return subdomain.handle(req, res, url, auth, ok, fail);
    }
    if (url.pathname === "/panelfree") {
      if (!auth.sessionUser(req)) {
        const ref = String(url.searchParams.get("ref") || "").trim().toLowerCase();
        const headers = { Location: "/auth/google", "Cache-Control": "no-store, no-cache, must-revalidate, max-age=0", Pragma: "no-cache", Expires: "0" };
        if (/^[a-z0-9]{6,32}$/.test(ref)) headers["Set-Cookie"] = "pf_ref=" + encodeURIComponent(ref) + "; Max-Age=604800; Path=/; SameSite=Lax";
        res.writeHead(302, headers);
        return res.end();
      }
      let panelfreePage = panelfreeHTML;
      try {
        panelfreePage = fs.readFileSync(path.join(__dirname, "public", "panelfree.html"), "utf8");
      } catch {}
      res.writeHead(200, { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store, no-cache, must-revalidate, max-age=0", Pragma: "no-cache", Expires: "0", "X-Panelfree-Version": "20261225-navbar3" });
      return res.end(panelfreePage);
    }
    if (url.pathname.startsWith("/api/panelfree/")) {
      return panelfree.handle(req, res, url, auth, ok, fail);
    }
    const snippetPageMatch = url.pathname.match(/^\/snippets\/([a-z0-9-]+)$/);
    if (snippetPageMatch) {
      const found = snippets.findItem(snippetPageMatch[1]);
      if (found && found.id !== snippetPageMatch[1]) {
        res.writeHead(302, { Location: "/snippets/" + found.id, "Cache-Control": "no-cache" });
        return res.end();
      }
    }
    if (url.pathname === "/snippets" || snippetPageMatch) {
      let snippetsPage = snippetsHTML;
      try {
        snippetsPage = fs.readFileSync(path.join(__dirname, "public", "snippets.html"), "utf8");
      } catch {}
      res.writeHead(200, { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-cache" });
      return res.end(snippetsPage);
    }
    if (url.pathname.startsWith("/api/snippets") || url.pathname.startsWith("/api/owner/snippets") || /^\/snippets\/[a-z0-9-]+\/(raw|download)$/.test(url.pathname)) {
      return snippets.handle(req, res, url, auth, ok, fail);
    }
    if (eggDownloads[url.pathname]) {
      const [rel, type] = eggDownloads[url.pathname];
      try {
        const data = fs.readFileSync(path.join(__dirname, rel));
        res.writeHead(200, { "Content-Type": type + "; charset=utf-8", "Content-Disposition": "attachment; filename=\"" + path.basename(rel) + "\"", "Content-Length": data.length, "Cache-Control": "public, max-age=3600" });
        return res.end(data);
      } catch {
        return fail(res, 404, "File tidak ditemukan.");
      }
    }
    if (url.pathname === "/owner") {
      res.writeHead(200, { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-cache" });
      return res.end(ownerHTML);
    }
    if (url.pathname === "/profile") {
      res.writeHead(200, { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-cache" });
      return res.end(profileHTML);
    }
    if (url.pathname === "/system") {
      res.writeHead(200, { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-cache" });
      return res.end(systemHTML);
    }
    if (url.pathname === "/favicon.ico" || url.pathname === "/favicon.svg" || url.pathname === "/apple-touch-icon.png") {
      res.writeHead(200, { "Content-Type": "image/svg+xml", "Cache-Control": "public, max-age=86400" });
      return res.end(faviconSVG);
    }
    if (url.pathname === "/api/riwayat") {
      return ok(res, riwayatData());
    }
    if (url.pathname === "/riwayat") {
      const accept = String(req.headers.accept || "");
      if (url.searchParams.get("format") === "json" || (accept.includes("application/json") && !accept.includes("text/html"))) {
        return ok(res, riwayatData());
      }
      res.writeHead(200, { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-cache" });
      return res.end(riwayatHTML);
    }
    if (url.pathname === "/status") {
      recordHit(url.pathname);
      const riwayat = riwayatData();
      return ok(res, {
        name: "ReyCode API",
        version: "1.0.0",
        status: "Online",
        uptime: Math.floor((Date.now() - startTime) / 1000),
        serverTime: new Date().toISOString(),
        nodeVersion: process.version,
        memoryMB: Math.round(process.memoryUsage().rss / 1024 / 1024),
        totalEndpoints: detailEndpoints.length,
        totalHits: riwayat.total,
        baseUrl: config.baseUrl,
        googleLogin: auth.googleConfigured(),
        meldapay: auth.meldapayConfigured(),
        subdomainConfigured: subdomain.configured(),
        panelfreeConfigured: panelfree.configured(),
        panelfreePrice: 0,
        panelfreeToken: { cost: 50, durationDays: 3, ramGB: 4, extendCost: 50, extendDays: 3 },
        server: serverDetail(),
        pricing: auth.checkoutPricing(),
        plans: auth.plans,
        docs: config.baseUrl + "/docs",
        system: config.baseUrl + "/system",
        detailEndpoints: detailEndpoints.map((item) => {
          const stat = hitStats[item.path];
          return { method: item.method, path: item.path, category: item.category, name: item.name, status: "Active", total: stat ? Number(stat.total || 0) : (item.path === "/riwayat" ? null : 0), lastHit: stat ? stat.lastHit || null : null };
        }),
        endpoints: ["GET /download/tiktok?url=", "GET /download/instagram?url=", "GET /download/ytdownload?url=&quality=360|480|720", "GET /download/ytmusik?url=", "GET /downloader/lirikvid?query=&wait=1", "GET /downloader/lirikvid/:id", "GET /search/ytsearch?query=&limit=10", "GET /search/spotify?query=&limit=10", "GET /search/templateviral?query=&category=all|capcut|alight-motion&limit=30&details=1", "GET /search/auralys?mode=search|detail|lyric&query=", "GET /search/pinterest?action=search|download&query=&url=&type=all|image|video&limit=10", "GET /tools/amfinder?url=", "GET /tools/tempmail?action=create|inbox|mail|domains", "POST /tools/hd (form-data file, multiplier=2|4)", "POST /tools/removebg (form-data file)", "POST /tools/shortlink (JSON url, custom opsional)", "GET /tools/shortlink?code=", "GET /s/:code", "GET /canvas/lyricdev?judul=&start=&end=", "GET /canvas/lyricdev/:id", "GET /canvas/cardisplay?text=", "GET /canvas/camqc?text=", "GET /canvas/tvqc?text=", "GET /canvas/pixeltext?text=", "GET /canvas/fakeff?mode=&nama1=&nama2=&lobby=", "POST /canvas/nanobanana (form-data prompt, mode=text2img|editimg, file untuk editimg, model, aspectRatio, quality)", "POST /ai/imgtoimg (form-data file foto, prompt)", "POST /canvas/ktj (form-data name, age, title, city, note, status, memo, level, file foto opsional)", "POST /canvas/fakecallandro (form-data name, duration, file foto)", "POST /canvas/fakecallios (form-data name, duration, file foto)", "POST /canvas/igqc (form-data text, time, file foto opsional)", "POST /canvas/postig (form-data username, like, comment, repost, verified=1|0, music opsional, likedby opsional, caption opsional, time opsional, file foto utama, avatar foto profil opsional)", "POST /canvas/ttqc (form-data username, text, file avatar)", "POST /canvas/igstory (form-data name, username, file foto utama, avatar foto profil opsional)", "GET /canvas/spotifycover?url=&variant=v1|v2&progress=0.5&volume=0.43&device=iPhone&paused=0", "GET /canvas/profile-yt?channel=@handle&mode=mobile|desktop&theme=dark|light", "POST /canvas/posterlagu (form-data file foto, lagu, format=png|mp4|both, ratio, layout, grade, cutout, wait=1)", "GET /canvas/posterlagu/:id", "POST /canvas/meme-hamburger (form-data pembeli/file foto opsional, kasir foto opsional, wait=1)", "GET /canvas/meme-hamburger/:id", "GET /stalker/tiktok?username=", "GET /stalker/x?username=", "GET /stalker/threads?username=", "GET /stalker/instagram?username=", "GET /stalker/ff?id=&region=ID", "GET /stalker/roblox?username=", "GET /stalker/ml?id=&zone=", "GET /status", "GET /riwayat", "GET /api/riwayat", "POST /api/checkout", "POST /api/coupon/check", "GET /api/checkout/:id", "GET /api/orders", "GET /panelfree", "POST /api/panelfree/create", "POST /api/panelfree/extend", "POST /api/panelfree/referral", "POST /api/panelfree/token/ad/start", "POST /api/panelfree/token/ad/claim"]
      });
    }
    if (url.pathname.startsWith("/auth/") || url.pathname === "/api/me" || url.pathname.startsWith("/api/profile") || url.pathname.startsWith("/api/keys") || url.pathname.startsWith("/api/owner") || url.pathname.startsWith("/api/checkout") || url.pathname === "/api/coupon/check" || url.pathname === "/api/orders" || url.pathname === "/api/payment/callback" || url.pathname.startsWith("/avatar/")) {
      return auth.handle(req, res, url, sendJSON, ok, fail);
    }
    const protectedPaths = ["/download/tiktok", "/download/instagram", "/download/ytdownload", "/download/ytmusik", "/downloader/lirikvid", "/search/ytsearch", "/search/spotify", "/search/templateviral", "/search/auralys", "/search/pinterest", "/tools/amfinder", "/tools/tempmail", "/tools/hd", "/tools/removebg", "/tools/shortlink", "/canvas/lyricdev", "/tools/lyricdev", "/canvas/cardisplay", "/canvas/camqc", "/canvas/tvqc", "/canvas/pixeltext", "/canvas/fakeff", "/canvas/nanobanana", "/ai/imgtoimg", "/canvas/ktj", "/canvas/fakecallandro", "/canvas/fakecallios", "/canvas/igqc", "/canvas/postig", "/canvas/ttqc", "/canvas/igstory", "/canvas/spotifycover", "/canvas/profile-yt", "/canvas/posterlagu", "/canvas/meme-hamburger", "/stalker/tiktok", "/stalker/x", "/stalker/threads", "/stalker/instagram", "/stalker/ff", "/stalker/roblox", "/stalker/ml"];
    if (protectedPaths.includes(url.pathname)) {
      if (url.pathname === "/tools/hd" || url.pathname === "/tools/removebg" || url.pathname === "/canvas/nanobanana" || url.pathname === "/ai/imgtoimg" || url.pathname === "/canvas/ktj" || url.pathname === "/canvas/fakecallandro" || url.pathname === "/canvas/fakecallios" || url.pathname === "/canvas/igqc" || url.pathname === "/canvas/postig" || url.pathname === "/canvas/ttqc" || url.pathname === "/canvas/igstory" || url.pathname === "/canvas/posterlagu" || url.pathname === "/canvas/meme-hamburger") {
        if (req.method !== "POST") return fail(res, 405, "Method tidak didukung, pakai POST form-data.");
      } else if (url.pathname === "/tools/shortlink") {
        if (!["GET", "POST"].includes(req.method)) return fail(res, 405, "Method tidak didukung, pakai POST buat bikin atau GET buat statistik.");
      } else if (req.method !== "GET") return fail(res, 405, "Method tidak didukung, pakai GET.");
      quotaCheck = auth.requireApiKey(req, url, false);
      if (!quotaCheck.ok) return fail(res, quotaCheck.code, quotaCheck.message);
    }
    if (url.pathname === "/download/tiktok") {
      if (!allow(clientIP(req), 30, 60000)) {
        return fail(res, 429, "Terlalu banyak request, coba lagi sebentar lagi.");
      }
      const raw = String(url.searchParams.get("url") || "").trim();
      if (!raw) return fail(res, 400, "Parameter url wajib diisi.");
      try {
        return okQ( await tiktok(raw));
      } catch (err) {
        return fail(res, err.statusCode || 500, err.message || "Terjadi kesalahan di server.");
      }
    }
    if (url.pathname === "/download/instagram") {
      if (!allow(clientIP(req), 30, 60000)) {
        return fail(res, 429, "Terlalu banyak request, coba lagi sebentar lagi.");
      }
      const raw = String(url.searchParams.get("url") || "").trim();
      if (!raw) return fail(res, 400, "Parameter url wajib diisi.");
      try {
        return okQ( await instagram(raw));
      } catch (err) {
        return fail(res, err.statusCode || 500, err.message || "Terjadi kesalahan di server.");
      }
    }
    if (url.pathname === "/download/ytdownload") {
      if (!allow(clientIP(req) + ":ytdownload", 5, 60000)) {
        return fail(res, 429, "Terlalu banyak request, coba lagi sebentar lagi.");
      }
      const raw = String(url.searchParams.get("url") || "").trim();
      if (!raw) return fail(res, 400, "Parameter url wajib diisi.");
      try {
        return okQ(await youtube.download(raw, "video", url.searchParams.get("quality")));
      } catch (err) {
        return fail(res, err.statusCode || 500, err.message || "Terjadi kesalahan di server.");
      }
    }
    if (url.pathname === "/download/ytmusik") {
      if (!allow(clientIP(req) + ":ytmusik", 5, 60000)) {
        return fail(res, 429, "Terlalu banyak request, coba lagi sebentar lagi.");
      }
      const raw = String(url.searchParams.get("url") || "").trim();
      if (!raw) return fail(res, 400, "Parameter url wajib diisi.");
      try {
        return okQ(await youtube.download(raw, "audio"));
      } catch (err) {
        return fail(res, err.statusCode || 500, err.message || "Terjadi kesalahan di server.");
      }
    }
    if (url.pathname === "/downloader/lirikvid") {
      if (!allow(clientIP(req) + ":lirikvid", 3, 60000)) {
        return fail(res, 429, "Terlalu banyak request, coba lagi sebentar lagi.");
      }
      const query = String(url.searchParams.get("query") || url.searchParams.get("q") || "").trim();
      if (!query) return fail(res, 400, "Parameter query wajib diisi, contoh query=perfect ed sheeran.");
      try {
        const started = lirikvid.start(query);
        const charged = auth.chargeApiKey(quotaCheck);
        if (!charged.ok) return fail(res, charged.code, charged.message);
        res.setHeader("X-Quota-Limit", String(charged.quota));
        res.setHeader("X-Quota-Used", String(charged.quotaUsed));
        res.setHeader("X-Quota-Left", String(charged.quotaLeft));
        recordHit(url.pathname);
        lirikvid.waitJob(started.id, 15 * 60 * 1000).then((done) => {
          if (done && done.status === "error") auth.refundApiKey(quotaCheck);
        }).catch(() => {});
        const wait = String(url.searchParams.get("wait") || "");
        if (wait === "1" || wait === "true") {
          const done = await lirikvid.waitJob(started.id, 10 * 60 * 1000);
          if (done && done.status === "error") return sendJSON(res, 502, { status: false, creator: "ReyCode", message: done.message || "Render gagal.", result: done });
          if (!done || done.status !== "done") return sendJSON(res, 202, { status: true, creator: "ReyCode", message: "Masih render, cek statusUrl.", result: done || started });
          return ok(res, done);
        }
        return ok(res, started);
      } catch (err) {
        return fail(res, err.statusCode || 500, err.message || "Terjadi kesalahan di server.");
      }
    }
    if (url.pathname === "/search/ytsearch") {
      if (!allow(clientIP(req) + ":ytsearch", 30, 60000)) {
        return fail(res, 429, "Terlalu banyak request, coba lagi sebentar lagi.");
      }
      const query = String(url.searchParams.get("query") || url.searchParams.get("q") || "").trim();
      if (!query) return fail(res, 400, "Parameter query wajib diisi.");
      try {
        return okQ(await youtube.search(query, url.searchParams.get("limit")));
      } catch (err) {
        return fail(res, err.statusCode || 500, err.message || "Terjadi kesalahan di server.");
      }
    }
    if (url.pathname === "/search/spotify") {
      if (!allow(clientIP(req) + ":spotify", 30, 60000)) {
        return fail(res, 429, "Terlalu banyak request, coba lagi sebentar lagi.");
      }
      const query = String(url.searchParams.get("query") || url.searchParams.get("q") || url.searchParams.get("url") || "").trim();
      if (!query) return fail(res, 400, "Parameter query wajib diisi. Isi judul lagu atau link Spotify.");
      try {
        return okQ(await spotify.spotify(query, url.searchParams.get("limit")));
      } catch (err) {
        return fail(res, err.statusCode || 500, err.message || "Terjadi kesalahan di server.");
      }
    }
    if (url.pathname === "/search/templateviral") {
      if (!allow(clientIP(req) + ":templateviral", 30, 60000)) {
        return fail(res, 429, "Terlalu banyak request, coba lagi sebentar lagi.");
      }
      try {
        return okQ(await templateviral.templateviral(url.searchParams.get("query") || url.searchParams.get("q"), url.searchParams.get("category"), url.searchParams.get("limit"), url.searchParams.get("details")));
      } catch (err) {
        return fail(res, err.statusCode || 500, err.message || "Terjadi kesalahan di server.");
      }
    }
    if (url.pathname === "/search/auralys") {
      if (!allow(clientIP(req) + ":auralys", 30, 60000)) {
        return fail(res, 429, "Terlalu banyak request, coba lagi sebentar lagi.");
      }
      try {
        return okQ(await auralys.auralys(url.searchParams.get("mode"), url.searchParams.get("query") || url.searchParams.get("q")));
      } catch (err) {
        return fail(res, err.statusCode || 500, err.message || "Terjadi kesalahan di server.");
      }
    }
    if (url.pathname === "/search/pinterest") {
      if (!allow(clientIP(req) + ":pinterest", 30, 60000)) {
        return fail(res, 429, "Terlalu banyak request, coba lagi sebentar lagi.");
      }
      try {
        return okQ(await pinterest.pinterest(url.searchParams.get("action"), url.searchParams.get("query") || url.searchParams.get("q"), url.searchParams.get("url"), url.searchParams.get("type"), url.searchParams.get("limit"), url.searchParams.get("bookmark")));
      } catch (err) {
        return fail(res, err.statusCode || 500, err.message || "Terjadi kesalahan di server.");
      }
    }
    if (url.pathname === "/tools/amfinder") {
      if (!allow(clientIP(req), 15, 60000)) {
        return fail(res, 429, "Terlalu banyak request, coba lagi sebentar lagi.");
      }
      const raw = String(url.searchParams.get("url") || "").trim();
      if (!raw) return fail(res, 400, "Parameter url wajib diisi.");
      try {
        return okQ( await amfinder(raw));
      } catch (err) {
        return fail(res, err.statusCode || 500, err.message || "Terjadi kesalahan di server.");
      }
    }
    if (url.pathname === "/tools/tempmail") {
      if (!allow(clientIP(req), 30, 60000)) {
        return fail(res, 429, "Terlalu banyak request, coba lagi sebentar lagi.");
      }
      try {
        return okQ( await tempmail(url.searchParams));
      } catch (err) {
        return fail(res, err.statusCode || 500, err.message || "Terjadi kesalahan di server.");
      }
    }
    if (url.pathname === "/tools/hd") {
      if (!allow(clientIP(req), 10, 60000)) {
        return fail(res, 429, "Terlalu banyak request, coba lagi sebentar lagi.");
      }
      try {
        const upload = await parseMultipart(req);
        if (!upload.file) return fail(res, 400, "File gambar wajib diupload. Pakai form-data field file.");
        const multiplier = upload.fields.multiplier || upload.fields.scale || url.searchParams.get("multiplier") || url.searchParams.get("scale") || 2;
        return okQ(await hd.upscale(upload.file, multiplier));
      } catch (err) {
        return fail(res, err.statusCode || 500, err.message || "Terjadi kesalahan di server.");
      }
    }
    if (url.pathname === "/tools/removebg") {
      if (!allow(clientIP(req) + ":removebg", 5, 60000)) {
        return fail(res, 429, "Terlalu banyak request, coba lagi sebentar lagi.");
      }
      try {
        const upload = await parseMultipart(req);
        if (!upload.file) return fail(res, 400, "File gambar wajib diupload. Pakai form-data field file.");
        return okQ(await removebg.remove(upload.file));
      } catch (err) {
        return fail(res, err.statusCode || 500, err.message || "Terjadi kesalahan di server.");
      }
    }
    if (url.pathname === "/tools/shortlink") {
      if (!allow(clientIP(req) + ":shortlink", 30, 60000)) {
        return fail(res, 429, "Terlalu banyak request, coba lagi sebentar lagi.");
      }
      try {
        if (req.method === "GET") {
          return okQ(shortlink.stats(url.searchParams.get("code")));
        }
        const body = await readJsonBody(req);
        const input = {
          url: body.url || url.searchParams.get("url"),
          custom: body.custom || body.code || url.searchParams.get("custom")
        };
        return okQ(shortlink.create(input));
      } catch (err) {
        return fail(res, err.statusCode || 500, err.message || "Terjadi kesalahan di server.");
      }
    }
    if (url.pathname === "/canvas/lyricdev" || url.pathname === "/tools/lyricdev") {
      if (!allow(clientIP(req), 10, 60000)) {
        return fail(res, 429, "Terlalu banyak request, coba lagi sebentar lagi.");
      }
      const started = lyricdev.startRender(clientIP(req), url.searchParams.get("judul") || url.searchParams.get("title") || url.searchParams.get("q"), url.searchParams.get("start"), url.searchParams.get("end"));
      if (!started.ok) {
        if (started.data) return sendJSON(res, started.statusCode || 400, { status: false, creator: "ReyCode", message: started.message, result: started.data });
        return fail(res, started.statusCode || 400, started.message);
      }
      if (url.searchParams.get("wait") === "1") {
        const done = await lyricdev.waitJob(started.data.id, 5 * 60 * 1000);
        if (done && done.status === "error") return sendJSON(res, 502, { status: false, creator: "ReyCode", message: done.message, result: done });
        if (!done || done.status !== "done") return sendJSON(res, 202, { status: true, creator: "ReyCode", message: "Masih render, cek statusUrl.", result: done || started.data });
        return okQ( done);
      }
      const charged = auth.chargeApiKey(quotaCheck);
      if (!charged.ok) return fail(res, charged.code, charged.message);
      res.setHeader("X-Quota-Limit", String(charged.quota));
      res.setHeader("X-Quota-Used", String(charged.quotaUsed));
      res.setHeader("X-Quota-Left", String(charged.quotaLeft));
      recordHit(url.pathname);
      lyricdev.waitJob(started.data.id, 10 * 60 * 1000).then((done) => {
        if (done && done.status === "error") auth.refundApiKey(quotaCheck);
      }).catch(() => {});
      return ok(res, started.data);
    }
    if (url.pathname === "/canvas/cardisplay") {
      if (!allow(clientIP(req), 30, 60000)) {
        return fail(res, 429, "Terlalu banyak request, coba lagi sebentar lagi.");
      }
      const text = String(url.searchParams.get("text") || url.searchParams.get("teks") || "").trim();
      if (!text) return fail(res, 400, "Parameter text wajib diisi.");
      try {
        return okQ( await cardisplay.create(text));
      } catch (err) {
        return fail(res, err.statusCode || 500, err.message || "Terjadi kesalahan di server.");
      }
    }
    if (url.pathname === "/canvas/camqc") {
      if (!allow(clientIP(req), 30, 60000)) {
        return fail(res, 429, "Terlalu banyak request, coba lagi sebentar lagi.");
      }
      const text = String(url.searchParams.get("text") || url.searchParams.get("teks") || "").trim();
      try {
        return okQ( await camqc.create(text));
      } catch (err) {
        return fail(res, err.statusCode || 500, err.message || "Terjadi kesalahan di server.");
      }
    }
    if (url.pathname === "/canvas/tvqc") {
      if (!allow(clientIP(req), 30, 60000)) {
        return fail(res, 429, "Terlalu banyak request, coba lagi sebentar lagi.");
      }
      const text = String(url.searchParams.get("text") || url.searchParams.get("teks") || "").trim();
      try {
        return okQ( await tvqc.create(text));
      } catch (err) {
        return fail(res, err.statusCode || 500, err.message || "Terjadi kesalahan di server.");
      }
    }
    if (url.pathname === "/canvas/pixeltext") {
      if (!allow(clientIP(req), 30, 60000)) {
        return fail(res, 429, "Terlalu banyak request, coba lagi sebentar lagi.");
      }
      const text = String(url.searchParams.get("text") || url.searchParams.get("teks") || "").trim();
      try {
        return okQ( await pixeltext.create(text));
      } catch (err) {
        return fail(res, err.statusCode || 500, err.message || "Terjadi kesalahan di server.");
      }
    }
    if (url.pathname === "/canvas/fakeff") {
      if (!allow(clientIP(req), 10, 60000)) {
        return fail(res, 429, "Terlalu banyak request, coba lagi sebentar lagi.");
      }
      try {
        return okQ( await fakeff.create(url.searchParams));
      } catch (err) {
        return fail(res, err.statusCode || 500, err.message || "Terjadi kesalahan di server.");
      }
    }
    if (url.pathname === "/canvas/nanobanana") {
      if (!allow(clientIP(req), 5, 60000)) {
        return fail(res, 429, "Terlalu banyak request, coba lagi sebentar lagi.");
      }
      try {
        const upload = await parseMultipart(req);
        const fields = { ...Object.fromEntries(url.searchParams), ...upload.fields };
        return okQ(await nanobanana.create(fields, upload.file));
      } catch (err) {
        return fail(res, err.statusCode || 500, err.message || "Terjadi kesalahan di server.");
      }
    }

    if (url.pathname === "/ai/imgtoimg") {
      if (!allow(clientIP(req) + ":imgtoimg", 5, 60000)) {
        return fail(res, 429, "Terlalu banyak request, coba lagi sebentar lagi.");
      }
      try {
        const upload = await parseMultipart(req);
        const fields = { ...Object.fromEntries(url.searchParams), ...upload.fields };
        delete fields.apikey;
        return okQ(await imgtoimg.create(fields, upload.file));
      } catch (err) {
        return fail(res, err.statusCode || 500, err.message || "Terjadi kesalahan di server.");
      }
    }
    if (url.pathname === "/canvas/ktj") {
      if (!allow(clientIP(req) + ":ktj", 10, 60000)) {
        return fail(res, 429, "Terlalu banyak request, coba lagi sebentar lagi.");
      }
      try {
        const upload = await parseMultipart(req);
        const fields = { ...Object.fromEntries(url.searchParams), ...upload.fields };
        delete fields.apikey;
        return okQ(await ktj.create(fields, upload.file));
      } catch (err) {
        return fail(res, err.statusCode || 500, err.message || "Terjadi kesalahan di server.");
      }
    }
    if (url.pathname === "/canvas/fakecallandro" || url.pathname === "/canvas/fakecallios") {
      if (!allow(clientIP(req) + ":fakecall", 10, 60000)) {
        return fail(res, 429, "Terlalu banyak request, coba lagi sebentar lagi.");
      }
      try {
        const upload = await parseMultipart(req);
        const fields = { ...Object.fromEntries(url.searchParams), ...upload.fields };
        delete fields.apikey;
        return okQ(await fakecall.create(url.pathname === "/canvas/fakecallios" ? "ios" : "android", fields, upload.file));
      } catch (err) {
        return fail(res, err.statusCode || 500, err.message || "Terjadi kesalahan di server.");
      }
    }
    if (url.pathname === "/canvas/igqc") {
      if (!allow(clientIP(req) + ":igqc", 10, 60000)) {
        return fail(res, 429, "Terlalu banyak request, coba lagi sebentar lagi.");
      }
      try {
        const upload = await parseMultipart(req);
        const fields = { ...Object.fromEntries(url.searchParams), ...upload.fields };
        delete fields.apikey;
        return okQ(await igqc.create(fields, upload.file));
      } catch (err) {
        return fail(res, err.statusCode || 500, err.message || "Terjadi kesalahan di server.");
      }
    }
    if (url.pathname === "/canvas/postig") {
      if (!allow(clientIP(req) + ":postig", 10, 60000)) {
        return fail(res, 429, "Terlalu banyak request, coba lagi sebentar lagi.");
      }
      try {
        const upload = await parseMultipart(req, hd.MAX_BYTES * 2 + 1024 * 1024);
        const fields = { ...Object.fromEntries(url.searchParams), ...upload.fields };
        delete fields.apikey;
        const files = { file: upload.files.file || upload.file, avatar: upload.files.avatar || null };
        return okQ(await postig.create(fields, files));
      } catch (err) {
        return fail(res, err.statusCode || 500, err.message || "Terjadi kesalahan di server.");
      }
    }
    if (url.pathname === "/canvas/ttqc") {
      if (!allow(clientIP(req) + ":ttqc", 10, 60000)) {
        return fail(res, 429, "Terlalu banyak request, coba lagi sebentar lagi.");
      }
      try {
        const upload = await parseMultipart(req);
        const fields = { ...Object.fromEntries(url.searchParams), ...upload.fields };
        delete fields.apikey;
        return okQ(await ttqc.create(fields, upload.file));
      } catch (err) {
        return fail(res, err.statusCode || 500, err.message || "Terjadi kesalahan di server.");
      }
    }
    if (url.pathname === "/canvas/igstory") {
      if (!allow(clientIP(req) + ":igstory", 10, 60000)) {
        return fail(res, 429, "Terlalu banyak request, coba lagi sebentar lagi.");
      }
      try {
        const upload = await parseMultipart(req, hd.MAX_BYTES * 2 + 1024 * 1024);
        const fields = { ...Object.fromEntries(url.searchParams), ...upload.fields };
        delete fields.apikey;
        const files = { file: upload.files.file || upload.file, avatar: upload.files.avatar || null };
        return okQ(await igstory.create(fields, files));
      } catch (err) {
        return fail(res, err.statusCode || 500, err.message || "Terjadi kesalahan di server.");
      }
    }
    if (url.pathname === "/canvas/spotifycover") {
      if (!allow(clientIP(req) + ":spotifycover", 10, 60000)) {
        return fail(res, 429, "Terlalu banyak request, coba lagi sebentar lagi.");
      }
      try {
        const fields = Object.fromEntries(url.searchParams);
        delete fields.apikey;
        return okQ(await spotifycover.create(fields));
      } catch (err) {
        return fail(res, err.statusCode || 500, err.message || "Terjadi kesalahan di server.");
      }
    }
    if (url.pathname === "/canvas/profile-yt") {
      if (!allow(clientIP(req) + ":profileyt", 10, 60000)) {
        return fail(res, 429, "Terlalu banyak request, coba lagi sebentar lagi.");
      }
      try {
        const fields = Object.fromEntries(url.searchParams);
        delete fields.apikey;
        return okQ(await profileyt.create(fields));
      } catch (err) {
        return fail(res, err.statusCode || 500, err.message || "Terjadi kesalahan di server.");
      }
    }
    if (url.pathname === "/canvas/posterlagu") {
      if (!allow(clientIP(req) + ":posterlagu", 3, 60000)) {
        return fail(res, 429, "Terlalu banyak request, coba lagi sebentar lagi.");
      }
      try {
        const upload = await parseMultipart(req);
        const fields = { ...Object.fromEntries(url.searchParams), ...upload.fields };
        delete fields.apikey;
        const started = posterlagu.start(fields, upload.files.file || upload.file);
        const charged = auth.chargeApiKey(quotaCheck);
        if (!charged.ok) return fail(res, charged.code, charged.message);
        res.setHeader("X-Quota-Limit", String(charged.quota));
        res.setHeader("X-Quota-Used", String(charged.quotaUsed));
        res.setHeader("X-Quota-Left", String(charged.quotaLeft));
        recordHit(url.pathname);
        posterlagu.waitJob(started.id, 10 * 60 * 1000).then((done) => {
          if (done && done.status === "error") auth.refundApiKey(quotaCheck);
        }).catch(() => {});
        if (fields.wait === "1" || fields.wait === "true") {
          const done = await posterlagu.waitJob(started.id, 5 * 60 * 1000);
          if (done && done.status === "error") return sendJSON(res, 502, { status: false, creator: "ReyCode", message: done.message || "Render gagal.", result: done });
          if (!done || done.status !== "done") return sendJSON(res, 202, { status: true, creator: "ReyCode", message: "Masih render, cek statusUrl.", result: done || started });
          return ok(res, done);
        }
        return ok(res, started);
      } catch (err) {
        return fail(res, err.statusCode || 500, err.message || "Terjadi kesalahan di server.");
      }
    }
    if (url.pathname === "/canvas/meme-hamburger") {
      if (!allow(clientIP(req) + ":memehamburger", 3, 60000)) {
        return fail(res, 429, "Terlalu banyak request, coba lagi sebentar lagi.");
      }
      try {
        const upload = await parseMultipart(req, memehamburger.MAX_BYTES * 2 + 1024 * 1024);
        const fields = { ...Object.fromEntries(url.searchParams), ...upload.fields };
        delete fields.apikey;
        const started = memehamburger.start(fields, upload.files);
        const charged = auth.chargeApiKey(quotaCheck);
        if (!charged.ok) return fail(res, charged.code, charged.message);
        res.setHeader("X-Quota-Limit", String(charged.quota));
        res.setHeader("X-Quota-Used", String(charged.quotaUsed));
        res.setHeader("X-Quota-Left", String(charged.quotaLeft));
        recordHit(url.pathname);
        memehamburger.waitJob(started.id, 10 * 60 * 1000).then((done) => {
          if (done && done.status === "error") auth.refundApiKey(quotaCheck);
        }).catch(() => {});
        if (fields.wait === "1" || fields.wait === "true") {
          const done = await memehamburger.waitJob(started.id, 5 * 60 * 1000);
          if (done && done.status === "error") return sendJSON(res, 502, { status: false, creator: "ReyCode", message: done.message || "Render gagal.", result: done });
          if (!done || done.status !== "done") return sendJSON(res, 202, { status: true, creator: "ReyCode", message: "Masih render, cek statusUrl.", result: done || started });
          return ok(res, done);
        }
        return ok(res, started);
      } catch (err) {
        return fail(res, err.statusCode || 500, err.message || "Terjadi kesalahan di server.");
      }
    }
    if (url.pathname === "/stalker/tiktok") {
      if (!allow(clientIP(req), 30, 60000)) {
        return fail(res, 429, "Terlalu banyak request, coba lagi sebentar lagi.");
      }
      const username = String(url.searchParams.get("username") || url.searchParams.get("user") || "").trim();
      if (!username) return fail(res, 400, "Parameter username wajib diisi.");
      try {
        return okQ( await tiktokstalker(username));
      } catch (err) {
        return fail(res, err.statusCode || 500, err.message || "Terjadi kesalahan di server.");
      }
    }
    if (url.pathname === "/stalker/x") {
      if (!allow(clientIP(req) + ":stalkx", 10, 60000)) {
        return fail(res, 429, "Terlalu banyak request, coba lagi sebentar lagi.");
      }
      const username = String(url.searchParams.get("username") || url.searchParams.get("user") || "").trim();
      if (!username) return fail(res, 400, "Parameter username wajib diisi.");
      try {
        return okQ(await stalkx(username));
      } catch (err) {
        return fail(res, err.statusCode || 500, err.message || "Terjadi kesalahan di server.");
      }
    }
    if (url.pathname === "/stalker/threads") {
      if (!allow(clientIP(req) + ":stalkthreads", 10, 60000)) {
        return fail(res, 429, "Terlalu banyak request, coba lagi sebentar lagi.");
      }
      const username = String(url.searchParams.get("username") || url.searchParams.get("user") || "").trim();
      if (!username) return fail(res, 400, "Parameter username wajib diisi.");
      try {
        return okQ(await stalkthreads(username));
      } catch (err) {
        return fail(res, err.statusCode || 500, err.message || "Terjadi kesalahan di server.");
      }
    }
    if (url.pathname === "/stalker/instagram") {
      if (!allow(clientIP(req) + ":stalkig", 10, 60000)) {
        return fail(res, 429, "Terlalu banyak request, coba lagi sebentar lagi.");
      }
      const username = String(url.searchParams.get("username") || url.searchParams.get("user") || "").trim();
      if (!username) return fail(res, 400, "Parameter username wajib diisi.");
      try {
        return okQ(await stalkig(username));
      } catch (err) {
        return fail(res, err.statusCode || 500, err.message || "Terjadi kesalahan di server.");
      }
    }
    if (url.pathname === "/stalker/ff") {
      if (!allow(clientIP(req) + ":stalkff", 10, 60000)) {
        return fail(res, 429, "Terlalu banyak request, coba lagi sebentar lagi.");
      }
      const id = String(url.searchParams.get("id") || url.searchParams.get("uid") || "").trim();
      if (!id) return fail(res, 400, "Parameter id wajib diisi.");
      try {
        return okQ(await stalkgame.ff(id, url.searchParams.get("region") || "ID"));
      } catch (err) {
        return fail(res, err.statusCode || 500, err.message || "Terjadi kesalahan di server.");
      }
    }
    if (url.pathname === "/stalker/roblox") {
      if (!allow(clientIP(req) + ":stalkroblox", 10, 60000)) {
        return fail(res, 429, "Terlalu banyak request, coba lagi sebentar lagi.");
      }
      const username = String(url.searchParams.get("username") || url.searchParams.get("user") || url.searchParams.get("id") || "").trim();
      if (!username) return fail(res, 400, "Parameter username wajib diisi.");
      try {
        return okQ(await stalkroblox(username));
      } catch (err) {
        return fail(res, err.statusCode || 500, err.message || "Terjadi kesalahan di server.");
      }
    }
    if (url.pathname === "/stalker/ml") {
      if (!allow(clientIP(req) + ":stalkml", 10, 60000)) {
        return fail(res, 429, "Terlalu banyak request, coba lagi sebentar lagi.");
      }
      const id = String(url.searchParams.get("id") || url.searchParams.get("uid") || "").trim();
      const zone = String(url.searchParams.get("zone") || url.searchParams.get("zone_id") || url.searchParams.get("server") || "").trim();
      const username = String(url.searchParams.get("username") || url.searchParams.get("user") || "").trim();
      if (!id && !username) return fail(res, 400, "Parameter id wajib diisi. Contoh /stalker/ml?id=1725473274&zone=1234.");
      try {
        return okQ(await stalkml(id, zone, username));
      } catch (err) {
        return fail(res, err.statusCode || 500, err.message || "Terjadi kesalahan di server.");
      }
    }
    const shortRedirect = url.pathname.match(/^\/s\/([A-Za-z0-9-]{3,20})$/);
    if (shortRedirect) {
      const target = shortlink.resolve(shortRedirect[1]);
      if (!target) return fail(res, 404, "Shortlink tidak ditemukan.");
      res.writeHead(302, { Location: target, "Cache-Control": "no-store" });
      return res.end();
    }
    const rbgImage = url.pathname.match(/^\/tools\/removebg\/image\/([a-f0-9]+)\.png$/);
    if (rbgImage) {
      const file = removebg.outputFile(rbgImage[1]);
      if (!file) return fail(res, 404, "Gambar Remove BG tidak ditemukan atau sudah kedaluwarsa.");
      const stat = fs.statSync(file);
      res.writeHead(200, {
        "Content-Type": "image/png",
        "Content-Length": stat.size,
        "Cache-Control": "public, max-age=86400",
        "Content-Disposition": 'inline; filename="reycode-removebg.png"',
        "Access-Control-Allow-Origin": "*"
      });
      return fs.createReadStream(file).pipe(res);
    }
    const ytFile = url.pathname.match(/^\/download\/youtube\/file\/([a-f0-9]+)\.(mp4|mp3)$/);
    if (ytFile) {
      const file = youtube.outputFile(ytFile[1], ytFile[2]);
      if (!file) return fail(res, 404, "File hasil tidak ditemukan atau sudah kedaluwarsa.");
      const stat = fs.statSync(file);
      const type = ytFile[2] === "mp4" ? "video/mp4" : "audio/mpeg";
      const range = req.headers.range;
      const match = range && range.match(/bytes=(\d*)-(\d*)/);
      if (match) {
        const start = match[1] ? Number(match[1]) : Math.max(0, stat.size - Number(match[2] || 0));
        let end = match[2] && match[1] ? Math.min(Number(match[2]), stat.size - 1) : stat.size - 1;
        if (match[1]) end = Math.min(end, start + 2 * 1024 * 1024 - 1);
        if (start > end || start >= stat.size) {
          res.writeHead(416, { "Content-Range": "bytes */" + stat.size });
          return res.end();
        }
        res.writeHead(206, {
          "Content-Type": type,
          "Content-Length": end - start + 1,
          "Content-Range": "bytes " + start + "-" + end + "/" + stat.size,
          "Accept-Ranges": "bytes",
          "Cache-Control": "public, max-age=86400",
          "Content-Disposition": 'inline; filename="reycode-youtube.' + ytFile[2] + '"',
          "X-Accel-Buffering": "no",
          "Access-Control-Allow-Origin": "*"
        });
        return fs.createReadStream(file, { start, end }).pipe(res);
      }
      res.writeHead(200, {
        "Content-Type": type,
        "Content-Length": stat.size,
        "Accept-Ranges": "bytes",
        "Cache-Control": "public, max-age=86400",
        "Content-Disposition": 'inline; filename="reycode-youtube.' + ytFile[2] + '"',
        "X-Accel-Buffering": "no",
        "Access-Control-Allow-Origin": "*"
      });
      return fs.createReadStream(file).pipe(res);
    }
    const hdImage = url.pathname.match(/^\/tools\/hd\/image\/([a-f0-9]+)\.(jpg|png|webp)$/);
    if (hdImage) {
      const file = hd.outputFile(hdImage[1], hdImage[2]);
      if (!file) return fail(res, 404, "Gambar HD tidak ditemukan atau sudah kedaluwarsa.");
      const stat = fs.statSync(file);
      const type = hdImage[2] === "png" ? "image/png" : hdImage[2] === "webp" ? "image/webp" : "image/jpeg";
      res.writeHead(200, {
        "Content-Type": type,
        "Content-Length": stat.size,
        "Cache-Control": "public, max-age=86400",
        "Content-Disposition": 'inline; filename="reycode-hd.' + hdImage[2] + '"',
        "Access-Control-Allow-Origin": "*"
      });
      return fs.createReadStream(file).pipe(res);
    }
    const nbImage = url.pathname.match(/^\/canvas\/nanobanana\/image\/([a-f0-9]+)\.(jpg|png|webp)$/);
    if (nbImage) {
      const file = nanobanana.outputFile(nbImage[1], nbImage[2]);
      if (!file) return fail(res, 404, "Gambar NanoBanana tidak ditemukan atau sudah kedaluwarsa.");
      const stat = fs.statSync(file);
      const type = nbImage[2] === "png" ? "image/png" : nbImage[2] === "webp" ? "image/webp" : "image/jpeg";
      res.writeHead(200, {
        "Content-Type": type,
        "Content-Length": stat.size,
        "Cache-Control": "public, max-age=86400",
        "Content-Disposition": 'inline; filename="reycode-nanobanana.' + nbImage[2] + '"',
        "Access-Control-Allow-Origin": "*"
      });
      return fs.createReadStream(file).pipe(res);
    }

    const i2iImage = url.pathname.match(/^\/ai\/imgtoimg\/image\/([a-f0-9]+)\.(jpg|png|webp)$/);
    if (i2iImage) {
      const file = imgtoimg.outputFile(i2iImage[1], i2iImage[2]);
      if (!file) return fail(res, 404, "Gambar Img to Img tidak ditemukan atau sudah kedaluwarsa.");
      const stat = fs.statSync(file);
      const type = i2iImage[2] === "png" ? "image/png" : i2iImage[2] === "webp" ? "image/webp" : "image/jpeg";
      res.writeHead(200, {
        "Content-Type": type,
        "Content-Length": stat.size,
        "Cache-Control": "public, max-age=86400",
        "Content-Disposition": 'inline; filename="reycode-imgtoimg.' + i2iImage[2] + '"',
        "Access-Control-Allow-Origin": "*"
      });
      return fs.createReadStream(file).pipe(res);
    }
    const ktjImage = url.pathname.match(/^\/canvas\/ktj\/image\/([a-f0-9]+)\.png$/);
    if (ktjImage) {
      const file = ktj.outputFile(ktjImage[1]);
      if (!file) return fail(res, 404, "Gambar KTJ tidak ditemukan atau sudah kedaluwarsa.");
      const stat = fs.statSync(file);
      res.writeHead(200, {
        "Content-Type": "image/png",
        "Content-Length": stat.size,
        "Cache-Control": "public, max-age=86400",
        "Content-Disposition": 'inline; filename="reycode-ktj.png"',
        "Access-Control-Allow-Origin": "*"
      });
      return fs.createReadStream(file).pipe(res);
    }
    const fakecallImage = url.pathname.match(/^\/canvas\/fakecall\/image\/([a-f0-9]+)\.png$/);
    if (fakecallImage) {
      const file = fakecall.outputFile(fakecallImage[1]);
      if (!file) return fail(res, 404, "Gambar Fake Call tidak ditemukan atau sudah kedaluwarsa.");
      const stat = fs.statSync(file);
      res.writeHead(200, {
        "Content-Type": "image/png",
        "Content-Length": stat.size,
        "Cache-Control": "public, max-age=86400",
        "Content-Disposition": 'inline; filename="reycode-fakecall.png"',
        "Access-Control-Allow-Origin": "*"
      });
      return fs.createReadStream(file).pipe(res);
    }
    const igqcImage = url.pathname.match(/^\/canvas\/igqc\/image\/([a-f0-9]+)\.png$/);
    if (igqcImage) {
      const file = igqc.outputFile(igqcImage[1]);
      if (!file) return fail(res, 404, "Gambar IGQC tidak ditemukan atau sudah kedaluwarsa.");
      const stat = fs.statSync(file);
      res.writeHead(200, {
        "Content-Type": "image/png",
        "Content-Length": stat.size,
        "Cache-Control": "public, max-age=86400",
        "Content-Disposition": 'inline; filename="reycode-igqc.png"',
        "Access-Control-Allow-Origin": "*"
      });
      return fs.createReadStream(file).pipe(res);
    }
    const postigImage = url.pathname.match(/^\/canvas\/postig\/image\/([a-f0-9]+)\.png$/);
    if (postigImage) {
      const file = postig.outputFile(postigImage[1]);
      if (!file) return fail(res, 404, "Gambar Post IG tidak ditemukan atau sudah kedaluwarsa.");
      const stat = fs.statSync(file);
      res.writeHead(200, {
        "Content-Type": "image/png",
        "Content-Length": stat.size,
        "Cache-Control": "public, max-age=86400",
        "Content-Disposition": 'inline; filename="reycode-postig.png"',
        "Access-Control-Allow-Origin": "*"
      });
      return fs.createReadStream(file).pipe(res);
    }
    const ttqcImage = url.pathname.match(/^\/canvas\/ttqc\/image\/([a-f0-9]+)\.png$/);
    if (ttqcImage) {
      const file = ttqc.outputFile(ttqcImage[1]);
      if (!file) return fail(res, 404, "Gambar TTQC tidak ditemukan atau sudah kedaluwarsa.");
      const stat = fs.statSync(file);
      res.writeHead(200, {
        "Content-Type": "image/png",
        "Content-Length": stat.size,
        "Cache-Control": "public, max-age=86400",
        "Content-Disposition": 'inline; filename="reycode-ttqc.png"',
        "Access-Control-Allow-Origin": "*"
      });
      return fs.createReadStream(file).pipe(res);
    }
    const igstoryImage = url.pathname.match(/^\/canvas\/igstory\/image\/([a-f0-9]+)\.png$/);
    if (igstoryImage) {
      const file = igstory.outputFile(igstoryImage[1]);
      if (!file) return fail(res, 404, "Gambar IG Story tidak ditemukan atau sudah kedaluwarsa.");
      const stat = fs.statSync(file);
      res.writeHead(200, {
        "Content-Type": "image/png",
        "Content-Length": stat.size,
        "Cache-Control": "public, max-age=86400",
        "Content-Disposition": 'inline; filename="reycode-igstory.png"',
        "Access-Control-Allow-Origin": "*"
      });
      return fs.createReadStream(file).pipe(res);
    }
    const spotifyImage = url.pathname.match(/^\/canvas\/spotifycover\/image\/([a-f0-9]+)\.png$/);
    if (spotifyImage) {
      const file = spotifycover.outputFile(spotifyImage[1]);
      if (!file) return fail(res, 404, "Gambar Spotify Cover tidak ditemukan atau sudah kedaluwarsa.");
      const stat = fs.statSync(file);
      res.writeHead(200, {
        "Content-Type": "image/png",
        "Content-Length": stat.size,
        "Cache-Control": "public, max-age=86400",
        "Content-Disposition": 'inline; filename="reycode-spotifycover.png"',
        "Access-Control-Allow-Origin": "*"
      });
      return fs.createReadStream(file).pipe(res);
    }
    const profileYtImage = url.pathname.match(/^\/canvas\/profile-yt\/image\/([a-f0-9]+)\.png$/);
    if (profileYtImage) {
      const file = profileyt.outputFile(profileYtImage[1]);
      if (!file) return fail(res, 404, "Gambar Profile YT tidak ditemukan atau sudah kedaluwarsa.");
      const stat = fs.statSync(file);
      res.writeHead(200, {
        "Content-Type": "image/png",
        "Content-Length": stat.size,
        "Cache-Control": "public, max-age=86400",
        "Content-Disposition": 'inline; filename="reycode-profile-yt.png"',
        "Access-Control-Allow-Origin": "*"
      });
      return fs.createReadStream(file).pipe(res);
    }
    const posterFile = url.pathname.match(/^\/canvas\/posterlagu\/file\/([a-f0-9]+)\.(png|mp4)$/);
    if (posterFile) {
      const file = posterlagu.resultFile(posterFile[1], posterFile[2]);
      if (!file) return fail(res, 404, "Hasil Poster Lagu tidak ditemukan atau sudah kedaluwarsa.");
      const stat = fs.statSync(file);
      const type = posterFile[2] === "mp4" ? "video/mp4" : "image/png";
      const range = req.headers.range;
      const match = range && range.match(/bytes=(\d*)-(\d*)/);
      if (match && posterFile[2] === "mp4") {
        const start = match[1] ? Number(match[1]) : Math.max(0, stat.size - Number(match[2] || 0));
        let end = match[2] && match[1] ? Math.min(Number(match[2]), stat.size - 1) : stat.size - 1;
        if (match[1]) end = Math.min(end, start + 2 * 1024 * 1024 - 1);
        if (start > end || start >= stat.size) {
          res.writeHead(416, { "Content-Range": "bytes */" + stat.size });
          return res.end();
        }
        res.writeHead(206, { "Content-Type": type, "Content-Length": end - start + 1, "Content-Range": "bytes " + start + "-" + end + "/" + stat.size, "Accept-Ranges": "bytes", "Cache-Control": "public, max-age=86400", "Access-Control-Allow-Origin": "*" });
        return fs.createReadStream(file, { start, end }).pipe(res);
      }
      res.writeHead(200, { "Content-Type": type, "Content-Length": stat.size, "Accept-Ranges": "bytes", "Cache-Control": "public, max-age=86400", "Content-Disposition": 'inline; filename="reycode-posterlagu.' + posterFile[2] + '"', "Access-Control-Allow-Origin": "*" });
      return fs.createReadStream(file).pipe(res);
    }
    const posterStatus = url.pathname.match(/^\/canvas\/posterlagu\/([a-f0-9]+)$/);
    if (posterStatus) {
      const job = posterlagu.getJob(posterStatus[1]);
      if (!job) return fail(res, 404, "Job Poster Lagu tidak ditemukan atau sudah kedaluwarsa.");
      return ok(res, job);
    }
    const lirikFile = url.pathname.match(/^\/downloader\/lirikvid\/file\/([a-f0-9]+)\.mp4$/);
    if (lirikFile) {
      const file = lirikvid.resultFile(lirikFile[1]);
      if (!file) return fail(res, 404, "Hasil Lirikvid tidak ditemukan atau sudah kedaluwarsa.");
      const stat = fs.statSync(file);
      const range = req.headers.range;
      const match = range && range.match(/bytes=(\d*)-(\d*)/);
      if (match) {
        const start = match[1] ? Number(match[1]) : Math.max(0, stat.size - Number(match[2] || 0));
        let end = match[2] && match[1] ? Math.min(Number(match[2]), stat.size - 1) : stat.size - 1;
        if (match[1]) end = Math.min(end, start + 2 * 1024 * 1024 - 1);
        if (start > end || start >= stat.size) {
          res.writeHead(416, { "Content-Range": "bytes */" + stat.size });
          return res.end();
        }
        res.writeHead(206, { "Content-Type": "video/mp4", "Content-Length": end - start + 1, "Content-Range": "bytes " + start + "-" + end + "/" + stat.size, "Accept-Ranges": "bytes", "Cache-Control": "public, max-age=86400", "Access-Control-Allow-Origin": "*" });
        return fs.createReadStream(file, { start, end }).pipe(res);
      }
      res.writeHead(200, { "Content-Type": "video/mp4", "Content-Length": stat.size, "Accept-Ranges": "bytes", "Cache-Control": "public, max-age=86400", "Content-Disposition": 'inline; filename="reycode-lirikvid.mp4"', "Access-Control-Allow-Origin": "*" });
      return fs.createReadStream(file).pipe(res);
    }
    const lirikStatus = url.pathname.match(/^\/downloader\/lirikvid\/([a-f0-9]+)$/);
    if (lirikStatus) {
      const job = lirikvid.getJob(lirikStatus[1]);
      if (!job) return fail(res, 404, "Job Lirikvid tidak ditemukan atau sudah kedaluwarsa.");
      return ok(res, job);
    }
    const memeFile = url.pathname.match(/^\/canvas\/meme-hamburger\/file\/([a-f0-9]+)\.mp4$/);
    if (memeFile) {
      const file = memehamburger.resultFile(memeFile[1]);
      if (!file) return fail(res, 404, "Hasil Meme Hamburger tidak ditemukan atau sudah kedaluwarsa.");
      const stat = fs.statSync(file);
      const range = req.headers.range;
      const match = range && range.match(/bytes=(\d*)-(\d*)/);
      if (match) {
        const start = match[1] ? Number(match[1]) : Math.max(0, stat.size - Number(match[2] || 0));
        let end = match[2] && match[1] ? Math.min(Number(match[2]), stat.size - 1) : stat.size - 1;
        if (match[1]) end = Math.min(end, start + 2 * 1024 * 1024 - 1);
        if (start > end || start >= stat.size) {
          res.writeHead(416, { "Content-Range": "bytes */" + stat.size });
          return res.end();
        }
        res.writeHead(206, { "Content-Type": "video/mp4", "Content-Length": end - start + 1, "Content-Range": "bytes " + start + "-" + end + "/" + stat.size, "Accept-Ranges": "bytes", "Cache-Control": "public, max-age=86400", "Access-Control-Allow-Origin": "*" });
        return fs.createReadStream(file, { start, end }).pipe(res);
      }
      res.writeHead(200, { "Content-Type": "video/mp4", "Content-Length": stat.size, "Accept-Ranges": "bytes", "Cache-Control": "public, max-age=86400", "Content-Disposition": 'inline; filename="reycode-meme-hamburger.mp4"', "Access-Control-Allow-Origin": "*" });
      return fs.createReadStream(file).pipe(res);
    }
    const memeStatus = url.pathname.match(/^\/canvas\/meme-hamburger\/([a-f0-9]+)$/);
    if (memeStatus) {
      const job = memehamburger.getJob(memeStatus[1]);
      if (!job) return fail(res, 404, "Job Meme Hamburger tidak ditemukan atau sudah kedaluwarsa.");
      return ok(res, job);
    }
    const carImage = url.pathname.match(/^\/canvas\/cardisplay\/image\/([a-f0-9]+)\.png$/);
    if (carImage) {
      const file = cardisplay.outputFile(carImage[1]);
      if (!file) return fail(res, 404, "Gambar cardisplay tidak ditemukan atau sudah kedaluwarsa.");
      const stat = fs.statSync(file);
      res.writeHead(200, {
        "Content-Type": "image/png",
        "Content-Length": stat.size,
        "Cache-Control": "public, max-age=86400",
        "Access-Control-Allow-Origin": "*"
      });
      return fs.createReadStream(file).pipe(res);
    }
    const camImage = url.pathname.match(/^\/canvas\/camqc\/image\/([a-f0-9]+)\.png$/);
    if (camImage) {
      const file = camqc.outputFile(camImage[1]);
      if (!file) return fail(res, 404, "Gambar camqc tidak ditemukan atau sudah kedaluwarsa.");
      const stat = fs.statSync(file);
      res.writeHead(200, {
        "Content-Type": "image/png",
        "Content-Length": stat.size,
        "Cache-Control": "public, max-age=86400",
        "Access-Control-Allow-Origin": "*"
      });
      return fs.createReadStream(file).pipe(res);
    }
    const tvImage = url.pathname.match(/^\/canvas\/tvqc\/image\/([a-f0-9]+)\.png$/);
    if (tvImage) {
      const file = tvqc.outputFile(tvImage[1]);
      if (!file) return fail(res, 404, "Gambar tvqc tidak ditemukan atau sudah kedaluwarsa.");
      const stat = fs.statSync(file);
      res.writeHead(200, {
        "Content-Type": "image/png",
        "Content-Length": stat.size,
        "Cache-Control": "public, max-age=86400",
        "Access-Control-Allow-Origin": "*"
      });
      return fs.createReadStream(file).pipe(res);
    }
    const pixelImage = url.pathname.match(/^\/canvas\/pixeltext\/image\/([a-f0-9]+)\.png$/);
    if (pixelImage) {
      const file = pixeltext.outputFile(pixelImage[1]);
      if (!file) return fail(res, 404, "Gambar pixeltext tidak ditemukan atau sudah kedaluwarsa.");
      const stat = fs.statSync(file);
      res.writeHead(200, {
        "Content-Type": "image/png",
        "Content-Length": stat.size,
        "Cache-Control": "public, max-age=86400",
        "Access-Control-Allow-Origin": "*"
      });
      return fs.createReadStream(file).pipe(res);
    }
    const ffImage = url.pathname.match(/^\/canvas\/fakeff\/image\/([a-f0-9]+)\.png$/);
    if (ffImage) {
      const file = fakeff.outputFile(ffImage[1]);
      if (!file) return fail(res, 404, "Gambar fakeff tidak ditemukan atau sudah kedaluwarsa.");
      const stat = fs.statSync(file);
      res.writeHead(200, {
        "Content-Type": "image/png",
        "Content-Length": stat.size,
        "Cache-Control": "public, max-age=86400",
        "Access-Control-Allow-Origin": "*"
      });
      return fs.createReadStream(file).pipe(res);
    }
    const lyricVideo = url.pathname.match(/^\/(?:canvas|tools)\/lyricdev\/video\/([a-f0-9]+)(?:\/hasil\.mp4|\.mp4)$/);
    if (lyricVideo) {
      const file = lyricdev.outputFile(lyricVideo[1]);
      if (!file) return fail(res, 404, "Video lyricdev tidak ditemukan atau sudah kedaluwarsa.");
      const stat = fs.statSync(file);
      const range = req.headers.range;
      const match = range && range.match(/bytes=(\d*)-(\d*)/);
      if (match) {
        const start = match[1] ? Number(match[1]) : Math.max(0, stat.size - Number(match[2] || 0));
        let end = match[2] && match[1] ? Math.min(Number(match[2]), stat.size - 1) : stat.size - 1;
        if (match[1]) end = Math.min(end, start + 2 * 1024 * 1024 - 1);
        if (start > end || start >= stat.size) {
          res.writeHead(416, { "Content-Range": "bytes */" + stat.size });
          return res.end();
        }
        res.writeHead(206, {
          "Content-Type": "video/mp4",
          "Content-Length": end - start + 1,
          "Content-Range": "bytes " + start + "-" + end + "/" + stat.size,
          "Accept-Ranges": "bytes",
          "Cache-Control": "public, max-age=86400",
          "Content-Disposition": 'inline; filename="hasil.mp4"',
          "X-Accel-Buffering": "no",
          "Access-Control-Allow-Origin": "*"
        });
        return fs.createReadStream(file, { start, end }).pipe(res);
      }
      res.writeHead(200, {
        "Content-Type": "video/mp4",
        "Content-Length": stat.size,
        "Accept-Ranges": "bytes",
        "Cache-Control": "public, max-age=86400",
        "Content-Disposition": 'inline; filename="hasil.mp4"',
        "X-Accel-Buffering": "no",
        "Access-Control-Allow-Origin": "*"
      });
      return fs.createReadStream(file).pipe(res);
    }
    const lyricJob = url.pathname.match(/^\/(?:canvas|tools)\/lyricdev\/([a-f0-9]+)$/);
    if (lyricJob) {
      const job = lyricdev.getJob(lyricJob[1]);
      if (!job) return fail(res, 404, "Job lyricdev tidak ditemukan atau sudah kedaluwarsa.");
      if (job.status === "error") return sendJSON(res, 502, { status: false, creator: "ReyCode", message: job.message, result: job });
      return ok(res, job);
    }
    return fail(res, 404, "Endpoint tidak ditemukan. Buka /docs untuk dokumentasi.");
  } catch {
    return fail(res, 500, "Terjadi kesalahan di server.");
  }
});

server.listen(config.port, config.host, () => {
  console.log("ReyCode API running di " + config.host + ":" + config.port);
});
