const fs = require("fs");
const path = require("path");

const dataFile = path.join(__dirname, "..", "database", "snippets.json");
const seed = [
  {
    slug: "pixeltext",
    title: "pixeltext.js",
    description: "Render teks pixel mosaic LED glitch RGB, auto-wrap dan margin aman. Pakai endpoint ReyCode, tinggal ganti teksnya.",
    category: "Canvas",
    language: "JavaScript",
    ext: ".js",
    tags: ["canvas", "pixel", "teks", "led"],
    code: "const APIKEY = \"ISI_APIKEY_KAMU\";\n\nasync function pixeltext(text) {\n  const url = \"https://restapi.reycode.loc.cc/canvas/pixeltext?text=\" + encodeURIComponent(text);\n  const res = await fetch(url, { headers: { \"x-api-key\": APIKEY } });\n  const json = await res.json();\n  if (!json.status) throw new Error(json.message);\n  return json.result;\n}\n\npixeltext(\"SELAYAKNYA|PEMUDA SAJA|BERDUIT DAN|BERSENANG SENANG\")\n  .then(console.log)\n  .catch(console.error);",
    createdAt: "2027-01-01T11:25:00.000Z",
    updatedAt: "2027-01-01T11:25:00.000Z"
  },
  {
    slug: "lirikvid",
    title: "lirikvid.js",
    description: "Video lirik sinkron dari judul lagu, romanisasi aksara asing ke Latin. Job async, polling sampai done.",
    category: "Downloader",
    language: "JavaScript",
    ext: ".js",
    tags: ["lirik", "video", "lagu", "downloader"],
    code: "const APIKEY = \"ISI_APIKEY_KAMU\";\nconst BASE = \"https://restapi.reycode.loc.cc\";\n\nasync function lirikvid(query) {\n  const start = await fetch(BASE + \"/downloader/lirikvid?query=\" + encodeURIComponent(query), {\n    headers: { \"x-api-key\": APIKEY }\n  });\n  const job = await start.json();\n  if (!job.status) throw new Error(job.message);\n  while (true) {\n    const check = await fetch(BASE + job.result.statusUrl, { headers: { \"x-api-key\": APIKEY } });\n    const status = await check.json();\n    if (status.result.status === \"done\") return status.result;\n    if (status.result.status === \"error\") throw new Error(status.result.message || \"Render gagal\");\n    await new Promise((resolve) => setTimeout(resolve, 5000));\n  }\n}\n\nlirikvid(\"perfect ed sheeran\").then(console.log).catch(console.error);",
    createdAt: "2027-01-01T11:20:00.000Z",
    updatedAt: "2027-01-01T11:20:00.000Z"
  },
  {
    slug: "camqc",
    title: "camqc.js",
    description: "Canvas quote ala kamera HP, teks multi-baris pakai pemisah |.",
    category: "Canvas",
    language: "JavaScript",
    ext: ".js",
    tags: ["canvas", "quote", "kamera"],
    code: "const APIKEY = \"ISI_APIKEY_KAMU\";\n\nasync function camqc(text) {\n  const url = \"https://restapi.reycode.loc.cc/canvas/camqc?text=\" + encodeURIComponent(text);\n  const res = await fetch(url, { headers: { \"x-api-key\": APIKEY } });\n  const json = await res.json();\n  if (!json.status) throw new Error(json.message);\n  return json.result;\n}\n\ncamqc(\"halo dunia|dari ReyCode\").then(console.log).catch(console.error);",
    createdAt: "2026-12-31T16:00:00.000Z",
    updatedAt: "2026-12-31T16:00:00.000Z"
  },
  {
    slug: "tempmail",
    title: "tempmail.js",
    description: "Buat email sementara dan cek inbox masuk dari bot atau script.",
    category: "Tools",
    language: "JavaScript",
    ext: ".js",
    tags: ["email", "tempmail", "inbox", "tools"],
    code: "const APIKEY = \"ISI_APIKEY_KAMU\";\nconst BASE = \"https://restapi.reycode.loc.cc/tools/tempmail\";\n\nasync function tempmail(action, extra) {\n  const params = new URLSearchParams({ action, ...(extra || {}) });\n  const res = await fetch(BASE + \"?\" + params, { headers: { \"x-api-key\": APIKEY } });\n  const json = await res.json();\n  if (!json.status) throw new Error(json.message);\n  return json.result;\n}\n\nconst mail = await tempmail(\"create\");\nconsole.log(mail);\nconst inbox = await tempmail(\"inbox\", { email: mail.email });\nconsole.log(inbox);",
    createdAt: "2026-12-30T10:00:00.000Z",
    updatedAt: "2026-12-30T10:00:00.000Z"
  },
  {
    slug: "shortlink",
    title: "shortlink.mjs",
    description: "Pemendek link dengan statistik klik per tautan.",
    category: "Tools",
    language: "JavaScript",
    ext: ".mjs",
    tags: ["shortlink", "link", "tools"],
    code: "const APIKEY = \"ISI_APIKEY_KAMU\";\nconst BASE = \"https://restapi.reycode.loc.cc/tools/shortlink\";\n\nexport async function shorten(url, custom) {\n  const res = await fetch(BASE, {\n    method: \"POST\",\n    headers: { \"Content-Type\": \"application/json\", \"x-api-key\": APIKEY },\n    body: JSON.stringify({ url, custom })\n  });\n  const json = await res.json();\n  if (!json.status) throw new Error(json.message);\n  return json.result;\n}\n\nexport async function stats(code) {\n  const res = await fetch(BASE + \"?code=\" + encodeURIComponent(code), {\n    headers: { \"x-api-key\": APIKEY }\n  });\n  const json = await res.json();\n  if (!json.status) throw new Error(json.message);\n  return json.result;\n}",
    createdAt: "2026-12-28T10:00:00.000Z",
    updatedAt: "2026-12-28T10:00:00.000Z"
  },
  {
    slug: "nokos-order",
    title: "nokos-order.js",
    description: "Contoh alur order nomor virtual + polling OTP. Isi apikey provider kamu sendiri di .env, jangan taruh di kode publik.",
    category: "Tools",
    language: "JavaScript",
    ext: ".js",
    tags: ["nokos", "otp", "nomor virtual"],
    code: "const APIKEY = process.env.NOKOS_APIKEY;\nconst BASE = \"https://ISI_DOMAIN_PROVIDER_KAMU\";\n\nasync function order(service, country) {\n  const res = await fetch(BASE + \"/order?service=\" + service + \"&country=\" + country, {\n    headers: { Authorization: \"Bearer \" + APIKEY }\n  });\n  const json = await res.json();\n  if (!json.status) throw new Error(json.message || \"Order gagal\");\n  return json.result;\n}\n\nasync function pollOtp(id, timeoutMs) {\n  const start = Date.now();\n  while (Date.now() - start < (timeoutMs || 300000)) {\n    const res = await fetch(BASE + \"/status?id=\" + id, {\n      headers: { Authorization: \"Bearer \" + APIKEY }\n    });\n    const json = await res.json();\n    if (json.result && json.result.otp) return json.result.otp;\n    await new Promise((resolve) => setTimeout(resolve, 8000));\n  }\n  throw new Error(\"OTP tidak masuk, batalkan order biar saldo balik\");\n}",
    createdAt: "2026-12-29T10:00:00.000Z",
    updatedAt: "2026-12-29T10:00:00.000Z"
  }
];

let items = null;
function load() {
  if (items) return items;
  try {
    const parsed = JSON.parse(fs.readFileSync(dataFile, "utf8"));
    items = Array.isArray(parsed) ? parsed : Array.isArray(parsed.snippets) ? parsed.snippets : [];
  } catch {
    items = seed.map((item) => ({ ...item }));
    save();
  }
  return items;
}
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
      const haystack = (item.title + " " + item.description + " " + item.category + " " + (item.tags || []).join(" ")).toLowerCase();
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
    const item = list.find((entry) => entry.slug === detailMatch[1]);
    if (!item) return fail(res, 404, "Snippet tidak ditemukan.");
    const related = list.filter((entry) => entry.category === item.category && entry.slug !== item.slug).slice(0, 3).map((entry) => publicItem(entry, false));
    return ok(res, { snippet: publicItem(item, true), related });
  }
  const rawMatch = url.pathname.match(/^\/snippets\/([a-z0-9-]+)\/raw$/);
  if (rawMatch && req.method === "GET") {
    const item = list.find((entry) => entry.slug === rawMatch[1]);
    if (!item) return fail(res, 404, "Snippet tidak ditemukan.");
    res.writeHead(200, { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-cache" });
    return res.end(String(item.code || ""));
  }
  const downloadMatch = url.pathname.match(/^\/snippets\/([a-z0-9-]+)\/download$/);
  if (downloadMatch && req.method === "GET") {
    const item = list.find((entry) => entry.slug === downloadMatch[1]);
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
      save();
      return ok(res, { snippet: publicItem(cleaned.item, true), message: "Snippet diperbarui." });
    }
    return fail(res, 405, "Method tidak didukung.");
  }
  return fail(res, 404, "Snippet tidak ditemukan.");
}

module.exports = { handle, load };
