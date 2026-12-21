const axios = require("axios");
const BASE = "https://templateviral.web.id";
const headers = { "User-Agent": "Mozilla/5.0", "Accept-Language": "id-ID,id;q=0.9" };
function fail(statusCode, message) {
  const err = new Error(message);
  err.statusCode = statusCode;
  return err;
}
function decodeHtml(value) {
  return String(value || "").replace(/&amp;/g, "&").replace(/&quot;/g, '"').replace(/&#x27;|&#39;/g, "'").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/\s+/g, " ").trim();
}
function stripTags(value) {
  return decodeHtml(String(value || "").replace(/<[^>]*>/g, " "));
}
function meta(html, name) {
  const esc = name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const m = String(html || "").match(new RegExp("<meta[^>]+(?:property|name)=\"" + esc + "\"[^>]+content=\"([^\"]*)\"", "i")) || String(html || "").match(new RegExp("<meta[^>]+content=\"([^\"]*)\"[^>]+(?:property|name)=\"" + esc + "\"", "i"));
  return m ? decodeHtml(m[1]) : null;
}
async function fetchPage(path) {
  let res;
  try {
    res = await axios.get(BASE + path, { timeout: 20000, validateStatus: () => true, headers });
  } catch {
    throw fail(502, "Gagal mengambil data Template Viral, coba lagi sebentar lagi.");
  }
  if (!res || res.status !== 200 || typeof res.data !== "string") throw fail(502, "Template Viral lagi tidak bisa diakses, coba lagi sebentar lagi.");
  return res.data;
}
function parseList(html, category) {
  const items = [];
  const seen = new Set();
  const re = /<a\s+href="\/id\/t\/(\d+)"[^>]*>([\s\S]*?)<\/a>/gi;
  let m;
  while ((m = re.exec(html))) {
    const id = m[1];
    if (seen.has(id)) continue;
    seen.add(id);
    const title = stripTags(m[2]);
    if (!title) continue;
    const url = BASE + "/id/t/" + id;
    items.push({ id, title, category: category || null, url, editUrl: url, cover: null, preview: null, description: null });
  }
  return items;
}
async function detail(item) {
  try {
    const html = await fetchPage("/id/t/" + item.id);
    const description = meta(html, "description") || meta(html, "og:description");
    const ogTitle = meta(html, "og:title") || "";
    let category = item.category;
    if (!category) {
      if (/alight motion/i.test(description + " " + ogTitle)) category = "alight-motion";
      else if (/capcut/i.test(description + " " + ogTitle)) category = "capcut";
    }
    return { ...item, category, cover: meta(html, "og:image"), preview: meta(html, "og:video") || meta(html, "og:video:url"), description };
  } catch {
    return item;
  }
}
async function templateviral(query, category, limit, details) {
  const q = String(query || "").trim().toLowerCase();
  let cat = String(category || "all").trim().toLowerCase();
  if (cat === "am" || cat === "alightmotion") cat = "alight-motion";
  if (!["all", "capcut", "alight-motion"].includes(cat)) throw fail(400, "Parameter category harus all, capcut, atau alight-motion.");
  let total = Number(limit || 30);
  if (!Number.isFinite(total)) total = 30;
  total = Math.max(1, Math.min(30, Math.floor(total)));
  const wantDetails = ["1", "true", "yes"].includes(String(details || "").toLowerCase());
  let items = [];
  if (cat === "all") {
    const [all, capcut, am] = await Promise.all([fetchPage("/id"), fetchPage("/id/capcut"), fetchPage("/id/alight-motion")]);
    const catMap = new Map();
    for (const item of parseList(capcut, "capcut")) catMap.set(item.id, "capcut");
    for (const item of parseList(am, "alight-motion")) catMap.set(item.id, "alight-motion");
    items = parseList(all, null).map((item) => ({ ...item, category: catMap.get(item.id) || null }));
  } else {
    items = parseList(await fetchPage("/id/" + cat), cat);
  }
  if (q) items = items.filter((item) => item.title.toLowerCase().includes(q));
  items = items.slice(0, total);
  if (wantDetails && items.length) {
    const head = await Promise.all(items.slice(0, 12).map(detail));
    items = head.concat(items.slice(12));
  }
  return { query: q || null, category: cat, total: items.length, source: BASE + "/id", results: items };
}
module.exports = { templateviral };
