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

function cleanValue(value) {
  if (value === undefined || value === null || value === "None" || value === "") return null;
  return value;
}

const FF_ICON_BASE = "https://cdn.jsdelivr.net/gh/AfnanTawsif/ff-catalog@main/Item-icons/";
const PET_NAMES = {
  1300000001: "Kitty",
  1300000113: "Dreki"
};

function ffIconUrl(itemId) {
  const id = cleanValue(itemId);
  if (!id || !/^\d+$/.test(String(id))) return null;
  return FF_ICON_BASE + String(id) + ".webp";
}

function ffIconUrls(itemIds) {
  if (!Array.isArray(itemIds)) return [];
  return itemIds.map((itemId) => ({ id: cleanValue(itemId), url: ffIconUrl(itemId) })).filter((item) => item.id);
}

function petName(pet, data) {
  const fromSource = cleanValue(data.pet_name || (pet && pet.name));
  if (fromSource && fromSource !== "Active Pet") return fromSource;
  const petId = cleanValue(data.pet_id || (pet && pet.id));
  return PET_NAMES[petId] || null;
}

function normalizePet(data) {
  const pet = data.pet && typeof data.pet === "object" ? data.pet : null;
  const petId = cleanValue(data.pet_id || (pet && pet.id));
  if (!pet && !petId) return null;
  const skinId = cleanValue(data.pet_skin_id || (pet && pet.skin_id));
  return {
    id: petId,
    name: petName(pet, data),
    level: cleanValue(data.pet_level || (pet && pet.level)),
    exp: cleanValue(data.pet_exp || (pet && pet.exp)),
    is_selected: cleanValue(data.pet_is_selected !== undefined && data.pet_is_selected !== null ? Boolean(data.pet_is_selected) : pet && pet.is_selected),
    skill_id: cleanValue(data.pet_selected_skill_id || (pet && pet.skill_id)),
    skin_id: skinId,
    type: cleanValue(data.pet_type || (pet && pet.type)),
    image_url: ffIconUrl(petId),
    skin_url: ffIconUrl(skinId)
  };
}

function normalizeEquipment(data) {
  const equipment = data.equipment && typeof data.equipment === "object" ? { ...data.equipment } : null;
  if (!equipment) return null;
  equipment.outfit_images = ffIconUrls(equipment.outfits);
  equipment.weapon_images = ffIconUrls(equipment.weapons);
  return equipment;
}

function normalizeFf(data, id, region) {
  const guild = data.guild && typeof data.guild === "object" ? data.guild : {};
  const avatarId = cleanValue(data.equipped_avatar_id || data.avatar_id);
  const bannerId = cleanValue(data.equipped_banner_id || data.banner_id);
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
    equipped_avatar_id: avatarId,
    avatar_url: cleanValue(data.avatar_url) || ffIconUrl(avatarId),
    banner_id: bannerId,
    banner_url: cleanValue(data.banner_image || data.banner_url) || ffIconUrl(bannerId),
    badge_id: cleanValue(data.badge_id),
    bp_badges: cleanValue(data.bp_badges),
    prime_level: cleanValue(data.prime_level),
    celebrity_status: cleanValue(data.celebrity_status),
    title_id: cleanValue(data.title),
    pin_id: cleanValue(data.pin_id),
    gender: cleanValue(data.gender),
    language: cleanValue(data.language),
    mode_prefer: cleanValue(data.mode_prefer),
    honor_score: cleanValue(data.honor_score),
    days_old: cleanValue(data.days_old),
    diamond_cost: cleanValue(data.diamond_cost),
    has_elite_pass: cleanValue(data.has_elite_pass),
    booyah_pass: cleanValue(data.booyah_pass),
    fire_pass: cleanValue(data.fire_pass),
    credit_score: cleanValue(data.credit_score),
    season_id: cleanValue(data.season_id),
    release_version: cleanValue(data.release_version || data.most_recent_ob),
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
      leader_level: cleanValue(guild.leader_level),
      leader_likes: cleanValue(guild.leader_likes),
      leader_region: cleanValue(guild.leader_region),
      leader_avatar_id: cleanValue(guild.leader_avatar_id),
      leader_avatar_url: ffIconUrl(guild.leader_avatar_id),
      leader_banner_id: cleanValue(guild.leader_banner_id),
      leader_banner_url: ffIconUrl(guild.leader_banner_id),
      leader_badge_id: cleanValue(guild.leader_badge_id),
      leader_bp_badges: cleanValue(guild.leader_bp_badges),
      leader_br_rank: cleanValue(guild.leader_br_rank),
      leader_br_max_rank: cleanValue(guild.leader_br_max_rank),
      leader_br_points: cleanValue(guild.leader_br_points),
      leader_cs_rank: cleanValue(guild.leader_cs_rank),
      leader_cs_max_rank: cleanValue(guild.leader_cs_max_rank),
      leader_cs_points: cleanValue(guild.leader_cs_points),
      leader_created_at: cleanValue(guild.leader_created_at),
      leader_last_login: cleanValue(guild.leader_last_login),
      leader_has_elite_pass: cleanValue(guild.leader_has_elite_pass)
    } : null,
    pet: normalizePet(data),
    equipment: normalizeEquipment(data),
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
    return { id, uid: id, nickname, name: nickname, region, region_name: null, region_flag: null, level: null, exp: null, likes: null, signature: null, bio: null, avatar_id: null, equipped_avatar_id: null, avatar_url: null, banner_id: null, banner_url: null, badge_id: null, bp_badges: null, prime_level: null, celebrity_status: null, title_id: null, pin_id: null, gender: null, language: null, mode_prefer: null, honor_score: null, days_old: null, diamond_cost: null, has_elite_pass: null, booyah_pass: null, fire_pass: null, credit_score: null, season_id: null, release_version: null, created_at: null, last_login: null, battle_royale: null, clash_squad: null, guild: null, pet: null, equipment: null, source: "codashop_validation" };
  }
  if (Number(data.errorCode) === 12) {
    throw bad("ID Free Fire \"" + id + "\" tidak ditemukan. Cek lagi ID dan region-nya ya.", 404);
  }
  if (Number(data.errorCode) === 24) {
    return { id, uid: id, nickname: null, name: null, region, region_name: null, region_flag: null, level: null, exp: null, likes: null, signature: null, bio: null, avatar_id: null, equipped_avatar_id: null, avatar_url: null, banner_id: null, banner_url: null, badge_id: null, bp_badges: null, prime_level: null, celebrity_status: null, title_id: null, pin_id: null, gender: null, language: null, mode_prefer: null, honor_score: null, days_old: null, diamond_cost: null, has_elite_pass: null, booyah_pass: null, fire_pass: null, credit_score: null, season_id: null, release_version: null, created_at: null, last_login: null, battle_royale: null, clash_squad: null, guild: null, pet: null, equipment: null, exists: true, message: "ID terdaftar, tapi nickname tidak bisa dibaca dari region topup ini.", source: "codashop_validation" };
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
  return { id, uid: id, nickname, name: nickname, region, region_name: null, region_flag: null, level: null, exp: null, likes: null, signature: null, bio: null, avatar_id: null, equipped_avatar_id: null, avatar_url: null, banner_id: null, banner_url: null, badge_id: null, bp_badges: null, prime_level: null, celebrity_status: null, title_id: null, pin_id: null, gender: null, language: null, mode_prefer: null, honor_score: null, days_old: null, diamond_cost: null, has_elite_pass: null, booyah_pass: null, fire_pass: null, credit_score: null, season_id: null, release_version: null, created_at: null, last_login: null, battle_royale: null, clash_squad: null, guild: null, pet: null, equipment: null, source: "gopay_validation" };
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

module.exports = { ff };
