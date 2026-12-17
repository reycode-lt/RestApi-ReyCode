const http = require("http");
const fs = require("fs");
const path = require("path");
const config = require("./config");
const tiktok = require("./scrape/tiktok");

const startTime = Date.now();
const hits = new Map();
const indexHTML = fs.readFileSync(path.join(__dirname, "public", "index.html"), "utf8");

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

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, config.baseUrl);
  try {
    if (url.pathname === "/" || url.pathname === "/docs") {
      res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
      return res.end(indexHTML);
    }
    if (url.pathname === "/status") {
      return ok(res, {
        name: "ReyCode API",
        version: "1.0.0",
        uptime: Math.floor((Date.now() - startTime) / 1000),
        baseUrl: config.baseUrl,
        docs: config.baseUrl + "/docs",
        endpoints: ["GET /download/tiktok?url=", "GET /status"]
      });
    }
    if (url.pathname === "/download/tiktok") {
      if (!allow(clientIP(req), 30, 60000)) {
        return fail(res, 429, "Terlalu banyak request, coba lagi sebentar lagi.");
      }
      const raw = String(url.searchParams.get("url") || "").trim();
      if (!raw) return fail(res, 400, "Parameter url wajib diisi.");
      try {
        return ok(res, await tiktok(raw));
      } catch (err) {
        return fail(res, err.statusCode || 500, err.message || "Terjadi kesalahan di server.");
      }
    }
    return fail(res, 404, "Endpoint tidak ditemukan. Buka /docs untuk dokumentasi.");
  } catch {
    return fail(res, 500, "Terjadi kesalahan di server.");
  }
});

server.listen(config.port, config.host, () => {
  console.log("ReyCode API running di " + config.host + ":" + config.port);
});
