const WALLETS = {
  dana: { name: "DANA", url: "https://www.hotelmurah.com/pulsa/top-up-dana", fallback: [1000, 2000, 3000, 4000, 5000, 10000, 20000, 25000, 50000, 75000, 100000] },
  gopay: { name: "GoPay", url: "https://www.hotelmurah.com/pulsa/top-up-gopay", fallback: [10000, 15000, 20000, 25000, 30000, 40000, 50000, 70000, 75000, 90000, 100000] },
  ovo: { name: "OVO", url: "https://www.hotelmurah.com/pulsa/top-up-ovo", fallback: [10000, 20000, 25000, 30000, 40000, 50000, 60000, 70000, 75000, 90000, 100000] }
};
const CACHE_MS = 6 * 60 * 60 * 1000;
const cache = new Map();

function httpError(statusCode, message) {
  const err = new Error(message);
  err.statusCode = statusCode;
  return err;
}

function rupiah(value) {
  return "Rp" + Number(value).toLocaleString("id-ID");
}

function items(values) {
  return values.map((value) => ({ denomination: value, price: value, label: rupiah(value) }));
}

function parseAmounts(html, fallback) {
  const text = String(html || "").replace(/\\u0026/g, "&").replace(/&nbsp;/gi, " ");
  const found = new Set();
  const patterns = [/Rp\s*([0-9]{1,3}(?:[.,][0-9]{3})+|[0-9]{4,6})/gi, /(?:nominal|denominasi|top\s*up)[^0-9]{0,40}([0-9]{1,3}(?:[.,][0-9]{3})+|[0-9]{4,6})/gi];
  for (const pattern of patterns) {
    let match;
    while ((match = pattern.exec(text))) {
      const value = Number(String(match[1]).replace(/[.,]/g, ""));
      if (value >= 1000 && value <= 100000 && value % 500 === 0) found.add(value);
    }
  }
  const values = [...found].sort((a, b) => a - b);
  const overlap = values.filter((value) => fallback.includes(value)).length;
  if (values.length < 5 || values.length > 20 || overlap < 5) return null;
  return values;
}

async function fetchWallet(key) {
  const wallet = WALLETS[key];
  const cached = cache.get(key);
  if (cached && Date.now() - cached.time < CACHE_MS) {
    return { wallet: key, name: wallet.name, source: "cache", live: false, cache: true, sourceUrl: wallet.url, fetchedAt: cached.fetchedAt, items: items(cached.values) };
  }
  try {
    const response = await fetch(wallet.url, {
      headers: { "User-Agent": "Mozilla/5.0 (compatible; ReyCodeAPI/1.0)", Accept: "text/html,application/xhtml+xml" },
      signal: AbortSignal.timeout(12000)
    });
    if (!response.ok) throw new Error("HTTP " + response.status);
    const values = parseAmounts(await response.text(), wallet.fallback);
    if (!values) throw new Error("Harga tidak ditemukan");
    const fetchedAt = new Date().toISOString();
    cache.set(key, { values, fetchedAt, time: Date.now() });
    return { wallet: key, name: wallet.name, source: "live", live: true, cache: false, sourceUrl: wallet.url, fetchedAt, items: items(values) };
  } catch {
    if (cached) {
      return { wallet: key, name: wallet.name, source: "cache", live: false, cache: true, sourceUrl: wallet.url, fetchedAt: cached.fetchedAt, items: items(cached.values) };
    }
    return { wallet: key, name: wallet.name, source: "cache-fallback", live: false, cache: true, sourceUrl: wallet.url, fetchedAt: null, items: items(wallet.fallback) };
  }
}

async function topup(rawWallet) {
  const wallet = String(rawWallet || "").trim().toLowerCase();
  if (wallet && !WALLETS[wallet]) throw httpError(400, "Parameter wallet harus dana, gopay, atau ovo. Kosongkan untuk semua wallet.");
  if (wallet) return fetchWallet(wallet);
  const wallets = await Promise.all(Object.keys(WALLETS).map(fetchWallet));
  return { source: wallets.every((item) => item.live) ? "live" : "cache", live: wallets.every((item) => item.live), cache: wallets.some((item) => item.cache), wallets };
}

module.exports = { topup };
