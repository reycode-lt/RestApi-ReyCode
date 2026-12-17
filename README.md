# RestApi ReyCode

REST API by ReyCode, ditulis pakai Node.js. Dokumentasi comic UI, endpoint bisa dicoba langsung dari halaman docs.

**Live:** https://restapi.reycode.loc.cc/docs


## Endpoint

| Method | Endpoint | Keterangan |
| --- | --- | --- |
| GET | `/download/tiktok?url=` | Download video TikTok tanpa watermark (FHD/HD/SD), foto slide, dan audio |
| GET | `/status` | Status server dan daftar endpoint |
| GET | `/docs` | Dokumentasi interaktif |

Kategori Download, Tools, Search, AI, dan System disiapkan di halaman docs. Endpoint yang belum jadi tampil sebagai Coming Soon.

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

- `index.js` — server, routing, endpoint TikTok, rate limit
- `config.js` — host, port, baseUrl
- `docs.js` — halaman dokumentasi comic UI
- `assets.js` — maskot dan font Bangers (base64)
- `mascot.webp`, `bangers.ttf` — aset asli

Supported By Muse • By ReyCodeDGTL
