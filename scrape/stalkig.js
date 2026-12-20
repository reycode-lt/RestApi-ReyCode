const cache = new Map();
const CACHE_TTL = 10 * 60 * 1000;
const USER_AGENTS = [
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
  "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
  "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Safari/537.36"
];

function bad(message, statusCode) {
  const err = new Error(message);
  err.statusCode = statusCode || 400;
  return err;
}

function extractUsername(input) {
  const raw = String(input || "").trim();
  if (!raw) return "";
  const match = raw.match(/instagram\.com\/@?([A-Za-z0-9._]{1,30})/i);
  if (match && !/^(p|reel|reels|tv|stories|explore|accounts)$/i.test(match[1])) return match[1];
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

function parseCount(text, labels) {
  for (const label of labels) {
    const match = String(text || "").match(new RegExp("([0-9][0-9.,]*)\\s*(rb|jt|K|M)?\\s*" + label, "i"));
    if (!match) continue;
    const rawNum = match[1];
    let value;
    if (/^\d{1,3}([.,]\d{3})+$/.test(rawNum)) value = parseFloat(rawNum.replace(/[.,]/g, ""));
    else value = parseFloat(rawNum.replace(/\.(?=\d{3}\b)/g, "").replace(",", "."));
    if (!Number.isFinite(value)) continue;
    const unit = (match[2] || "").toLowerCase();
    if (unit === "rb" || unit === "k") value *= 1000;
    if (unit === "jt" || unit === "m") value *= 1000000;
    return Math.round(value);
  }
  return null;
}

function countOf(edge) {
  if (!edge || typeof edge !== "object") return null;
  return typeof edge.count === "number" ? edge.count : null;
}

function captionOf(node) {
  const edges = node && node.edge_media_to_caption && node.edge_media_to_caption.edges;
  const text = edges && edges[0] && edges[0].node && edges[0].node.text;
  if (typeof text === "string" && text) return text.length > 300 ? text.slice(0, 300) + "…" : text;
  const cap = node && node.caption && node.caption.text;
  if (typeof cap === "string" && cap) return cap.length > 300 ? cap.slice(0, 300) + "…" : cap;
  return "";
}

function mediaType(node) {
  if (!node) return "photo";
  if (node.product_type === "clips" || node.__typename === "GraphVideo" && node.is_video && node.video_view_count != null && node.product_type === "clips") return "reel";
  if (node.__typename === "GraphSidecar" || node.media_type === 8) return "carousel";
  if (node.is_video || node.media_type === 2) return "video";
  return "photo";
}

function bestCandidate(candidates) {
  if (!Array.isArray(candidates) || !candidates.length) return null;
  return [...candidates].sort((a, b) => ((b.width || 0) * (b.height || 0)) - ((a.width || 0) * (a.height || 0)))[0] || null;
}

function mediaIdOf(node) {
  const raw = node && (node.media_id || node.pk || node.id);
  if (raw === null || raw === undefined || raw === "") return null;
  return String(raw).split("_")[0];
}

function timestampFromMediaId(mediaId) {
  if (!mediaId || !/^\d{10,}$/.test(String(mediaId))) return null;
  try {
    const ms = Number(BigInt(String(mediaId)) >> 23n) + 1314220021721;
    if (ms < 1262304000000 || ms > Date.now() + 86400000) return null;
    return Math.floor(ms / 1000);
  } catch { return null; }
}

function mapChild(edge) {
  const node = (edge && edge.node) || edge || {};
  const cand = bestCandidate(node.image_versions2 && node.image_versions2.candidates);
  const thumb = node.display_url || node.thumbnail_src || (cand && cand.url) || null;
  return {
    shortcode: node.shortcode || node.code || null,
    media_id: mediaIdOf(node),
    type: mediaType(node),
    thumbnail: thumb,
    display_url: node.display_url || thumb,
    width: (node.dimensions && node.dimensions.width) || (cand && cand.width) || node.original_width || null,
    height: (node.dimensions && node.dimensions.height) || (cand && cand.height) || node.original_height || null,
    is_video: Boolean(node.is_video || node.media_type === 2),
    video_url: node.video_url || (node.video_versions && node.video_versions[0] && node.video_versions[0].url) || null
  };
}

function mapPost(edge) {
  const node = (edge && edge.node) || edge || {};
  const shortcode = node.shortcode || node.code || null;
  const likes = countOf(node.edge_liked_by) ?? countOf(node.edge_media_preview_like) ?? (typeof node.like_count === "number" ? node.like_count : null);
  const comments = countOf(node.edge_media_to_comment) ?? countOf(node.edge_media_to_parent_comment) ?? (typeof node.comment_count === "number" ? node.comment_count : null);
  const mediaId = mediaIdOf(node);
  const ts = node.taken_at_timestamp || node.taken_at || timestampFromMediaId(mediaId) || null;
  const cand = bestCandidate(node.image_versions2 && node.image_versions2.candidates);
  const thumb = node.thumbnail_src || node.display_url || (cand && cand.url) || null;
  const sidecar = node.edge_sidecar_to_children && Array.isArray(node.edge_sidecar_to_children.edges) ? node.edge_sidecar_to_children.edges : [];
  const carouselMedia = Array.isArray(node.carousel_media) ? node.carousel_media : [];
  const children = sidecar.length ? sidecar.map(mapChild) : carouselMedia.map(mapChild);
  const owner = node.owner || node.user || null;
  const type = mediaType(node);
  return {
    shortcode,
    media_id: mediaId,
    url: shortcode ? "https://www.instagram.com/" + (type === "reel" ? "reel" : "p") + "/" + shortcode + "/" : null,
    type,
    product_type: node.product_type || null,
    caption: captionOf(node),
    likes,
    comments,
    views: typeof node.video_view_count === "number" ? node.video_view_count : (typeof node.play_count === "number" ? node.play_count : (typeof node.view_count === "number" ? node.view_count : null)),
    thumbnail: thumb,
    display_url: node.display_url || thumb,
    width: (node.dimensions && node.dimensions.width) || (cand && cand.width) || node.original_width || null,
    height: (node.dimensions && node.dimensions.height) || (cand && cand.height) || node.original_height || null,
    timestamp: ts,
    taken_at: ts ? new Date(ts * 1000).toISOString() : null,
    is_video: Boolean(node.is_video || node.media_type === 2),
    video_url: node.video_url || (node.video_versions && node.video_versions[0] && node.video_versions[0].url) || null,
    duration: typeof node.video_duration === "number" ? node.video_duration : null,
    carousel_count: children.length || (typeof node.carousel_media_count === "number" ? node.carousel_media_count : null),
    carousel: children,
    owner: owner ? { username: owner.username || null, full_name: owner.full_name || null, avatar: owner.profile_pic_url || null, verified: typeof owner.is_verified === "boolean" ? owner.is_verified : null } : null,
    location: node.location ? { name: node.location.name || null, slug: node.location.slug || null } : null,
    accessibility_caption: node.accessibility_caption || null
  };
}

function postScore(post) {
  if (!post) return 0;
  return ["thumbnail", "likes", "comments", "views", "timestamp", "width", "media_id", "caption", "carousel_count", "owner"]
    .filter((k) => post[k] !== null && post[k] !== undefined && post[k] !== "").length;
}

function mergePost(base, extra) {
  if (!base) return extra;
  if (!extra) return base;
  const merged = { ...base };
  for (const key of Object.keys(extra)) {
    const cur = merged[key];
    const val = extra[key];
    if ((cur === null || cur === undefined || cur === "" || (Array.isArray(cur) && !cur.length)) && val !== null && val !== undefined && val !== "" && !(Array.isArray(val) && !val.length)) {
      merged[key] = val;
    }
  }
  if (!merged.timestamp && merged.media_id) {
    merged.timestamp = timestampFromMediaId(merged.media_id);
    if (merged.timestamp) merged.taken_at = new Date(merged.timestamp * 1000).toISOString();
  }
  if (!merged.display_url && merged.thumbnail) merged.display_url = merged.thumbnail;
  return merged;
}

function mergePostList(base, extra) {
  const list = Array.isArray(base) ? [...base] : [];
  for (const post of Array.isArray(extra) ? extra : []) {
    const at = list.findIndex((p) => p.shortcode && post.shortcode && p.shortcode === post.shortcode);
    if (at >= 0) list[at] = mergePost(list[at], post);
    else if (post.shortcode || post.thumbnail) list.push(post);
  }
  return list;
}

function mapEdges(edge, limit) {
  const edges = edge && Array.isArray(edge.edges) ? edge.edges : [];
  return edges.slice(0, limit).map(mapPost).filter((p) => p.shortcode || p.thumbnail);
}

function fromWebProfile(user, username) {
  if (!user || typeof user !== "object" || !user.username) return null;
  if (String(user.username).toLowerCase() !== username.toLowerCase()) return null;
  const isPrivate = Boolean(user.is_private);
  const bioLinks = Array.isArray(user.bio_links) ? user.bio_links.map((l) => l && l.url).filter(Boolean) : [];
  const posts = isPrivate ? [] : mapEdges(user.edge_owner_to_timeline_media, 12);
  const reels = isPrivate ? [] : mapEdges(user.edge_felix_video_timeline, 12);
  const tagged = isPrivate ? [] : mapEdges(user.edge_user_to_photos_of_you, 12);
  return {
    username: user.username,
    user_id: user.id || null,
    full_name: user.full_name || "",
    name: user.full_name || "",
    bio: user.biography || "",
    external_link: user.external_url || bioLinks[0] || null,
    bio_links: bioLinks,
    avatar: user.profile_pic_url_hd || user.profile_pic_url || null,
    profile_pic_url: user.profile_pic_url_hd || user.profile_pic_url || null,
    verified: Boolean(user.is_verified),
    is_verified: Boolean(user.is_verified),
    private: isPrivate,
    is_private: isPrivate,
    is_business: typeof user.is_business_account === "boolean" ? user.is_business_account : null,
    is_professional: typeof user.is_professional_account === "boolean" ? user.is_professional_account : null,
    category: user.category_name || user.business_category_name || null,
    followers: countOf(user.edge_followed_by),
    followers_count: countOf(user.edge_followed_by),
    following: countOf(user.edge_follow),
    following_count: countOf(user.edge_follow),
    posts_count: countOf(user.edge_owner_to_timeline_media),
    highlight_count: typeof user.highlight_reel_count === "number" ? user.highlight_reel_count : null,
    highlights: [],
    mutual_followers: user.edge_mutual_followed_by && Array.isArray(user.edge_mutual_followed_by.edges)
      ? user.edge_mutual_followed_by.edges.map((e) => e && e.node && e.node.username).filter(Boolean)
      : [],
    posts,
    reels,
    tagged,
    reposts: [],
    profile_url: "https://www.instagram.com/" + user.username + "/",
    source: "web_profile_info"
  };
}

function fromOgMeta(html, username) {
  const ogTitle = metaContent(html, "og:title");
  const ogDescription = metaContent(html, "og:description");
  const ogImage = metaContent(html, "og:image");
  if (!ogTitle || /login/i.test(ogTitle)) return null;
  const titleUser = (ogTitle.match(/\(@([A-Za-z0-9._]+)\)/) || [])[1] || "";
  if (titleUser.toLowerCase() !== username.toLowerCase()) return null;
  const fullName = ogTitle.replace(/\s*\(@[^)]+\).*$/, "").replace(/\s*[•·|-]\s*Instagram.*$/i, "").trim();
  const followers = parseCount(ogDescription, ["Pengikut", "Followers"]);
  const following = parseCount(ogDescription, ["Mengikuti", "Following"]);
  const postsCount = parseCount(ogDescription, ["Postingan", "Posts"]);
  const bioMatch = ogDescription.match(/"([^"]+)"/) || ogDescription.match(/:\s*"([^"]+)"/);
  if (followers === null && !ogImage) return null;
  return {
    username: titleUser,
    user_id: null,
    full_name: fullName,
    name: fullName,
    bio: bioMatch ? bioMatch[1] : "",
    external_link: null,
    bio_links: [],
    avatar: ogImage || null,
    profile_pic_url: ogImage || null,
    verified: null,
    is_verified: null,
    private: null,
    is_private: null,
    is_business: null,
    is_professional: null,
    category: null,
    followers,
    followers_count: followers,
    following,
    following_count: following,
    posts_count: postsCount,
    highlight_count: null,
    highlights: [],
    mutual_followers: [],
    posts: [],
    reels: [],
    tagged: [],
    reposts: [],
    profile_url: "https://www.instagram.com/" + titleUser + "/",
    source: "og_meta"
  };
}

function fromOembed(data, username) {
  if (!data || typeof data !== "object" || !data.author_name) return null;
  if (String(data.author_name).toLowerCase() !== username.toLowerCase()) return null;
  const fullName = String(data.title || "").replace(/['’]s \(@[^)]+\) profile on Instagram.*$/i, "").replace(/\(@[^)]+\) profile on Instagram.*$/i, "").trim();
  return {
    username: data.author_name,
    user_id: null,
    full_name: fullName || "",
    name: fullName || "",
    bio: "",
    external_link: null,
    bio_links: [],
    avatar: data.thumbnail_url || null,
    profile_pic_url: data.thumbnail_url || null,
    verified: null,
    is_verified: null,
    private: null,
    is_private: null,
    is_business: null,
    is_professional: null,
    category: null,
    followers: null,
    followers_count: null,
    following: null,
    following_count: null,
    posts_count: null,
    highlight_count: null,
    highlights: [],
    mutual_followers: [],
    posts: [],
    reels: [],
    tagged: [],
    reposts: [],
    profile_url: "https://www.instagram.com/" + data.author_name + "/",
    source: "oembed"
  };
}

function numOrNull(v) {
  return typeof v === "number" && Number.isFinite(v) ? v : null;
}

function deepWalk(root, visit, seen) {
  if (!root || typeof root !== "object") return;
  seen = seen || new Set();
  if (seen.has(root)) return;
  seen.add(root);
  visit(root);
  if (Array.isArray(root)) {
    for (const item of root) deepWalk(item, visit, seen);
  } else {
    for (const value of Object.values(root)) deepWalk(value, visit, seen);
  }
}

function collectFromData(data, username, acc) {
  deepWalk(data, (obj) => {
    if (Array.isArray(obj)) return;
    if (obj.username && String(obj.username).toLowerCase() === username.toLowerCase()) {
      const score = ["follower_count", "edge_followed_by", "biography", "media_count", "edge_owner_to_timeline_media", "is_verified", "profile_pic_url_hd"]
        .filter((k) => obj[k] !== undefined && obj[k] !== null).length;
      if (score >= 2 && (!acc.user || score > acc.userScore)) {
        acc.user = obj;
        acc.userScore = score;
      }
    }
    for (const key of ["polaris_timeline_connection", "polaris_ordered_timeline_connection", "edge_owner_to_timeline_media"]) {
      const conn = obj[key];
      if (conn && Array.isArray(conn.edges) && conn.edges.length) {
        const posts = mapEdges(conn, 12);
        if (posts.length > acc.posts.length) acc.posts = posts;
        if (typeof conn.count === "number") acc.postsCount = conn.count;
      }
    }
    for (const key of ["polaris_clips_connection", "edge_felix_video_timeline", "clips_connection"]) {
      const conn = obj[key];
      if (conn && Array.isArray(conn.edges) && conn.edges.length) {
        const reels = mapEdges(conn, 12);
        if (reels.length > acc.reels.length) acc.reels = reels;
      }
    }
    const taggedConn = obj.edge_user_to_photos_of_you || obj.polaris_tagged_connection;
    if (taggedConn && Array.isArray(taggedConn.edges) && taggedConn.edges.length) {
      const tagged = mapEdges(taggedConn, 12);
      if (tagged.length > acc.tagged.length) acc.tagged = tagged;
    }
    for (const key of ["polaris_reposts_connection", "edge_user_to_reposts", "reposts_connection"]) {
      const conn = obj[key];
      if (conn && Array.isArray(conn.edges) && conn.edges.length) {
        const reposts = mapEdges(conn, 12);
        if (reposts.length > acc.reposts.length) acc.reposts = reposts;
      }
    }
    for (const key of ["edge_highlight_reels", "highlight_reels", "polaris_highlight_reels_connection"]) {
      const conn = obj[key];
      const edges = conn && Array.isArray(conn.edges) ? conn.edges : (Array.isArray(conn) ? conn : []);
      if (edges.length) {
        const highlights = edges.slice(0, 24).map((edge) => {
          const node = (edge && edge.node) || edge || {};
          const cover = node.cover_media_cropped_thumbnail || node.cover_media || {};
          return {
            id: node.id || null,
            title: node.title || "",
            cover: cover.url || cover.thumbnail_src || cover.display_url || (node.cover_media_cropped_thumbnail && node.cover_media_cropped_thumbnail.url) || null
          };
        }).filter((h) => h.id || h.title || h.cover);
        if (highlights.length > acc.highlights.length) acc.highlights = highlights;
      }
    }
  });
  return acc;
}

function profileFromCollected(acc, username, source) {
  const user = acc.user;
  if (!user) return null;
  if (user.edge_followed_by || user.edge_owner_to_timeline_media) {
    const legacy = fromWebProfile(user, username);
    if (legacy) {
      if (!legacy.private) {
        legacy.posts = mergePostList(legacy.posts, acc.posts);
        legacy.reels = mergePostList(legacy.reels, mergePostList(acc.reels, legacy.posts.filter((post) => post.type === "reel" || post.is_video)));
        legacy.tagged = mergePostList(legacy.tagged, acc.tagged);
        legacy.reposts = mergePostList(legacy.reposts, acc.reposts);
        if (!legacy.highlights.length && acc.highlights.length) legacy.highlights = acc.highlights;
        if (legacy.highlight_count === null && acc.highlights.length) legacy.highlight_count = acc.highlights.length;
      }
      legacy.source = source;
      return legacy;
    }
  }
  const isPrivate = typeof user.is_private === "boolean" ? user.is_private : null;
  const bioLinks = Array.isArray(user.bio_links) ? user.bio_links.map((l) => l && (l.url || l.lynx_url)).filter(Boolean) : [];
  const avatar = user.profile_pic_url_hd || user.hd_profile_pic_url_info && user.hd_profile_pic_url_info.url || user.profile_pic_url || null;
  const followers = numOrNull(user.follower_count) ?? countOf(user.edge_followed_by);
  const following = numOrNull(user.following_count) ?? countOf(user.edge_follow);
  const postsCount = numOrNull(user.media_count) ?? acc.postsCount ?? countOf(user.edge_owner_to_timeline_media);
  if (followers === null && !user.biography && !acc.posts.length) return null;
  return {
    username: user.username,
    user_id: user.pk || user.id || null,
    full_name: user.full_name || "",
    name: user.full_name || "",
    bio: user.biography || "",
    external_link: user.external_url || bioLinks[0] || null,
    bio_links: bioLinks,
    avatar,
    profile_pic_url: avatar,
    verified: typeof user.is_verified === "boolean" ? user.is_verified : null,
    is_verified: typeof user.is_verified === "boolean" ? user.is_verified : null,
    private: isPrivate,
    is_private: isPrivate,
    is_business: typeof user.is_business_account === "boolean" ? user.is_business_account : (typeof user.is_business === "boolean" ? user.is_business : null),
    is_professional: typeof user.is_professional_account === "boolean" ? user.is_professional_account : null,
    category: user.category_name || user.business_category_name || user.category || null,
    followers,
    followers_count: followers,
    following,
    following_count: following,
    posts_count: postsCount,
    highlight_count: numOrNull(user.highlight_reel_count) ?? (acc.highlights.length || null),
    highlights: isPrivate ? [] : acc.highlights,
    mutual_followers: [],
    posts: isPrivate ? [] : acc.posts,
    reels: isPrivate ? [] : mergePostList(acc.reels, acc.posts.filter((post) => post.type === "reel" || post.is_video)),
    tagged: isPrivate ? [] : acc.tagged,
    reposts: isPrivate ? [] : acc.reposts,
    profile_url: "https://www.instagram.com/" + user.username + "/",
    source
  };
}

function parseSsrHtml(html, username) {
  const acc = { user: null, userScore: 0, posts: [], reels: [], tagged: [], reposts: [], highlights: [], postsCount: null };
  const scripts = html.match(/<script[^>]*type="application\/json"[^>]*>([\s\S]*?)<\/script>/g) || [];
  for (const tag of scripts) {
    const body = tag.replace(/^<script[^>]*>/, "").replace(/<\/script>$/, "");
    let json = null;
    try { json = JSON.parse(body); } catch { continue; }
    collectFromData(json, username, acc);
  }
  if (!acc.user) {
    const unescaped = html.replace(/\\u0026/g, "&").replace(/\\\//g, "/");
    for (const marker of ["xig_user_by_igid_v2", "xdt_api__v1__users__web_profile_info__connection"]) {
      const at = unescaped.indexOf(marker);
      if (at < 0) continue;
      const slice = unescaped.slice(at, at + 400000);
      const bio = (slice.match(/"biography":"((?:[^"\\]|\\.)*)"/) || [])[1];
      if (bio) {
        try { acc.user = { username, biography: JSON.parse('"' + bio + '"') }; } catch {}
      }
    }
  }
  return profileFromCollected(acc, username, "ssr_html");
}

function harvestDocIds(html) {
  const out = [];
  const re = /"queryID":"(\d+)"[\s\S]{0,300}?"queryName":"(Polaris[^"]*Profile[^"]*)"/g;
  let m;
  while ((m = re.exec(html)) !== null) out.push({ docId: m[1], name: m[2] });
  return out;
}

function mergeProfile(base, extra) {
  if (!base) return extra;
  if (!extra) return base;
  const merged = { ...base };
  for (const key of Object.keys(extra)) {
    const cur = merged[key];
    const val = extra[key];
    if ((cur === null || cur === undefined || cur === "" || (Array.isArray(cur) && !cur.length)) && val !== null && val !== undefined && val !== "" && !(Array.isArray(val) && !val.length)) {
      merged[key] = val;
    }
  }
  for (const key of ["posts", "reels", "tagged", "reposts"]) {
    merged[key] = mergePostList(merged[key], extra[key]);
  }
  if (!merged.highlights.length && extra.highlights && extra.highlights.length) merged.highlights = extra.highlights;
  if (merged.highlight_count === null && merged.highlights.length) merged.highlight_count = merged.highlights.length;
  if (!merged.private) {
    merged.reels = mergePostList(merged.reels, merged.posts.filter((post) => post.type === "reel" || post.is_video));
  }
  if (merged.private) {
    merged.posts = [];
    merged.reels = [];
    merged.tagged = [];
    merged.reposts = [];
    merged.highlights = [];
  }
  return merged;
}

function isComplete(profile) {
  if (!profile || profile.followers === null || profile.verified === null || profile.private === null) return false;
  if (profile.private) return true;
  if (!profile.posts.length) return false;
  return profile.posts.every((post) => post.thumbnail && post.timestamp);
}

function collectMediaNode(data, shortcode) {
  let found = null;
  let foundScore = -1;
  deepWalk(data, (obj) => {
    if (Array.isArray(obj)) return;
    const code = obj.shortcode || obj.code;
    if (code !== shortcode) return;
    const post = mapPost(obj);
    const score = postScore(post);
    if (score > foundScore) {
      found = post;
      foundScore = score;
    }
  });
  return found;
}

function parseMediaHtml(html, shortcode) {
  let best = null;
  const scripts = html.match(/<script[^>]*type="application\/json"[^>]*>([\s\S]*?)<\/script>/g) || [];
  for (const tag of scripts) {
    const body = tag.replace(/^<script[^>]*>/, "").replace(/<\/script>$/, "");
    let json = null;
    try { json = JSON.parse(body); } catch { continue; }
    const post = collectMediaNode(json, shortcode);
    if (post && postScore(post) > postScore(best)) best = post;
  }
  const ogImage = metaContent(html, "og:image");
  const ogTitle = metaContent(html, "og:title");
  const ogDescription = metaContent(html, "og:description");
  const likes = parseCount(ogDescription, ["suka", "likes"]);
  const comments = parseCount(ogDescription, ["komentar", "comments"]);
  if (ogImage || likes !== null || comments !== null) {
    const fromMeta = {
      shortcode,
      thumbnail: ogImage || null,
      display_url: ogImage || null,
      likes,
      comments,
      caption: ogTitle && !/login/i.test(ogTitle) ? ogTitle.replace(/\s+on Instagram.*$/i, "").slice(0, 300) : ""
    };
    best = mergePost(best, fromMeta);
  }
  return best;
}

async function enrichPost(post, username, apiHeaders) {
  if (!post || !post.shortcode) return post;
  let enriched = post;
  const needsDetail = !enriched.thumbnail || enriched.likes === null || enriched.comments === null || !enriched.timestamp || (enriched.is_video && enriched.views === null);
  if (!needsDetail) return enriched;
  const pageHeaders = {
    "User-Agent": USER_AGENTS[0],
    Accept: "text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,*/*;q=0.8",
    "Accept-Language": "en-US,en;q=0.9",
    Referer: "https://www.instagram.com/" + encodeURIComponent(username) + "/",
    "Sec-Fetch-Dest": "document",
    "Sec-Fetch-Mode": "navigate",
    "Sec-Fetch-Site": "same-origin",
    "Upgrade-Insecure-Requests": "1"
  };
  const paths = [
    "https://www.instagram.com/p/" + post.shortcode + "/",
    "https://www.instagram.com/reel/" + post.shortcode + "/",
    "https://www.instagram.com/p/" + post.shortcode + "/embed/captioned/"
  ];
  for (const url of paths) {
    if (enriched.thumbnail && enriched.likes !== null && enriched.comments !== null && enriched.timestamp) break;
    try {
      const resp = await fetch(url, { signal: AbortSignal.timeout(20000), redirect: "manual", headers: pageHeaders });
      const html = await resp.text().catch(() => "");
      if (!html || html.length < 1000) continue;
      const parsed = parseMediaHtml(html, post.shortcode);
      if (parsed) enriched = mergePost(enriched, parsed);
    } catch {}
  }
  if (!enriched.thumbnail || !enriched.media_id || !enriched.width) {
    try {
      const { json } = await getJson(
        "https://www.instagram.com/api/v1/oembed/?url=" + encodeURIComponent("https://www.instagram.com/p/" + post.shortcode + "/"),
        { "User-Agent": USER_AGENTS[0], Accept: "application/json" }
      );
      if (json && json.thumbnail_url) {
        enriched = mergePost(enriched, {
          shortcode: post.shortcode,
          media_id: json.media_id ? String(json.media_id).split("_")[0] : null,
          thumbnail: json.thumbnail_url,
          display_url: json.thumbnail_url,
          width: json.thumbnail_width || null,
          height: json.thumbnail_height || null,
          caption: json.title ? String(json.title).slice(0, 300) : "",
          owner: json.author_name ? { username: json.author_name, full_name: null, avatar: null, verified: null } : null
        });
      }
    } catch {}
  }
  if ((enriched.likes === null || enriched.comments === null) && enriched.media_id) {
    try {
      const { json } = await getJson(
        "https://i.instagram.com/api/v1/media/" + enriched.media_id + "/info/",
        apiHeaders(USER_AGENTS[0])
      );
      const item = json && Array.isArray(json.items) && json.items[0];
      if (item) enriched = mergePost(enriched, mapPost(item));
    } catch {}
  }
  return enriched;
}

async function enrichProfilePosts(profile, username, apiHeaders) {
  if (!profile || profile.private || !profile.posts.length) return profile;
  const enrichedPosts = [];
  for (let i = 0; i < profile.posts.length; i += 4) {
    const batch = profile.posts.slice(i, i + 4);
    enrichedPosts.push(...await Promise.all(batch.map((post) => enrichPost(post, username, apiHeaders).catch(() => post))));
  }
  profile.posts = enrichedPosts;
  profile.reels = mergePostList(profile.reels, enrichedPosts.filter((post) => post.type === "reel" || post.is_video));
  return profile;
}

async function getJson(url, headers) {
  const resp = await fetch(url, { signal: AbortSignal.timeout(20000), headers });
  const text = await resp.text().catch(() => "");
  let json = null;
  try { json = JSON.parse(text); } catch {}
  return { status: resp.status, json, text };
}

async function stalkig(input) {
  const rawInput = String(input || "").trim();
  const username = extractUsername(input);
  if (!username || !/^[A-Za-z0-9._]{1,30}$/.test(username) || username.startsWith(".") || username.endsWith(".") || (!/instagram\.com/i.test(rawInput) && /[^A-Za-z0-9._@]/.test(rawInput))) {
    throw bad("Parameter username wajib diisi dengan username Instagram yang valid.");
  }
  const key = username.toLowerCase();
  const cached = cache.get(key);
  if (cached && Date.now() - cached.at < (isComplete(cached.data) ? CACHE_TTL : 2 * 60 * 1000)) return cached.data;
  let notFound = false;
  let lastStatus = 0;
  let best = null;
  const apiHeaders = (ua) => ({
    "User-Agent": ua,
    "x-ig-app-id": "936619743392459",
    "x-asbd-id": "129477",
    "x-ig-www-claim": "0",
    "x-requested-with": "XMLHttpRequest",
    Accept: "application/json",
    "Accept-Language": "en-US,en;q=0.9,id;q=0.8",
    Referer: "https://www.instagram.com/" + encodeURIComponent(username) + "/",
    "sec-ch-ua": "\"Chromium\";v=\"131\", \"Google Chrome\";v=\"131\"",
    "sec-ch-ua-mobile": "?0",
    "sec-ch-ua-platform": "\"Windows\"",
    "Sec-Fetch-Dest": "empty",
    "Sec-Fetch-Mode": "cors",
    "Sec-Fetch-Site": "same-origin"
  });
  const hosts = ["https://www.instagram.com", "https://i.instagram.com"];
  for (let i = 0; i < hosts.length && !isComplete(best); i++) {
    try {
      const { status, json } = await getJson(
        hosts[i] + "/api/v1/users/web_profile_info/?username=" + encodeURIComponent(username),
        apiHeaders(USER_AGENTS[i % USER_AGENTS.length])
      );
      lastStatus = status;
      const user = json && json.data && json.data.user;
      const profile = fromWebProfile(user, username);
      if (profile) best = mergeProfile(best, profile);
      if (status === 404) notFound = true;
    } catch {}
  }
  let ssrHtml = "";
  const pageVariants = [
    {
      "User-Agent": USER_AGENTS[0],
      Accept: "text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,*/*;q=0.8",
      "Accept-Language": "en-US,en;q=0.9",
      "Sec-Fetch-Dest": "document",
      "Sec-Fetch-Mode": "navigate",
      "Sec-Fetch-Site": "none",
      "Upgrade-Insecure-Requests": "1"
    },
    {
      "User-Agent": "facebookexternalhit/1.1",
      Accept: "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
      "Accept-Language": "en-US,en;q=0.9,id;q=0.8"
    },
    {
      "User-Agent": USER_AGENTS[2],
      Accept: "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
      "Accept-Language": "id-ID,id;q=0.9,en-US;q=0.8,en;q=0.7",
      "Sec-Fetch-Dest": "document",
      "Sec-Fetch-Mode": "navigate",
      "Sec-Fetch-Site": "none"
    }
  ];
  for (const headers of pageVariants) {
    if (isComplete(best)) break;
    try {
      const resp = await fetch("https://www.instagram.com/" + encodeURIComponent(username) + "/", {
        signal: AbortSignal.timeout(25000),
        redirect: "manual",
        headers
      });
      lastStatus = resp.status;
      if (resp.status === 404) notFound = true;
      const html = await resp.text().catch(() => "");
      if (!html) continue;
      if (html.length > ssrHtml.length) ssrHtml = html;
      const ssr = parseSsrHtml(html, username);
      if (ssr) best = mergeProfile(best, ssr);
      const og = fromOgMeta(html, username);
      if (og) best = mergeProfile(best, og);
    } catch {}
  }
  if (!isComplete(best)) {
    const docIds = harvestDocIds(ssrHtml);
    const known = [
      { docId: "27981003384861049", name: "PolarisLoggedOutDesktopWWWProfileRootContentQuery" },
      { docId: "27126064893724785", name: "PolarisLoggedOutDesktopWWWProfilePostsTabContentQuery" },
      { docId: "27937681195819736", name: "PolarisProfilePageContentQuery" }
    ];
    const tries = [...docIds, ...known.filter((k) => !docIds.some((d) => d.docId === k.docId))].slice(0, 4);
    for (const { docId, name } of tries) {
      if (isComplete(best)) break;
      try {
        const body = new URLSearchParams({
          doc_id: docId,
          variables: JSON.stringify({ username, debug: null, enable_integrity_filters: true })
        });
        const resp = await fetch("https://www.instagram.com/api/graphql", {
          method: "POST",
          signal: AbortSignal.timeout(25000),
          headers: {
            ...apiHeaders(USER_AGENTS[0]),
            "Content-Type": "application/x-www-form-urlencoded",
            "x-fb-friendly-name": name
          },
          body: body.toString()
        });
        lastStatus = resp.status;
        const text = await resp.text().catch(() => "");
        let json = null;
        try { json = JSON.parse(text); } catch {}
        if (json && json.data) {
          const acc = collectFromData(json.data, username, { user: null, userScore: 0, posts: [], reels: [], tagged: [], reposts: [], highlights: [], postsCount: null });
          const profile = profileFromCollected(acc, username, "graphql");
          if (profile) best = mergeProfile(best, profile);
        }
      } catch {}
    }
  }
  if (!best) {
    try {
      const { status, json } = await getJson(
        "https://www.instagram.com/api/v1/oembed/?url=" + encodeURIComponent("https://www.instagram.com/" + username + "/"),
        { "User-Agent": USER_AGENTS[0], Accept: "application/json" }
      );
      lastStatus = status;
      const profile = fromOembed(json, username);
      if (profile) best = profile;
      if (status === 404) notFound = true;
    } catch {}
  }
  if (best) {
    best = await enrichProfilePosts(best, username, apiHeaders).catch(() => best);
    cache.set(key, { at: Date.now(), data: best });
    return best;
  }
  if (notFound) {
    throw bad("Akun Instagram \"" + username + "\" tidak ditemukan. Cek lagi ejaan username-nya ya.", 404);
  }
  throw bad("Profil Instagram gagal dibaca" + (lastStatus ? " (HTTP " + lastStatus + ")" : "") + ", Instagram lagi membatasi request. Coba lagi sebentar lagi.", 502);
}

module.exports = stalkig;
module.exports.stalkig = stalkig;
module.exports.extractUsername = extractUsername;
module.exports.fromWebProfile = fromWebProfile;
module.exports.parseSsrHtml = parseSsrHtml;
module.exports.fromOgMeta = fromOgMeta;
module.exports.parseCount = parseCount;
module.exports.mapPost = mapPost;
module.exports.enrichPost = enrichPost;
module.exports.parseMediaHtml = parseMediaHtml;
