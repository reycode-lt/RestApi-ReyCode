# RestApi ReyCode

REST API by ReyCode, ditulis pakai Node.js. Dokumentasi comic UI, endpoint bisa dicoba langsung dari halaman docs.

**Live:** https://restapi.reycode.loc.cc/docs


## Endpoint

| Method | Endpoint | Keterangan |
| --- | --- | --- |
| GET | `/download/tiktok?url=` | Download video TikTok tanpa watermark (FHD/HD/SD), foto slide, dan audio |
| GET | `/tools/amfinder?url=` | Cari preset Alight Motion dari link TikTok/YouTube |
| GET | `/tools/tempmail?action=create\|inbox\|mail\|domains` | Email sementara ReyCode, satu endpoint pakai action |
| GET | `/canvas/lyricdev?judul=&start=&end=` | Video lirik gaya code editor, response JSON + URL video |
| GET | `/canvas/lyricdev/:id` | Status render lyricdev |
| GET | `/canvas/cardisplay?text=` | Gambar teks di layar display mobil, response JSON + URL gambar PNG |
| GET | `/canvas/fakeff?mode=&nama1=&nama2=&lobby=` | Gambar lobby Free Fire palsu (solo/duo/squad4/squad5), response JSON + URL gambar PNG |
| GET | `/stalker/tiktok?username=` | Profil TikTok lengkap dari username, response JSON + avatar |
| GET | `/status` | Status server dan daftar endpoint |
| GET | `/riwayat` | Riwayat hit tiap endpoint dan total hit |
| GET | `/docs` | Dokumentasi interaktif |
| GET | `/system` | Halaman System: status server, uptime, total endpoint, total hit, daftar endpoint lengkap |

Kategori di halaman docs: Download, Tools, Canvas, dan Stalker. Tiap kategori tampil sebagai section berisi endpoint-nya, plus section Riwayat berisi total hit tiap endpoint. Menu garis tiga di docs berisi Dokumen, System, Riwayat, dan kategori. Endpoint System tidak tampil di docs, pindah ke halaman `/system` (`public/system.html`).

## Contoh

```bash
curl "https://restapi.reycode.loc.cc/download/tiktok?url=https://vt.tiktok.com/xxxx"
```

```js
const res = await fetch("https://restapi.reycode.loc.cc/download/tiktok?url=https://vt.tiktok.com/xxxx");
const data = await res.json();
console.log(data.result);
```

```js
const axios = require("axios");

const { data } = await axios.get("https://restapi.reycode.loc.cc/download/tiktok?url=https://vt.tiktok.com/xxxx");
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
- `public/index.html` — halaman loading awan, redirect ke /docs
- `public/dokumen.html` — dokumentasi comic UI
- `scrape/tiktok.js` — scrape TikTok download
- `scrape/amfinder.js` — AM Finder preset Alight Motion
- `scrape/tempmail.js` — TempMail ReyCode pakai action
- `scrape/lyricdev.js` — antrean render lyricdev
- `scrape/cardisplay.js` — canvas car display
- `scrape/fakeff.js` — canvas fake FF lobby
- `scrape/tiktokstalker.js` — profil TikTok dari username
- `scrape/lyricsmotion.js` — mesin Lyrics Motion (credit Jeselynn, recode Kyuu)

Supported By Muse • By ReyCodeDGTL
