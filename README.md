# RestApi ReyCode

REST API by ReyCode, ditulis pakai Golang. Dokumentasi comic UI, endpoint bisa dicoba langsung dari halaman docs.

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
go build -o server .
PORT=2006 ./server
```

Buka `http://localhost:2006/docs`.

## Struktur

- `main.go` — server, routing, endpoint TikTok, rate limit
- `docs.go` — halaman dokumentasi comic UI
- `assets.go` — maskot dan font Bangers (base64)
- `mascot.webp`, `bangers.ttf` — aset asli

Supported By Muse • By ReyCodeDGTL
