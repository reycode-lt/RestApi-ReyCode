const fs = require("fs");
const os = require("os");
const path = require("path");
const crypto = require("crypto");
const { createCanvas, loadImage } = require("@napi-rs/canvas");
const config = require("../config");

const MODES = {
  solo: { count: 1, maxLobby: 30, label: "Solo" },
  duo: { count: 2, maxLobby: 37, label: "Duo" },
  squad4: { count: 4, maxLobby: 17, label: "Squad 4" },
  squad5: { count: 5, maxLobby: 24, label: "Squad 5" }
};
const RESULT_DIR = path.join(__dirname, "..", "results", "fakeff");
const KEEP_MS = 24 * 60 * 60 * 1000;

function badRequest(message) {
  const err = new Error(message);
  err.statusCode = 400;
  return err;
}

function parseInput(params) {
  const modeKey = String(params.get("mode") || "solo").trim().toLowerCase();
  const mode = MODES[modeKey];
  if (!mode) throw badRequest("Mode tidak dikenal. Pilihan: solo, duo, squad4, squad5.");
  const numbered = [];
  for (let i = 1; i <= 5; i++) {
    const value = params.get("nama" + i) || params.get("name" + i);
    if (value !== null) numbered.push(String(value).trim());
  }
  let names;
  if (numbered.length) {
    names = numbered.slice(0, mode.count);
    if (names.length !== mode.count || names.some((n) => !n)) {
      throw badRequest("Mode " + mode.label + " butuh parameter " + Array.from({ length: mode.count }, (_, i) => "nama" + (i + 1)).join(", ") + " semua diisi ya.");
    }
  } else {
    const raw = String(params.get("nama") || params.get("names") || params.get("name") || params.get("username") || params.get("text") || "").trim();
    if (!raw) throw badRequest("Parameter nama1 wajib diisi, atau nama dipisah pakai | kalau lebih dari satu.");
    names = raw.split(/[|,]/).map((n) => n.trim()).filter(Boolean);
    if (names.length !== mode.count) {
      throw badRequest("Mode " + mode.label + " butuh " + mode.count + " nama, pakai nama1 sampai nama" + mode.count + " atau pisah pakai | ya.");
    }
  }
  if (names.some((n) => n.length > 20)) throw badRequest("Nama maksimal 20 karakter ya.");
  let lobby = null;
  const rawLobby = String(params.get("lobby") || "").trim();
  if (rawLobby) {
    lobby = Number(rawLobby);
    if (!Number.isInteger(lobby) || lobby < 1 || lobby > mode.maxLobby) {
      throw badRequest("Lobby mode " + mode.label + " harus angka 1-" + mode.maxLobby + ".");
    }
  }
  return { modeKey, mode, names, lobby };
}

function cleanup() {
  if (!fs.existsSync(RESULT_DIR)) return;
  const now = Date.now();
  fs.readdir(RESULT_DIR, (err, files) => {
    if (err) return;
    for (const name of files) {
      if (!name.endsWith(".png")) continue;
      const file = path.join(RESULT_DIR, name);
      fs.stat(file, (statErr, stat) => {
        if (!statErr && now - stat.mtimeMs > KEEP_MS) fs.promises.unlink(file).catch(() => {});
      });
    }
  });
}

async function create(params) {
  const { modeKey, mode, names, lobby } = parseInput(params);
  const ff = require("fake-ff-v2");
  const chosenLobby = lobby || Math.floor(Math.random() * mode.maxLobby) + 1;
  const outDir = fs.mkdtempSync(path.join(os.tmpdir(), "fakeff-"));
  try {
    let res;
    if (modeKey === "solo") {
      res = await ff.generateFF({ username: names[0], lobby: chosenLobby, outputDir: outDir });
    } else if (modeKey === "duo") {
      res = await ff.generateDuo({ usernames: names, lobby: chosenLobby, outputDir: outDir });
    } else if (modeKey === "squad4") {
      res = await ff.generateSquad4({ usernames: names, lobby: chosenLobby, outputDir: outDir });
    } else {
      res = await ff.generateSquad5({ usernames: names, lobby: chosenLobby, outputDir: outDir });
    }
    if (!res || res.status !== "success" || !res.result || !fs.existsSync(res.result)) {
      throw new Error("Hasil gambar tidak ditemukan");
    }
    const img = await loadImage(res.result);
    const canvas = createCanvas(img.width, img.height);
    canvas.getContext("2d").drawImage(img, 0, 0);
    const buffer = canvas.toBuffer("image/png");
    fs.mkdirSync(RESULT_DIR, { recursive: true });
    const id = crypto.randomBytes(12).toString("hex");
    await fs.promises.writeFile(path.join(RESULT_DIR, id + ".png"), buffer);
    cleanup();
    return {
      id,
      mode: modeKey,
      label: mode.label,
      names,
      lobby: res.lobby || chosenLobby,
      image: config.baseUrl + "/canvas/fakeff/image/" + id + ".png",
      width: img.width,
      height: img.height,
      size: buffer.length
    };
  } finally {
    fs.rmSync(outDir, { recursive: true, force: true });
  }
}

function outputFile(id) {
  const safe = String(id || "");
  if (!/^[a-f0-9]+$/.test(safe)) return null;
  const file = path.join(RESULT_DIR, safe + ".png");
  return fs.existsSync(file) ? file : null;
}

cleanup();
setInterval(cleanup, 60 * 60 * 1000).unref();

module.exports = { create, outputFile, MODES };
