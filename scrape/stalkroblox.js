const cache = new Map();

function bad(message, statusCode) {
  const err = new Error(message);
  err.statusCode = statusCode || 400;
  return err;
}

async function fetchJson(url, options) {
  try {
    const resp = await fetch(url, { ...(options || {}), signal: AbortSignal.timeout(8000), headers: { "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36", Accept: "application/json", ...((options && options.headers) || {}) } });
    const text = await resp.text().catch(() => "");
    let data = null;
    try {
      data = JSON.parse(text);
    } catch {}
    return { status: resp.status, data };
  } catch {
    return { status: 0, data: null };
  }
}

function parseInput(raw) {
  const value = String(raw || "").trim();
  if (!value) throw bad("Parameter username wajib diisi.");
  const link = value.match(/roblox\.com\/users\/(\d+)/i);
  if (link) return { id: link[1] };
  if (/^\d{1,20}$/.test(value)) return { id: value };
  const username = value.replace(/^@+/, "").split(/[/?#\s]/)[0];
  if (!/^[A-Za-z0-9_]{3,20}$/.test(username)) throw bad("Username Roblox tidak valid. Pakai 3-20 karakter huruf/angka/underscore, ID angka, atau link profil roblox.com.");
  return { username };
}

async function resolveUser(input) {
  if (input.id) {
    const res = await fetchJson("https://users.roblox.com/v1/users/" + input.id);
    if (res.status === 404 || !res.data || !res.data.id) throw bad("Akun Roblox dengan ID itu tidak ditemukan.", 404);
    if (res.status !== 200) throw bad("Roblox lagi membatasi pengecekan, coba lagi sebentar lagi ya.", 502);
    return res.data;
  }
  const res = await fetchJson("https://users.roblox.com/v1/usernames/users", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ usernames: [input.username], excludeBannedUsers: false }) });
  const found = res.data && Array.isArray(res.data.data) ? res.data.data[0] : null;
  if (!found || !found.id) {
    if (res.status === 200) throw bad("Akun Roblox @" + input.username + " tidak ditemukan. Cek lagi ejaan username-nya ya.", 404);
    throw bad("Roblox lagi membatasi pengecekan, coba lagi sebentar lagi ya.", 502);
  }
  const detail = await fetchJson("https://users.roblox.com/v1/users/" + found.id);
  return detail.data && detail.data.id ? detail.data : found;
}

function thumbUrl(res) {
  const item = res && res.data && Array.isArray(res.data.data) ? res.data.data[0] : null;
  return item && item.imageUrl ? item.imageUrl : null;
}

function countOf(res) {
  return res && res.data && typeof res.data.count === "number" ? res.data.count : null;
}

async function stalkRoblox(raw) {
  const input = parseInput(raw);
  const key = (input.id || input.username).toLowerCase();
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < 5 * 60 * 1000) return hit.value;
  const user = await resolveUser(input);
  const id = user.id;
  const [headshot, avatar, bust, friends, followers, followings, groups, badges, games, favorites, presence, premium, history, inventory, wearing] = await Promise.all([
    fetchJson("https://thumbnails.roblox.com/v1/users/avatar-headshot?userIds=" + id + "&size=420x420&format=Png&isCircular=false"),
    fetchJson("https://thumbnails.roblox.com/v1/users/avatar?userIds=" + id + "&size=420x420&format=Png&isCircular=false"),
    fetchJson("https://thumbnails.roblox.com/v1/users/avatar-bust?userIds=" + id + "&size=420x420&format=Png&isCircular=false"),
    fetchJson("https://friends.roblox.com/v1/users/" + id + "/friends/count"),
    fetchJson("https://friends.roblox.com/v1/users/" + id + "/followers/count"),
    fetchJson("https://friends.roblox.com/v1/users/" + id + "/followings/count"),
    fetchJson("https://groups.roblox.com/v2/users/" + id + "/groups/roles"),
    fetchJson("https://badges.roblox.com/v1/users/" + id + "/badges?limit=10&sortOrder=Desc"),
    fetchJson("https://games.roblox.com/v2/users/" + id + "/games?accessFilter=Public&limit=10&sortOrder=Desc"),
    fetchJson("https://games.roblox.com/v1/users/" + id + "/favorite/games?limit=10&sortOrder=Desc"),
    fetchJson("https://presence.roblox.com/v1/presence/users", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ userIds: [id] }) }),
    fetchJson("https://premiumfeatures.roblox.com/v1/users/" + id + "/validate-membership"),
    fetchJson("https://users.roblox.com/v1/users/" + id + "/username-history?limit=10&sortOrder=Desc"),
    fetchJson("https://inventory.roblox.com/v1/users/" + id + "/can-view-inventory"),
    fetchJson("https://avatar.roblox.com/v1/users/" + id + "/currently-wearing")
  ]);
  const groupList = groups.data && Array.isArray(groups.data.data) ? groups.data.data : [];
  const badgeList = badges.data && Array.isArray(badges.data.data) ? badges.data.data : null;
  const gameList = games.data && Array.isArray(games.data.data) ? games.data.data : [];
  const favList = favorites.data && Array.isArray(favorites.data.data) ? favorites.data.data : null;
  const presenceItem = presence.data && Array.isArray(presence.data.userPresences) ? presence.data.userPresences[0] : null;
  const created = user.created || null;
  const result = {
    id,
    user_id: id,
    username: user.name || null,
    name: user.name || null,
    display_name: user.displayName || null,
    displayName: user.displayName || null,
    description: typeof user.description === "string" ? user.description : null,
    bio: typeof user.description === "string" ? user.description : null,
    created_at: created,
    account_age_days: created ? Math.max(0, Math.floor((Date.now() - Date.parse(created)) / 86400000)) : null,
    is_banned: typeof user.isBanned === "boolean" ? user.isBanned : null,
    banned: typeof user.isBanned === "boolean" ? user.isBanned : null,
    has_verified_badge: typeof user.hasVerifiedBadge === "boolean" ? user.hasVerifiedBadge : null,
    verified: typeof user.hasVerifiedBadge === "boolean" ? user.hasVerifiedBadge : null,
    premium: premium.status === 200 && typeof premium.data === "boolean" ? premium.data : null,
    avatar_headshot: thumbUrl(headshot),
    avatar_full: thumbUrl(avatar),
    avatar_bust: thumbUrl(bust),
    avatar: thumbUrl(headshot) || thumbUrl(avatar),
    friends_count: countOf(friends),
    followers_count: countOf(followers),
    following_count: countOf(followings),
    groups_count: groupList.length,
    groups: groupList.slice(0, 25).map((item) => ({
      id: item.group ? item.group.id : null,
      name: item.group ? item.group.name : null,
      member_count: item.group && typeof item.group.memberCount === "number" ? item.group.memberCount : null,
      has_verified_badge: item.group && typeof item.group.hasVerifiedBadge === "boolean" ? item.group.hasVerifiedBadge : null,
      role: item.role ? item.role.name : null,
      role_rank: item.role && typeof item.role.rank === "number" ? item.role.rank : null,
      url: item.group ? "https://www.roblox.com/communities/" + item.group.id : null
    })),
    badges: badgeList ? badgeList.map((badge) => ({
      id: badge.id || null,
      name: badge.name || null,
      description: badge.description || null,
      display_name: badge.displayName || null,
      enabled: typeof badge.enabled === "boolean" ? badge.enabled : null,
      created_at: badge.created || null,
      updated_at: badge.updated || null,
      icon_image_id: badge.iconImageId || null,
      statistics: badge.statistics || null,
      awarding_universe: badge.awardingUniverse || null
    })) : null,
    games_count: gameList.length,
    games: gameList.map((game) => ({
      id: game.id || null,
      universe_id: game.id || null,
      name: game.name || null,
      description: game.description || null,
      root_place_id: game.rootPlace ? game.rootPlace.id : null,
      place_visits: typeof game.placeVisits === "number" ? game.placeVisits : null,
      created_at: game.created || null,
      updated_at: game.updated || null,
      url: game.rootPlace ? "https://www.roblox.com/games/" + game.rootPlace.id : null
    })),
    favorites: favList ? favList.map((game) => ({ id: game.id || null, name: game.name || null, root_place_id: game.rootPlace ? game.rootPlace.id : null, place_visits: typeof game.placeVisits === "number" ? game.placeVisits : null })) : null,
    presence: presenceItem ? {
      type: typeof presenceItem.userPresenceType === "number" ? presenceItem.userPresenceType : null,
      last_location: presenceItem.lastLocation || null,
      place_id: presenceItem.placeId || null,
      root_place_id: presenceItem.rootPlaceId || null,
      game_id: presenceItem.gameId || null,
      universe_id: presenceItem.universeId || null,
      last_online: presenceItem.lastOnline || null
    } : null,
    username_history: history.data && Array.isArray(history.data.data) ? history.data.data.map((item) => item.name).filter(Boolean) : null,
    can_view_inventory: inventory.data && typeof inventory.data.canView === "boolean" ? inventory.data.canView : null,
    currently_wearing: wearing.data && Array.isArray(wearing.data.assetIds) ? wearing.data.assetIds : null,
    profile_url: "https://www.roblox.com/users/" + id + "/profile",
    source: "roblox_official_api"
  };
  if (cache.size > 200) cache.clear();
  cache.set(key, { at: Date.now(), value: result });
  cache.set(String(id), { at: Date.now(), value: result });
  if (result.username) cache.set(result.username.toLowerCase(), { at: Date.now(), value: result });
  return result;
}

module.exports = stalkRoblox;
