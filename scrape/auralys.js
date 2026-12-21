const axios = require("axios");
const headers = { "User-Agent": "Mozilla/5.0", "Accept-Language": "id-ID,id;q=0.9,en;q=0.8" };
function fail(statusCode, message) {
  const err = new Error(message);
  err.statusCode = statusCode;
  return err;
}
function textOf(value) {
  if (!value) return null;
  if (typeof value === "string") return value;
  if (value.simpleText) return value.simpleText;
  if (Array.isArray(value.runs)) return value.runs.map((run) => run.text || "").join("") || null;
  return null;
}
function videoId(input) {
  const raw = String(input || "").trim();
  const m = raw.match(/(?:youtube\.com\/(?:watch\?v=|shorts\/|embed\/)|youtu\.be\/|music\.youtube\.com\/watch\?v=)([A-Za-z0-9_-]{6,})/i);
  if (m) return m[1];
  if (/^[A-Za-z0-9_-]{11}$/.test(raw)) return raw;
  return null;
}
async function ytSearch(query, limit) {
  let res;
  try {
    res = await axios.get("https://www.youtube.com/results", { params: { search_query: query + " official audio", hl: "id", gl: "ID" }, timeout: 20000, validateStatus: () => true, headers });
  } catch {
    return [];
  }
  if (!res || res.status !== 200 || typeof res.data !== "string") return [];
  const m = res.data.match(/var ytInitialData\s*=\s*(\{.+?\});\s*<\/script>/s) || res.data.match(/var ytInitialData\s*=\s*(\{.+?\});/s);
  if (!m) return [];
  let json;
  try { json = JSON.parse(m[1]); } catch { return []; }
  const contents = json && json.contents && json.contents.twoColumnSearchResultsRenderer && json.contents.twoColumnSearchResultsRenderer.primaryContents && json.contents.twoColumnSearchResultsRenderer.primaryContents.sectionListRenderer && json.contents.twoColumnSearchResultsRenderer.primaryContents.sectionListRenderer.contents || [];
  const out = [];
  const walk = (node) => {
    if (!node || typeof node !== "object" || out.length >= limit) return;
    if (node.videoRenderer && node.videoRenderer.videoId) {
      const v = node.videoRenderer;
      const thumbs = v.thumbnail && v.thumbnail.thumbnails || [];
      out.push({ id: v.videoId, title: textOf(v.title), artist: textOf(v.ownerText) || textOf(v.shortBylineText), duration: textOf(v.lengthText), thumbnail: thumbs.length ? thumbs[thumbs.length - 1].url : null, url: "https://music.youtube.com/watch?v=" + v.videoId, source: "youtube-music" });
      return;
    }
    for (const key of Object.keys(node)) walk(node[key]);
  };
  walk(contents);
  return out.filter((item) => item.title);
}
async function kugouSearch(query, limit) {
  let res;
  try {
    res = await axios.get("https://mobileservice.kugou.com/api/v3/search/song", { params: { format: "json", keyword: query, page: 1, pagesize: limit, showtype: 1 }, timeout: 20000, validateStatus: () => true, headers });
  } catch {
    return [];
  }
  const info = res && res.data && res.data.data && res.data.data.info;
  if (!res || res.status !== 200 || !Array.isArray(info)) return [];
  return info.slice(0, limit).map((item) => ({
    id: item.hash || null,
    title: item.songname || null,
    artist: item.singername || null,
    album: item.album_name || null,
    duration: item.duration ? Math.floor(item.duration / 60) + ":" + String(item.duration % 60).padStart(2, "0") : null,
    thumbnail: item.imgurl ? String(item.imgurl).replace("{size}", "400") : null,
    url: item.hash ? "https://www.kugou.com/song/#hash=" + item.hash : null,
    source: "kugou"
  })).filter((item) => item.title);
}
async function search(query) {
  const [youtube, kugou] = await Promise.all([ytSearch(query, 10), kugouSearch(query, 10)]);
  if (!youtube.length && !kugou.length) throw fail(502, "Pencarian Auralys lagi gagal dari upstream, coba lagi sebentar lagi.");
  return { mode: "search", query, total: youtube.length + kugou.length, youtube, kugou, results: youtube.concat(kugou) };
}
async function player(id) {
  const clients = [
    { clientName: "ANDROID", clientVersion: "19.09.37", androidSdkVersion: 30, userAgent: "com.google.android.youtube/19.09.37 (Linux; U; Android 11) gzip" },
    { clientName: "IOS", clientVersion: "19.09.3", deviceModel: "iPhone16,2", userAgent: "com.google.ios.youtube/19.09.3 (iPhone16,2; U; CPU iOS 17_4 like Mac OS X;)" }
  ];
  for (const client of clients) {
    try {
      const res = await axios.post("https://www.youtube.com/youtubei/v1/player?prettyPrint=false", { context: { client: { clientName: client.clientName, clientVersion: client.clientVersion, androidSdkVersion: client.androidSdkVersion, deviceModel: client.deviceModel, hl: "id", gl: "ID" } }, videoId: id, playbackContext: { contentPlaybackContext: { signatureTimestamp: 20000 } }, racyCheckOk: true, contentCheckOk: true }, { timeout: 20000, validateStatus: () => true, headers: { ...headers, "User-Agent": client.userAgent, "Content-Type": "application/json", "X-YouTube-Client-Name": client.clientName === "ANDROID" ? "3" : "5", "X-YouTube-Client-Version": client.clientVersion } });
      if (res && res.status === 200 && res.data && res.data.streamingData) return res.data;
    } catch {}
  }
  return null;
}
async function detail(query) {
  let id = videoId(query);
  let found = null;
  if (!id) {
    const results = await ytSearch(query, 5);
    if (!results.length) throw fail(404, "Lagu \"" + query + "\" tidak ditemukan.");
    found = results[0];
    id = found.id;
  }
  const data = await player(id) || { videoDetails: {}, streamingData: {} };
  const vd = data.videoDetails || {};
  const thumbs = vd.thumbnail && vd.thumbnail.thumbnails || [];
  const formats = [].concat(data.streamingData.formats || [], data.streamingData.adaptiveFormats || []).filter((f) => f && f.url && String(f.mimeType || "").startsWith("audio/")).map((f) => ({ itag: f.itag, mimeType: f.mimeType, bitrate: f.bitrate || null, audioQuality: f.audioQuality || null, audioSampleRate: f.audioSampleRate || null, contentLength: f.contentLength || null, url: f.url })).sort((a, b) => (b.bitrate || 0) - (a.bitrate || 0));
  return { mode: "detail", id, title: vd.title || (found && found.title) || null, artist: vd.author || (found && found.artist) || null, durationSeconds: vd.lengthSeconds ? Number(vd.lengthSeconds) : null, thumbnail: thumbs.length ? thumbs[thumbs.length - 1].url : (found && found.thumbnail) || null, url: "https://music.youtube.com/watch?v=" + id, audio: formats.length ? formats[0] : null, formats, note: formats.length ? "URL audio sementara dari upstream, bisa kedaluwarsa." : "Metadata ketemu, tapi URL audio lagi ditolak upstream." };
}
async function lyric(query) {
  let title = query;
  let artist = null;
  const parts = query.split(/\s+-\s+/);
  if (parts.length > 1) { artist = parts[0].trim(); title = parts.slice(1).join(" - ").trim(); }
  let res;
  try {
    res = await axios.get("https://lrclib.net/api/search", { params: artist ? { track_name: title, artist_name: artist } : { q: query }, timeout: 20000, validateStatus: () => true, headers });
  } catch {
    res = null;
  }
  let item = res && res.status === 200 && Array.isArray(res.data) ? res.data.find((x) => x.syncedLyrics || x.plainLyrics) : null;
  if (!item) {
    try {
      const red = await axios.get("https://lrc.red/api/search", { params: { q: query }, timeout: 20000, validateStatus: () => true, headers });
      const list = red && red.data && (red.data.results || red.data.data || red.data);
      if (Array.isArray(list) && list.length) item = list[0];
    } catch {}
  }
  if (!item) throw fail(404, "Lirik \"" + query + "\" tidak ditemukan.");
  return { mode: "lyric", query, title: item.trackName || item.title || title, artist: item.artistName || item.artist || artist, album: item.albumName || item.album || null, duration: item.duration || null, plainLyrics: item.plainLyrics || item.lyrics || null, syncedLyrics: item.syncedLyrics || item.lrc || null, source: item.syncedLyrics || item.plainLyrics ? "lrclib" : "lrc.red" };
}
async function auralys(mode, query) {
  const m = String(mode || "search").trim().toLowerCase();
  const q = String(query || "").trim();
  if (!q) throw fail(400, "Parameter query wajib diisi.");
  if (m === "search") return search(q);
  if (m === "detail") return detail(q);
  if (m === "lyric") return lyric(q);
  throw fail(400, "Parameter mode harus search, detail, atau lyric.");
}
module.exports = { auralys };
