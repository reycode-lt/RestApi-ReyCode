const fs = require("fs");
const crypto = require("crypto");
const path = require("path");

const dataFile = path.join(__dirname, "..", "database", "snippets.json");
const seedDir = path.join(__dirname, "snippets-seed");
function seedCode(file) {
  return fs.readFileSync(path.join(seedDir, file), "utf8");
}
const seed = [
  {
    slug: "pixeltext",
    title: "pixeltext.js",
    description: "Source renderer teks pixel mosaic LED glitch RGB. Auto-wrap, margin aman, font Anton auto-download. Install @napi-rs/canvas, langsung jalan.",
    category: "Canvas",
    language: "JavaScript",
    ext: ".js",
    tags: ["canvas", "pixel", "teks", "led", "renderer"],
    code: seedCode("pixeltext.js"),
    createdAt: "2027-01-01T11:25:00.000Z",
    updatedAt: "2027-01-01T14:36:00.000Z"
  },
  {
    slug: "lirikvid",
    title: "lirikvid.js",
    description: "Source lengkap video lirik sinkron: audio YouTube/SoundCloud, lirik LRCLIB, romanisasi aksara asing, render ffmpeg. Credit Revinza.",
    category: "Downloader",
    language: "JavaScript",
    ext: ".js",
    tags: ["lirik", "video", "lagu", "downloader", "ffmpeg"],
    code: seedCode("lirikvid.js"),
    createdAt: "2027-01-01T11:20:00.000Z",
    updatedAt: "2027-01-01T14:36:00.000Z"
  },
  {
    slug: "camqc",
    title: "camqc.js",
    description: "Source renderer quote ala LCD kamera digicam retro 736x927. Font dan template auto-download. Credit Napoleon-Fibonacci + Ditzzx-vibecoder.",
    category: "Canvas",
    language: "JavaScript",
    ext: ".js",
    tags: ["canvas", "quote", "kamera", "renderer"],
    code: seedCode("camqc.js"),
    createdAt: "2026-12-31T16:00:00.000Z",
    updatedAt: "2027-01-01T14:36:00.000Z"
  },
  {
    slug: "tvqc",
    title: "tvqc.js",
    description: "Source renderer quote ala TV CRT retro 736x981, font Jersey 20 auto-download. Credit google/fonts.",
    category: "Canvas",
    language: "JavaScript",
    ext: ".js",
    tags: ["canvas", "quote", "tv", "retro", "renderer"],
    code: seedCode("tvqc.js"),
    createdAt: "2026-12-31T16:05:00.000Z",
    updatedAt: "2027-01-01T14:36:00.000Z"
  },
  {
    slug: "tempmail",
    title: "tempmail.js",
    description: "Source email sementara: buat alamat, cek inbox, baca mail, daftar domain. Tanpa dependency, Node.js 18+.",
    category: "Tools",
    language: "JavaScript",
    ext: ".js",
    tags: ["email", "tempmail", "inbox", "tools"],
    code: seedCode("tempmail.js"),
    createdAt: "2026-12-30T10:00:00.000Z",
    updatedAt: "2027-01-01T14:36:00.000Z"
  },
  {
    slug: "shortlink",
    title: "shortlink.js",
    description: "Source pemendek link lengkap: validasi URL anti SSRF, custom code, statistik klik, simpan JSON. Ganti BASE_URL dengan domain kamu.",
    category: "Tools",
    language: "JavaScript",
    ext: ".js",
    tags: ["shortlink", "link", "tools"],
    code: seedCode("shortlink.js"),
    createdAt: "2026-12-28T10:00:00.000Z",
    updatedAt: "2027-01-01T14:36:00.000Z"
  }
];

let items = null;
function load() {
  if (items) return items;
  try {
    const parsed = JSON.parse(fs.readFileSync(dataFile, "utf8"));
    items = Array.isArray(parsed) ? parsed : Array.isArray(parsed.snippets) ? parsed.snippets : [];
    let migrated = false;
    const oldSeedSet = items.some((item) => String(item.code || "").includes("ISI_APIKEY_KAMU") || String(item.code || "").includes("ISI_DOMAIN_PROVIDER_KAMU"));
    for (const fresh of seed) {
      const index = items.findIndex((item) => item.slug === fresh.slug);
      if (index === -1 && oldSeedSet) {
        items.push({ ...fresh });
        migrated = true;
      } else if (index !== -1 && String(items[index].code || "").includes("ISI_APIKEY_KAMU")) {
        items[index] = { ...fresh, createdAt: items[index].createdAt || fresh.createdAt };
        migrated = true;
      }
    }
    const nokosIndex = items.findIndex((item) => item.slug === "nokos-order" && String(item.code || "").includes("ISI_DOMAIN_PROVIDER_KAMU"));
    if (nokosIndex !== -1) {
      items.splice(nokosIndex, 1);
      migrated = true;
    }
    if (ensureIds()) migrated = true;
    if (migrated) save();
  } catch {
    items = seed.map((item) => ({ ...item }));
    ensureIds();
    save();
  }
  return items;
}
function randomCode() {
  const chars = "abcdefghjkmnpqrstuvwxyz23456789";
  let out = "";
  for (const byte of crypto.randomBytes(6)) out += chars[byte % chars.length];
  return out;
}
function ensureIds() {
  let changed = false;
  const usedCodes = new Set(items.map((item) => item.shareCode).filter(Boolean));
  let maxNo = items.reduce((max, item) => Math.max(max, Number(item.no) || 0), 0);
  const ordered = [...items].sort((a, b) => Date.parse(a.createdAt || 0) - Date.parse(b.createdAt || 0));
  for (const item of ordered) {
    if (!Number(item.no)) { item.no = ++maxNo; changed = true; }
    if (!item.shareCode || [...items].filter((entry) => entry.shareCode === item.shareCode).length > 1 && items.find((entry) => entry.shareCode === item.shareCode) !== item) {
      let code = randomCode();
      while (usedCodes.has(code)) code = randomCode();
      item.shareCode = code;
      usedCodes.add(code);
      changed = true;
    }
    const id = item.no + "-" + item.shareCode;
    if (item.id !== id) { item.id = id; changed = true; }
  }
  return changed;
}
function findItem(key) {
  return list0().find((entry) => entry.id === key || entry.slug === key);
}
function list0() { return load(); }

function save() {
  fs.mkdirSync(path.dirname(dataFile), { recursive: true });
  const tmp = dataFile + ".tmp";
  fs.writeFileSync(tmp, JSON.stringify(items, null, 2));
  fs.renameSync(tmp, dataFile);
}
function slugify(value) {
  return String(value || "").toLowerCase().replace(/\.[a-z0-9]+$/i, "").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 60) || "snippet";
}
function publicItem(item, full) {
  const code = String(item.code || "");
  const result = {
    id: item.id,
    no: item.no,
    shareCode: item.shareCode,
    url: "/snippets/" + item.id,
    slug: item.slug,
    title: item.title,
    description: item.description || "",
    category: item.category || "Tools",
    language: item.language || "JavaScript",
    ext: item.ext || ".js",
    tags: Array.isArray(item.tags) ? item.tags : [],
    size: Buffer.byteLength(code),
    lines: code ? code.split("\n").length : 0,
    preview: code.split("\n").slice(0, 5).join("\n"),
    createdAt: item.createdAt,
    updatedAt: item.updatedAt
  };
  if (full) result.code = code;
  return result;
}
function readBody(req, limit) {
  return new Promise((resolve) => {
    const chunks = [];
    let total = 0;
    req.on("data", (chunk) => {
      total += chunk.length;
      if (total > (limit || 262144)) {
        req.destroy();
        return resolve(null);
      }
      chunks.push(chunk);
    });
    req.on("end", () => {
      try {
        resolve(JSON.parse(Buffer.concat(chunks).toString("utf8") || "{}"));
      } catch {
        resolve(null);
      }
    });
    req.on("error", () => resolve(null));
  });
}
function cleanInput(body, existing) {
  const title = String(body.title || "").trim().slice(0, 80);
  const code = String(body.code || "");
  if (!title) return { error: "Judul snippet wajib diisi." };
  if (!code.trim()) return { error: "Kode snippet wajib diisi." };
  if (code.length > 200000) return { error: "Kode terlalu panjang, maksimal 200 KB." };
  const extMatch = title.match(/(\.[a-z0-9]+)$/i);
  const ext = String(body.ext || (extMatch ? extMatch[1] : ".js")).trim().toLowerCase().slice(0, 10);
  const tags = Array.isArray(body.tags) ? body.tags : String(body.tags || "").split(",");
  return {
    item: {
      id: existing ? existing.id : undefined,
      no: existing ? existing.no : undefined,
      shareCode: existing ? existing.shareCode : undefined,
      slug: existing ? existing.slug : slugify(body.slug || title),
      title,
      description: String(body.description || "").trim().slice(0, 300),
      category: String(body.category || "Tools").trim().slice(0, 40) || "Tools",
      language: String(body.language || "JavaScript").trim().slice(0, 40) || "JavaScript",
      ext: ext.startsWith(".") ? ext : "." + ext,
      tags: tags.map((tag) => String(tag).trim().toLowerCase().slice(0, 30)).filter(Boolean).slice(0, 10),
      code,
      createdAt: existing ? existing.createdAt : new Date().toISOString(),
      updatedAt: new Date().toISOString()
    }
  };
}

async function handle(req, res, url, auth, ok, fail) {
  const list = load();
  if (url.pathname === "/api/snippets" && req.method === "GET") {
    const q = String(url.searchParams.get("q") || "").trim().toLowerCase();
    const cat = String(url.searchParams.get("cat") || "Semua");
    const sort = String(url.searchParams.get("sort") || "newest");
    let result = list.filter((item) => {
      const haystack = ((item.id || "") + " " + (item.no || "") + " " + item.title + " " + item.description + " " + item.category + " " + (item.tags || []).join(" ")).toLowerCase();
      return (cat === "Semua" || item.category === cat) && (!q || haystack.includes(q));
    });
    if (sort === "oldest") result.sort((a, b) => Date.parse(a.createdAt) - Date.parse(b.createdAt));
    else if (sort === "title") result.sort((a, b) => a.title.localeCompare(b.title));
    else result.sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
    const categories = {};
    for (const item of list) categories[item.category] = (categories[item.category] || 0) + 1;
    return ok(res, {
      total: list.length,
      totalCategories: Object.keys(categories).length,
      categories,
      snippets: result.map((item) => publicItem(item, false))
    });
  }
  const detailMatch = url.pathname.match(/^\/api\/snippets\/([a-z0-9-]+)$/);
  if (detailMatch && req.method === "GET") {
    const item = list.find((entry) => entry.id === detailMatch[1] || entry.slug === detailMatch[1]);
    if (!item) return fail(res, 404, "Snippet tidak ditemukan.");
    const related = list.filter((entry) => entry.category === item.category && entry.id !== item.id).slice(0, 3).map((entry) => publicItem(entry, false));
    return ok(res, { snippet: publicItem(item, true), related });
  }
  const rawMatch = url.pathname.match(/^\/snippets\/([a-z0-9-]+)\/raw$/);
  if (rawMatch && req.method === "GET") {
    const item = list.find((entry) => entry.id === rawMatch[1] || entry.slug === rawMatch[1]);
    if (!item) return fail(res, 404, "Snippet tidak ditemukan.");
    res.writeHead(200, { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-cache" });
    return res.end(String(item.code || ""));
  }
  const downloadMatch = url.pathname.match(/^\/snippets\/([a-z0-9-]+)\/download$/);
  if (downloadMatch && req.method === "GET") {
    const item = list.find((entry) => entry.id === downloadMatch[1] || entry.slug === downloadMatch[1]);
    if (!item) return fail(res, 404, "Snippet tidak ditemukan.");
    const filename = item.title.replace(/[^a-zA-Z0-9._-]/g, "-");
    res.writeHead(200, {
      "Content-Type": "text/plain; charset=utf-8",
      "Content-Disposition": "attachment; filename=\"" + filename + "\"",
      "Cache-Control": "no-cache"
    });
    return res.end(String(item.code || ""));
  }
  if (url.pathname.startsWith("/api/owner/snippets")) {
    const user = auth.sessionUser(req);
    if (!user) return fail(res, 401, "Login dulu yaa.");
    if (!auth.isOwnerEmail(user.email)) return fail(res, 403, "Panel owner khusus pemilik situs.");
    if (url.pathname === "/api/owner/snippets" && req.method === "GET") {
      return ok(res, { snippets: list.map((item) => publicItem(item, true)) });
    }
    if (url.pathname === "/api/owner/snippets" && req.method === "POST") {
      const body = await readBody(req);
      if (!body) return fail(res, 400, "Data tidak valid.");
      const cleaned = cleanInput(body, null);
      if (cleaned.error) return fail(res, 400, cleaned.error);
      let slug = cleaned.item.slug;
      let counter = 2;
      while (list.some((entry) => entry.slug === slug)) slug = cleaned.item.slug + "-" + counter++;
      cleaned.item.slug = slug;
      list.unshift(cleaned.item);
      ensureIds();
      save();
      return ok(res, { snippet: publicItem(cleaned.item, true), message: "Snippet ditambahkan." });
    }
    const ownerMatch = url.pathname.match(/^\/api\/owner\/snippets\/([a-z0-9-]+)$/);
    if (ownerMatch && req.method === "POST") {
      const index = list.findIndex((entry) => entry.slug === ownerMatch[1]);
      if (index === -1) return fail(res, 404, "Snippet tidak ditemukan.");
      const body = await readBody(req);
      if (!body) return fail(res, 400, "Data tidak valid.");
      if (body.action === "delete") {
        const removed = list.splice(index, 1)[0];
        save();
        return ok(res, { message: "Snippet " + removed.title + " dihapus." });
      }
      const cleaned = cleanInput(body, list[index]);
      if (cleaned.error) return fail(res, 400, cleaned.error);
      list[index] = cleaned.item;
      ensureIds();
      save();
      return ok(res, { snippet: publicItem(cleaned.item, true), message: "Snippet diperbarui." });
    }
    return fail(res, 405, "Method tidak didukung.");
  }
  return fail(res, 404, "Snippet tidak ditemukan.");
}

module.exports = { handle, load, findItem };
