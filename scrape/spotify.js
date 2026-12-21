/**
ᘎ 𝗡𝗮𝗺𝗲 : Spotify Search, Album, Artist & Track Info
ᘎ 𝗖𝗿𝗲𝗮𝘁𝗼𝗿 : Rin imup
ᘎ 𝗕𝗮𝘀𝗲 : https://open(.)spotify(.)com
ᘎ 𝗦𝘂𝗺𝗯𝗲𝗿 : https://whatsapp.com/channel/0029Vb8SClgHQbRwhvyMDo0m
✎ 𝗡𝗼𝘁𝗲 : Eror? fix sendiri ya
**/
const axios = require("axios");

const headers = {
  "User-Agent": "Mozilla/5.0",
  "Accept-Language": "id-ID,id;q=0.9,en;q=0.8"
};

function fail(statusCode, message) {
  const err = new Error(message);
  err.statusCode = statusCode;
  return err;
}

function decodeHtml(value) {
  return String(value || "")
    .replace(/&amp;/g, "&")
    .replace(/&quot;/g, "\"")
    .replace(/&#x27;|&#39;/g, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .trim();
}

function metaContent(html, name) {
  const text = String(html || "");
  const escaped = name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const patterns = [
    new RegExp("<meta[^>]+(?:property|name)=\"" + escaped + "\"[^>]+content=\"([^\"]*)\"", "i"),
    new RegExp("<meta[^>]+content=\"([^\"]*)\"[^>]+(?:property|name)=\"" + escaped + "\"", "i")
  ];
  for (const pattern of patterns) {
    const match = text.match(pattern);
    if (match && match[1]) return decodeHtml(match[1]);
  }
  return null;
}

function parseSpotifyUrl(input) {
  const match = String(input || "").trim().match(/(?:open\.spotify\.com\/(?:intl-[a-z]{2}\/)?(track|album|artist)\/([A-Za-z0-9]+))/i);
  if (!match) return null;
  return { type: match[1].toLowerCase(), id: match[2] };
}

async function getInfo(type, id) {
  const url = "https://open.spotify.com/" + type + "/" + id;
  let oembed;
  let page;
  try {
    [oembed, page] = await Promise.all([
      axios.get("https://open.spotify.com/oembed", { params: { url }, timeout: 20000, validateStatus: () => true, headers }),
      axios.get(url, { timeout: 20000, validateStatus: () => true, headers })
    ]);
  } catch {
    throw fail(502, "Gagal mengambil info Spotify, coba lagi sebentar lagi.");
  }
  if (!oembed || oembed.status === 404 || oembed.status === 400) {
    throw fail(404, "Info Spotify tidak ditemukan. Cek lagi link-nya.");
  }
  if (oembed.status !== 200 || !oembed.data || !oembed.data.title) {
    throw fail(502, "Gagal mengambil info Spotify, coba lagi sebentar lagi.");
  }
  const html = page && typeof page.data === "string" ? page.data : "";
  return {
    type,
    id,
    url,
    title: oembed.data.title || metaContent(html, "og:title"),
    description: metaContent(html, "og:description"),
    thumbnail: oembed.data.thumbnail_url || metaContent(html, "og:image"),
    releaseDate: metaContent(html, "music:release_date"),
    previewAudio: metaContent(html, "og:audio")
  };
}

async function searchSongs(query, limit) {
  let total = Number(limit || 10);
  if (!Number.isFinite(total)) total = 10;
  total = Math.max(1, Math.min(20, Math.floor(total)));
  let res;
  try {
    res = await axios.get("https://itunes.apple.com/search", {
      params: { term: query, media: "music", entity: "song", limit: total },
      timeout: 20000,
      validateStatus: () => true,
      headers
    });
  } catch {
    throw fail(502, "Gagal mencari lagu, coba lagi sebentar lagi.");
  }
  if (!res || res.status !== 200 || !res.data || !Array.isArray(res.data.results)) {
    throw fail(502, "Gagal mencari lagu, coba lagi sebentar lagi.");
  }
  const results = res.data.results.map((item) => ({
    title: item.trackName || null,
    artist: item.artistName || null,
    album: item.collectionName || null,
    thumbnail: item.artworkUrl100 ? String(item.artworkUrl100).replace("100x100", "600x600") : null,
    previewAudio: item.previewUrl || null,
    spotifySearch: "https://open.spotify.com/search/" + encodeURIComponent(((item.trackName || "") + " " + (item.artistName || "")).trim())
  })).filter((item) => item.title);
  if (!results.length) throw fail(404, "Lagu \"" + query + "\" tidak ditemukan.");
  return { query, total: results.length, results };
}

async function spotify(input, limit) {
  const raw = String(input || "").trim();
  if (!raw) throw fail(400, "Parameter query wajib diisi. Isi judul lagu atau link Spotify.");
  const parsed = parseSpotifyUrl(raw);
  if (parsed) return getInfo(parsed.type, parsed.id);
  if (/open\.spotify\.com/i.test(raw)) {
    throw fail(400, "Link Spotify tidak valid. Pakai link track, album, atau artist.");
  }
  return searchSongs(raw, limit);
}

module.exports = { spotify, searchSongs, getInfo };
