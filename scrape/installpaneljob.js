const crypto = require("crypto");
const engine = require("./installpanel");

const jobs = new Map();
const starts = new Map();
const MAX_CONCURRENT = 2;
const JOB_TIMEOUT = 25 * 60 * 1000;
const RESULT_TTL = 60 * 60 * 1000;

function maskSecrets(text, secrets) {
  let out = String(text || "");
  for (const secret of secrets) {
    if (secret && String(secret).length >= 3) out = out.split(String(secret)).join("********");
  }
  out = out.replace(/PROVISION_RESULT:\{.*?\}/g, "PROVISION_RESULT:{tersembunyi}");
  out = out.replace(/\bptl[ac]_[A-Za-z0-9_-]{10,}/g, "********");
  return out;
}

function validIp(value) {
  const parts = String(value || "").trim().split(".");
  return parts.length === 4 && parts.every((part) => /^\d{1,3}$/.test(part) && Number(part) <= 255 && String(Number(part)) === String(Number(part)));
}

function validDomain(value) {
  const domain = String(value || "").trim().toLowerCase().replace(/^https?:\/\//, "").replace(/\/.*$/, "");
  return /^(?=.{4,253}$)([a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,}$/.test(domain) ? domain : "";
}

function validate(body) {
  const ip = String(body.ip || "").trim();
  const password = String(body.password || "");
  const domainPanel = validDomain(body.domainPanel);
  const domainNode = validDomain(body.domainNode);
  const ram = Number(body.ram);
  const location = String(body.location || "").trim().slice(0, 60);
  const usernamePanel = String(body.usernamePanel || "admin").trim() || "admin";
  const passwordPanel = String(body.passwordPanel || "Admin@1234") || "Admin@1234";
  const eggs = Array.isArray(body.eggs) ? [...new Set(body.eggs.map(String))] : [];
  const known = engine.EGG_CATALOG.map((egg) => egg.id);
  if (!validIp(ip)) return { error: "IP VPS tidak valid, isi IPv4 yang benar ya." };
  if (!password || password.length < 4 || password.length > 200) return { error: "Password VPS wajib diisi." };
  if (!domainPanel) return { error: "Domain Panel tidak valid, contoh panel.domainkamu.com." };
  if (!domainNode) return { error: "Domain Node tidak valid, contoh node.domainkamu.com." };
  if (!Number.isInteger(ram) || ram < 512 || ram > 1048576) return { error: "RAM Server isi angka MB, contoh 4096." };
  if (location && !/^[A-Za-z0-9 .'-]+$/.test(location)) return { error: "Lokasi cukup huruf saja, atau kosongkan." };
  if (!/^[A-Za-z0-9_.-]{3,32}$/.test(usernamePanel)) return { error: "Username Panel 3-32 karakter huruf/angka." };
  if (passwordPanel.length < 8 || passwordPanel.length > 100) return { error: "Password Panel minimal 8 karakter." };
  if (!eggs.length || eggs.some((egg) => !known.includes(egg))) return { error: "Pilih minimal satu egg yang valid." };
  return { value: { ip, password, domainPanel, domainNode, ram, location, usernamePanel, passwordPanel, eggs } };
}

function publicJob(job) {
  return {
    id: job.id,
    status: job.status,
    createdAt: job.createdAt,
    startedAt: job.startedAt,
    finishedAt: job.finishedAt,
    eggs: job.eggs,
    domainPanel: job.domainPanel,
    domainNode: job.domainNode,
    console: job.console,
    error: job.error,
    result: job.status === "done" ? job.result : null
  };
}

function cleanup() {
  const now = Date.now();
  for (const [id, job] of jobs) {
    if (job.finishedAt && now - job.finishedAt > RESULT_TTL) jobs.delete(id);
  }
}

async function runJob(job, input, runner, onFinish) {
  const secrets = [input.password, input.passwordPanel];
  const push = (text) => {
    job.console = (job.console + maskSecrets(text, secrets)).slice(-120000);
  };
  job.status = "running";
  job.startedAt = Date.now();
  push("Login Google terverifikasi. Job ini privat, cuma akun kamu yang bisa lihat.\n");
  try {
    const result = await Promise.race([
      runner({
        host: input.ip,
        password: input.password,
        domainPanel: input.domainPanel,
        domainNode: input.domainNode,
        ramServer: input.ram,
        location: input.location,
        usernamePanel: input.usernamePanel,
        passwordPanel: input.passwordPanel,
        eggs: input.eggs,
        onOutput: push
      }),
      new Promise((_, reject) => { const timer = setTimeout(() => reject(new Error("Install melewati batas 25 menit dan dihentikan. Cek VPS kamu, lalu coba lagi.")), JOB_TIMEOUT); if (timer.unref) timer.unref(); })
    ]);
    job.result = {
      username: result.username,
      email: result.email,
      passwordPanel: input.passwordPanel,
      domainPanel: result.domainPanel,
      domainNode: result.domainNode,
      location: result.location,
      ramServer: result.ramServer,
      allocationIp: result.allocationIp,
      allocationAlias: result.allocationAlias,
      allocationPorts: result.allocationPorts,
      eggs: result.eggs,
      apikey: result.apikey,
      capikey: result.capikey
    };
    job.status = "done";
    push("\nSelesai. Panel dan Wings aktif, hasil API key tampil di bawah console.\n");
  } catch (err) {
    job.status = "failed";
    job.error = maskSecrets(err && err.message ? err.message : "Install gagal.", secrets).slice(0, 500);
    push("\nGagal: " + job.error + "\n");
  } finally {
    input.password = "";
    job.finishedAt = Date.now();
    if (typeof onFinish === "function") {
      try {
        onFinish(job.userId, {
          id: job.id,
          date: new Date(job.finishedAt).toISOString(),
          domainPanel: job.domainPanel,
          domainNode: job.domainNode,
          eggs: job.eggs.map((id) => { const egg = engine.EGG_CATALOG.find((item) => item.id === id); return egg ? "ReyCodeDGTL \u2022 " + egg.label : id; }),
          usernamePanel: input.usernamePanel,
          status: job.status,
          durationSec: Math.round((job.finishedAt - (job.startedAt || job.createdAt)) / 1000),
          location: job.result ? job.result.location || "" : input.location || "",
          ram: input.ram
        });
      } catch {}
    }
  }
}

function startJob(userId, body, runner, onFinish) {
  cleanup();
  const checked = validate(body || {});
  if (checked.error) return { code: 400, error: checked.error };
  const now = Date.now();
  const recent = (starts.get(userId) || []).filter((time) => now - time < 60 * 60 * 1000);
  if (recent.length >= 3) return { code: 429, error: "Terlalu sering mulai install, tunggu dulu ya." };
  const mine = [...jobs.values()].filter((job) => job.userId === userId && job.status === "running");
  if (mine.length) return { code: 409, error: "Kamu masih punya install yang berjalan.", jobId: mine[0].id };
  const running = [...jobs.values()].filter((job) => job.status === "running");
  if (running.length >= MAX_CONCURRENT) return { code: 429, error: "Server lagi menangani install lain, coba beberapa menit lagi." };
  recent.push(now);
  starts.set(userId, recent);
  const job = {
    id: crypto.randomBytes(16).toString("hex"),
    userId,
    status: "queued",
    createdAt: now,
    startedAt: null,
    finishedAt: null,
    eggs: checked.value.eggs,
    domainPanel: checked.value.domainPanel,
    domainNode: checked.value.domainNode,
    console: "",
    error: null,
    result: null
  };
  jobs.set(job.id, job);
  runJob(job, checked.value, runner || engine.installPanelAndWings, onFinish);
  return { code: 202, job: publicJob(job) };
}

function getJob(userId, id) {
  cleanup();
  const job = jobs.get(String(id || ""));
  if (!job) return { code: 404, error: "Job tidak ditemukan atau sudah kedaluwarsa." };
  if (job.userId !== userId) return { code: 403, error: "Job ini bukan milik akun kamu." };
  return { code: 200, job: publicJob(job) };
}

function readBody(req) {
  return new Promise((resolve) => {
    let text = "";
    req.on("data", (chunk) => {
      text += chunk;
      if (text.length > 32768) req.destroy();
    });
    req.on("end", () => {
      try { resolve(JSON.parse(text || "{}")); } catch { resolve({}); }
    });
    req.on("error", () => resolve({}));
  });
}

async function handle(req, res, url, auth, ok, fail) {
  const user = auth.sessionUser(req);
  if (!user) return fail(res, 401, "Login Google dulu ya.");
  if (url.pathname === "/api/installpanel/eggs" && req.method === "GET") {
    return ok(res, { eggs: engine.EGG_CATALOG.map((egg) => ({ id: egg.id, label: egg.label, name: "ReyCodeDGTL • " + egg.label, default: Boolean(egg.default) })) });
  }
  if (url.pathname === "/api/installpanel/start" && req.method === "POST") {
    const body = await readBody(req);
    const started = startJob(user.id, body, null, auth.addInstallHistory);
    if (started.error) return fail(res, started.code, started.error);
    return ok(res, { job: started.job });
  }
  if (url.pathname === "/api/installpanel/history" && req.method === "GET") {
    return ok(res, { history: auth.getInstallHistory(user.id) });
  }
  const match = url.pathname.match(/^\/api\/installpanel\/job\/([a-f0-9]{32})$/);
  if (match && req.method === "GET") {
    const found = getJob(user.id, match[1]);
    if (found.error) return fail(res, found.code, found.error);
    return ok(res, { job: found.job });
  }
  return fail(res, 404, "Endpoint install panel tidak ditemukan.");
}

module.exports = { handle, startJob, getJob, validate, maskSecrets, jobs, EGG_CATALOG: engine.EGG_CATALOG };
