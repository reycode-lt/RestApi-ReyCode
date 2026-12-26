/**
ᘎ 𝗡𝗮𝗺𝗲 : Pinterest Search & Download
ᘎ 𝗖𝗿𝗲𝗮𝘁𝗼𝗿 : Rin imup
ᘎ 𝗕𝗮𝘀𝗲 : https://www.pinterest.com
ᘎ 𝗦𝘂𝗺𝗯𝗲𝗿 : https://whatsapp.com/channel/0029Vb8SClgHQbRwhvyMDo0m
**/
const axios = require("axios");
const BASE = "https://www.pinterest.com";
const SOURCE = "https://whatsapp.com/channel/0029Vb8SClgHQbRwhvyMDo0m";
const HEAD = {
  "user-agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/128.0.0.0 Safari/537.36",
  "accept-language": "id-ID,id;q=0.9,en;q=0.8",
  referer: BASE
};
function fail(statusCode, message) {
  const err = new Error(message);
  err.statusCode = statusCode;
  return err;
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const clean = (v) => String(v || "").replace(/\s+/g, " ").trim();
async function request(config, tries = 3) {
  for (let i = 1; ; i++) {
    let res;
    try {
      res = await axios({ timeout: 25000, headers: HEAD, validateStatus: () => true, maxRedirects: 5, ...config });
    } catch (e) {
      if (i >= tries) throw fail(502, "Pinterest lagi tidak bisa diakses, coba lagi sebentar lagi.");
      await sleep(i * 1000);
      continue;
    }
    if (![429, 502, 503, 504].includes(res.status) || i >= tries) return res;
    const wait = Number(res.headers["retry-after"]) * 1000 || i * 2000;
    if (wait > 10000) return res;
    await sleep(wait);
  }
}
let session = null;
let sessionAt = 0;
async function getSession(force) {
  if (session && !force && Date.now() - sessionAt < 30 * 60 * 1000) return session;
  const res = await request({ url: BASE + "/", headers: { ...HEAD, accept: "text/html" } });
  const cookies = (res.headers["set-cookie"] || []).map((c) => c.split(";")[0]);
  const csrf = (cookies.find((c) => c.startsWith("csrftoken=")) || "").slice("csrftoken=".length);
  if (!csrf) throw fail(502, "Session Pinterest tidak didapat, Pinterest mungkin memblokir IP server ini. Coba lagi sebentar lagi.");
  session = { cookie: cookies.join("; "), csrf };
  sessionAt = Date.now();
  return session;
}
async function resource(name, sourceUrl, options, handler, retry = true) {
  const s = await getSession(!retry);
  const data = encodeURIComponent(JSON.stringify({ options, context: {} }));
  const res = await request({
    url: BASE + "/resource/" + name + "/get/?source_url=" + encodeURIComponent(sourceUrl) + "&data=" + data,
    headers: {
      ...HEAD,
      accept: "application/json",
      cookie: s.cookie,
      "x-csrftoken": s.csrf,
      "x-requested-with": "XMLHttpRequest",
      "x-pinterest-pws-handler": handler,
      referer: BASE + sourceUrl
    }
  });
  if ((res.status === 401 || res.status === 403) && retry) return resource(name, sourceUrl, options, handler, false);
  if (res.status !== 200 || !res.data || !res.data.resource_response) {
    throw fail(502, "Pinterest lagi tidak bisa diakses (HTTP " + res.status + "), coba lagi sebentar lagi.");
  }
  const rr = res.data.resource_response;
  if (rr.status !== "success") {
    throw fail(502, "Pinterest menolak request: " + ((rr.error && rr.error.message) || rr.message || "gagal") + ". Coba lagi sebentar lagi.");
  }
  return rr;
}
function mapUser(u) {
  return u ? {
    id: u.id || "",
    username: u.username || "",
    fullName: u.full_name || "",
    avatar: u.image_large_url || u.image_medium_url || "",
    followers: u.follower_count ?? null,
    url: u.username ? BASE + "/" + u.username + "/" : ""
  } : null;
}
function mapBoard(b) {
  return b ? {
    id: (Buffer.from(String(b.node_id || ""), "base64").toString().split(":")[1] || ""),
    name: b.name || "",
    url: b.url ? BASE + b.url : "",
    pinCount: b.pin_count ?? null,
    cover: b.image_cover_hd_url || (b.cover_images && b.cover_images["236x"] && b.cover_images["236x"].url) || "",
    owner: mapUser(b.owner)
  } : null;
}
function mapVideos(pin) {
  const list = (pin.videos && pin.videos.video_list) || {};
  return Object.entries(list).map(([quality, v]) => ({
    quality,
    url: v.url,
    width: v.width || null,
    height: v.height || null,
    durationSeconds: v.duration ? Math.round(v.duration / 100) / 10 : null,
    thumbnail: v.thumbnail || "",
    format: /\.mp4(\?|$)/.test(v.url || "") ? "mp4" : "hls"
  })).sort((a, b) => (b.width || 0) - (a.width || 0));
}
function mapPin(pin) {
  const videos = mapVideos(pin);
  const images = pin.images || {};
  const orig = images.orig || images["736x"] || images["474x"] || {};
  const mp4 = videos.filter((v) => v.format === "mp4").sort((a, b) => (/720|EXP7/.test(b.quality) ? 1 : 0) - (/720|EXP7/.test(a.quality) ? 1 : 0))[0];
  return {
    id: String(pin.id || ""),
    type: videos.length ? "video" : "image",
    title: clean(pin.title || pin.grid_title),
    description: clean(pin.description),
    altText: clean(pin.auto_alt_text || pin.seo_alt_text || pin.alt_text),
    url: /^\d+$/.test(String(pin.id || "")) ? BASE + "/pin/" + pin.id + "/" : "",
    link: pin.link || pin.original_link || "",
    domain: pin.domain || "",
    createdAt: pin.created_at || "",
    reactions: pin.reaction_counts ? Object.values(pin.reaction_counts).reduce((a, b) => a + Number(b || 0), 0) : null,
    image: orig.url || "",
    imageWidth: orig.width || null,
    imageHeight: orig.height || null,
    images: Object.fromEntries(Object.entries(images).map(([k, v]) => [k, v.url])),
    videos,
    downloadUrl: mp4 ? mp4.url : (videos[0] ? videos[0].url : (orig.url || "")),
    downloadFormat: mp4 ? "mp4" : (videos[0] ? "hls" : "image"),
    pinner: mapUser(pin.pinner || pin.origin_pinner),
    board: mapBoard(pin.board)
  };
}
async function searchResource(query, scope, limit, bookmark) {
  const sourceUrl = "/search/" + scope + "/?q=" + encodeURIComponent(query);
  const rr = await resource("BaseSearchResource", sourceUrl, {
    query,
    scope,
    bookmarks: bookmark ? [String(bookmark)] : [],
    page_size: Math.max(limit, 25),
    redux_normalize_feed: true
  }, "www/search/[scope].js");
  return {
    results: (rr.data && rr.data.results) || [],
    bookmark: rr.bookmark && !String(rr.bookmark).startsWith("-end-") ? rr.bookmark : ""
  };
}
async function pinId(input) {
  const text = String(input || "").trim();
  if (/^\d{10,}$/.test(text)) return text;
  const match = text.match(/pin\/(?:[^/?#]*--)?(\d{10,})/) || text.match(/--(\d{10,})/);
  if (match) return match[1];
  let parsed = null;
  try { parsed = new URL(text); } catch {}
  if (parsed && (parsed.hostname === "pin.it" || parsed.hostname === "www.pin.it")) {
    const res = await request({ url: parsed.toString(), maxRedirects: 5 });
    const finalUrl = res.request && res.request.res && res.request.res.responseUrl;
    const m = String(finalUrl || "").match(/pin\/(?:[^/?#]*--)?(\d{10,})/);
    if (m) return m[1];
  }
  throw fail(400, "Input harus URL pin Pinterest atau ID pin angka, contoh https://www.pinterest.com/pin/96053404547907945/");
}
async function getPin(input) {
  const id = await pinId(input);
  const rr = await resource("PinResource", "/pin/" + id + "/", { id, field_set_key: "detailed" }, "www/pin/[id].js");
  if (!rr.data || !rr.data.id) throw fail(404, "Pin tidak ditemukan: " + id);
  return rr.data;
}
async function verify(url) {
  try {
    const parsed = new URL(url);
    if (!/(^|\.)pinimg\.com$/.test(parsed.hostname)) return { contentType: "", size: null, verified: false };
    const res = await request({ method: "head", url, headers: { "user-agent": HEAD["user-agent"] } }, 1);
    return {
      contentType: res.headers["content-type"] || "",
      size: Number(res.headers["content-length"]) || null,
      verified: res.status === 200
    };
  } catch {
    return { contentType: "", size: null, verified: false };
  }
}
async function searchAction(query, type, limit, bookmark) {
  const q = clean(query);
  if (!q) throw fail(400, "Parameter query wajib diisi untuk action=search, contoh query=cat.");
  const t = String(type || "all").toLowerCase();
  if (!["all", "image", "video"].includes(t)) throw fail(400, "Parameter type harus image, video, atau all.");
  const lim = Math.min(Math.max(Number(limit) || 10, 1), 50);
  const scope = t === "video" ? "videos" : "pins";
  const { results, bookmark: next } = await searchResource(q, scope, lim, bookmark);
  let pins = results.filter((r) => r.type === "pin").map(mapPin);
  if (t === "image") pins = pins.filter((p) => p.type === "image");
  if (t === "video") pins = pins.filter((p) => p.type === "video");
  pins = pins.slice(0, lim);
  if (!pins.length) throw fail(404, "Hasil Pinterest kosong untuk query: " + q);
  return {
    action: "search",
    credit: "Rin imup",
    source: SOURCE,
    query: q,
    type: t,
    total: pins.length,
    next,
    note: next ? "Halaman berikutnya pakai bookmark=" + next : "",
    pins
  };
}
async function downloadAction(input) {
  if (!clean(input)) throw fail(400, "Parameter url wajib diisi untuk action=download, isi URL/ID pin Pinterest.");
  const pin = mapPin(await getPin(input));
  if (!pin.downloadUrl) throw fail(404, "Link media tidak ditemukan di pin ini.");
  const info = await verify(pin.downloadUrl);
  return {
    action: "download",
    credit: "Rin imup",
    source: SOURCE,
    id: pin.id,
    type: pin.type,
    title: pin.title,
    description: pin.description,
    url: pin.url,
    downloadUrl: pin.downloadUrl,
    format: pin.downloadFormat,
    width: pin.type === "video" && pin.videos[0] ? pin.videos[0].width : pin.imageWidth,
    height: pin.type === "video" && pin.videos[0] ? pin.videos[0].height : pin.imageHeight,
    durationSeconds: pin.videos[0] ? pin.videos[0].durationSeconds : null,
    thumbnail: pin.videos[0] ? pin.videos[0].thumbnail : pin.image,
    image: pin.image,
    images: pin.images,
    videos: pin.videos,
    pinner: pin.pinner,
    board: pin.board,
    note: pin.downloadFormat === "hls" ? "Video ini cuma tersedia sebagai HLS (.m3u8) dari Pinterest, bukan MP4 langsung." : "",
    ...info
  };
}
async function pinterest(action, query, url, type, limit, bookmark) {
  const act = String(action || "search").toLowerCase();
  if (act === "search") return searchAction(query, type, limit, bookmark);
  if (act === "download") return downloadAction(url || query);
  throw fail(400, "Parameter action harus search atau download.");
}
module.exports = { pinterest, searchAction, downloadAction };
