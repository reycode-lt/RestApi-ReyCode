const UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";
const cache = new Map();

function bad(message, statusCode) {
  const err = new Error(message);
  err.statusCode = statusCode || 400;
  return err;
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function cacheGet(key) {
  const hit = cache.get(key);
  if (!hit) return null;
  if (Date.now() - hit.at > (hit.ttl || 10 * 60 * 1000)) {
    cache.delete(key);
    return null;
  }
  return hit.value;
}

function cacheSet(key, value, ttl) {
  if (cache.size > 200) cache.clear();
  cache.set(key, { at: Date.now(), value, ttl: ttl || 10 * 60 * 1000 });
  return value;
}

function withDeadline(promise, ms) {
  return Promise.race([
    promise,
    sleep(ms).then(() => {
      throw bad("deadline", 504);
    })
  ]);
}

async function fetchJson(url, options, timeoutMs) {
  const resp = await fetch(url, { ...options, signal: AbortSignal.timeout(timeoutMs || 20000) });
  const text = await resp.text().catch(() => "");
  let data = null;
  try {
    data = JSON.parse(text);
  } catch {}
  return { status: resp.status, data, text };
}

async function garena(input) {
  const username = String(input || "").trim().replace(/^@+/, "").split(/[/?#\s]/)[0];
  if (!/^[A-Za-z][A-Za-z0-9_]{3,11}$/.test(username)) {
    throw bad("Username Garena tidak valid. Pakai 4-12 karakter, mulai huruf, hanya huruf/angka/underscore.", 400);
  }
  const key = "garena:" + username.toLowerCase();
  const cached = cacheGet(key);
  if (cached) {
    if (cached.errorMessage) throw bad(cached.errorMessage, 502);
    return cached;
  }
  const attempts = [
    ["auth.garena.com", "10100"],
    ["sso.garena.com", "10100"],
    ["auth.garena.com", "100082"],
    ["sso.garena.com", "100082"]
  ];
  const started = Date.now();
  const outcome = await new Promise((resolve) => {
    let pending = attempts.length;
    let blocked = false;
    let settled = false;
    const finish = (value) => {
      if (settled) return;
      settled = true;
      resolve(value);
    };
    const timer = setTimeout(() => finish({ blocked }), 8000);
    const done = () => {
      pending--;
      if (pending <= 0) {
        clearTimeout(timer);
        finish({ blocked });
      }
    };
    for (const [host, appId] of attempts) {
      (async () => {
        try {
          const url = "https://" + host + "/api/prelogin?app_id=" + appId + "&account=" + encodeURIComponent(username) + "&format=json&id=" + Date.now();
          const { status, data, text } = await fetchJson(url, {
            headers: { "User-Agent": UA, Accept: "application/json, text/plain, */*", Referer: "https://" + host + "/" }
          }, 3000);
          if (status === 403 || /captcha-delivery/i.test(text)) {
            blocked = true;
          } else if (data && data.error === "error_no_account") {
            clearTimeout(timer);
            finish({
              result: {
                username,
                exists: false,
                available: true,
                nickname: null,
                avatar: null,
                region: null,
                message: "Username Garena \"" + username + "\" tidak ditemukan, kemungkinan masih tersedia untuk didaftarkan.",
                source: "garena_prelogin"
              }
            });
            return;
          } else if (data && (data.v1 || data.v2)) {
            clearTimeout(timer);
            finish({
              result: {
                username,
                exists: true,
                available: false,
                nickname: null,
                avatar: null,
                region: null,
                message: "Akun Garena \"" + username + "\" terdaftar.",
                source: "garena_prelogin"
              }
            });
            return;
          } else if (data && data.error === "error_params") {
            clearTimeout(timer);
            finish({ invalid: true });
            return;
          }
        } catch {}
        done();
      })();
    }
  });
  if (outcome.result) return cacheSet(key, outcome.result);
  if (outcome.invalid) throw bad("Username Garena tidak valid.", 400);
  const message = outcome.blocked
    ? "Garena lagi membatasi pengecekan dari server ini (verifikasi bot). Coba lagi beberapa menit lagi ya."
    : "Pengecekan akun Garena gagal, coba lagi sebentar lagi.";
  cacheSet(key, { errorMessage: message, elapsedMs: Date.now() - started }, 60 * 1000);
  throw bad(message, 502);
}

function cleanValue(value) {
  if (value === undefined || value === null || value === "None" || value === "") return null;
  return value;
}

function normalizeFf(data, id, region) {
  const guild = data.guild && typeof data.guild === "object" ? data.guild : {};
  return {
    id: String(data.uid || data.id || id),
    uid: String(data.uid || data.id || id),
    nickname: cleanValue(data.name || data.nickname),
    name: cleanValue(data.name || data.nickname),
    region: cleanValue(data.region) || region,
    region_name: cleanValue(data.region_name),
    region_flag: cleanValue(data.region_flag),
    level: cleanValue(data.level),
    exp: cleanValue(data.exp),
    likes: cleanValue(data.likes),
    signature: cleanValue(data.signature),
    bio: cleanValue(data.signature),
    avatar_id: cleanValue(data.avatar_id),
    banner_id: cleanValue(data.banner_id),
    badge_id: cleanValue(data.badge_id),
    bp_badges: cleanValue(data.bp_badges),
    prime_level: cleanValue(data.prime_level),
    celebrity_status: cleanValue(data.celebrity_status),
    credit_score: cleanValue(data.credit_score),
    season_id: cleanValue(data.season_id),
    release_version: cleanValue(data.release_version),
    created_at: cleanValue(data.created_at),
    last_login: cleanValue(data.last_login),
    battle_royale: data.battle_royale || null,
    clash_squad: data.clash_squad || null,
    guild: guild && guild.name ? {
      id: cleanValue(guild.id),
      name: cleanValue(guild.name),
      level: cleanValue(guild.level),
      member_count: cleanValue(guild.member_count),
      capacity: cleanValue(guild.capacity),
      owner_id: cleanValue(guild.owner_id),
      leader_name: cleanValue(guild.leader_name),
      leader_uid: cleanValue(guild.leader_uid),
      leader_level: cleanValue(guild.leader_level)
    } : null,
    pet: data.pet || (data.pet_id ? { id: data.pet_id, level: cleanValue(data.pet_level), skin_id: cleanValue(data.pet_skin_id) } : null),
    equipment: data.equipment || null,
    source: "ff_public_profile"
  };
}

async function ffFromProfile(id, region) {
  const { status, data } = await fetchJson("https://auraffxserverinfocheckerapi.onrender.com/api/player?uid=" + encodeURIComponent(id), {
    headers: { "User-Agent": UA, Accept: "application/json" }
  }, 60000);
  if (data && data.success && (data.name || data.nickname)) return normalizeFf(data, id, region);
  if (status === 400 && data && /not found/i.test(String(data.error || ""))) {
    throw bad("ID Free Fire \"" + id + "\" tidak ditemukan. Cek lagi ID dan region-nya ya.", 404);
  }
  return null;
}

async function ffFromCodashop(id, region) {
  const form = new URLSearchParams({
    "voucherPricePoint.id": "270288",
    "voucherPricePoint.price": "200000.0000",
    "voucherPricePoint.variablePrice": "0",
    "user.userId": id,
    voucherTypeName: "FREEFIRE",
    shopLang: "id_ID"
  });
  const { data } = await fetchJson("https://order-sg.codashop.com/initPayment.action", {
    method: "POST",
    headers: { "User-Agent": UA, "Content-Type": "application/x-www-form-urlencoded", Origin: "https://www.codashop.com", Referer: "https://www.codashop.com/id/free-fire" },
    body: form
  }, 8000);
  if (!data) return null;
  const fields = data.confirmationFields || {};
  const nickname = (fields.roles && fields.roles[0] && fields.roles[0].role) || fields.username || null;
  if (data.errorCode === "" && nickname) {
    return { id, uid: id, nickname, name: nickname, region, region_name: null, region_flag: null, level: null, exp: null, likes: null, signature: null, bio: null, avatar_id: null, banner_id: null, badge_id: null, bp_badges: null, prime_level: null, celebrity_status: null, credit_score: null, season_id: null, release_version: null, created_at: null, last_login: null, battle_royale: null, clash_squad: null, guild: null, pet: null, equipment: null, source: "codashop_validation" };
  }
  if (Number(data.errorCode) === 12) {
    throw bad("ID Free Fire \"" + id + "\" tidak ditemukan. Cek lagi ID dan region-nya ya.", 404);
  }
  if (Number(data.errorCode) === 24) {
    return { id, uid: id, nickname: null, name: null, region, region_name: null, region_flag: null, level: null, exp: null, likes: null, signature: null, bio: null, avatar_id: null, banner_id: null, badge_id: null, bp_badges: null, prime_level: null, celebrity_status: null, credit_score: null, season_id: null, release_version: null, created_at: null, last_login: null, battle_royale: null, clash_squad: null, guild: null, pet: null, equipment: null, exists: true, message: "ID terdaftar, tapi nickname tidak bisa dibaca dari region topup ini.", source: "codashop_validation" };
  }
  return null;
}

async function ffFromGopay(id, region) {
  const { data } = await fetchJson("https://gopay.co.id/games/v1/order/user-account", {
    method: "POST",
    headers: { "User-Agent": UA, "Content-Type": "application/json", Origin: "https://gopay.co.id", Referer: "https://gopay.co.id/games/free-fire" },
    body: JSON.stringify({ code: "FREEFIRE", data: { userId: id, zoneId: "" } })
  }, 8000);
  const nickname = data && data.data && (data.data.userAccount || data.data.username || data.data.nickname);
  if (!nickname) return null;
  return { id, uid: id, nickname, name: nickname, region, region_name: null, region_flag: null, level: null, exp: null, likes: null, signature: null, bio: null, avatar_id: null, banner_id: null, badge_id: null, bp_badges: null, prime_level: null, celebrity_status: null, credit_score: null, season_id: null, release_version: null, created_at: null, last_login: null, battle_royale: null, clash_squad: null, guild: null, pet: null, equipment: null, source: "gopay_validation" };
}

async function ff(input, regionInput) {
  const id = String(input || "").trim().replace(/\D/g, "");
  if (!/^\d{5,15}$/.test(id)) {
    throw bad("ID Free Fire tidak valid. Pakai ID angka 5-15 digit.", 400);
  }
  const region = String(regionInput || "ID").trim().toUpperCase() || "ID";
  if (!/^[A-Z]{2,4}$/.test(region)) {
    throw bad("Region tidak valid. Contoh: ID, SG, IND, BD, BR, ME, TH, VN.", 400);
  }
  const key = "ff:" + id;
  const cached = cacheGet(key);
  if (cached && cached.nickname && cached.level !== null && cached.level !== undefined) return cached;
  const started = Date.now();
  const profilePromise = ffFromProfile(id, region).then((result) => {
    if (result && result.nickname) cacheSet(key, result);
    return result;
  });
  profilePromise.catch(() => {});
  const quickPromises = [ffFromCodashop(id, region), ffFromGopay(id, region)];
  quickPromises.forEach((p) => p.catch(() => {}));
  const quickFirst = new Promise((resolve) => {
    let pending = quickPromises.length;
    let existsResult = null;
    let notFound = null;
    for (const p of quickPromises) {
      p.then((result) => {
        if (result && result.nickname) resolve({ result });
        else {
          if (result && result.exists) existsResult = result;
          if (--pending <= 0) resolve({ result: existsResult, notFound });
        }
      }).catch((err) => {
        if (err.statusCode === 404) notFound = err;
        if (--pending <= 0) resolve({ result: existsResult, notFound });
      });
    }
  });
  const profileOutcome = profilePromise.then(
    (result) => ({ result }),
    (err) => ({ err })
  );
  const first = await Promise.race([
    profileOutcome.then((o) => ({ kind: "profile", ...o })),
    quickFirst.then((o) => ({ kind: "quick", ...o })),
    sleep(15000).then(() => ({ kind: "deadline" }))
  ]);
  if (first.kind === "profile" && first.result && first.result.nickname) {
    return cacheSet(key, first.result);
  }
  if (first.kind === "quick" && first.result && first.result.nickname) {
    const graceMs = Math.max(0, Math.min(3000, 15000 - (Date.now() - started)));
    const enriched = await Promise.race([
      profileOutcome,
      sleep(graceMs).then(() => null)
    ]);
    if (enriched && enriched.result && enriched.result.nickname) {
      return cacheSet(key, enriched.result);
    }
    return cacheSet(key, first.result, 2 * 60 * 1000);
  }
  const remaining = Math.max(0, 15000 - (Date.now() - started));
  const settled = await Promise.race([
    Promise.all([profileOutcome, quickFirst]).then(([p, q]) => ({ p, q })),
    sleep(remaining).then(() => null)
  ]);
  if (settled) {
    if (settled.p.result && settled.p.result.nickname) return cacheSet(key, settled.p.result);
    if (settled.q.result && settled.q.result.nickname) return cacheSet(key, settled.q.result, 2 * 60 * 1000);
    if (settled.q.result && settled.q.result.exists) return cacheSet(key, settled.q.result, 2 * 60 * 1000);
    const notFound = (settled.p.err && settled.p.err.statusCode === 404 && settled.p.err) || settled.q.notFound;
    if (notFound && settled.q.notFound) throw settled.q.notFound;
    if (notFound) throw notFound;
  }
  if (cached) return cached;
  throw bad("Profil Free Fire lagi lambat dibaca, coba lagi sebentar lagi ya.", 502);
}

module.exports = { garena, ff };
