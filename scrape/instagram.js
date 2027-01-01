const https = require("https");

const UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36";

function request(url, options) {
  options = options || {};
  return new Promise((resolve, reject) => {
    const parsed = new URL(url);
    const body = options.body || "";
    const req = https.request(
      {
        hostname: parsed.hostname,
        path: parsed.pathname + parsed.search,
        method: options.method || "GET",
        timeout: 30000,
        headers: Object.assign(
          {
            "User-Agent": UA,
            Accept: options.accept || "text/html,application/xhtml+xml,application/json;q=0.9,*/*;q=0.8",
            "Accept-Language": "en-US,en;q=0.9,id;q=0.8"
          },
          options.headers || {},
          body ? { "Content-Length": Buffer.byteLength(body) } : {}
        )
      },
      (resp) => {
        const chunks = [];
        resp.on("data", (chunk) => chunks.push(chunk));
        resp.on("end", () => {
          resolve({
            status: resp.statusCode,
            headers: resp.headers,
            text: Buffer.concat(chunks).toString("utf8")
          });
        });
      }
    );
    req.on("timeout", () => req.destroy(new Error("timeout")));
    req.on("error", reject);
    if (body) req.write(body);
    req.end();
  });
}

function unescapeText(value) {
  if (!value) return "";
  return String(value)
    .replace(/\\u0026/g, "&")
    .replace(/\\\//g, "/")
    .replace(/\\"/g, '"')
    .replace(/\\n/g, "\n")
    .replace(/&amp;/g, "&")
    .replace(/&quot;/g, '"')
    .replace(/&#0?39;/g, "'");
}

function pickImage(node) {
  const candidates =
    (node && node.image_versions2 && node.image_versions2.candidates) ||
    (node && node.display_resources) ||
    [];
  let best = "";
  let bestWidth = 0;
  for (const item of candidates) {
    const url = item.url || item.src || "";
    const width = Number(item.width || item.config_width || 0);
    if (url && width >= bestWidth) {
      best = url;
      bestWidth = width;
    }
  }
  return best || (node && (node.display_url || node.thumbnail_src || "")) || "";
}

function pickVideo(node) {
  const versions = (node && node.video_versions) || [];
  let best = "";
  let bestWidth = 0;
  for (const item of versions) {
    const url = item.url || "";
    const width = Number(item.width || 0);
    if (url && width >= bestWidth) {
      best = url;
      bestWidth = width;
    }
  }
  return best || (node && node.video_url) || "";
}

function mediaItem(node) {
  const video = pickVideo(node);
  const image = pickImage(node);
  return {
    type: video ? "video" : "image",
    url: video || image,
    thumbnail: image,
    width: Number((node && (node.original_width || node.dimensions?.width)) || 0),
    height: Number((node && (node.original_height || node.dimensions?.height)) || 0)
  };
}

function fromItem(item, shortcode) {
  if (!item) return null;
  const children =
    item.carousel_media ||
    (item.edge_sidecar_to_children && item.edge_sidecar_to_children.edges.map((edge) => edge.node)) ||
    null;
  const media = children ? children.map(mediaItem) : [mediaItem(item)];
  const valid = media.filter((entry) => entry.url);
  if (!valid.length) return null;
  const owner = item.user || item.owner || {};
  const caption =
    (item.caption && item.caption.text) ||
    (item.edge_media_to_caption &&
      item.edge_media_to_caption.edges[0] &&
      item.edge_media_to_caption.edges[0].node.text) ||
    "";
  const type = children ? "carousel" : valid[0].type;
  return {
    type,
    shortcode: item.code || item.shortcode || shortcode,
    caption,
    username: owner.username || "",
    author: owner.full_name || owner.username || "",
    avatar: owner.profile_pic_url || owner.profile_pic_url_hd || "",
    thumbnail: valid[0].thumbnail || "",
    media: valid,
    video: (valid.find((entry) => entry.type === "video") || {}).url || "",
    images: valid.filter((entry) => entry.type === "image").map((entry) => entry.url),
    duration: Number(item.video_duration || 0),
    stats: {
      likes: Number(item.like_count || (item.edge_media_preview_like && item.edge_media_preview_like.count) || 0),
      comments: Number(item.comment_count || (item.edge_media_to_comment && item.edge_media_to_comment.count) || 0),
      views: Number(item.view_count || item.play_count || item.video_view_count || 0)
    }
  };
}

function fromHtml(html, shortcode) {
  const videos = [];
  const images = [];
  const seen = new Set();
  const add = (list, raw) => {
    const url = unescapeText(raw);
    if (url && url.includes("cdninstagram") && !seen.has(url)) {
      seen.add(url);
      list.push(url);
    }
  };
  for (const match of html.matchAll(/"video_url"\s*:\s*"([^"]+)"/g)) add(videos, match[1]);
  for (const match of html.matchAll(/"display_url"\s*:\s*"([^"]+)"/g)) add(images, match[1]);
  const ogVideo = html.match(/property="og:video(?::secure_url)?"\s+content="([^"]+)"/);
  const ogImage = html.match(/property="og:image"\s+content="([^"]+)"/);
  if (ogVideo) add(videos, ogVideo[1]);
  if (ogImage) add(images, ogImage[1]);
  if (!videos.length && !images.length) return null;
  const usernameMatch =
    html.match(/"owner"\s*:\s*\{[^}]*"username"\s*:\s*"([^"]+)"/) ||
    html.match(/"username"\s*:\s*"([^"]+)"/);
  const captionMatch =
    html.match(/"edge_media_to_caption"[\s\S]{0,300}?"text"\s*:\s*"((?:[^"\\]|\\.)*)"/) ||
    html.match(/property="og:description"\s+content="([^"]+)"/);
  const media = videos
    .map((url) => ({ type: "video", url, thumbnail: images[0] || "", width: 0, height: 0 }))
    .concat(
      videos.length
        ? []
        : images.map((url) => ({ type: "image", url, thumbnail: url, width: 0, height: 0 }))
    );
  return {
    type: media.length > 1 ? "carousel" : media[0].type,
    shortcode,
    caption: captionMatch ? unescapeText(captionMatch[1]) : "",
    username: usernameMatch ? usernameMatch[1] : "",
    author: usernameMatch ? usernameMatch[1] : "",
    avatar: "",
    thumbnail: images[0] || "",
    media,
    video: videos[0] || "",
    images: videos.length ? [] : images,
    duration: 0,
    stats: { likes: 0, comments: 0, views: 0 }
  };
}

async function viaGraphql(shortcode, pageUrl) {
  const page = await request(pageUrl);
  const lsdMatch = page.text.match(/"LSD",\[\],\{"token":"([^"]+)"/) || page.text.match(/lsd":"([^"]+)"/);
  const cookies = (page.headers["set-cookie"] || []).map((item) => item.split(";")[0]).join("; ");
  const csrfMatch = cookies.match(/csrftoken=([^;]+)/);
  if (!lsdMatch) return fromHtml(page.text, shortcode);
  const body = new URLSearchParams({
    variables: JSON.stringify({ shortcode }),
    doc_id: "10015901848480474",
    lsd: lsdMatch[1]
  }).toString();
  const resp = await request("https://www.instagram.com/graphql/query", {
    method: "POST",
    body,
    accept: "application/json",
    headers: {
      "Content-Type": "application/x-www-form-urlencoded",
      "X-IG-App-ID": "936619743392459",
      "X-FB-LSD": lsdMatch[1],
      "X-CSRFToken": csrfMatch ? csrfMatch[1] : "",
      Cookie: cookies,
      Referer: pageUrl,
      Origin: "https://www.instagram.com"
    }
  });
  try {
    const json = JSON.parse(resp.text);
    const data = json.data || {};
    const info = data.xdt_api__v1__media__shortcode__web_info;
    const item = (info && info.items && info.items[0]) || data.shortcode_media || null;
    const result = fromItem(item, shortcode);
    if (result) return result;
  } catch {}
  return fromHtml(page.text, shortcode);
}

function decodeSnap(text) {
  const match = text.match(/eval\(function\(h,u,n,t,e,r\)\{[\s\S]*?\}\("([\s\S]*?)",(\d+),"([^"]*)",(\d+),(\d+),(\d+)\)\)/);
  if (!match) return text;
  const h = match[1];
  const n = match[3];
  const t = Number(match[4]);
  const e = Number(match[5]);
  const chars = "0123456789abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ+/".split("");
  const convert = (value, from, to) => {
    const source = chars.slice(0, from);
    const target = chars.slice(0, to);
    let number = value
      .split("")
      .reverse()
      .reduce((sum, ch, index) => (source.indexOf(ch) !== -1 ? sum + source.indexOf(ch) * Math.pow(from, index) : sum), 0);
    let out = "";
    while (number > 0) {
      out = target[number % to] + out;
      number = (number - (number % to)) / to;
    }
    return out || "0";
  };
  let result = "";
  for (let i = 0; i < h.length; i++) {
    let part = "";
    while (h[i] !== n[e]) {
      part += h[i];
      i++;
    }
    for (let j = 0; j < n.length; j++) part = part.replace(new RegExp(n[j], "g"), j);
    result += String.fromCharCode(Number(convert(part, e, 10)) - t);
  }
  result.kind = kind;
  if (kind === "highlight" || kind === "story") result.type = kind;
  return result;
}

async function viaSnap(url) {
  const home = await request("https://snapsave.app/");
  const cookies = (home.headers["set-cookie"] || []).map((item) => item.split(";")[0]).join("; ");
  const tokenMatch = home.text.match(/name="token"\s+value="([^"]+)"/);
  const body = new URLSearchParams({ url, token: tokenMatch ? tokenMatch[1] : "" }).toString();
  const resp = await request("https://snapsave.app/action.php?lang=en", {
    method: "POST",
    body,
    headers: {
      "Content-Type": "application/x-www-form-urlencoded",
      Cookie: cookies,
      Referer: "https://snapsave.app/",
      Origin: "https://snapsave.app"
    }
  });
  const html = decodeSnap(resp.text).replace(/\\"/g, '"').replace(/\\\//g, "/");
  const media = [];
  const itemPattern = /download-items__thumb"><img[^>]+src="([^"]+)"[\s\S]*?icon-dl(video|image)[\s\S]*?<a[^>]+href="([^"]+)"/g;
  for (const match of html.matchAll(itemPattern)) {
    media.push({
      type: match[2],
      url: unescapeText(match[3]),
      thumbnail: unescapeText(match[1]),
      width: 0,
      height: 0
    });
  }
  return media;
}

async function viaOembed(pageUrl) {
  const resp = await request(
    "https://www.instagram.com/api/v1/oembed/?url=" + encodeURIComponent(pageUrl),
    { accept: "application/json" }
  );
  const json = JSON.parse(resp.text);
  return {
    caption: json.title || "",
    username: json.author_name || "",
    thumbnail: json.thumbnail_url || ""
  };
}

async function instagram(raw) {
  let parsed;
  try {
    parsed = new URL(raw);
  } catch {
    const err = new Error("URL Instagram tidak valid.");
    err.statusCode = 400;
    throw err;
  }
  const host = parsed.hostname.toLowerCase();
  if (
    !["http:", "https:"].includes(parsed.protocol) ||
    (host !== "instagram.com" && !host.endsWith(".instagram.com") && host !== "instagr.am")
  ) {
    const err = new Error("URL harus dari instagram.com.");
    err.statusCode = 400;
    throw err;
  }
  const highlightMatch = parsed.pathname.match(/\/stories\/highlights\/([0-9]+)/);
  const storyMatch = parsed.pathname.match(/\/stories\/([A-Za-z0-9._]+)\/([0-9]+)/);
  const match = parsed.pathname.match(/\/(p|reel|reels|tv)\/([A-Za-z0-9_-]+)/);
  if (!match && !highlightMatch && !storyMatch) {
    const err = new Error("URL harus link postingan, reels, sorotan, atau story Instagram.");
    err.statusCode = 400;
    throw err;
  }
  const kind = highlightMatch ? "highlight" : storyMatch ? "story" : match[1] === "p" ? "post" : "reel";
  const shortcode = highlightMatch ? highlightMatch[1] : storyMatch ? storyMatch[2] : match[2];
  const pageUrl = highlightMatch ? "https://www.instagram.com/stories/highlights/" + shortcode + "/" : storyMatch ? "https://www.instagram.com/stories/" + storyMatch[1] + "/" + shortcode + "/" : "https://www.instagram.com/p/" + shortcode + "/";
  let result = null;
  if (kind === "post" || kind === "reel") {
    try {
      result = await viaGraphql(shortcode, pageUrl);
    } catch {}
  } else {
    try {
      const page = await request(pageUrl);
      result = fromHtml(page.text, shortcode);
    } catch {}
  }
  if (!result) {
    try {
      const embed = await request("https://www.instagram.com/p/" + shortcode + "/embed/captioned/");
      result = fromHtml(embed.text, shortcode);
    } catch {}
  }
  if (!result || !result.video || kind === "highlight" || kind === "story") {
    try {
      const media = await viaSnap(raw);
      if (media.length) {
        let info = { caption: "", username: "", thumbnail: "" };
        try {
          info = await viaOembed(pageUrl);
        } catch {}
        const base = result || {
          caption: "",
          username: "",
          author: "",
          avatar: "",
          thumbnail: "",
          duration: 0,
          stats: { likes: 0, comments: 0, views: 0 }
        };
        result = {
          type: kind === "highlight" || kind === "story" ? kind : media.length > 1 ? "carousel" : media[0].type,
          shortcode,
          caption: base.caption || info.caption,
          username: base.username || info.username,
          author: base.author || info.username,
          avatar: base.avatar || "",
          thumbnail: info.thumbnail || media[0].thumbnail || base.thumbnail || "",
          media,
          video: (media.find((entry) => entry.type === "video") || {}).url || "",
          images: media.filter((entry) => entry.type === "image").map((entry) => entry.url),
          duration: base.duration || 0,
          stats: base.stats || { likes: 0, comments: 0, views: 0 }
        };
      }
    } catch {}
  }
  if (!result) {
    const err = new Error("Media Instagram tidak ditemukan / akun privat / Instagram lagi membatasi, coba lagi sebentar lagi.");
    err.statusCode = 404;
    throw err;
  }
  result.kind = kind;
  if (kind === "highlight" || kind === "story") result.type = kind;
  return result;
}

module.exports = instagram;
