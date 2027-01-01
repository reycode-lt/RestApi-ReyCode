# RestApi ReyCode

REST API by ReyCode, ditulis pakai Node.js. Desain comic cream manga ReyCode, login Google, API key + kuota harian, endpoint bisa dicoba langsung dari dokumentasi.

**Live:** https://restapi.reycode.loc.cc


## Login Google & API Key

Login pakai akun Google, API key langsung dibuat otomatis. Dashboard API Key dibuka lewat tombol Dashboard ke halaman `/dashboard` dan Beli Limit/Premium VIP lewat tombol mahkota ke halaman `/harga` (juga `/beli`), biar halaman docs dan menu hamburger tetap rapi; `/login` membuka halaman dashboard. Menu hamburger berisi tombol menu, kategori, dan System Info Server detail dengan jam realtime WIB dan detail VPS aman (CPU, RAM, disk, uptime VPS, runtime, proteksi Cloudflare; tanpa IP/hostname/path/secret).

| Paket | Harga | Kuota | API Key |
| --- | --- | --- | --- |
| Free | Rp0 | 250 request/hari | Otomatis `reycode_key` + 24 karakter |
| Premium | Rp7rb/bulan | 1.000 request/hari | 3 key, bisa custom `reycode_kata123` (8-32 karakter, wajib huruf + angka) |
| VIP | Rp20rb/bulan | 10.000 request/hari | 10 key, bisa custom `reycode_kata123` (8-32 karakter, wajib huruf + angka) |

Panel owner di `/owner` (khusus email di `OWNER_EMAILS`): statistik user (`GET /api/owner/stats` — total user, user baru/login/aktif hari ini WIB, request hari ini dan total, pembagian paket Free/Premium/VIP + pending, saldo limit beredar, endpoint paling laris top 5, grafik request 7 hari terakhir; pencatatan harian mulai saat fitur ini dipasang, hari sebelumnya tidak dikarang), atur paket pembeli per bulan (1-36 bulan, perpanjang dari tanggal berakhir kalau masih aktif), cabut ke Free, tambah saldo limit manual (`POST /api/owner/limit`, 1-100.000 per aksi, chips 50/250/500/1.000/5.000 + custom, dialog konfirmasi, audit aktivitas terakhir), dan lihat daftar user + masa aktif + saldo limitnya. Email yang belum pernah login juga bisa dikasih paket/limit dulu, aktif pas dia login Google. Paket berbayar otomatis turun ke Free pas masa aktifnya habis.

Beli limit otomatis pakai MeldaPay QRIS: **Rp1.000 = 50 limit** (kelipatan 50, maksimal 5.000, saldo tambahan tidak hangus harian dan dipakai setelah kuota harian habis). Premium/VIP bisa dibeli sekalian dengan durasi yang bisa diedit **7-90 hari** (Premium Rp7rb/30 hari, VIP Rp20rb/30 hari, harga menyesuaikan otomatis dibulatkan ke Rp500 terdekat). Checkout `POST /api/checkout`, cek kupon `POST /api/coupon/check` (login Google, rate-limit), status `GET /api/checkout/:id`, riwayat `GET /api/orders`; pembayaran terdeteksi paid langsung menambah limit/masa aktif tanpa campur tangan owner. Di halaman `/harga` ada input kode kupon promo: diskon dihitung server-side, kuota global terbatas, satu akun satu kali per kode. Kupon di bawah 100% membuat QRIS sebesar harga setelah diskon dan kuotanya terkunci selama invoice belum dibayar, lalu lepas lagi kalau invoice kedaluwarsa/gagal dan final setelah pembayaran sukses. Kupon 100% langsung memberi limit/paket tanpa QRIS dan tercatat sebagai order. Isi `MELDAPAY_APIKEY` di `.env` server REST API (jangan commit) lalu restart.

Kuota reset jam 00:00 WIB dan berkurang tiap hit API yang berhasil, termasuk owner/VIP (request gagal tidak mengurangi kuota). Response endpoint berapikey membawa header `X-Quota-Limit`, `X-Quota-Used`, dan `X-Quota-Left`. Key salah/kosong balas `401`, kuota habis balas `429`, tebakan key salah beruntun dari satu IP dibatasi `429` selama 10 menit. API key disimpan sebagai hash HMAC-SHA256 di server, bukan teks polos: key lama tetap jalan dan otomatis berubah jadi hash saat pertama dipakai setelah update ini, sesudah itu dashboard hanya menampilkan versi tersembunyi. Key baru hasil buat/ganti hanya ditampilkan penuh sekali, jadi copy dan simpan baik-baik; kalau hilang, pakai Ganti Key. Login Google hanya diterima kalau email Google terverifikasi, percobaan login dibatasi per IP, dan logout membatalkan sesi itu di server (cookie salinan tidak bisa dipakai lagi). `/status` dan data riwayat tetap publik. Halaman Riwayat ada di `/riwayat`; data JSON bisa diambil dari `/api/riwayat` atau `/riwayat` dengan header `Accept: application/json`. Navbar bawah berisi Home, API Key, Beli, Riwayat, dan Profil dengan ikon SVG.

Kirim key lewat header `x-api-key` (paling aman, disarankan). Cara lama `?apikey=KEY_KAMU` di URL masih jalan buat bot/integrasi lama, tapi tidak disarankan karena bisa tercatat di log server dan history browser:

```bash
curl -H "x-api-key: reycode_keyxxxxxxxxxxxxxxxxxxxxxxxx" "https://restapi.reycode.loc.cc/download/tiktok?url=https://vt.tiktok.com/xxxx"
curl "https://restapi.reycode.loc.cc/download/tiktok?url=https://vt.tiktok.com/xxxx&apikey=reycode_keyxxxxxxxxxxxxxxxxxxxxxxxx"
```

Klik foto/nama di kanan atas atau buka `/profile` buat ubah foto profile (dipotong kotak + diperkecil otomatis, bisa balik ke foto Google), ubah nama tampilan, cek masa aktif paket (Free aktif selamanya; Premium/VIP tampil tanggal berakhir + sisa hari kalau ada masa aktifnya), sisa kuota + hitung mundur reset, total request, member sejak, login terakhir, sesi login, dan kelola API key. Foto custom dan nama custom tidak tertimpa saat login Google lagi.

Setup pemilik: buat OAuth Client ID tipe Web application di Google Cloud Console, Authorized redirect URI `https://restapi.reycode.loc.cc/auth/google/callback`, lalu isi file `.env` (contoh di `.env.example`): `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `OWNER_EMAILS` (otomatis VIP), `PREMIUM_EMAILS` (otomatis Premium), `MELDAPAY_APIKEY` (QRIS otomatis beli limit/paket). Restart server setelah isi `.env`.

## Endpoint

| Method | Endpoint | Keterangan |
| --- | --- | --- |
| GET | `/download/instagram?url=` | Download reel/foto Instagram + stats |
| GET | `/download/ytdownload?url=&quality=360\|480\|720` | Download video YouTube publik MP4 (maks 15 menit, hasil disimpan 24 jam) |
| GET | `/download/ytmusik?url=` | Download audio YouTube publik MP3 128kbps (maks 15 menit, hasil disimpan 24 jam) |
| GET | `/search/ytsearch?query=&limit=10` | Cari video YouTube: judul, channel, durasi, views, thumbnail |
| GET | `/search/spotify?query=&limit=10` | Cari lagu Spotify (judul, artis, album, thumbnail, preview, link) atau info track/album/artist dari link open.spotify.com di `query`/`url` (credit Rin imup) |
| GET | `/search/templateviral?query=&category=all\|capcut\|alight-motion&limit=30&details=1` | Cari template CapCut / preset Alight Motion publik Template Viral: id, judul, kategori, url, editUrl, cover, preview, deskripsi opsional (credit Rin imup) |
| GET | `/search/auralys?mode=search\|detail\|lyric&query=` | Auralys: search YouTube Music + Kugou, detail metadata + format/url audio sementara bila upstream memberi, lyric LRCLIB/lrc.red |
| GET | `/search/pinterest?action=search\|download&query=&url=&type=all\|image\|video&limit=10` | Pinterest: action search cari pin gambar/video (judul, gambar, downloadUrl, pinner, board, bookmark halaman berikutnya), action download ambil link media asli dari URL/ID pin (credit Rin imup) |
| GET | `/download/tiktok?url=` | Download video TikTok tanpa watermark (FHD/HD/SD), foto slide, dan audio |
| GET | `/tools/amfinder?url=` | Cari preset Alight Motion dari link TikTok/YouTube |
| GET | `/tools/tempmail?action=create\|inbox\|mail\|domains` | Email sementara ReyCode, satu endpoint pakai action |
| POST | `/tools/hd` | Upload gambar (form-data `file`, `multiplier` 2/4) jadi HD, response JSON + URL gambar |
| POST | `/tools/removebg` | Upload gambar (form-data `file` JPG/PNG/WebP maks 10 MB), background dihapus jadi PNG transparan, hasil disimpan 24 jam |
| POST | `/tools/shortlink` | Bikin shortlink dari JSON `url` + `custom` opsional (3-20 huruf/angka/strip), redirect publik di `/s/<code>` |
| GET | `/tools/shortlink?code=` | Statistik shortlink: tujuan, jumlah klik, waktu dibuat dan klik terakhir |
| GET | `/canvas/lyricdev?judul=&start=&end=` | Video lirik gaya code editor, response JSON + URL video |
| GET | `/canvas/lyricdev/:id` | Status render lyricdev |
| GET | `/canvas/cardisplay?text=` | Gambar teks di layar display mobil, response JSON + URL gambar PNG |
| GET | `/canvas/camqc?text=` | Cam QC: quote di layar LCD Canon digicam retro 736x927, `text` opsional (kosong = bawaan, baris pisah `\|`/enter/`\n`, maks 12 baris), credit Napoleon-Fibonacci (font consola) + Ditzzx-vibecoder (template mentahan.png), response JSON + URL gambar PNG 24 jam |
| GET | `/canvas/tvqc?text=` | TV QC: quote di layar TV CRT retro 736x981, `text` opsional (kosong = bawaan, baris pisah `\|`/enter/`\n`, maks 12 baris), credit google/fonts (Jersey 20), response JSON + URL gambar PNG 24 jam |
| GET | `/canvas/fakeff?mode=&nama1=&nama2=&lobby=` | Gambar lobby Free Fire palsu (solo/duo/squad4/squad5), response JSON + URL gambar PNG |
| POST | `/canvas/nanobanana` | NanoBanana AI (kategori AI Image): form-data `prompt`, `mode` text2img/editimg, `file` upload untuk editimg, `model`, `aspectRatio`, `quality`, response JSON + URL gambar |
| POST | `/ai/imgtoimg` | Img to Img (kategori AI Image): form-data `file` foto upload + `prompt` wajib, edit foto pakai AI, response JSON + URL gambar, hasil 24 jam |
| POST | `/canvas/ktj` | KTJ Kartu Keterangan Jomok (credit Ditzzx): form-data `name`, `age`, `title`, `city`, `note`, `status`, `memo`, `level` 0-10, `file` foto upload opsional, semua field opsional/kosong = acak, response JSON + URL gambar PNG 1000x600 |
| POST | `/canvas/fakecallandro` | Fake Call WhatsApp Android (credit Rin imup): form-data `name` (support emoji), `duration` MM:SS/HH:MM:SS, `file` foto profil upload wajib, response JSON + URL gambar PNG |
| POST | `/canvas/fakecallios` | Fake Call WhatsApp iOS (credit Rin imup): form-data `name` (support emoji Apple), `duration` MM:SS/HH:MM:SS, `file` foto profil upload wajib, response JSON + URL gambar PNG |
| POST | `/canvas/igqc` | IG Quote Chat: form-data `text` (support emoji, maks 500), `time` opsional (kosong = waktu WIB sekarang), `file` foto upload opsional, salah satu text/file wajib, response JSON + URL gambar PNG 878x1791 |
| POST | `/canvas/postig` | Post IG: form-data `username` wajib (maks 30), `like`/`comment`/`repost` opsional (default 100/31/489), `verified` 1/0 (default 1), `caption` opsional (maks 300, emoji Apple + hashtag/mention biru), `time` opsional (maks 30, contoh "2 jam yang lalu"), `file` foto utama upload wajib, `avatar` foto profil upload opsional (kosong = foto utama), response JSON + URL gambar PNG 1080x1400 (tinggi bertambah kalau ada caption/time) |
| POST | `/canvas/ttqc` | TT Quote Chat TikTok: form-data `username` wajib (maks 30), `text` wajib (maks 300, emoji Apple), `file` avatar upload wajib, response JSON + URL gambar PNG 1080x2280 |
| POST | `/canvas/igstory` | IG Story: form-data `name` wajib (maks 40), `username` wajib (maks 30, @ ditambah otomatis), `file` foto utama upload wajib, `avatar` foto profil upload opsional (kosong = foto utama), response JSON + URL gambar PNG 898x1600 |
| GET | `/canvas/spotifycover?url=&variant=v1\|v2&progress=0.5&volume=0.43&device=iPhone&paused=0` | Spotify Cover Now Playing: link track Spotify, varian v1 No Pole 736x1308 / v2 Starboy 672x1195, progress/volume 0-1, device maks 30, paused 0/1, response JSON + URL gambar PNG |
| GET | `/canvas/profile-yt?channel=@handle&mode=mobile\|desktop&theme=dark\|light` | Profile YT: scrape channel/handle YouTube atau custom name/bio/avatar/banner, fallback custom kalau scrape gagal/timeout, mode mobile/desktop, tema dark/light, credit Mommy Kyuu, response JSON + URL gambar PNG |
| POST | `/canvas/posterlagu` | Poster Lagu (credit renxdev, dari gist): form-data `file` foto wajib, `lagu` wajib maks 5 pisah koma/baris (Judul - Artis), `format` png/mp4/both, `ratio`, `layout`, `grade`, `cutout`, `wait=1` tunggu hasil atau cek `GET /canvas/posterlagu/:id`, response JSON + URL PNG/MP4 24 jam |
| POST | `/canvas/meme-hamburger` | Meme Hamburger (credit aset Napoleon-Fibonacci): form-data `pembeli`/`file` foto pembeli opsional + `kasir` foto kasir opsional (JPG/PNG/WebP maks 10 MB, kosong pakai bawaan), `wait=1` tunggu hasil atau cek `GET /canvas/meme-hamburger/:id`, response JSON + URL MP4 1080x1080 sekitar 9 detik, hasil 24 jam |
| GET | `/stalker/tiktok?username=` | Profil TikTok lengkap dari username, response JSON + avatar |
| GET | `/stalker/x?username=` | Detail akun X publik dari username/@/link x.com, response JSON + avatar |
| GET | `/stalker/threads?username=` | Profil Threads publik dari username/@/link threads.com, response JSON + avatar |
| GET | `/stalker/instagram?username=` | Profil Instagram publik lengkap dari username/@/link instagram.com: bio, followers/following/posts, highlight, postingan + reels terbaru publik ter-enrich (thumbnail, likes, comments, views bila publik, timestamp, dimensi, carousel, owner, lokasi), tagged/reposts bila publik, response JSON + avatar |
| GET | `/stalker/ff?id=&region=ID` | Stalk Free Fire dari ID: nickname, region, level, exp, likes, signature, avatar_url/banner_url dari ID item, prime/celebrity/title, rank BR/CS, guild + leader, pet nama asli bila dikenal + gambar, equipment + gambar outfit/weapon bila publik, response JSON |
| GET | `/stalker/roblox?username=` | Stalk Roblox dari username/ID/link: display name, bio, tanggal buat, banned/verified, avatar headshot/full/bust, friends/followers/following, groups + role, badges, games buatan user, favorites, presence, premium, username history, inventory, currently wearing bila publik (field yang butuh login Roblox jadi null), response JSON |
| GET | `/stalker/ml?id=&zone=` | Stalk Mobile Legends dari ID + Zone (zone = angka dalam kurung di profil game; username saja belum bisa dicari publik, username opsional buat cek cocok): nickname + region/country dari validasi topup publik GoPay Games + status Diamond Ganda top-up pertama dari Mobapay, level/rank/hero/win rate/avatar/squad tidak publik jadi null, response JSON |
| GET | `/status` | Status server dan daftar endpoint |
| GET | `/riwayat` | Halaman Riwayat hit; JSON bila `Accept: application/json` |
| GET | `/api/riwayat` | Data JSON riwayat hit tiap endpoint dan total hit |
| GET | `/docs` | Dokumentasi interaktif |
| GET | `/system` | Halaman System: status server, uptime, total endpoint, total hit, daftar endpoint lengkap |

Dokumentasi menampilkan endpoint per kategori (Download, Search, Tools, AI Image, Canvas, Stalker) lewat tab kategori di atas daftar comic awal. Tiap kartu dan modal TRY punya Copy Endpoint; modal punya contoh cURL, Node.js, Fetch, dan Python yang sudah termasuk API key, plus tombol Salin Response.

## Contoh

```bash
curl "https://restapi.reycode.loc.cc/download/tiktok?url=https://vt.tiktok.com/xxxx&apikey=reycode_keyxxxxxxxx"
```

```js
const res = await fetch("https://restapi.reycode.loc.cc/download/tiktok?url=https://vt.tiktok.com/xxxx&apikey=reycode_keyxxxxxxxx");
const data = await res.json();
console.log(data.result);
```

```js
const axios = require("axios");

const { data } = await axios.get("https://restapi.reycode.loc.cc/download/tiktok?url=https://vt.tiktok.com/xxxx&apikey=reycode_keyxxxxxxxx");
console.log(data.result);
```

Response:

```json
{
  "status": true,
  "creator": "ReyCode",
  "result": {
    "type": "video",
    "title": "...",
    "author": "...",
    "username": "...",
    "duration": 13,
    "cover": "https://...",
    "video": {
      "fhd": "https://...",
      "hd": "https://...",
      "sd": "https://..."
    },
    "images": [],
    "audio": "https://..."
  }
}
```

## Jalanin Sendiri

```bash
npm start
```

Buka `http://localhost:2006/docs`. Host, port, dan baseUrl diatur di `config.js`.

## Struktur

- `config.js` — host, port, baseUrl
- `index.js` — server dan routing
- `package.json` — npm start
- `auth.js` — login Google, API key, kuota harian
- `public/index.html` — loading comic awal, lanjut ke `/docs`
- `public/dokumen.html` — dokumentasi comic cream manga, kategori, dashboard API key di `/dashboard`, beli limit + edit durasi Premium/VIP di `/harga`, System Info Server + jam realtime WIB di menu hamburger
- `public/profile.html` — halaman profile, foto, masa aktif, kuota, API key
- `public/owner.html` — panel owner, atur masa aktif paket pembeli per bulan
- `public/system.html` — halaman System
- `scrape/tiktok.js` — scrape TikTok download
- `scrape/amfinder.js` — AM Finder preset Alight Motion
- `scrape/tempmail.js` — TempMail ReyCode pakai action
- `scrape/hd.js` — HD gambar dari upload file
- `scrape/lyricdev.js` — antrean render lyricdev
- `scrape/imgtoimg.js` — AI Image img to img (upload foto + prompt, hasil di `results/imgtoimg/`, 24 jam)
- `scrape/cardisplay.js` — canvas car display
- `scrape/camqc.js` — canvas Cam QC Canon digicam LCD (credit Napoleon-Fibonacci + Ditzzx-vibecoder, template/font CDN jsDelivr diunduh sekali ke `scrape/assets/`, hasil di `results/camqc/`, 24 jam)
- `scrape/tvqc.js` — canvas TV QC CRT (credit google/fonts Jersey 20, font CDN jsDelivr diunduh sekali ke `scrape/fonts/`, hasil di `results/tvqc/`, 24 jam)
- `scrape/fakeff.js` — canvas fake FF lobby
- `scrape/stalkroblox.js` — stalk Roblox dari API resmi publik Roblox
- `scrape/stalkml.js` — stalk Mobile Legends dari validasi publik GoPay Games
- `scrape/nanobanana.js` — NanoBanana text2img + editimg upload
- `scrape/ktj.js` — canvas KTJ Kartu Keterangan Jomok (credit Ditzzx, font di `scrape/fonts/`, hasil di `results/ktj/`, 24 jam)
- `scrape/fakecall.js` — canvas Fake Call Android + iOS (credit Rin imup, template + emoji Apple di `scrape/assets/`, font Roboto di `scrape/fonts/`, hasil di `results/fakecall/`, 24 jam; file biner asset/font tidak ikut snapshot GitHub, salin manual ke lokasi tersebut)
- `scrape/igqc.js` — canvas IG Quote Chat (template + emoji Apple di `scrape/assets/`, font Inter di `scrape/fonts/`, hasil di `results/igqc/`, 24 jam; file biner asset/font tidak ikut snapshot GitHub, salin manual ke lokasi tersebut)
- `scrape/postig.js` — canvas Post IG gaya feed dark digambar langsung (ikon SVG outline di `scrape/assets/postig/`, font Inter Regular/Medium/SemiBold di `scrape/fonts/`, emoji Apple `scrape/assets/emoji-apple.json`, hasil di `results/postig/`, 24 jam; file biner font tidak ikut snapshot GitHub, salin manual ke lokasi tersebut)
- `scrape/ttqc.js` — canvas TT Quote Chat TikTok (template `scrape/assets/ttqc.png`, font Plus Jakarta Sans + FontAwesome di `scrape/fonts/`, emoji Apple `scrape/assets/emoji-apple.json`, hasil di `results/ttqc/`, 24 jam; file biner asset/font tidak ikut snapshot GitHub, salin manual ke lokasi tersebut)
- `scrape/igstory.js` — canvas IG Story (template `scrape/assets/igstory.png`, font Inter SemiBold/Regular di `scrape/fonts/`, hasil di `results/igstory/`, 24 jam; file biner asset/font tidak ikut snapshot GitHub, salin manual ke lokasi tersebut)
- `scrape/profileyt.js` — canvas Profile YT dari code Mommy Kyuu (scrape ytInitialData, render mobile/desktop dark/light, hasil di `results/profileyt/`, 24 jam)
- `scrape/posterlagu.js` + `scrape/posterlagu/poster.mjs` — canvas Poster Lagu dari gist renxdev (foto + 1-5 kartu lagu jadi PNG/MP4, cutout MODNet, lookup iTunes/Deezer dengan fallback manual, dependensi/model/font diunduh sekali ke `scrape/posterlagu-cache/`, hasil di `results/posterlagu/`, 24 jam)
- `scrape/memehamburger.js` — canvas Meme Hamburger (credit aset Napoleon-Fibonacci, aset CDN jsDelivr diunduh sekali ke `scrape/memehamburger-cache/`, render MP4 1080x1080 60fps pakai ffmpeg, hasil di `results/memehamburger/`, 24 jam)
- `scrape/spotifycover.js` — canvas Spotify Cover Now Playing (data embed Spotify, cover cache `scrape/cache/spotify/` maks 50 file, font Segoe UI di `scrape/fonts/`, hasil di `results/spotifycover/`, 24 jam; file biner font tidak ikut snapshot GitHub, salin manual ke lokasi tersebut)
- `scrape/tiktokstalker.js` — profil TikTok dari username
- `scrape/stalkx.js` — detail akun X publik dari username (credit Rin imup)
- `scrape/stalkthreads.js` — profil Threads publik dari username (credit Rin imup)
- `scrape/stalkig.js` — profil Instagram publik lengkap dari username (web profile info/SSR profil + SSR post/embed/oEmbed untuk enrich postingan, tanpa login)
- `scrape/youtube.js` — ytsearch, ytdownload MP4, ytmusik MP3 (hasil di `results/youtube/`, 24 jam)
- `scrape/spotify.js` — Spotify search + info track/album/artist (credit Rin imup)
- `scrape/templateviral.js` — template CapCut / preset Alight Motion publik Template Viral (credit Rin imup)
- `scrape/auralys.js` — search/detail/lyric lagu YouTube Music + Kugou + LRCLIB
- `scrape/pinterest.js` — Pinterest search pin + download media dari URL/ID pin (credit Rin imup)
- `scrape/lyricsmotion.js` — mesin Lyrics Motion (credit Jeselynn, recode Kyuu)

Supported By Muse • By ReyCodeDGTL

- UI cream manga per kategori: docs per kategori (Download/Search/Tools/AI Image/Canvas/Stalker), dashboard API key + pilih paket sebagai halaman tombol sendiri, System Info Server + jam realtime WIB di hamburger, modal TRY (cURL/JavaScript/Python/PHP/Node.js + Salin Response + Submit Query), profile, system, dan bottom nav Home/Docs/Snippets/Dashboard/Status.
- Ukuran UI sedang (docs/profile/system lebih ramping) + fix lyricdev: status/video tetap kebaca setelah restart, kuota balik kalau render gagal, cooldown hanya setelah sukses, polling web retry + validasi start/end.
- Harga paket per bulan: Premium Rp7rb/bulan, VIP Rp20rb/bulan + panel owner `/owner` buat atur masa aktif pembeli per bulan.
- Preview upload gambar kecil kotak (HD + NanoBanana editimg), kotak response semua endpoint lebih besar dengan console progress saat request berjalan.

## Install Panel

Halaman `/installpanel` interaktif wajib login Google: user isi IP + password VPS miliknya, domain panel/node, RAM, lokasi kosong/default (region dicek otomatis), login panel custom (default admin / Admin@1234), lalu pilih egg yang diinstall sekalian. Egg 11 bernama ReyCodeDGTL • nama egg (Node.js, Python, Golang default terpilih; Bun, Deno, Java, PHP, Rust, Discord, Minecraft Java, Minecraft Bedrock opsional) di `scrape/eggpanel/` + download di `public/eggs/`. Mesin dari `lib/installpanel.js` ReyCodeBot disalin ke `scrape/installpanel.js` (butuh package `ssh2`), job privat per akun di `scrape/installpaneljob.js`: console SSH real streaming ke pemilik job saja, password dimask dan tidak disimpan, hasil APIKEY/CAPIKEY in-memory maks 1 jam. History Install privat per akun tersimpan di database user (tanggal, domain panel/node, egg, username panel, status, durasi; tanpa password VPS dan tanpa API key), tampil di halaman `/installpanel` dan `GET /api/installpanel/history` khusus pemilik akun.

## Subdomain

Halaman `/subdomain` terpisah dari `/installpanel`, wajib login Google, privat per akun: user isi IP VPS + nama subdomain, pilih 1 dari 5 domain (reycode.loc.cc, reycode.my.id, reycode.web.id, monikalabs.web.id, web-api.my.id), preview `<nama>.<domain>` (panel) dan `node<nama>.<domain>` (node) berubah live. Tombol Buat Subdomain membuat 2 record A Cloudflare DNS only (grey cloud, TTL auto) ke IP VPS user setelah cek record existing dan nama reserved; maks 5 pasang per user, rate limit 5/jam. History subdomain privat per akun di database user. Butuh `CF_API_TOKEN` di `.env` server; kalau belum diisi halaman menampilkan pesan belum aktif.

## Panel Free Token

Halaman `/panelfree` wajib login Google, pakai **System Token kayak Warung Panel dulu** (Token terpisah dari saldo limit API, tidak digabung). Panel Free **RAM 4GB / CPU 100% / disk 2GB selama 3 hari = 50 Token**, maks 1 panel aktif per akun, pilih egg yang tidak terkunci, **nama server = username panel** (3-30 huruf kecil/angka/strip/underscore/titik, tanpa spasi, nama yang sudah dipakai username orang lain ditolak sebelum Token kepotong), **password = username + free + 6 angka acak** ditampilkan sekali (reset password mengganti username panel lama jadi sama dengan nama server + password pola yang sama), **deskripsi server otomatis tanggal + jam buat (WIB)** dan panel lama disinkronkan deskripsinya (bisa reset password, Start/Stop/Restart, perpanjang, dan hapus panel dari halaman yang sama). **Perpanjang 50 Token / 3 hari** dari masa aktif terakhir (atau dari sekarang kalau sudah lewat). Masa aktif habis panel di-**suspend**, masa tenggang 1 hari masih bisa perpanjang (otomatis unsuspend), lewat masa tenggang panel dihapus otomatis (cek tiap 15 menit).

Cara dapat Token: **undang teman** lewat link `/panelfree?ref=<kode>` = **+20 Token** buat pengundang, sekali per teman, tidak bisa undang diri sendiri (kode undangan tetap tersimpan lewat cookie kalau teman belum login Google); **nonton promo 60 detik** = **+20 Token**, maks 5x/hari, sesi dan waktu tunggu diverifikasi server, klaim otomatis pas countdown selesai. Gagal buat panel Token dikembalikan otomatis. Default egg nest 5: Node.js (15), Python (16), Golang (17), Java (18), Discord (19); daftar egg dimuat dari panel kalau apikey sudah diisi.

Setting creator ada di Panel Owner `/owner` bagian **Panel Free Rp0 — Setting Creator**: domain panel, apikey Application `ptla_`, capikey Client `ptlc_` (buat status realtime + power, pakai akun admin panel), nest ID, location ID, RAM/CPU/disk, aktif/mati, **lock egg** per egg, dan semua angka Token (harga buat, masa aktif, harga/hari perpanjang, masa tenggang, reward undangan, reward/durasi/maks harian promo, Token aktif/mati), plus **Kasih/Kurangi Token** per email Google (masuk pending kalau user belum pernah buka `/panelfree`) dan riwayat Token. Key + data Token tersimpan di `database/panelfree.json` server saja (mode 0600), tidak ditampilkan full dan tidak masuk GitHub. API: `GET /api/panelfree/status`, `POST /api/panelfree/create`, `POST /api/panelfree/extend`, `POST /api/panelfree/referral`, `POST /api/panelfree/token/ad/start`, `POST /api/panelfree/token/ad/claim`, `POST /api/panelfree/power`, `GET /api/panelfree/resources`, `POST /api/panelfree/reset-password`, `POST /api/panelfree/delete`, `GET|POST /api/panelfree/owner` dan `POST /api/panelfree/owner/token` (creator saja).
