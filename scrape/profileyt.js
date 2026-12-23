const path = require("path");
const fs = require("fs");
const os = require("os");
const crypto = require("crypto");
const { createCanvas, loadImage, GlobalFonts } = require("@napi-rs/canvas");
const config = require("../config");
const RESULT_DIR = path.join(__dirname, "..", "results", "profileyt");
const FONT_DIRS = [path.join(__dirname, "fonts"), path.join(os.tmpdir(), "yt-profile-fonts")];
const SCRAPE_CACHE = new Map();
const SCRAPE_TTL_MS = 10 * 60 * 1000;
function fetchT(url, options, ms) {
  return fetch(url, { ...(options || {}), signal: AbortSignal.timeout(ms || 10000) });
}
const KEEP_MS = 24 * 60 * 60 * 1000;
const ROBOTO_FONTS = [
  ["Roboto-Regular.ttf", "Roboto", "https://github.com/googlefonts/roboto-2/raw/main/src/hinted/Roboto-Regular.ttf"],
  ["Roboto-Medium.ttf", "Roboto Medium", "https://github.com/googlefonts/roboto-2/raw/main/src/hinted/Roboto-Medium.ttf"],
  ["Roboto-Bold.ttf", "Roboto Bold", "https://github.com/googlefonts/roboto-2/raw/main/src/hinted/Roboto-Bold.ttf"],
  ["RobotoCondensed-Bold.ttf", "Roboto Condensed", "https://github.com/googlefonts/roboto-2/raw/main/src/hinted/RobotoCondensed-Bold.ttf"]
];
function httpError(statusCode, message) {
  const err = new Error(message);
  err.statusCode = statusCode;
  return err;
}
let fontsPromise = null;
async function ensureFonts() {
  if (fontsPromise) return Promise.race([fontsPromise, new Promise((r) => setTimeout(r, 3000))]);
  fontsPromise = (async () => {
    try { fs.mkdirSync(FONT_DIRS[1], { recursive: true }); } catch {}
    await Promise.all(ROBOTO_FONTS.map(async ([file, family, url]) => {
      try {
        if (GlobalFonts.has(family)) return;
        let dest = FONT_DIRS.map((d) => path.join(d, file)).find((f) => fs.existsSync(f) && fs.statSync(f).size > 10000);
        if (!dest) {
          const res = await fetchT(url, {}, 6000);
          if (!res.ok) return;
          dest = path.join(FONT_DIRS[1], file);
          fs.writeFileSync(dest, Buffer.from(await res.arrayBuffer()));
        }
        if (!GlobalFonts.has(family)) GlobalFonts.registerFromPath(dest, family);
      } catch {}
    }));
    const emojiPath = "/usr/share/fonts/truetype/noto/NotoColorEmoji.ttf";
    try {
      if (fs.existsSync(emojiPath) && !GlobalFonts.has("Noto Color Emoji")) GlobalFonts.registerFromPath(emojiPath, "Noto Color Emoji");
    } catch {}
  })();
  return Promise.race([fontsPromise, new Promise((r) => setTimeout(r, 3000))]);
}
const F_REG = `"Roboto", "Noto Color Emoji", sans-serif`;
const F_MED = `"Roboto Medium", "Roboto", "Noto Color Emoji", sans-serif`;
const F_BOLD = `"Roboto Bold", "Roboto", "Noto Color Emoji", sans-serif`;
const F_COND = `"Roboto Condensed", "Roboto Bold", "Noto Color Emoji", sans-serif`;
async function loadImgSafe(src) {
  try {
    if (!src || !/^https?:\/\//i.test(String(src))) return null;
    const res = await fetchT(src, { headers: { "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36" } }, 3500);
    if (Number(res.headers.get("content-length") || 0) > 8 * 1024 * 1024) return null;
    if (!res.ok) return null;
    return await loadImage(Buffer.from(await res.arrayBuffer()));
  } catch {
    return null;
  }
}
async function drawSvg(ctx, svgStr, x, y, w, h) {
  const img = await loadImage(Buffer.from(svgStr));
  ctx.drawImage(img, x, y, w, h);
}
function roundRect(ctx, x, y, w, h, r) {
  const rad = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.arcTo(x + w, y, x + w, y + h, rad);
  ctx.arcTo(x + w, y + h, x, y + h, rad);
  ctx.arcTo(x, y + h, x, y, rad);
  ctx.arcTo(x, y, x + w, y, rad);
  ctx.closePath();
}
function drawCover(ctx, img, x, y, w, h, r = 0) {
  ctx.save();
  if (r > 0) {
    roundRect(ctx, x, y, w, h, r);
    ctx.clip();
  }
  const scale = Math.max(w / img.width, h / img.height);
  const dw = img.width * scale;
  const dh = img.height * scale;
  ctx.drawImage(img, x + (w - dw) / 2, y + (h - dh) / 2, dw, dh);
  ctx.restore();
}
function truncateLine(ctx, text, maxW, suffix = "...") {
  const s = String(text ?? "");
  if (ctx.measureText(s).width <= maxW) return s;
  let lo = 0;
  let hi = s.length;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if (ctx.measureText(s.slice(0, mid) + suffix).width <= maxW) lo = mid;
    else hi = mid - 1;
  }
  return s.slice(0, lo).trimEnd() + suffix;
}
function wrapLines(ctx, text, maxW, maxLines = 2) {
  const words = String(text ?? "").split(/\s+/).filter(Boolean);
  const lines = [];
  let cur = "";
  for (let i = 0; i < words.length; i++) {
    const test = cur ? `${cur} ${words[i]}` : words[i];
    if (ctx.measureText(test).width <= maxW) cur = test;
    else {
      if (cur) lines.push(cur);
      cur = words[i];
      if (lines.length === maxLines - 1) {
        lines.push(truncateLine(ctx, [cur, ...words.slice(i + 1)].join(" "), maxW));
        return lines;
      }
    }
  }
  if (cur && lines.length < maxLines) lines.push(cur);
  return lines;
}
async function scrapeYtOnce(target, timeoutMs) {
  const res = await fetchT(target, {
    headers: {
      "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
      "Accept-Language": "id-ID,id;q=0.9,en-US;q=0.8",
      "Cookie": "SOCS=CAI; CONSENT=YES+cb"
    }
  }, timeoutMs || 7000);
  if (!res.ok) throw httpError(res.status === 404 ? 404 : 502, res.status === 404 ? "Channel YouTube tidak ditemukan." : `YouTube HTTP ${res.status}, channel tidak bisa diambil.`);
  const html = await res.text();
  const m = html.match(/var ytInitialData = (\{[\s\S]*?\});<\/script>/) || html.match(/ytInitialData"\]\s*=\s*(\{[\s\S]*?\});/) || html.match(/ytInitialData\s*=\s*(\{[\s\S]*?\});<\/script>/);
  if (!m) throw httpError(502, "Data channel YouTube tidak ditemukan.");
  const d = JSON.parse(m[1]);
  const hdr = d.header?.pageHeaderRenderer?.content?.pageHeaderViewModel;
  const meta = d.metadata?.channelMetadataRenderer;
  if (!hdr && !meta) throw httpError(502, "Data channel YouTube tidak ditemukan.");
  const name = meta?.title || hdr?.title?.dynamicTextViewModel?.text?.content || target;
  const vanity = meta?.vanityChannelUrl || "";
  const handle = vanity.includes("@") ? "@" + vanity.split("@")[1] : hdr?.metadata?.contentMetadataViewModel?.metadataRows?.[0]?.metadataParts?.[0]?.text?.content || "";
  const rawAvatar = hdr?.image?.decoratedAvatarViewModel?.avatar?.avatarViewModel?.image?.sources?.slice(-1)?.[0]?.url || null;
  const avatar = rawAvatar ? rawAvatar.replace(/=s\d+(-|$)/, "=s288$1") : null;
  const rawBanner = hdr?.banner?.imageBannerViewModel?.image?.sources?.slice(-1)?.[0]?.url || null;
  const banner = rawBanner ? rawBanner.replace(/=w\d+(-|$)/, "=w1280$1") : null;
  const bio = meta?.description || hdr?.description?.descriptionPreviewViewModel?.description?.content || "";
  let subscribers = "";
  let videosCount = "";
  const rows = hdr?.metadata?.contentMetadataViewModel?.metadataRows || [];
  for (const r of rows) {
    for (const part of r.metadataParts || []) {
      const acc = part.accessibilityLabel || "";
      const txt = part.text?.content || "";
      if (/subscriber/i.test(acc)) {
        const parts = acc.split(",").map((s) => s.trim());
        subscribers = parts.find((x) => /subscriber/i.test(x)) || parts[0] || "";
        videosCount = parts.find((x) => x !== subscribers) || videosCount;
      } else if (/subscriber/i.test(txt)) subscribers = txt;
      else if (/video/i.test(txt)) videosCount = txt;
    }
  }
  const tabs = d.contents?.twoColumnBrowseResultsRenderer?.tabs || [];
  const sel = tabs.find((t) => t.tabRenderer?.selected) || tabs[1] || tabs[0];
  const rawItems = sel?.tabRenderer?.content?.richGridRenderer?.contents || [];
  const videos = [];
  for (const item of rawItems) {
    const vm = item.richItemRenderer?.content?.lockupViewModel;
    if (vm) {
      const lm = vm.metadata?.lockupMetadataViewModel;
      const metaParts = lm?.metadata?.contentMetadataViewModel?.metadataRows?.[0]?.metadataParts || [];
      const durBadge = vm.contentImage?.thumbnailViewModel?.overlays?.[0]?.thumbnailBottomOverlayViewModel?.badges?.[0]?.thumbnailBadgeViewModel?.text || "";
      videos.push({
        title: lm?.title?.content || "Untitled",
        views: metaParts[0]?.text?.content || "",
        age: metaParts[1]?.text?.content || "",
        duration: durBadge,
        thumb: vm.contentImage?.thumbnailViewModel?.image?.sources?.slice(-1)?.[0]?.url || null
      });
      continue;
    }
    const vr = item.richItemRenderer?.content?.videoRenderer;
    if (vr) {
      videos.push({
        title: vr.title?.runs?.[0]?.text || "Untitled",
        views: vr.shortViewCountText?.simpleText || vr.viewCountText?.simpleText || "",
        age: vr.publishedTimeText?.simpleText || "",
        duration: vr.lengthText?.simpleText || "",
        thumb: vr.thumbnail?.thumbnails?.slice(-1)?.[0]?.url || null
      });
    }
  }
  const verified = Boolean(hdr?.title?.dynamicTextViewModel?.rendererContext?.accessibilityContext?.label?.includes("Verified") || d.header?.c4TabbedHeaderRenderer?.badges?.length);
  return { name, handle, verified, subscribers, videosCount, bio, avatar, banner, videos };
}
async function scrapeYtChannel(channelOrHandle) {
  let base = String(channelOrHandle || "").trim();
  if (!base) throw httpError(400, "Parameter channel/handle wajib diisi.");
  if (!/^https?:\/\//i.test(base)) base = `https://www.youtube.com/${base.startsWith("@") ? base : `@${base}`}`;
  base = base.replace(/\/+$/, "").replace(/\/videos$/i, "");
  const cached = SCRAPE_CACHE.get(base.toLowerCase());
  if (cached && Date.now() - cached.at < SCRAPE_TTL_MS) return cached.promise;
  const promise = (async () => {
    let lastErr = null;
    const deadline = Date.now() + 12000;
    for (const url of [`${base}/videos?hl=id&gl=ID`, `${base}?hl=id&gl=ID`]) {
      const remaining = deadline - Date.now();
      if (remaining < 1500) break;
      try {
        const data = await scrapeYtOnce(url, Math.min(7000, remaining));
        if (data && (data.name || data.handle)) return data;
      } catch (err) {
        lastErr = err;
        if (err && (err.statusCode === 404 || err.name === "TimeoutError" || err.name === "AbortError")) break;
      }
    }
    if (lastErr && (lastErr.name === "TimeoutError" || lastErr.name === "AbortError")) throw httpError(502, "YouTube lama membalas, coba lagi sebentar lagi yaa.");
    throw lastErr || httpError(502, "YouTube lama membalas, coba lagi sebentar lagi yaa.");
  })();
  SCRAPE_CACHE.set(base.toLowerCase(), { at: Date.now(), promise });
  promise.catch(() => SCRAPE_CACHE.delete(base.toLowerCase()));
  return promise;
}
async function renderYtProfile(opts) {
  await ensureFonts();
  const mode = opts.mode === "mobile" ? "mobile" : "desktop";
  const isMobile = mode === "mobile";
  const isDark = opts.theme !== "light";
  const bg = isDark ? "#0f0f0f" : "#ffffff";
  const fg = isDark ? "#f1f1f1" : "#0f0f0f";
  const muted = isDark ? "#aaaaaa" : "#606060";
  const border = isDark ? "rgba(255,255,255,0.14)" : "rgba(0,0,0,0.12)";
  const secBtnBg = isDark ? "rgba(255,255,255,0.1)" : "rgba(0,0,0,0.05)";
  const linkColor = isDark ? "#3ea6ff" : "#065fd4";
  const pageWidth = isMobile ? 412 : 1200;
  const dpr = isMobile ? 2 : 1.5;
  const vidList = (opts.videos || []).slice(0, 3);
  const [avatarImg, bannerImg, ...thumbImgs] = await Promise.all([loadImgSafe(opts.avatar), loadImgSafe(opts.banner), ...vidList.map((v) => loadImgSafe(v.thumb))]);
  let totalH = 840;
  if (isMobile) {
    totalH = 48 + 116 + 84;
    if (opts.bio) totalH += 28;
    if (opts.link) totalH += 30;
    totalH += opts.isOwn ? 90 : 46;
    totalH += 42;
    if (vidList.length) totalH += 42 + 14 + vidList.length * 83 + (vidList.length - 1) * 12;
    totalH += 80;
  }
  const canvas = createCanvas(pageWidth * dpr, totalH * dpr);
  const ctx = canvas.getContext("2d");
  ctx.scale(dpr, dpr);
  ctx.textBaseline = "top";
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, pageWidth, totalH);
  const verifiedSvg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="${muted}"><path d="M12 2C6.5 2 2 6.5 2 12s4.5 10 10 10 10-4.5 10-10S17.5 2 12 2zm-1.9 14.7L6 12.6l1.5-1.5 2.6 2.6 6.4-6.4 1.5 1.5-7.9 7.9z"/></svg>`;
  const searchSvg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="${fg}"><path d="m20.87 20.17-5.59-5.59A6.96 6.96 0 0 0 17 10c0-3.87-3.13-7-7-7s-7 3.13-7 7 3.13 7 7 7a6.96 6.96 0 0 0 4.58-1.72l5.59 5.59.7-.7zM10 16c-3.31 0-6-2.69-6-6s2.69-6 6-6 6 2.69 6 6-2.69 6-6 6z"/></svg>`;
  const dotsSvg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="${muted}"><path d="M12 16.5c.83 0 1.5.67 1.5 1.5s-.67 1.5-1.5 1.5-1.5-.67-1.5-1.5.67-1.5 1.5-1.5zM10.5 12c0 .83.67 1.5 1.5 1.5s1.5-.67 1.5-1.5-.67-1.5-1.5-1.5-1.5.67-1.5 1.5zm0-6c0 .83.67 1.5 1.5 1.5s1.5-.67 1.5-1.5-.67-1.5-1.5-1.5-1.5.67-1.5 1.5z"/></svg>`;
  function bannerDraw(x, y, w, h, r) {
    if (bannerImg) drawCover(ctx, bannerImg, x, y, w, h, r);
    else {
      const grad = ctx.createLinearGradient(x, y, x + w, y + h);
      grad.addColorStop(0, "#1e1b4b");
      grad.addColorStop(0.45, "#312e81");
      grad.addColorStop(1, "#7c3aed");
      ctx.fillStyle = grad;
      roundRect(ctx, x, y, w, h, r);
      ctx.fill();
    }
  }
  function avatarDraw(x, y, size) {
    if (avatarImg) drawCover(ctx, avatarImg, x, y, size, size, size / 2);
    else {
      ctx.fillStyle = "#27272a";
      roundRect(ctx, x, y, size, size, size / 2);
      ctx.fill();
      ctx.fillStyle = "#ffffff";
      ctx.font = `${Math.round(size * 0.4)}px ${F_BOLD}`;
      ctx.textAlign = "center";
      ctx.fillText(String(opts.name || "Y").slice(0, 1).toUpperCase(), x + size / 2, y + size * 0.28);
      ctx.textAlign = "left";
    }
  }
  function durationBadge(v, x, y, w, h) {
    if (!v.duration) return;
    ctx.font = `11px ${F_MED}`;
    const dw = ctx.measureText(v.duration).width + 10;
    ctx.fillStyle = "rgba(0,0,0,0.82)";
    roundRect(ctx, x + w - 6 - dw, y + h - 23, dw, 17, 4);
    ctx.fill();
    ctx.fillStyle = "#ffffff";
    ctx.fillText(v.duration, x + w - 1 - dw, y + h - 20.5);
  }
  if (isMobile) {
    let y = 0;
    const backSvg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="${fg}"><path d="M20 11H7.83l5.59-5.59L12 4l-8 8 8 8 1.41-1.41L7.83 13H20v-2z"/></svg>`;
    await drawSvg(ctx, backSvg, 16, 13, 22, 22);
    await drawSvg(ctx, searchSvg, pageWidth - 54, 14, 20, 20);
    await drawSvg(ctx, dotsSvg, pageWidth - 34, 15, 18, 18);
    y += 48;
    bannerDraw(16, y, pageWidth - 32, 102, 12);
    y += 116;
    avatarDraw(16, y, 72);
    const infoX = 102;
    const infoMaxW = pageWidth - 16 - infoX;
    ctx.fillStyle = fg;
    ctx.font = `24px ${F_COND}`;
    const displayName = truncateLine(ctx, opts.name, infoMaxW - (opts.verified ? 22 : 0));
    ctx.fillText(displayName, infoX, y + 4);
    if (opts.verified) await drawSvg(ctx, verifiedSvg, infoX + ctx.measureText(displayName).width + 6, y + 8, 16, 16);
    ctx.font = `13px ${F_REG}`;
    ctx.fillText(opts.handle || "", infoX, y + 34);
    ctx.fillStyle = muted;
    ctx.fillText([opts.subscribers, opts.videosCount].filter(Boolean).join(" • "), infoX, y + 52);
    y += 84;
    if (opts.bio) {
      ctx.font = `13px ${F_REG}`;
      ctx.fillStyle = muted;
      ctx.fillText(truncateLine(ctx, opts.bio, pageWidth - 110), 16, y);
      ctx.fillStyle = fg;
      ctx.font = `13px ${F_MED}`;
      ctx.fillText("...more", 16 + Math.min(ctx.measureText(truncateLine(ctx, opts.bio, pageWidth - 110)).width, pageWidth - 110) + 2, y);
      y += 28;
    }
    if (opts.link) {
      ctx.font = `12.5px ${F_MED}`;
      ctx.fillStyle = linkColor;
      ctx.fillText(opts.link, 16, y);
      if (opts.moreLinks) {
        ctx.fillStyle = fg;
        ctx.fillText(` ${opts.moreLinks}`, 18 + ctx.measureText(opts.link).width, y);
      }
      y += 30;
    }
    ctx.textBaseline = "middle";
    ctx.font = `14px ${F_MED}`;
    if (opts.isOwn) {
      const halfW = (pageWidth - 40) / 2;
      ["Analytics", "Edit channel"].forEach((label, idx) => {
        const bx = 16 + idx * (halfW + 8);
        ctx.fillStyle = secBtnBg;
        roundRect(ctx, bx, y, halfW, 36, 18);
        ctx.fill();
        ctx.fillStyle = fg;
        ctx.textAlign = "center";
        ctx.fillText(label, bx + halfW / 2, y + 18.5);
        ctx.textAlign = "left";
      });
      y += 44;
      ctx.fillStyle = secBtnBg;
      roundRect(ctx, 16, y, pageWidth - 32, 36, 18);
      ctx.fill();
      ctx.fillStyle = fg;
      ctx.textAlign = "center";
      ctx.fillText("Komunitas", pageWidth / 2, y + 18.5);
      ctx.textAlign = "left";
      y += 46;
    } else {
      const subW = opts.showJoin ? pageWidth - 120 : pageWidth - 32;
      ctx.fillStyle = opts.subscribed ? secBtnBg : fg;
      roundRect(ctx, 16, y, subW, 36, 18);
      ctx.fill();
      ctx.fillStyle = opts.subscribed ? fg : bg;
      ctx.textAlign = "center";
      ctx.fillText(opts.subscribed ? "Subscribed" : "Subscribe", 16 + subW / 2, y + 18.5);
      if (opts.showJoin) {
        ctx.fillStyle = secBtnBg;
        roundRect(ctx, 24 + subW, y, 80, 36, 18);
        ctx.fill();
        ctx.fillStyle = fg;
        ctx.fillText("Join", 64 + subW, y + 18.5);
      }
      ctx.textAlign = "left";
      y += 46;
    }
    ctx.textBaseline = "top";
    const tabs = opts.isOwn ? ["Video", "Shorts", "Playlist", "Postingan"] : ["Home", "Videos", "Shorts", "Live", "Playlists", "Posts"];
    let tx = 16;
    ctx.font = `14px ${F_MED}`;
    for (const t of tabs) {
      const active = t === (opts.isOwn ? "Video" : "Videos");
      const tw = ctx.measureText(t).width;
      ctx.fillStyle = active ? fg : muted;
      ctx.fillText(t, tx + 2, y + 10);
      if (active) {
        ctx.fillStyle = fg;
        roundRect(ctx, tx, y + 35.5, tw + 4, 2.5, 1.25);
        ctx.fill();
      }
      tx += tw + 24;
    }
    ctx.fillStyle = border;
    ctx.fillRect(0, y + 38, pageWidth, 1);
    y += 42;
    if (vidList.length) {
      const chips = opts.isOwn ? ["Terbaru", "Populer", "Terlama"] : ["Latest", "Popular", "Oldest"];
      let cx = 16;
      ctx.font = `13px ${F_MED}`;
      ctx.textBaseline = "middle";
      chips.forEach((c, idx) => {
        const cw = ctx.measureText(c).width + 22;
        ctx.fillStyle = idx === 0 ? fg : secBtnBg;
        roundRect(ctx, cx, y, cw, 28, 8);
        ctx.fill();
        ctx.fillStyle = idx === 0 ? bg : fg;
        ctx.fillText(c, cx + 11, y + 14.5);
        cx += cw + 8;
      });
      ctx.textBaseline = "top";
      y += 42;
      for (let i = 0; i < vidList.length; i++) {
        const v = vidList[i];
        if (thumbImgs[i]) drawCover(ctx, thumbImgs[i], 16, y, 148, 83, 8);
        else {
          ctx.fillStyle = "#222222";
          roundRect(ctx, 16, y, 148, 83, 8);
          ctx.fill();
        }
        durationBadge(v, 16, y, 148, 83);
        const rx = 176;
        ctx.fillStyle = fg;
        ctx.font = `13.5px ${F_REG}`;
        const lines = wrapLines(ctx, v.title || "Untitled Video", pageWidth - rx - 40, 2);
        lines.forEach((ln, li) => ctx.fillText(ln, rx, y + 1 + li * 17));
        ctx.fillStyle = muted;
        ctx.font = `12px ${F_REG}`;
        ctx.fillText(`${v.views || ""} • ${v.age || ""}`, rx, y + 40);
        await drawSvg(ctx, dotsSvg, pageWidth - 34, y + 1, 18, 18);
        y += 83 + (i < vidList.length - 1 ? 12 : 0);
      }
    }
    y += 18;
    ctx.fillStyle = border;
    ctx.fillRect(0, y, pageWidth, 1);
    ctx.fillStyle = fg;
    ctx.font = `11px ${F_MED}`;
    ctx.textAlign = "center";
    ["Home", "Shorts", "+", "You"].forEach((label, idx) => ctx.fillText(label, pageWidth * (idx + 0.5) / 4, y + 18));
    ctx.textAlign = "left";
  } else {
    const mainX = 98;
    const mainW = pageWidth - mainX - 40;
    let y = 0;
    const ytSvg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 28 20"><rect width="28" height="20" rx="5" fill="#FF0000"/><path d="M11 6l8 4-8 4V6z" fill="#fff"/></svg>`;
    await drawSvg(ctx, ytSvg, 62, 18, 28, 20);
    ctx.fillStyle = fg;
    ctx.font = `20px ${F_COND}`;
    ctx.fillText("YouTube", 95, 17);
    ctx.strokeStyle = border;
    roundRect(ctx, 380, 9, 440, 38, 19);
    ctx.stroke();
    ctx.fillStyle = muted;
    ctx.font = `14px ${F_REG}`;
    ctx.fillText("Search", 396, 21);
    await drawSvg(ctx, searchSvg, 782, 18, 20, 20);
    avatarDraw(pageWidth - 56, 12, 32);
    ["Home", "Shorts", "Subs", "You"].forEach((label, idx) => {
      ctx.fillStyle = fg;
      ctx.font = `10px ${F_REG}`;
      ctx.textAlign = "center";
      ctx.fillText(label, 48, 100 + idx * 60);
      ctx.textAlign = "left";
    });
    y += 66;
    bannerDraw(mainX, y, mainW, 175, 14);
    y += 199;
    avatarDraw(mainX, y, 160);
    const ix = mainX + 184;
    ctx.fillStyle = fg;
    ctx.font = `36px ${F_BOLD}`;
    ctx.fillText(truncateLine(ctx, opts.name, mainW - 230), ix, y + 4);
    if (opts.verified) await drawSvg(ctx, verifiedSvg, ix + ctx.measureText(truncateLine(ctx, opts.name, mainW - 230)).width + 8, y + 14, 20, 20);
    ctx.font = `14px ${F_REG}`;
    ctx.fillText(opts.handle || "", ix, y + 50);
    ctx.fillStyle = muted;
    const statsText = [opts.subscribers, opts.videosCount].filter(Boolean).join(" • ");
    if (statsText) ctx.fillText(` • ${statsText}`, ix + ctx.measureText(opts.handle || "").width, y + 50);
    if (opts.bio) {
      ctx.fillText(truncateLine(ctx, opts.bio, mainW - 280), ix, y + 74);
    }
    if (opts.link) {
      ctx.fillStyle = linkColor;
      ctx.font = `14px ${F_MED}`;
      ctx.fillText(opts.link, ix, y + 98);
      if (opts.moreLinks) {
        ctx.fillStyle = fg;
        ctx.fillText(` ${opts.moreLinks}`, ix + ctx.measureText(opts.link).width + 2, y + 98);
      }
    }
    ctx.textBaseline = "middle";
    ctx.font = `14px ${F_MED}`;
    const labels = opts.isOwn ? ["Customize channel", "Manage videos"] : [opts.subscribed ? "Subscribed" : "Subscribe", ...(opts.showJoin ? ["Join"] : [])];
    let bx = ix;
    labels.forEach((label, idx) => {
      const bw = ctx.measureText(label).width + 32;
      ctx.fillStyle = !opts.isOwn && idx === 0 && !opts.subscribed ? fg : secBtnBg;
      roundRect(ctx, bx, y + 124, bw, 36, 18);
      ctx.fill();
      ctx.fillStyle = !opts.isOwn && idx === 0 && !opts.subscribed ? bg : fg;
      ctx.fillText(label, bx + 16, y + 142.5);
      bx += bw + 10;
    });
    ctx.textBaseline = "top";
    y += 180;
    let tx = mainX;
    ctx.font = `16px ${F_MED}`;
    for (const t of ["Home", "Videos", "Shorts", "Live", "Playlists", "Posts"]) {
      const active = t === "Videos";
      const tw = ctx.measureText(t).width;
      ctx.fillStyle = active ? fg : muted;
      ctx.fillText(t, tx + 2, y + 12);
      if (active) {
        ctx.fillStyle = fg;
        roundRect(ctx, tx, y + 40, tw + 4, 2.5, 1.25);
        ctx.fill();
      }
      tx += tw + 30;
    }
    await drawSvg(ctx, searchSvg, tx + 4, y + 11, 20, 20);
    ctx.fillStyle = border;
    ctx.fillRect(mainX, y + 43, mainW, 1);
    y += 58;
    let cx = mainX;
    ctx.font = `13.5px ${F_MED}`;
    ctx.textBaseline = "middle";
    ["Latest", "Popular", "Oldest"].forEach((c, idx) => {
      const cw = ctx.measureText(c).width + 24;
      ctx.fillStyle = idx === 0 ? fg : secBtnBg;
      roundRect(ctx, cx, y, cw, 30, 8);
      ctx.fill();
      ctx.fillStyle = idx === 0 ? bg : fg;
      ctx.fillText(c, cx + 12, y + 15.5);
      cx += cw + 8;
    });
    ctx.textBaseline = "top";
    y += 50;
    const colW = (mainW - 32) / 3;
    const thumbH = Math.round(colW * 9 / 16);
    for (let i = 0; i < vidList.length; i++) {
      const v = vidList[i];
      const vx = mainX + i * (colW + 16);
      if (thumbImgs[i]) drawCover(ctx, thumbImgs[i], vx, y, colW, thumbH, 12);
      else {
        ctx.fillStyle = "#222222";
        roundRect(ctx, vx, y, colW, thumbH, 12);
        ctx.fill();
      }
      durationBadge(v, vx, y, colW, thumbH);
      ctx.fillStyle = fg;
      ctx.font = `15px ${F_MED}`;
      wrapLines(ctx, v.title || "Untitled", colW - 24, 2).forEach((ln, li) => ctx.fillText(ln, vx, y + thumbH + 8 + li * 20));
      await drawSvg(ctx, dotsSvg, vx + colW - 18, y + thumbH + 8, 18, 18);
      ctx.fillStyle = muted;
      ctx.font = `13px ${F_REG}`;
      ctx.fillText(`${v.views || ""} • ${v.age || ""}`, vx, y + thumbH + 54);
    }
  }
  return canvas;
}
function cleanupOld() {
  try {
    fs.mkdirSync(RESULT_DIR, { recursive: true });
    const now = Date.now();
    for (const name of fs.readdirSync(RESULT_DIR)) {
      const file = path.join(RESULT_DIR, name);
      try {
        if (now - fs.statSync(file).mtimeMs > KEEP_MS) fs.unlinkSync(file);
      } catch {}
    }
  } catch {}
}
function outputFile(id) {
  const safe = String(id || "");
  if (!/^[a-f0-9]+$/.test(safe)) return null;
  const file = path.join(RESULT_DIR, safe + ".png");
  try {
    const stat = fs.statSync(file);
    if (Date.now() - stat.mtimeMs > KEEP_MS) {
      fs.unlinkSync(file);
      return null;
    }
    return file;
  } catch {
    return null;
  }
}
function boolField(value, fallback) {
  if (value == null || value === "") return fallback;
  return ["1", "true", "yes"].includes(String(value).trim().toLowerCase());
}
function withTimeout(promise, ms, message) {
  let timer = null;
  return Promise.race([
    promise,
    new Promise((_, reject) => {
      timer = setTimeout(() => reject(httpError(502, message)), ms);
    })
  ]).finally(() => clearTimeout(timer));
}
function channelHandle(channel) {
  const raw = String(channel || "").trim().replace(/\/+$/, "").replace(/\/videos$/i, "");
  const match = raw.match(/@[^/?#\s]+/);
  if (match) return match[0];
  const last = raw.split("/").filter(Boolean).pop() || "reycode";
  return "@" + last.replace(/^@/, "");
}
async function create(fields) {
  fields = fields || {};
  const mode = String(fields.mode || "mobile").trim().toLowerCase();
  if (mode !== "mobile" && mode !== "desktop") throw httpError(400, "Parameter mode harus mobile atau desktop.");
  const theme = String(fields.theme || "dark").trim().toLowerCase();
  if (theme !== "dark" && theme !== "light") throw httpError(400, "Parameter theme harus dark atau light.");
  const channel = String(fields.channel || fields.handle || fields.url || fields.username || "").trim();
  let data = {
    name: "ReyCode",
    handle: "@reycode",
    verified: true,
    subscribers: "1,24 jt subscriber",
    videosCount: "342 video",
    bio: "Coding, automation, bot WhatsApp & REST API.",
    avatar: null,
    banner: null,
    videos: []
  };
  const pick = (key, fallback) => fields[key] != null && String(fields[key]).trim() !== "" ? String(fields[key]).trim() : fallback;
  const hasCustom = ["name", "bio", "avatar", "banner", "link", "subscribers", "subs", "videosCount", "videos"].some((key) => fields[key] != null && String(fields[key]).trim() !== "");
  let source = channel ? "youtube" : "custom";
  let fallback = false;
  let warning = null;
  if (channel) {
    try {
      data = await withTimeout(scrapeYtChannel(channel), hasCustom ? 5000 : 12500, "YouTube lama membalas, coba lagi sebentar lagi yaa.");
    } catch (err) {
      if (!hasCustom) throw err;
      source = "custom-fallback";
      fallback = true;
      warning = "Data channel YouTube tidak bisa diambil, gambar dibuat dari nama dan bio custom.";
      data = {
        name: pick("name", channelHandle(channel).slice(1)),
        handle: channelHandle(channel),
        verified: false,
        subscribers: "",
        videosCount: "",
        bio: pick("bio", ""),
        avatar: null,
        banner: null,
        videos: []
      };
    }
  }
  const opts = {
    mode,
    theme,
    name: pick("name", data.name),
    handle: pick("handleCustom", pick("customHandle", channel && fields.handle && String(fields.handle).includes("@") && fields.name ? String(fields.handle) : data.handle)),
    verified: boolField(fields.verified, data.verified),
    subscribers: pick("subscribers", pick("subs", data.subscribers)),
    videosCount: pick("videosCount", pick("videos", data.videosCount)),
    bio: pick("bio", data.bio),
    link: pick("link", ""),
    moreLinks: pick("moreLinks", ""),
    avatar: pick("avatar", data.avatar),
    banner: pick("banner", data.banner),
    subscribed: boolField(fields.subscribed, false),
    isOwn: boolField(fields.isOwn, boolField(fields.own, false)),
    showJoin: boolField(fields.showJoin, boolField(fields.join, true)),
    videos: data.videos || []
  };
  if (opts.handle && !opts.handle.startsWith("@") && !/^https?:/i.test(opts.handle)) opts.handle = "@" + opts.handle;
  const canvas = await renderYtProfile(opts);
  const png = canvas.toBuffer("image/png");
  cleanupOld();
  const outId = crypto.randomBytes(12).toString("hex");
  fs.mkdirSync(RESULT_DIR, { recursive: true });
  fs.writeFileSync(path.join(RESULT_DIR, outId + ".png"), png);
  const image = config.baseUrl + "/canvas/profile-yt/image/" + outId + ".png";
  return {
    id: outId,
    credit: "Mommy Kyuu",
    source,
    fallback,
    warning,
    channel: channel || null,
    name: opts.name,
    handle: opts.handle,
    verified: opts.verified,
    subscribers: opts.subscribers,
    videosCount: opts.videosCount,
    mode,
    theme,
    videos: opts.videos.slice(0, 3),
    image,
    downloadUrl: image,
    mime: "image/png",
    size: png.length,
    width: canvas.width,
    height: canvas.height,
    expiresIn: "24 jam"
  };
}
cleanupOld();
ensureFonts().catch(() => {});
setInterval(cleanupOld, 60 * 60 * 1000).unref();
module.exports = { create, outputFile, scrapeYtChannel, renderYtProfile };
