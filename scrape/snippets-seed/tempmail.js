/*
 * tempmail — Email sementara + cek inbox
 * Creator: ReyCode
 * Tanpa dependency, Node.js 18+
 */
const https = require("https");

const BASE = "https://reycode.loc.cc";
const ACTIONS = ["create", "inbox", "mail", "domains"];

function request(path) {
  return new Promise((resolve, reject) => {
    const req = https.request(BASE + path, {
      method: "GET",
      timeout: 20000,
      headers: { Accept: "application/json", "User-Agent": "ReyCode-API/1.0" }
    }, (res) => {
      const chunks = [];
      res.on("data", (chunk) => chunks.push(chunk));
      res.on("end", () => {
        const text = Buffer.concat(chunks).toString("utf8");
        let data = null;
        try { data = JSON.parse(text); } catch {}
        resolve({ status: res.statusCode, data });
      });
    });
    req.on("timeout", () => req.destroy(new Error("Request timeout.")));
    req.on("error", reject);
    req.end();
  });
}

function bad(message) {
  const err = new Error(message);
  err.statusCode = 400;
  return err;
}

async function tempmail(params) {
  const action = String(params.get("action") || "").trim().toLowerCase();
  if (!action) throw bad("Parameter action wajib diisi. Pilihan: create, inbox, mail, domains.");
  if (!ACTIONS.includes(action)) throw bad("Action tidak dikenal. Pilihan: create, inbox, mail, domains.");
  let path = "";
  if (action === "create") {
    const name = String(params.get("name") || "").trim().toLowerCase();
    const domain = String(params.get("domain") || "").trim().toLowerCase();
    const query = new URLSearchParams();
    if (name) query.set("name", name);
    if (domain) query.set("domain", domain);
    path = "/api/create" + (query.toString() ? "?" + query.toString() : "");
  } else if (action === "domains") {
    path = "/api/domains";
  } else if (action === "inbox") {
    const address = String(params.get("address") || "").trim().toLowerCase();
    if (!address) throw bad("Parameter address wajib diisi untuk action inbox.");
    path = "/api/inbox?address=" + encodeURIComponent(address);
  } else {
    const address = String(params.get("address") || "").trim().toLowerCase();
    const id = String(params.get("id") || "").trim();
    if (!address) throw bad("Parameter address wajib diisi untuk action mail.");
    if (!id) throw bad("Parameter id wajib diisi untuk action mail.");
    path = "/api/mail?address=" + encodeURIComponent(address) + "&id=" + encodeURIComponent(id);
  }
  let res;
  try {
    res = await request(path);
  } catch (e) {
    const err = new Error(e.message || "TempMail gagal dihubungi, coba lagi sebentar lagi.");
    err.statusCode = 502;
    throw err;
  }
  if (!res.data || res.data.ok !== true) {
    const err = new Error((res.data && res.data.error) || "TempMail mengembalikan error.");
    err.statusCode = res.status >= 400 && res.status < 500 ? res.status : 502;
    throw err;
  }
  const data = { ...res.data };
  delete data.ok;
  return { action, ...data };
}

module.exports = tempmail;
module.exports.tempmail = tempmail;

if (require.main === module) {
  (async () => {
    const mail = await tempmail(new URLSearchParams({ action: "create" }));
    console.log(mail);
    const inbox = await tempmail(new URLSearchParams({ action: "inbox", address: mail.address || mail.email }));
    console.log(inbox);
  })().catch(console.error);
}
