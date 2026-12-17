const https = require("https");

const HEADERS = {
  "User-Agent": "Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/139.0.0.0 Mobile Safari/537.36",
  "Content-Type": "application/json",
  Origin: "https://tokviewer.net",
  Referer: "https://tokviewer.net/id",
  "Sec-Fetch-Dest": "empty",
  "Sec-Fetch-Mode": "cors",
  "Sec-Fetch-Site": "same-origin"
};

function bad(message, statusCode) {
  const err = new Error(message);
  err.statusCode = statusCode || 400;
  return err;
}

function extractUsername(input) {
  const raw = String(input || "").trim();
  if (!raw) return "";
  const match = raw.match(/tiktok\.com\/@([a-zA-Z0-9._-]+)/);
  if (match) return match[1];
  return raw.replace(/^@+/, "").split(/[/?#\s]/)[0].trim();
}

function postJson(payload) {
  return new Promise((resolve, reject) => {
    const postData = JSON.stringify(payload);
    const req = https.request({
      method: "POST",
      hostname: "tokviewer.net",
      path: "/api/tiktok/get-profile",
      timeout: 30000,
      headers: { ...HEADERS, "Content-Length": Buffer.byteLength(postData) }
    }, (res) => {
      const chunks = [];
      res.on("data", (chunk) => chunks.push(chunk));
      res.on("end", () => {
        const text = Buffer.concat(chunks).toString("utf8");
        try {
          resolve(JSON.parse(text));
        } catch {
          reject(bad("Profil TikTok gagal dibaca, coba lagi sebentar lagi.", 502));
        }
      });
    });
    req.on("timeout", () => req.destroy(bad("Request timeout, coba lagi sebentar lagi.", 502)));
    req.on("error", (err) => reject(err.statusCode ? err : bad(err.message || "Profil TikTok gagal dihubungi.", 502)));
    req.write(postData);
    req.end();
  });
}

async function tiktokstalker(input) {
  const username = extractUsername(input);
  if (!username || !/^[a-zA-Z0-9._-]{1,64}$/.test(username)) {
    throw bad("Parameter username wajib diisi dengan username TikTok yang valid.");
  }
  const res = await postJson({ unique_id: username });
  if (!res || res.code !== 0 || !res.data || !res.data.user) {
    throw bad((res && res.msg) || "Profil TikTok tidak ditemukan.", 404);
  }
  const user = res.data.user;
  const stats = res.data.stats || {};
  return {
    username: user.uniqueId || username,
    nickname: user.nickname || "",
    bio: user.signature || "",
    avatar: user.avatarLarger || user.avatarMedium || user.avatarThumb || "",
    avatarMedium: user.avatarMedium || "",
    avatarThumb: user.avatarThumb || "",
    followers: stats.followerCount ?? null,
    following: stats.followingCount ?? null,
    likes: stats.heartCount ?? stats.heart ?? null,
    videos: stats.videoCount ?? null,
    digg: stats.diggCount ?? null,
    verified: Boolean(user.verified),
    private: Boolean(user.privateAccount),
    secret: Boolean(user.secret),
    id: user.id || "",
    secUid: user.secUid || "",
    createTime: user.createTime || null,
    bioLink: (user.bioLink && user.bioLink.link) || "",
    profileUrl: "https://www.tiktok.com/@" + (user.uniqueId || username),
    stats,
    user
  };
}

module.exports = tiktokstalker;
module.exports.tiktokstalker = tiktokstalker;
