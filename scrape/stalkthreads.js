/**
ᘎ 𝗡𝗮𝗺𝗲 : Stalk Threads
ᘎ 𝗖𝗿𝗲𝗮𝘁𝗼𝗿 : Rin imup
ᘎ 𝗕𝗮𝘀𝗲 : https://threads(.)com
✎ 𝗡𝗼𝘁𝗲 : Eror? fix sendiri ya
**/

function bad(message, statusCode) {
  const err = new Error(message);
  err.statusCode = statusCode || 400;
  return err;
}

function extractUsername(input) {
  const raw = String(input || "").trim();
  if (!raw) return "";
  const match = raw.match(/threads\.(?:com|net)\/@([A-Za-z0-9._]{1,30})/i);
  if (match) return match[1];
  return raw.replace(/^@+/, "").split(/[/?#\s]/)[0].trim();
}

function decodeEntities(text) {
  return String(text || "")
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
    .replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCodePoint(parseInt(h, 16)))
    .replace(/&quot;/g, "\"")
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&amp;/g, "&");
}

function metaContent(html, key) {
  const patterns = [
    new RegExp("<meta[^>]+(?:property|name)=[\"']" + key + "[\"'][^>]+content=[\"']([^\"']*)[\"']", "i"),
    new RegExp("<meta[^>]+content=[\"']([^\"']*)[\"'][^>]+(?:property|name)=[\"']" + key + "[\"']", "i")
  ];
  for (const pattern of patterns) {
    const match = html.match(pattern);
    if (match) return decodeEntities(match[1]);
  }
  return "";
}

function unescapeJsonText(html) {
  return html
    .replace(/\\u0026/g, "&")
    .replace(/\\\//g, "/")
    .replace(/\\"/g, "\"");
}

function jsonString(text, keys) {
  for (const key of keys) {
    const match = text.match(new RegExp("\"" + key + "\"\\s*:\\s*\"([^\"]*)\""));
    if (match && match[1]) {
      try {
        return JSON.parse("\"" + match[1].replace(/"/g, "\\\"") + "\"");
      } catch {
        return match[1];
      }
    }
  }
  return "";
}

function jsonNumber(text, keys) {
  for (const key of keys) {
    const match = text.match(new RegExp("\"" + key + "\"\\s*:\\s*(\\d+)"));
    if (match) return Number(match[1]);
  }
  return null;
}

function jsonBool(text, keys) {
  for (const key of keys) {
    const match = text.match(new RegExp("\"" + key + "\"\\s*:\\s*(true|false)"));
    if (match) return match[1] === "true";
  }
  return null;
}


function parseCount(text, labels) {
  for (const label of labels) {
    const match = String(text || "").match(new RegExp("([0-9][0-9.,]*)\\s*(rb|jt|K|M)?\\s*" + label, "i"));
    if (!match) continue;
    let value = parseFloat(match[1].replace(/\.(?=\d{3}\b)/g, "").replace(",", "."));
    if (!Number.isFinite(value)) continue;
    const unit = (match[2] || "").toLowerCase();
    if (unit === "rb" || unit === "k") value *= 1000;
    if (unit === "jt" || unit === "m") value *= 1000000;
    return Math.round(value);
  }
  return null;
}

function isLoginPage(ogTitle, ogDescription) {
  const title = String(ogTitle || "").trim().toLowerCase();
  const desc = String(ogDescription || "").toLowerCase();
  if (/^threads\s*[•·|-]\s*login/.test(title) || title === "threads" || title === "login") return true;
  if (/bergabung dengan threads|join threads|log in|masuk ke threads|login to threads/.test(desc) && !/pengikut|followers/.test(desc)) return true;
  return false;
}

function parseProfile(html, username) {
  const text = unescapeJsonText(html);
  const ogTitle = metaContent(html, "og:title");
  const ogDescription = metaContent(html, "og:description");
  const ogImage = metaContent(html, "og:image");
  if (isLoginPage(ogTitle, ogDescription)) return null;
  const titleUser = (ogTitle.match(/\(@([A-Za-z0-9._]+)\)/) || [])[1] || "";
  const foundUsername = jsonString(text, ["username"]) || titleUser || username;
  if (foundUsername.toLowerCase() !== username.toLowerCase() && titleUser.toLowerCase() !== username.toLowerCase()) return null;
  const fullName = jsonString(text, ["full_name", "fullName"]) || ogTitle.replace(/\s*\(@[^)]+\).*$/, "").trim();
  if (!fullName || /^threads\b/i.test(fullName)) return null;
  const ogBio = (ogDescription.match(/"([^"]+)"/) || [])[1] || "";
  const bio = jsonString(text, ["biography", "bio"]) || ogBio;
  const ogFollowers = parseCount(ogDescription, ["Pengikut", "Followers"]);
  const ogThreads = parseCount(ogDescription, ["Utas", "Threads"]);
  const profilePic = jsonString(text, ["profile_pic_url_hd", "profile_pic_url", "profilePicUrl"]) || ogImage;
  const followers = jsonNumber(text, ["follower_count", "followers_count", "followerCount"]) ?? ogFollowers;
  const threadsCount = jsonNumber(text, ["thread_count", "threads_count", "media_count"]) ?? ogThreads;
  const pk = jsonString(text, ["pk", "user_id", "userId"]) || (jsonNumber(text, ["pk", "user_id"]) ? String(jsonNumber(text, ["pk", "user_id"])) : "");
  const id = jsonString(text, ["id"]) || pk;
  if (followers === null && !profilePic) return null;
  return {
    username: foundUsername,
    user_id: id || null,
    pk: pk || null,
    full_name: fullName,
    name: fullName,
    bio: bio || "",
    followers,
    followers_count: followers,
    threads_count: threadsCount,
    verified: jsonBool(text, ["is_verified", "verified"]),
    is_verified: jsonBool(text, ["is_verified", "verified"]),
    private: jsonBool(text, ["is_private", "isPrivate"]),
    is_private: jsonBool(text, ["is_private", "isPrivate"]),
    profile_pic_url: profilePic || null,
    avatar: profilePic || null,
    external_link: jsonString(text, ["external_url", "external_link", "bio_link"]) || null,
    profile_url: "https://www.threads.com/@" + foundUsername
  };
}

async function stalkthreads(input) {
  const username = extractUsername(input);
  if (!username || !/^[A-Za-z0-9._]{1,30}$/.test(username)) {
    throw bad("Parameter username wajib diisi dengan username Threads yang valid.");
  }
  const routes = [
    ["https://www.threads.com/@", "facebookexternalhit/1.1"],
    ["https://www.threads.net/@", "facebookexternalhit/1.1"],
    ["https://www.threads.com/@", "Twitterbot/1.0"]
  ];
  let sawLoginPage = false;
  let lastStatus = 0;
  for (const [base, ua] of routes) {
    let resp;
    try {
      resp = await fetch(base + encodeURIComponent(username), {
        signal: AbortSignal.timeout(20000),
        headers: {
          "User-Agent": ua,
          Accept: "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
          "Accept-Language": "id-ID,id;q=0.9,en-US;q=0.8,en;q=0.7"
        }
      });
    } catch {
      continue;
    }
    lastStatus = resp.status;
    const html = await resp.text().catch(() => "");
    if (!resp.ok || !html) continue;
    const profile = parseProfile(html, username);
    if (profile) return profile;
    if (isLoginPage(metaContent(html, "og:title"), metaContent(html, "og:description"))) sawLoginPage = true;
  }
  if (sawLoginPage) {
    throw bad("Akun Threads \"" + username + "\" tidak ditemukan. Cek lagi ejaan username-nya ya.", 404);
  }
  throw bad("Profil Threads gagal dibaca" + (lastStatus ? " (HTTP " + lastStatus + ")" : "") + ", coba lagi sebentar lagi.", 502);
}

module.exports = stalkthreads;
module.exports.stalkthreads = stalkthreads;
module.exports.extractUsername = extractUsername;
