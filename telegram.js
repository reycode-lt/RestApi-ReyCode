const fs = require("fs");
const path = require("path");

const SITE_URL = "https://restapi.reycode.loc.cc";
const configFile = path.join(__dirname, "telegram.json");

function cleanValue(value) {
  const text = String(value === undefined || value === null ? "" : value).trim();
  if (!text) return "";
  if (/^(isi_|your_|placeholder|xxx+|0+)$/i.test(text)) return "";
  if (/isi_(token|chat)/i.test(text)) return "";
  return text;
}
function telegramConfig() {
  let fileConfig = {};
  try {
    const parsed = JSON.parse(fs.readFileSync(configFile, "utf8"));
    if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) fileConfig = parsed;
  } catch {}
  const botToken = cleanValue(process.env.TELEGRAM_BOT_TOKEN) || cleanValue(fileConfig.TELEGRAM_BOT_TOKEN) || cleanValue(fileConfig.botToken) || cleanValue(fileConfig.token);
  const ownerChatId = cleanValue(process.env.TELEGRAM_OWNER_CHAT_ID) || cleanValue(fileConfig.TELEGRAM_OWNER_CHAT_ID) || cleanValue(fileConfig.ownerChatId) || cleanValue(fileConfig.chatId);
  return { botToken, ownerChatId };
}
function configured() {
  const config = telegramConfig();
  return Boolean(config.botToken && config.ownerChatId);
}
function rupiah(value) {
  return "Rp" + Math.max(0, Math.round(Number(value) || 0)).toLocaleString("id-ID");
}
function safeText(value) {
  return String(value === undefined || value === null ? "" : value)
    .replace(/(apikey|api[_ -]?key|password|passwd|secret|token)\s*[:=]\s*\S+/gi, "$1: [disensor]")
    .slice(0, 3500);
}
async function sendTelegramLog(title, lines) {
  try {
    const config = telegramConfig();
    if (!config.botToken || !config.ownerChatId) return false;
    const detail = Array.isArray(lines) ? lines.filter(Boolean).join("\n") : String(lines || "");
    const waktu = new Intl.DateTimeFormat("id-ID", { timeZone: "Asia/Jakarta", day: "numeric", month: "long", year: "numeric", hour: "2-digit", minute: "2-digit", second: "2-digit", hour12: false }).format(new Date());
    const text = safeText(["[ReyCode REST API] " + String(title || "Log"), detail, "Waktu: " + waktu + " WIB", SITE_URL].filter(Boolean).join("\n"));
    const controller = typeof AbortController !== "undefined" ? new AbortController() : null;
    const timer = controller ? setTimeout(() => controller.abort(), 5000) : null;
    try {
      const response = await fetch("https://api.telegram.org/bot" + config.botToken + "/sendMessage", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ chat_id: config.ownerChatId, text, disable_web_page_preview: true }),
        signal: controller ? controller.signal : undefined
      });
      return Boolean(response && response.ok);
    } finally {
      if (timer) clearTimeout(timer);
    }
  } catch {
    return false;
  }
}
function logTelegram(title, lines) {
  try {
    const pending = sendTelegramLog(title, lines);
    if (pending && typeof pending.catch === "function") pending.catch(() => {});
  } catch {}
}

module.exports = { sendTelegramLog, logTelegram, configured, rupiah, SITE_URL };
