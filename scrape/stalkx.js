/**
ᘎ 𝗡𝗮𝗺𝗲 : Detail Akun X
ᘎ 𝗖𝗿𝗲𝗮𝘁𝗼𝗿 : Rin imup
ᘎ 𝗕𝗮𝘀𝗲 : https://x(.)com
ᘎ 𝗦𝘂𝗺𝗯𝗲𝗿 : https://whatsapp.com/channel/0029Vb8SClgHQbRwhvyMDo0m
✎ 𝗡𝗼𝘁𝗲 : Eror? fix sendiri ya
**/

const BEARER_TOKEN = "AAAAAAAAAAAAAAAAAAAAANRILgAAAAAAnNwIzUejRCOuH5E6I8xnZz4puTs%3D1Zv7ttfk8LF81IUq16cHjhLTvJu4FA33AGWWjCpTnA";
const USER_BY_SCREEN_NAME_URL = "https://x.com/i/api/graphql/qW5u-DAuXpMEG0zA1F7UGQ/UserByScreenName";
const GUEST_ACTIVATE_URL = "https://api.x.com/1.1/guest/activate.json";
const USER_AGENTS = [
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
  "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
  "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36"
];
const DEFAULT_FEATURES = {
  hidden_profile_subscriptions_enabled: true,
  profile_label_improvements_pcf_label_in_post_enabled: true,
  rweb_tipjar_consumption_enabled: true,
  responsive_web_graphql_exclude_directive_enabled: true,
  verified_phone_label_enabled: false,
  creator_subscriptions_tweet_preview_api_enabled: true,
  responsive_web_graphql_timeline_navigation_enabled: true,
  responsive_web_graphql_skip_user_profile_image_extensions_enabled: false,
  premium_content_api_read_enabled: false,
  communities_web_enable_tweet_community_results_f: true,
  c9s_tweet_anatomy_moderator_badge_enabled: true,
  responsive_web_grok_analyze_button_fetch_trends_enabled: false,
  responsive_web_grok_analyze_post_follow_enabled: false,
  responsive_web_grok_jetfuel_enabled: false,
  responsive_web_grok_share_attachment_enabled: true,
  responsive_web_grok_community_note_auto_translation_enabled: false,
  longform_notetweets_inline_media_enabled: true,
  responsive_web_profile_redirect_enabled: false,
  responsive_web_grok_analysis_button_from_backend: false,
  freedom_of_speech_not_reach_fetch_enabled: true,
  standardized_nudges_misinfo: true,
  tweet_with_visibility_results_prefer_gql_limited_actions_visibility_enabled: true,
  responsive_web_grok_show_grok_translated_post: false,
  responsive_web_grok_imagine_community_enabled: false,
  responsive_web_grok_community_note_richtext_enabled: true,
  rweb_video_timestamps_enabled: true
};

function bad(message, statusCode) {
  const err = new Error(message);
  err.statusCode = statusCode || 400;
  return err;
}
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

function extractUsername(input) {
  const raw = String(input || "").trim();
  if (!raw) return "";
  const match = raw.match(/(?:x\.com|twitter\.com)\/@?([A-Za-z0-9_]{1,15})/i);
  if (match) return match[1];
  return raw.replace(/^@+/, "").split(/[/?#\s]/)[0].trim();
}

function parseSetCookie(headers) {
  const jar = {};
  let list = [];
  if (typeof headers.getSetCookie === "function") list = headers.getSetCookie();
  else if (headers.get("set-cookie")) list = [headers.get("set-cookie")];
  for (const raw of list) {
    const pair = String(raw).split(";")[0];
    const eq = pair.indexOf("=");
    if (eq > 0) {
      const k = pair.slice(0, eq).trim();
      const v = pair.slice(eq + 1).trim();
      if (k) jar[k] = v;
    }
  }
  return jar;
}

async function fetchSessionAndGuestToken(screenName, ua) {
  const jar = {};
  const profileResp = await fetch("https://x.com/" + encodeURIComponent(screenName), {
    signal: AbortSignal.timeout(20000),
    headers: {
      "User-Agent": ua,
      Accept: "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
      "Accept-Language": "id-ID,id;q=0.9,en-US;q=0.8,en;q=0.7",
      "Sec-Fetch-Dest": "document",
      "Sec-Fetch-Mode": "navigate",
      "Sec-Fetch-Site": "none"
    }
  });
  Object.assign(jar, parseSetCookie(profileResp.headers));
  const profileText = await profileResp.text().catch(() => "");
  let csrfToken = jar.ct0 || "";
  if (!csrfToken && profileText) {
    const m = profileText.match(/property="csp-nonce"\s+content="([^"]+)"/i);
    if (m && m[1]) csrfToken = m[1];
  }
  const guestResp = await fetch(GUEST_ACTIVATE_URL, {
    method: "POST",
    signal: AbortSignal.timeout(20000),
    headers: {
      "User-Agent": ua,
      Authorization: "Bearer " + BEARER_TOKEN,
      "Content-Type": "application/json",
      Accept: "application/json",
      Origin: "https://x.com",
      Referer: "https://x.com/"
    },
    body: "{}"
  });
  Object.assign(jar, parseSetCookie(guestResp.headers));
  const guestData = await guestResp.json().catch(() => null);
  const guestToken = guestResp.status === 200 && guestData && guestData.guest_token ? String(guestData.guest_token) : "";
  if (!guestToken) throw bad("Gagal mendapatkan guest token dari X, coba lagi sebentar lagi.", 502);
  return { jar, csrfToken, guestToken };
}

function extractUserDetail(payload, fallbackScreenName) {
  const userResult = payload && payload.data && payload.data.user && payload.data.user.result;
  if (!userResult || typeof userResult !== "object" || userResult.__typename === "UserUnavailable") return null;
  const legacy = userResult.legacy && typeof userResult.legacy === "object" ? userResult.legacy : {};
  const screenName = legacy.screen_name || fallbackScreenName || "";
  const name = legacy.name || "";
  if (!screenName && !name) return null;
  const urlEntities = legacy.entities && legacy.entities.url && Array.isArray(legacy.entities.url.urls)
    ? legacy.entities.url.urls.map((u) => ({ url: u.url || null, expanded_url: u.expanded_url || null, display_url: u.display_url || null }))
    : [];
  const verificationReason = userResult.verification_info && userResult.verification_info.reason && userResult.verification_info.reason.description && userResult.verification_info.reason.description.text
    ? userResult.verification_info.reason.description.text
    : null;
  const avatar = legacy.profile_image_url_https || null;
  return {
    id: userResult.id || null,
    rest_id: userResult.rest_id || null,
    screen_name: screenName,
    username: screenName,
    name,
    description: typeof legacy.description === "string" ? legacy.description : "",
    location: typeof legacy.location === "string" ? legacy.location : "",
    url: legacy.url || null,
    urls: urlEntities,
    created_at: legacy.created_at || null,
    is_blue_verified: Boolean(userResult.is_blue_verified),
    verified: Boolean(legacy.verified),
    protected: Boolean(legacy.protected),
    verification_reason: verificationReason,
    followers_count: typeof legacy.followers_count === "number" ? legacy.followers_count : 0,
    following_count: typeof legacy.friends_count === "number" ? legacy.friends_count : 0,
    statuses_count: typeof legacy.statuses_count === "number" ? legacy.statuses_count : 0,
    favourites_count: typeof legacy.favourites_count === "number" ? legacy.favourites_count : 0,
    listed_count: typeof legacy.listed_count === "number" ? legacy.listed_count : 0,
    media_count: typeof legacy.media_count === "number" ? legacy.media_count : 0,
    profile_image_url: avatar,
    avatar: avatar ? avatar.replace("_normal.", "_400x400.") : null,
    profile_banner_url: legacy.profile_banner_url || null,
    banner: legacy.profile_banner_url || null,
    profileUrl: "https://x.com/" + screenName
  };
}

async function stalkx(input) {
  const username = extractUsername(input);
  if (!username || !/^[A-Za-z0-9_]{1,15}$/.test(username)) {
    throw bad("Parameter username wajib diisi dengan username X yang valid (huruf, angka, underscore, maks 15).");
  }
  let lastErr = null;
  for (let attempt = 0; attempt < 3; attempt++) {
    const ua = USER_AGENTS[attempt % USER_AGENTS.length];
    try {
      const { jar, csrfToken, guestToken } = await fetchSessionAndGuestToken(username, ua);
      const headers = {
        "User-Agent": ua,
        Authorization: "Bearer " + BEARER_TOKEN,
        "x-guest-token": guestToken,
        Accept: "application/json",
        Referer: "https://x.com/" + encodeURIComponent(username),
        Origin: "https://x.com"
      };
      if (csrfToken) headers["x-csrf-token"] = csrfToken;
      const cookies = Object.entries(jar).map(([k, v]) => k + "=" + v).join("; ");
      if (cookies) headers.Cookie = cookies;
      const qs = new URLSearchParams({
        variables: JSON.stringify({ screen_name: username }),
        features: JSON.stringify(DEFAULT_FEATURES)
      });
      const resp = await fetch(USER_BY_SCREEN_NAME_URL + "?" + qs.toString(), {
        signal: AbortSignal.timeout(20000),
        headers
      });
      const data = await resp.json().catch(() => null);
      if (resp.status === 200 && data && typeof data === "object") {
        if (Array.isArray(data.errors) && data.errors.length > 0 && !data.data) {
          lastErr = bad("Profil X gagal dibaca, coba lagi sebentar lagi.", 502);
        } else {
          const detail = extractUserDetail(data, username);
          if (detail) return detail;
          throw bad("Akun X \"" + username + "\" tidak ditemukan atau tidak tersedia.", 404);
        }
      } else if (resp.status === 404) {
        throw bad("Akun X \"" + username + "\" tidak ditemukan.", 404);
      } else {
        lastErr = bad("Profil X gagal dihubungi (HTTP " + resp.status + "), coba lagi sebentar lagi.", 502);
      }
    } catch (err) {
      if (err.statusCode === 404) throw err;
      lastErr = err.statusCode ? err : bad("Profil X gagal dihubungi, coba lagi sebentar lagi.", 502);
    }
    if (attempt < 2) await sleep(800 * (attempt + 1));
  }
  throw lastErr || bad("Profil X gagal dibaca, coba lagi sebentar lagi.", 502);
}

module.exports = stalkx;
module.exports.stalkx = stalkx;
module.exports.extractUsername = extractUsername;
