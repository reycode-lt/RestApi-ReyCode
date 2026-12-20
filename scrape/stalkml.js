const UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";
const cache = new Map();

function bad(message, statusCode) {
  const err = new Error(message);
  err.statusCode = statusCode || 400;
  return err;
}

function cacheGet(key) {
  const hit = cache.get(key);
  if (!hit) return null;
  if (Date.now() - hit.at > 10 * 60 * 1000) {
    cache.delete(key);
    return null;
  }
  return hit.value;
}

function cacheSet(key, value) {
  if (cache.size > 200) cache.clear();
  cache.set(key, { at: Date.now(), value });
  return value;
}

function parseInput(idInput, zoneInput, usernameInput) {
  let id = String(idInput || "").trim();
  let zone = String(zoneInput || "").trim().replace(/[()]/g, "");
  const username = String(usernameInput || "").trim();
  const combined = id.match(/^(\d{5,15})\s*\(\s*(\d{3,6})\s*\)$/);
  if (combined) {
    id = combined[1];
    if (!zone) zone = combined[2];
  }
  const spaced = id.match(/^(\d{5,15})[\s,]+(\d{3,6})$/);
  if (spaced) {
    id = spaced[1];
    if (!zone) zone = spaced[2];
  }
  if (!id && /^\d{5,15}(\s*\(\s*\d{3,6}\s*\))?$/.test(username)) {
    return parseInput(username, zone, "");
  }
  return { id, zone, username };
}

async function mlFromGopay(id, zone) {
  const resp = await fetch("https://gopay.co.id/games/v1/order/user-account", {
    method: "POST",
    headers: { "User-Agent": UA, "Content-Type": "application/json", Origin: "https://gopay.co.id", Referer: "https://gopay.co.id/games/mobile-legends" },
    body: JSON.stringify({ code: "MOBILE_LEGENDS", data: { userId: id, zoneId: zone } }),
    signal: AbortSignal.timeout(8000)
  });
  const text = await resp.text().catch(() => "");
  let data = null;
  try {
    data = JSON.parse(text);
  } catch {}
  const nickname = data && data.data && (data.data.username || data.data.userAccount || data.data.nickname);
  if (nickname) {
    return {
      nickname: decodeURIComponent(String(nickname).replace(/\+/g, " ")),
      country: data.data.countryOrigin ? String(data.data.countryOrigin).toUpperCase() : null
    };
  }
  const message = String((data && data.message) || "");
  if (/invalid server/i.test(message)) {
    throw bad("Zone ID tidak cocok untuk ID Mobile Legends itu. Cek lagi angka zone di dalam kurung di profil game ya.", 404);
  }
  if (/tidak valid|not found|tidak ditemukan|invalid user account|not recognized/i.test(message)) {
    throw bad("Akun Mobile Legends tidak ditemukan. Cek lagi ID dan zone-nya ya.", 404);
  }
  return null;
}

async function mlFromMobapay(id, zone) {
  const params = new URLSearchParams({ app_id: "100000", country: "ID", language: "id", game_user_key: id, game_server_key: zone });
  const headers = { accept: "application/json", origin: "https://www.mobapay.com", referer: "https://www.mobapay.com/mlbb", "User-Agent": UA };
  const [userResp, shopResp] = await Promise.all([
    fetch("https://api.mobapay.com/api/userinfo?" + params, { headers, signal: AbortSignal.timeout(8000) }),
    fetch("https://api.mobapay.com/api/app_shop?" + params, { headers, signal: AbortSignal.timeout(8000) })
  ]);
  const userData = await userResp.json().catch(() => null);
  const shopData = await shopResp.json().catch(() => null);
  const nickname = (userData && userData.data && userData.data.user_name) || (shopData && shopData.data && shopData.data.user_info && shopData.data.user_info.user_name) || null;
  const shelves = (shopData && shopData.data && shopData.data.shop_info && shopData.data.shop_info.shelf_location) || [];
  const shelf = shelves.find((item) => item.title && /diamond ganda|double diamond|first recharge/i.test(item.title));
  const firstTopupDouble = shelf && Array.isArray(shelf.goods) ? shelf.goods.map((good) => {
    const parts = String(good.title || "").split("+");
    const base = Number(parts[0]) || 0;
    const bonus = Number(parts[1]) || 0;
    return { title: String(good.title || ""), base_diamonds: base, bonus_diamonds: bonus, total_diamonds: base + bonus, available: !(good.goods_limit && good.goods_limit.reached_limit) };
  }) : [];
  if (!nickname && !firstTopupDouble.length) return null;
  return { nickname, firstTopupDouble };
}

async function stalkml(idInput, zoneInput, usernameInput) {
  const { id, zone, username } = parseInput(idInput, zoneInput, usernameInput);
  if (!id && username) {
    throw bad("Username saja belum bisa dicari dari data publik Mobile Legends. Pakai ID + Zone ya, contoh /stalker/ml?id=1725473274&zone=1234. Zone itu angka di dalam kurung di profil game.", 400);
  }
  if (!/^\d{5,15}$/.test(id)) {
    throw bad("ID Mobile Legends tidak valid. Pakai ID angka 5-15 digit, contoh /stalker/ml?id=1725473274&zone=1234.", 400);
  }
  if (!zone) {
    throw bad("Zone ID wajib diisi untuk Mobile Legends. Lihat angka di dalam kurung di profil game, contoh 1725473274 (1234) berarti zone=1234.", 400);
  }
  if (!/^\d{3,6}$/.test(zone)) {
    throw bad("Zone ID tidak valid. Pakai angka zone 3-6 digit dari dalam kurung di profil game.", 400);
  }
  const key = "ml:" + id + ":" + zone;
  const cached = cacheGet(key);
  if (cached) return cached;
  let found = null;
  let lastErr = null;
  const mobapayPromise = mlFromMobapay(id, zone).catch(() => null);
  for (let attempt = 0; attempt < 2 && !found; attempt++) {
    try {
      found = await mlFromGopay(id, zone);
    } catch (err) {
      if (err.statusCode === 404) throw err;
      lastErr = err;
    }
  }
  const mobapay = await mobapayPromise;
  if (!found && mobapay && mobapay.nickname) {
    found = { nickname: mobapay.nickname, country: null };
  }
  if (!found) {
    throw bad("Sumber validasi Mobile Legends lagi tidak bisa dihubungi" + (lastErr ? " (" + lastErr.message + ")" : "") + ", coba lagi sebentar lagi ya.", 502);
  }
  const result = {
    id,
    uid: id,
    zone_id: zone,
    server_id: zone,
    nickname: found.nickname,
    name: found.nickname,
    username: found.nickname,
    username_match: username ? found.nickname.toLowerCase() === username.toLowerCase() : null,
    region: found.country,
    country: found.country,
    level: null,
    rank: null,
    tier: null,
    favorite_hero: null,
    win_rate: null,
    matches: null,
    avatar: null,
    avatar_url: null,
    squad: null,
    guild: null,
    first_topup_double: mobapay ? mobapay.firstTopupDouble : [],
    first_topup_double_available: mobapay ? mobapay.firstTopupDouble.filter((item) => item.available).map((item) => item.title) : [],
    exists: true,
    source: mobapay && mobapay.nickname ? "gopay_validation+mobapay" : "gopay_validation"
  };
  return cacheSet(key, result);
}

module.exports = stalkml;
