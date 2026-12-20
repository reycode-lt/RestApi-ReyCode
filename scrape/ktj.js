/**
 ❉ Name     : KTJ (Kartu Keterangan Jomok)
 ❉ Creator  : Ditzzx
 ❉ Category : Canvas
 ❉ Deskripsi: Kartu Keterangan Jomok Kekaisaran Rongawi (PNG 1000x600).
**/
const path = require("path");
const fs = require("fs");
const crypto = require("crypto");
const { createCanvas, GlobalFonts, loadImage } = require("@napi-rs/canvas");
const config = require("../config");
const hd = require("./hd");

const FONT_DIR = path.join(__dirname, "fonts");
const FONT_DEFS = [
  ["Anton-Regular.ttf", "ktjDisplay"],
  ["IBMPlexSans-Medium.ttf", "ktjBody"],
  ["IBMPlexSans-Bold.ttf", "ktjBodyBold"],
  ["IBMPlexSans-SemiBold.ttf", "ktjMono"],
  ["SpaceMono-Bold.ttf", "ktjMonoBold"]
];
for (const [file, fam] of FONT_DEFS) {
  const p = path.join(FONT_DIR, file);
  try {
    if (fs.existsSync(p) && !GlobalFonts.has(fam)) GlobalFonts.registerFromPath(p, fam);
  } catch {}
}

const W = 1000;
const H = 600;
const RESULT_DIR = path.join(__dirname, "..", "results", "ktj");
const KEEP_MS = 24 * 60 * 60 * 1000;

function httpError(statusCode, message) {
  const err = new Error(message);
  err.statusCode = statusCode;
  return err;
}

function rr(ctx, x, y, w, h, r) {
  r = Math.min(r, Math.abs(w) / 2, Math.abs(h) / 2);
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function fit(ctx, text, maxW) {
  let t = String(text == null ? "" : text);
  if (ctx.measureText(t).width <= maxW) return t;
  while (t.length > 1 && ctx.measureText(t + "…").width > maxW) t = t.slice(0, -1);
  return t + "…";
}

function wrap(ctx, text, maxW, maxLines) {
  const words = String(text || "").split(/\s+/).filter(Boolean);
  const lines = [];
  let cur = "";
  let cut = false;
  for (const w of words) {
    const test = cur ? cur + " " + w : w;
    if (ctx.measureText(test).width <= maxW) { cur = test; continue; }
    if (lines.length === maxLines) { cut = true; break; }
    if (cur) { lines.push(cur); cur = w; } else { lines.push(fit(ctx, w, maxW)); cur = ""; }
  }
  if (cur) {
    if (lines.length < maxLines) lines.push(cur);
    else cut = true;
  }
  if (cut && lines.length) {
    const last = lines[lines.length - 1];
    lines[lines.length - 1] = fit(ctx, last + "…", maxW);
  }
  return lines;
}

function spaced(ctx, text, x, y, sp, align = "left") {
  const chars = [...String(text)];
  const total = chars.reduce((a, c) => a + ctx.measureText(c).width + sp, 0) - sp;
  let cx = align === "right" ? x - total : align === "center" ? x - total / 2 : x;
  ctx.save();
  ctx.textAlign = "left";
  chars.forEach((c) => { ctx.fillText(c, cx, y); cx += ctx.measureText(c).width + sp; });
  ctx.restore();
}

function grain(ctx, w, h, seed = 1337) {
  let s = seed >>> 0;
  const rnd = () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296; };
  for (let i = 0; i < 1400; i++) {
    const x = rnd() * w, y = rnd() * h;
    ctx.fillStyle = rnd() > 0.5 ? "rgba(255,255,255,0.035)" : "rgba(0,0,0,0.05)";
    ctx.fillRect(x, y, 1, 1);
    if (rnd() > 0.86) ctx.fillRect(x, y, 1.5, 1.5);
  }
}

function barcode(ctx, x, y, w, h, seedStr) {
  let hsh = 2166136261;
  for (let i = 0; i < seedStr.length; i++) { hsh ^= seedStr.charCodeAt(i); hsh = Math.imul(hsh, 16777619); }
  const next = () => { hsh ^= hsh << 13; hsh ^= hsh >>> 17; hsh ^= hsh << 5; return (hsh >>> 0) / 4294967295; };
  let cx = x, i = 0;
  while (cx < x + w) {
    const bw = 1 + Math.floor(next() * 3);
    if (i % 2 === 0) ctx.fillRect(cx, y, Math.min(bw, x + w - cx), h);
    cx += bw + 1 + Math.floor(next() * 2);
    i++;
  }
}

function makeSerial(seed) {
  let hsh = 0;
  for (let i = 0; i < seed.length; i++) hsh = (hsh * 31 + seed.charCodeAt(i)) >>> 0;
  return `KSR-${String((hsh % 9000) + 1000)}-${String((((hsh >>> 7) % 9000) + 1000))}`;
}

const LORE = {
  empire: "KEKAISARAN RONGAWI",
  dept: "DEPARTEMEN KETERANGAN JOMOK",
  motto: "Himme Zovaste Rongawe",
  since: "567 SM",
  capital: "Mostakaytukam",
  emperor: "Ambatuking XXI",
  dynasty: "Wangsa Rusdileon Bonarji",
  form: "Monarki Hibrida Federal",
  ideology: "Jomoknisme (JMK5)"
};
const JMK5 = ["Jomok dipegang benar", "Jomok untuk kesejahteraan", "Jomok untuk Ambasia", "Jomok ganti Ngawinisme", "Jomok tiang bangsa"];

function fmtDate(d) {
  const p = (n) => String(n).padStart(2, "0");
  return `${p(d.getDate())}.${p(d.getMonth() + 1)}.${d.getFullYear()}`;
}

function star(ctx, cx, cy, r, color) {
  ctx.beginPath();
  for (let i = 0; i < 5; i++) {
    const a = -Math.PI / 2 + i * Math.PI * 2 / 5;
    const x = cx + Math.cos(a) * r, y = cy + Math.sin(a) * r;
    i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y);
    const a2 = a + Math.PI / 5;
    ctx.lineTo(cx + Math.cos(a2) * r * 0.42, cy + Math.sin(a2) * r * 0.42);
  }
  ctx.closePath();
  ctx.fillStyle = color;
  ctx.fill();
}

function avatarPlaceholder(ctx, x, y, w, h, bg, ring, fg, label, ignoreSub) {
  ctx.fillStyle = bg;
  ctx.fillRect(x, y, w, h);
  const cx = x + w / 2, cy = y + h * 0.40;
  ctx.fillStyle = ring;
  ctx.beginPath(); ctx.arc(cx, cy, 34, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = bg;
  ctx.beginPath(); ctx.arc(cx, cy, 25, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = ring;
  ctx.beginPath(); ctx.arc(cx, cy - 9, 9, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.arc(cx, cy + 15, 16, Math.PI, 0, true); ctx.fill();
  ctx.fillStyle = fg;
  ctx.font = "500 10px ktjMono";
  ctx.textAlign = "center";
  if (label) ctx.fillText(label, cx, y + h - 22);
  ctx.font = "400 9px ktjMono";
  if (!ignoreSub) ctx.fillText("(tempel biar makin meyakinkan)", cx, y + h - 8);
  ctx.textAlign = "left";
}

function drawPhoto(ctx, d, x, y, w, h, style, r) {
  ctx.save();
  if (r) { rr(ctx, x, y, w, h, r); ctx.clip(); } else { ctx.beginPath(); ctx.rect(x, y, w, h); ctx.clip(); }
  const photo = d.photoImage;
  if (photo) {
    const iw = photo.width, ih = photo.height, ir = iw / ih, tr = w / h;
    let sw, sh, sx, sy;
    if (ir > tr) { sh = ih; sw = ih * tr; sx = (iw - sw) / 2; sy = 0; }
    else { sw = iw; sh = iw / tr; sx = 0; sy = (ih - sh) / 2; }
    ctx.drawImage(photo, sx, sy, sw, sh, x, y, w, h);
    ctx.fillStyle = style.wash || "rgba(0,0,0,0.08)";
    ctx.fillRect(x, y, w, h);
  } else {
    avatarPlaceholder(ctx, x, y, w, h, style.bg, style.ring, style.fg, style.label, style.ignoreSub);
  }
  ctx.restore();
}

const P = {
  ink: "#1d2a40",
  paper: "#f4ecd9",
  paper2: "#e9dfc6",
  ink2: "#48607f",
  muted: "#8a7c5f",
  accent: "#ff5a36",
  gold: "#f4b400",
  seal: "#c0392b",
  line: "rgba(20,33,61,0.22)",
  light: "#fff6e4"
};

const DEFAULTS = {
  fields: [
    { key: "name", label: "Nama", hint: "Nama pemegang kartu", mode: "random" },
    { key: "title", label: "Gelar (Rongawi)", hint: "Gelar kehormatan khas Kekaisaran Rongawi", mode: "random" },
    { key: "age", label: "Umur", hint: "Umur dalam tahun (diisi angka)", mode: "range" },
    { key: "city", label: "Alamat / Domisili", hint: "Satu baris bebas, mis. \"Ngawi Tengah, Blok M\"", mode: "random" },
    { key: "note", label: "Keterangan", hint: "Tingkat kejomokan pemegang kartu", mode: "random" },
    { key: "status", label: "Status Kartu", hint: "Keadaan kartu saat ini", mode: "random" },
    { key: "memo", label: "Catatan Petugas", hint: "Pernyataan resmi petugas KKJ", mode: "random" },
    { key: "level", label: "Level Jomok", hint: "Angka 0–10; makin tinggi makin jomok", mode: "range" }
  ],
  random: {
    name: [
      "Budi Santoso", "Siti Rahayu", "Agus Wijaya", "Rina Kartika", "Dwi Prasetyo",
      "Wulan Sari", "Joko Susilo", "Nur Aini", "Rudi Hartono", "Maya Lestari",
      "Bambang Supriadi", "Dewi Anggraini", "Teguh Purnomo", "Sri Wahyuni", "Eko Saputra",
      "Yuni Handayani", "Hendra Gunawan", "Putri Maharani", "Asep Sunandar", "Fitriani",
      "Rahmat Hidayat", "Intan Permata", "Slamet Riyadi", "Lilis Suryani", "Bagus Setiawan",
      "Ning Tyas", "Taufik Hidayat", "Rina Kartini", "Yusuf Maulana", "Ayu Wulandari",
      "Heru Prabowo", "Nadia Safitri", "Galih Pratama", "Anisa Rahmawati", "Wahyu Nugroho",
      "Sekar Ayuningtyas", "Fajar Ramadhan", "Melati Kusuma", "Rizky Firmansyah", "Lestari Wulandari"
    ],
    title: [
      "Jomok Sejati, JMK5", "Pelindung Al-Ghazw", "Penjaga Sifr al-Qadha'if",
      "Warga Kehormatan Ambasia", "Saksi Perang Saudara Ngawi", "Hafiz Kitab Rongawi Kuno",
      "Ksatria Ordo Jomoknisme", "Bang Jomok Senior, DPC", "Pengurus Besar Al-Ghazw",
      "Anggota Istana Mostakaytukam", "Pendiri Asgor Cukur Club", "Veteran Perang Babi 2022",
      "Bendahara Jomok Wilayah", "Hakim Mahkamah Jomok", "Penasihat Kaisar, JMK5",
      "Kepala Suku Jomok Pesisir"
    ],
    city: [
      "Robogor, Kekaisaran Rongawi", "Ambagrad, Rongawi Barat", "Mostakaytukam, Rongawi Barat",
      "Ngawi Tengah, Blok M", "Bogor-Ngawi, Asgor", "Rusdigard, Rongawi Barat",
      "Seronok Town, Rongawi Selatan", "Stantenburg, Rongawi Utara", "Ambasia, Distrik Pelabuhan",
      "Sifr al-Kot, Rongawi Timur", "Ngawi Timur, Asgor Raya", "Bogenglandia, Rongawi Barat",
      "Kampung Cukur, Rusdigard", "Pesisir Jomok, Rongawi Selatan", "Al-Ghazw, Zona Perbatasan",
      "Stasiun Mostakaytukam, Blok 7", "Pelabuhan Ambasia, Dermaga 3", "Sawah Ngawi Selatan, RT 04",
      "Lembah Rusdigard, Sektor B", "Kota Tua Mostakaytukam, Blok 9", "Asrama KKJ, Stantenburg",
      "Pasar Cukur, Ngawi Tengah"
    ],
    note: [
      "Jomok sejati, amanah", "Jomok kelas kakap, bersertifikat", "Jomok turun-temurun, terverifikasi",
      "Jomok akut, tidak ada harapan sembuh", "Jomok sesuai ajaran Jomoknisme", "Jomok aktif, taat perintah",
      "Jomok pelopor JMK5", "Jomok ilegal, tetap dilindungi", "Jomok gagal rehabilitasi",
      "Jomok sukarelawan Perang Babi", "Jomok agamis, rajin ke Ambasia", "Jomok harian, bukan musiman",
      "Jomok bonsai, tumbuh lambat", "Jomok mendunia, asli Ngawi", "Jomok musiman, tetap sah",
      "Jomok kambuhan, sulit sembuh", "Jomok komunal, senang berbagi", "Jomok penurut, rajin setor"
    ],
    status: [
      "terverifikasi", "aktif", "dilindungi", "dalam pengasingan",
      "dalam peninjauan", "dibatasi", "kadaluarsa", "sementara"
    ],
    byLevel: {
      low: {
        note: [
          "Jomok pemula, baru daftar", "Jomok gagal rehabilitasi", "Jomok musiman, tetap sah",
          "Jomok harian, bukan musiman", "Jomok amatir, masih bimbel", "Jomok coba-coba, belum diakui",
          "Jomok magang, diamati 24 jam", "Jomok dadakan, baru viral", "Jomok gadungan, blm ketahuan",
          "Jomok setengah hati, bingung", "Jomok pemalu, takut kopdar", "Jomok hari pertama, grogi",
          "Jomok caper, rajin lapor diri", "Jomok culun, baru kenal"
        ],
        status: ["dalam peninjauan", "dibatasi", "kadaluarsa", "sementara"]
      },
      mid: {
        note: [
          "Jomok sejati, amanah", "Jomok aktif, taat perintah", "Jomok ajaran Jomoknisme",
          "Jomok komunal, rajin setor", "Jomok bonsai, tumbuh lambat", "Jomok penurut, rajin setor",
          "Jomok agamis, rajin Ambasia", "Jomok relawan Perang Babi", "Jomok kambuhan, sulit sembuh",
          "Jomok warga teladan RT 04", "Jomok olahraga, rajin senam", "Jomok pengusaha, laris omzet",
          "Jomok petani, panen jomok", "Jomok nelayan, rajin melaut"
        ],
        status: ["aktif", "terverifikasi", "dilindungi"]
      },
      high: {
        note: [
          "Jomok kelas kakap, berlisensi", "Jomok turun-temurun, resmi", "Jomok akut, tak ada harapan",
          "Jomok pelopor JMK5", "Jomok mendunia, asli Ngawi", "Jomok ilegal, tetap dilindungi",
          "Jomok mahal, harus diundang", "Jomok senior, sakti sejak lahir", "Jomok legenda, dihafal abadi",
          "Jomok sufi, jomok kebaikan", "Jomok penguasa, takut semua", "Jomok profesor, ngajar jomok"
        ],
        status: ["terverifikasi", "dilindungi", "aktif"]
      }
    },
    memo: [
      "Telah diperiksa oleh tim KKJ per UUN DNKR No. 1/567 SM dan Kitab Rongawi Kuno (Sifr al-Qadha'if). Yang bersangkutan terbukti jomok sejak lahir dan tidak ada tanda-tanda akan berubah.",
      "Hasil sidang tertutup Majelis Jomok: pemegang kartu dinyatakan jomok murni tanpa unsur khianat. Kartu berlaku sampai dicabut oleh Pengurus KKJ.",
      "Berdasarkan laporan warga dan verifikasi lapangan Asgor, yang bersangkutan tercatat aktif menjomok sejak tahun 2019. Direkomendasikan tetap dalam pengawasan.",
      "Catatan petugas: pernah mengikuti pelatihan jomok di Ambasia, pulang dengan gelar tambahan. Tidak ada keberatan dari pihak keluarga.",
      "Yang bersangkutan mengaku jomok di bawah tekanan. Setelah ditinjau ulang oleh tim KKJ, pengakuan tidak terbukti dan kartu tetap diterbitkan.",
      "Disetujui oleh DPC Ngawi Tengah. Yang bersangkutan berjanji setia pada JMK5 dan siap dipanggil sewaktu-waktu untuk keperluan Ambasia.",
      "Sesuai Putusan Jomok No. 404/567 SM, pemegang kartu berhak atas seluruh fasilitas kekaisaran. Pelanggaran dapat berujung pencabutan status.",
      "Verifikasi ulang gagal dua kali karena petugas terkecoh topi. Setelah topi dilepas, ditemukan bukti kuat bahwa yang bersangkutan memang jomok.",
      "Terdapat di arsip Sifr al-Qadha'if dengan nomor gudang 12-B. Salinan diserahkan kepada Kaisar dan Pengurus KKJ.",
      "Yang bersangkutan berjasa menjaga Rusdigard selama Perang Saudara Ngawi. Diberi pengecualian khusus dan level tambahan oleh delegasi.",
      "Kartu ini diterbitkan di Ambasia dalam upacara singkat. Petugas mencatat yang bersangkutan menolak pulang dan memilih tinggal di pelabuhan.",
      "Petugas mendapati pemegang kartu sedang berlatih jomok di halaman balai. Setelah dicek riwayatnya, ternyata sudah terdaftar sejak lama.",
      "Hasil pemeriksaan ulang: jomok terbukti, namun level ditinjau karena perubahan perilaku. Kartu tetap berlaku dengan catatan pengawasan wali.",
      "Yang bersangkutan pernah dipanggil ke istana Mostakaytukam untuk klarifikasi. Jawabannya dinilai jujur dan sesuai dengan arsip Sifr al-Qadha'if.",
      "Diterbitkan atas permintaan delegasi Ngarso. Pemegang kartu berhak mendapat prioritas antrean dan akses ke ruang tunggu Ambasia.",
      "Petugas mencatat pemegang kartu fasih berbahasa Jomok dan hafal seluruh lima butir JMK5. Tidak ada catatan pelanggaran selama masa pengawasan.",
      "Berdasarkan surat keputusan kepala daerah setempat, yang bersangkutan ditetapkan sebagai jomok kehormatan dengan masa berlaku seumur hidup.",
      "Menurut keterangan tetangga, pemegang kartu memang jomok sejak kecil dan sering membagi jomok kepada warga sekitar. Tidak ada keberatan yang tercatat.",
      "Diajukan oleh Dewan RT 04 dan disetujui tanpa perdebatan. Petugas mencurigai ada nepotisme, namun bukti kejomokan cukup kuat untuk melanjutkan.",
      "Pemegang kartu hadir sendiri ke loket, meminta kartu ini sebagai bukti. Petugas menemukan berkas lamanya tidak lengkap, tetapi jomoknya sudah terlatih.",
      "Hasil wawancara singkat: yang bersangkutan tidak ingat sejak kapan mulai jomok. Itu justru dianggap bukti paling kuat oleh Majelis Jomok.",
      "Surat keterangan ini menggantikan kartu sebelumnya yang hilang. Salinan lama dinyatakan gugur; yang bersangkutan dinyatakan tetap jomok dan makin parah.",
      "Diawasi selama tiga bulan setelah laporan miring dari tetangga. Hasil pengawasan: jomok tidak berkurang, malah makin rajin. Kartu diterbitkan penuh.",
      "Yang bersangkutan pernah ditolak di dua kantor sebelum datang ke sini. Setelah dicek ulang, penolakan tersebut keliru dan yang bersangkutan terbukti jomok.",
      "Petugas sempat ragu karena raut wajahnya. Setelah dilakukan tes jomok standar, raut wajah dinyatakan sesuai dan kartu disetujui tanpa revisi.",
      "Bersama kartu ini diserahkan satu botol jomok untuk persediaan. Yang bersangkutan menolak menerima dan meminta supaya kartunya saja yang diurus.",
      "Berkas pemohon sempat tertukar dengan berkas warga lain selama sepekan. Setelah ditemukan, isinya ternyata jomok juga; kedua kartu langsung diterbitkan.",
      "Yang bersangkutan mengajukan banding atas kartu lamanya. Banding diterima, status jomok dinaikkan dan catatan pelanggaran dihapus dari arsip.",
      "Petugas mendapati kartu lama pemegang kartu sudah tidak berlaku. Setelah melalui tiga kali kunjungan rumah, yang bersangkutan dinyatakan masih jomok dan diberi kartu baru.",
      "Yang bersangkutan tercatat sebagai pendonor jomok di Ambasia. Atas jasa tersebut, Yang Mulia memberi tanda terima dan pesan agar jomok tetap berjuang.",
      "Hasil pengecekan arsip pusat: nama pemegang kartu muncul dalam daftar jomok sejak 1000 tahun lalu. Catatan lama rusak, namun jomoknya tak terbantahkan.",
      "Pemohon mengaku bukan jomok. Setelah ditelusuri oleh tim KKJ, ditemukan ia ketua klub jomok regional dan telah menjabat selama dua periode.",
      "Petugas segera menandai pemohon sebagai prioritas karena rajin membayar retribusi. Kartu diterbitkan lebih cepat dari yang lain tanpa pengurangan syarat.",
      "Pemeriksaan dilakukan di sela-sela sholat. Yang bersangkutan dinyatakan jomok sekaligus fasih membaca Sifr al-Qadha'if. Kartu langsung ditandatangani.",
      "Terdapat laporan bahwa pemegang kartu menjual jomok di pasar gelap. Investigasi tidak menemukan bukti; yang bersangkutan hanya berbagi resep jomok.",
      "Yang bersangkutan menyerahkan surat rekomendasi dari Kaisar. Isinya tidak terbaca, tetapi segelnya asli. Kartu diterbitkan sesuai prosedur dan tanda jasa.",
      "Pemohon sempat salah ruangan dan masuk ke ruang arsip. Petugas mencatat kejadian itu sebagai alasan tambahan dan tetap menerbitkan kartu.",
      "Bersama berkas ini terdapat foto lama pemegang kartu. Petugas menilai foto tidak terlalu jomok; karena itu foto arsip tidak dipakai di kartu ini.",
      "Petugas baru sempat membaca berkas, pemohon sudah menceritakan seluruh riwayat hidupnya. Berdasarkan cerita itu, kartu dinyatakan layak dan ditandatangani.",
      "Yang bersangkutan dinyatakan jomok oleh suara bulat Majelis. Tidak ada catatan perbedaan pendapat; semua anggota sepakat dengan alasan yang berbeda-beda.",
      "Disebutkan dalam kitab-kitab lama sebagai salah satu jomok yang dihormati. Petugas tidak bisa mengonfirmasi, tetapi kartu diterbitkan juga karena tradisi.",
      "Pemohon hendak membayar 'biaya administrasi', namun ditolak petugas. Sebagai gantinya ia diminta mengisi formulir ulang; kartu selesai di hari yang sama.",
      "Berdasarkan tinjauan lapangan, rumah pemegang kartu berada tepat di depan balai desa. Kartu diterbitkan bukan karena lokasi, melainkan karena isi rumahnya.",
      "Yang bersangkutan menolak disidang dan meminta diperiksa di tempat. Sidang diadakan di warung depan kantor; keputusan jomok tetap sah dan disahkan.",
      "Petugas kehilangan kunci loket sehingga pemohon menunggu dua jam. Sebagai permintaan maaf, pemeriksaan dipercepat dan kartu dicetak di urutan pertama.",
      "Hasil tes tertulis: pemohon salah menjawab lima dari lima pertanyaan. Petugas menilai itu sengaja dilakukan untuk terlihat makin jomok.",
      "Diterima berkat koordinasi antara KKJ dan Dinas Arsip. Petugas tidak yakin suratnya asli, tetapi data pencatatan lengkap dan jomoknya terverifikasi.",
      "Pemohon datang membawa dua saksi. Keduanya kini sama-sama jomok; petugas menganggap itu bukti berantai dan menerbitkan ketiga kartu sekaligus.",
      "Kartu ini dicetak dengan mesin lama dan memerlukan dua kali percobaan. Percobaan pertama gagal karena tinta menolak mencetak kata jomok tanpa bayaran."
    ]
  },
  fixed: {
    level: 7
  },
  ranges: {
    age: [18, 37],
    level: [0, 10]
  },
  tokoh: {
    "rusdi omaygot": {
      title: "Jenderal Cukur Rambut, Ar-rusdi",
      age: 27,
      city: "Ngawi, Bogenglandia",
      note: "Jomok sejati, pemenang BABI 2022",
      status: "terverifikasi",
      level: 10,
      memo: "Tukang Cukur Asgor (Asli Bogor). Lulusan Institut Cukur Rambut Bogor, pendiri Ngawi Musical, cucu Ambatukam Omaygot."
    }
  }
};

const pick = (arr, rnd) => arr[Math.floor(rnd() * arr.length)];
const isFilled = (v) => v !== undefined && v !== null && String(v).trim() !== "";

const rng = (basis) => {
  let h = 2166136261;
  for (let i = 0; i < basis.length; i++) { h ^= basis.charCodeAt(i); h = Math.imul(h, 16777619); }
  let s = h >>> 0;
  return () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296; };
};

function tokohProfile(name) {
  const normName = (s) => String(s || "").trim().toLowerCase().replace(/\s+/g, " ");
  const key = normName(name);
  if (!key || !DEFAULTS.tokoh) return null;
  for (const k of Object.keys(DEFAULTS.tokoh)) {
    const kn = normName(k);
    if (key === kn) return DEFAULTS.tokoh[k];
  }
  const words = key.split(" ");
  if (words.length === 1) {
    for (const k of Object.keys(DEFAULTS.tokoh)) {
      if (normName(k).split(" ")[0] === key) return DEFAULTS.tokoh[k];
    }
  }
  return null;
}

function levelBand(level) {
  const n = Number(level);
  if (!Number.isFinite(n)) return null;
  if (n <= 3) return "low";
  if (n <= 6) return "mid";
  return "high";
}

function randomOptions(key, band) {
  if (band) {
    const byLevel = DEFAULTS.random.byLevel || {};
    const list = (byLevel[band] || {})[key];
    if (Array.isArray(list) && list.length) return list;
  }
  const list = Array.isArray(DEFAULTS.random[key]) ? DEFAULTS.random[key] : [];
  return list.length ? list : [""];
}

function defaultValue(field, rnd, band = null) {
  switch (field.mode) {
    case "random":
      return pick(randomOptions(field.key, band), rnd);
    case "range": {
      const [min, max] = DEFAULTS.ranges[field.key] || [0, 0];
      return String(min + Math.floor(rnd() * (max - min + 1)));
    }
    case "fixed":
      return String(DEFAULTS.fixed[field.key] ?? "");
    default:
      return "";
  }
}

function clampNumber(field, value, rnd, fromProfile = false) {
  const [min, max] = DEFAULTS.ranges[field.key] || [0, Infinity];
  const n = Number(value);
  if (Number.isFinite(n)) {
    let v = Math.round(n);
    if (fromProfile) { if (field.key === "age") v = Math.max(v, min); else v = Math.max(min, Math.min(max, v)); }
    else v = Math.max(min, Math.min(max, v));
    return String(v);
  }
  return defaultValue(field, rnd);
}

function norm(data, seedKey = "") {
  data = data || {};
  const clean = {};
  for (const k of Object.keys(data)) {
    if (k === "photoImage") continue;
    if (isFilled(data[k])) clean[k] = String(data[k]).trim();
  }
  const rnd = rng(JSON.stringify(clean) + "|" + seedKey);
  const profile = data.name ? (tokohProfile(data.name) || {}) : {};
  const out = { photoImage: data.photoImage || null };
  for (const field of DEFAULTS.fields) {
    const { key, mode } = field;
    const fromProfile = !isFilled(data[key]) && isFilled(profile[key]);
    const value = isFilled(data[key]) ? String(data[key]).trim() : fromProfile ? String(profile[key]).trim() : defaultValue(field, rnd);
    out[key] = (mode === "range" || key === "level") ? clampNumber(field, value, rnd, fromProfile) : value;
  }
  const band = levelBand(out.level);
  for (const key of ["note", "status"]) {
    if (isFilled(data[key]) || isFilled(profile[key])) continue;
    out[key] = pick(randomOptions(key, band), rnd);
  }
  return out;
}

function renderSurat(ctx, d, seed) {
  const serial = makeSerial(seed);
  const D = P;
  const label = (txt, x, y) => { ctx.fillStyle = D.muted; ctx.font = "600 9px ktjMono"; spaced(ctx, txt, x, y, 1.6); };

  ctx.fillStyle = D.ink;
  ctx.fillRect(0, 0, W, H);
  const kx = 34, ky = 22, kw = W - 68, kh = H - 44;
  ctx.save();
  ctx.shadowColor = "rgba(0,0,0,0.45)"; ctx.shadowBlur = 18; ctx.shadowOffsetY = 6;
  ctx.fillStyle = D.paper;
  ctx.fillRect(kx, ky, kw, kh);
  ctx.restore();
  ctx.strokeStyle = D.line; ctx.lineWidth = 1;
  ctx.strokeRect(kx + 10, ky + 10, kw - 20, kh - 20);

  const L = kx + 34, R = kx + kw - 34, T = ky + 32;

  ctx.fillStyle = D.ink;
  ctx.beginPath(); ctx.arc(L + 22, T + 22, 22, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = D.accent;
  ctx.font = "400 28px ktjDisplay";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText("R", L + 22, T + 22);
  ctx.textBaseline = "alphabetic";
  ctx.textAlign = "left";

  ctx.fillStyle = D.ink;
  ctx.font = "400 21px ktjDisplay";
  spaced(ctx, LORE.empire, L + 56, T + 20, 2.4);
  ctx.fillStyle = D.ink2;
  ctx.font = "600 9.5px ktjMono";
  spaced(ctx, LORE.dept, L + 57, T + 36, 1.8);

  ctx.textAlign = "right";
  ctx.fillStyle = D.muted;
  ctx.font = "600 9px ktjMono";
  spaced(ctx, "NOMOR SURAT", R, T + 8, 1.4, "right");
  ctx.fillStyle = D.ink;
  ctx.font = "600 12px ktjMono";
  ctx.fillText(serial, R, T + 24);
  ctx.fillStyle = D.muted;
  ctx.font = "500 9px ktjMono";
  ctx.fillText(LORE.form.toUpperCase() + " · " + LORE.since, R, T + 39);
  ctx.textAlign = "left";

  ctx.fillStyle = D.ink;
  ctx.fillRect(L, T + 50, R - L, 2.5);
  ctx.fillRect(L, T + 56, R - L, 1);

  const titleY = T + 98;
  ctx.fillStyle = D.ink;
  ctx.font = "400 40px ktjDisplay";
  spaced(ctx, "KARTU KETERANGAN JOMOK", L, titleY, 1.6);
  ctx.fillStyle = D.accent;
  ctx.fillRect(L, titleY + 10, 92, 4);
  ctx.textAlign = "right";
  ctx.fillStyle = D.ink;
  ctx.font = "400 19px ktjDisplay";
  ctx.fillText(LORE.motto.toUpperCase(), R, titleY - 4);
  ctx.fillStyle = D.muted;
  ctx.font = "600 8.5px ktjMono";
  spaced(ctx, "KERAJAAN · " + LORE.since + " · " + LORE.ideology.toUpperCase(), R, titleY + 12, 1.3, "right");
  ctx.textAlign = "left";

  const px = L, py = titleY + 34, pw = 178, ph = 210;
  ctx.fillStyle = D.paper2;
  ctx.fillRect(px - 6, py - 6, pw + 12, ph + 12);
  ctx.strokeStyle = D.ink; ctx.lineWidth = 2;
  ctx.strokeRect(px - 6, py - 6, pw + 12, ph + 12);
  drawPhoto(ctx, d, px, py, pw, ph, { bg: D.paper2, ring: "#c8b995", fg: D.muted, label: "FOTO", wash: "rgba(20,33,61,0.05)" }, 0);
  ctx.strokeStyle = D.ink; ctx.lineWidth = 2;
  const cm = 9;
  for (const [qx, qy, dx, dy] of [[px - 6, py - 6, 1, 1], [px + pw + 6, py - 6, -1, 1], [px - 6, py + ph + 6, 1, -1], [px + pw + 6, py + ph + 6, -1, -1]]) {
    ctx.beginPath(); ctx.moveTo(qx, qy + dy * cm); ctx.lineTo(qx, qy); ctx.lineTo(qx + dx * cm, qy); ctx.stroke();
  }
  ctx.fillStyle = D.muted;
  ctx.font = "600 8.5px ktjMono";
  spaced(ctx, "PAS FOTO · 3×4", px, py + ph + 20, 1.3);

  const tx = px + pw + 36, dataR = R - 106, tw = dataR - tx;

  label("NAMA LENGKAP", tx, py + 12);
  ctx.fillStyle = D.ink;
  ctx.font = "400 42px ktjDisplay";
  let nSize = 42;
  while (nSize > 24 && ctx.measureText(d.name.toUpperCase()).width > tw) { nSize -= 2; ctx.font = `400 ${nSize}px ktjDisplay`; }
  ctx.fillText(fit(ctx, d.name.toUpperCase(), tw), tx, py + 56);

  ctx.font = "600 10px ktjMono";
  const statusTxt = fit(ctx, d.status.toUpperCase(), 150);
  const pillW = ctx.measureText(statusTxt).width + 24;
  const pillY = py + 68;
  rr(ctx, tx, pillY, pillW, 22, 4);
  ctx.fillStyle = D.accent; ctx.fill();
  ctx.fillStyle = "#fff6e4";
  ctx.textAlign = "center";
  ctx.fillText(statusTxt, tx + pillW / 2, pillY + 15);
  ctx.textAlign = "left";
  ctx.fillStyle = D.ink2;
  ctx.font = "600 12px ktjMono";
  ctx.fillText(fit(ctx, d.title, dataR - tx - pillW - 12), tx + pillW + 12, pillY + 15);

  const ruleY = py + 102;
  ctx.strokeStyle = D.line; ctx.lineWidth = 1.5;
  ctx.beginPath(); ctx.moveTo(tx, ruleY); ctx.lineTo(dataR, ruleY); ctx.stroke();

  const half = (tw - 28) / 2;
  const c1 = tx, c2 = tx + half + 28;
  label("UMUR", c1, ruleY + 20);
  ctx.fillStyle = D.ink; ctx.font = "400 21px ktjMonoBold";
  ctx.fillText(d.age + " TAHUN", c1, ruleY + 42);
  label("KETERANGAN", c2, ruleY + 20);
  ctx.fillStyle = D.ink; ctx.font = "400 18px ktjDisplay";
  ctx.fillText(fit(ctx, d.note.toUpperCase(), half), c2, ruleY + 44);

  const dy = ruleY + 66;
  label("DOMISILI", c1, dy);
  ctx.fillStyle = D.ink; ctx.font = "400 19px ktjMonoBold";
  ctx.fillText(fit(ctx, d.city.toUpperCase(), tw), c1, dy + 23);

  const ly = dy + 40;
  label("LEVEL JOMOK", c1, ly);
  const sx0 = c1 + 96;
  for (let i = 0; i < 10; i++) {
    const on = i < d.level;
    ctx.fillStyle = on ? (i < 5 ? D.gold : D.accent) : "rgba(20,33,61,0.14)";
    rr(ctx, sx0 + i * 18, ly - 13, 13, 13, 2);
    ctx.fill();
    ctx.strokeStyle = on ? "rgba(20,33,61,0.35)" : "rgba(20,33,61,0.18)"; ctx.lineWidth = 1; ctx.stroke();
  }
  ctx.fillStyle = D.ink; ctx.font = "600 11px ktjMono";
  ctx.textAlign = "right";
  ctx.fillText(d.level + "/10", dataR, ly);
  ctx.textAlign = "left";

  ctx.strokeStyle = D.line; ctx.lineWidth = 1;
  ctx.beginPath(); ctx.moveTo(R - 94, ruleY + 8); ctx.lineTo(R - 94, ly + 4); ctx.stroke();

  const my = py + ph + 44;
  ctx.strokeStyle = D.ink; ctx.lineWidth = 1;
  ctx.beginPath(); ctx.moveTo(L, my); ctx.lineTo(R, my); ctx.stroke();

  const memoW = R - 196 - L;
  label("CATATAN PETUGAS · " + LORE.motto.toUpperCase(), L, my + 20);
  ctx.fillStyle = D.ink2; ctx.font = "500 13px ktjBody";
  const lines = wrap(ctx, d.memo, memoW, 2);
  lines.forEach((ln, i) => ctx.fillText(ln, L, my + 40 + i * 17));

  const capCx = R - 48, capCy = py + 180;
  ctx.save();
  ctx.translate(capCx, capCy);
  ctx.rotate(-0.12);
  rr(ctx, -40, -40, 80, 80, 6);
  ctx.strokeStyle = D.seal; ctx.lineWidth = 3.5; ctx.stroke();
  rr(ctx, -33, -33, 66, 66, 3);
  ctx.lineWidth = 1.3; ctx.stroke();
  ctx.fillStyle = D.seal;
  ctx.font = "600 6.5px ktjMono";
  ctx.textAlign = "center";
  ctx.fillText("KEKAISARAN", 0, -17);
  ctx.fillText("RONGAWI", 0, -9);
  ctx.font = "400 14px ktjDisplay";
  ctx.fillText("JOMOK", 0, 6);
  ctx.font = "600 6px ktjMono";
  ctx.fillText("TERVERIFIKASI", 0, 16);
  ctx.fillText(LORE.since, 0, 24);
  ctx.restore();
  ctx.textAlign = "left";

  const sigY = my + 44;
  ctx.strokeStyle = D.ink; ctx.lineWidth = 1.5;
  ctx.beginPath(); ctx.moveTo(R - 180, sigY); ctx.lineTo(R, sigY); ctx.stroke();
  ctx.textAlign = "right";
  ctx.fillStyle = D.ink; ctx.font = "400 15px ktjDisplay";
  ctx.fillText("PENGURUS KKJ", R, sigY - 6);
  ctx.fillStyle = D.muted; ctx.font = "600 7.5px ktjMono";
  ctx.fillText("PEJABAT KETERANGAN JOMOK", R, sigY + 11);
  ctx.textAlign = "left";

  const fy = ky + kh - 34;
  ctx.strokeStyle = D.ink; ctx.lineWidth = 1;
  ctx.beginPath(); ctx.moveTo(L, fy - 18); ctx.lineTo(R, fy - 18); ctx.stroke();
  label("DEPARTEMEN KETERANGAN JOMOK · MOSTAKAYTUKAM · " + LORE.since + " · " + LORE.ideology.toUpperCase(), L, fy - 4);
  ctx.fillStyle = D.ink;
  barcode(ctx, L, fy, 170, 14, seed);
  ctx.textAlign = "right";
  ctx.fillStyle = D.muted; ctx.font = "600 8.5px ktjMono";
  ctx.fillText("TERBIT " + fmtDate(new Date()), R, fy - 4);
  ctx.fillStyle = D.ink; ctx.font = "600 10px ktjMono";
  ctx.fillText(serial, R, fy + 12);
  ctx.textAlign = "left";

  ctx.save(); ctx.globalCompositeOperation = "source-over"; grain(ctx, W, H, 4242); ctx.restore();
}

const dataSeed = (d) => [d.name, d.title, d.age, d.city, d.note, d.memo, d.status].join("|");

function renderCanvas(d, seed) {
  const canvas = createCanvas(W, H);
  const ctx = canvas.getContext("2d");
  renderSurat(ctx, d, seed);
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

const FIELD_LIMITS = { name: 60, title: 80, city: 80, note: 80, status: 40, memo: 500 };

async function create(fields, file) {
  fields = fields || {};
  const data = {};
  for (const key of Object.keys(FIELD_LIMITS)) {
    const value = String(fields[key] == null ? "" : fields[key]).trim();
    if (value.length > FIELD_LIMITS[key]) throw httpError(400, "Parameter " + key + " maksimal " + FIELD_LIMITS[key] + " karakter.");
    if (value) data[key] = value;
  }
  for (const key of ["age", "level"]) {
    const value = String(fields[key] == null ? "" : fields[key]).trim();
    if (!value) continue;
    if (!/^\d+$/.test(value)) throw httpError(400, "Parameter " + key + " harus berupa angka.");
    data[key] = value;
  }
  let photoImage = null;
  if (file && Buffer.isBuffer(file.data) && file.data.length) {
    if (file.data.length > hd.MAX_BYTES) throw httpError(413, "Foto maksimal 10 MB.");
    if (!hd.detectImage(file.data)) throw httpError(400, "Format foto harus JPG, PNG, atau WebP.");
    try {
      photoImage = await loadImage(file.data);
    } catch {
      throw httpError(400, "Foto tidak terbaca, coba gambar lain yaa.");
    }
    if (!photoImage.width || !photoImage.height) throw httpError(400, "Foto tidak terbaca, coba gambar lain yaa.");
  }
  const seedKey = Object.keys(data).length ? "" : crypto.randomBytes(8).toString("hex");
  const d = norm({ ...data, photoImage }, seedKey);
  const canvas = renderCanvas(d, dataSeed(d));
  const png = canvas.toBuffer("image/png");
  cleanupOld();
  const id = crypto.randomBytes(12).toString("hex");
  fs.mkdirSync(RESULT_DIR, { recursive: true });
  fs.writeFileSync(path.join(RESULT_DIR, id + ".png"), png);
  const image = config.baseUrl + "/canvas/ktj/image/" + id + ".png";
  return {
    id,
    name: d.name,
    age: Number(d.age),
    title: d.title,
    city: d.city,
    note: d.note,
    status: d.status,
    level: Number(d.level),
    image,
    downloadUrl: image,
    mime: "image/png",
    size: png.length,
    width: W,
    height: H,
    expiresIn: "24 jam"
  };
}

cleanupOld();
setInterval(cleanupOld, 60 * 60 * 1000).unref();

module.exports = { create, outputFile, norm, renderCanvas, LORE, W, H };
