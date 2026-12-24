# Poster Lagu

Renderer lokal untuk mengubah **satu foto + kartu lagu** menjadi **poster PNG** dan **video MP4** bergaya panggung gelap: subjek foto tampil sebagai cutout, kartu lagu kaca melayang di kiri-kanan, sinar panggung, halo, kilau, dan grain. Semua diproses di komputer/HP sendiri lewat Node.js — tanpa cloud dan tanpa watermark; kredit `@handle` hanya muncul kalau diisi di config.

Paket ini terdiri dari tiga file:

| File | Isi |
|---|---|
| `poster.mjs` | Program CLI lengkap (kode saja, ±140 KB) — render, lookup lagu, model, init, presets |
| `package.json` | Manifest paket: dependensi npm, `bin`, dan syarat Node.js |
| `README.md` | Panduan ini |

Binari native, model ONNX, dan font **tidak** ditanam di `poster.mjs`; semuanya diunduh otomatis sekali ke cache saat pertama dibutuhkan.

## Kebutuhan

- **Node.js ≥ 20**
- **npm + internet** saat pemakaian pertama (untuk mengunduh dependensi, model, font, dan lookup lagu)
- **ffmpeg + ffprobe** di `PATH` untuk audio dan keluaran MP4 (PNG tanpa audio tidak memerlukannya)
- Ruang cache: dependensi ±327 MB + model ±30 MB + font ±0,5 MB (lihat bagian Cache)

## Mulai cepat

```bash
node poster.mjs --help
node poster.mjs init poster.json
# edit poster.json: isi "photo" dan "songs"
node poster.mjs render poster.json
```

Saat pertama dijalankan, `poster.mjs` akan memasang dependensi `@napi-rs/canvas` dan `onnxruntime-node` sekali ke `~/.cache/poster-lagu/deps/` (butuh npm + internet). Model dan font diunduh saat pertama dibutuhkan.

Jika di sebelah `poster.mjs` sudah ada `node_modules/` berisi kedua dependensi tersebut, folder lokal itu yang dipakai dan tidak ada unduhan dependensi. `npm install` lokal opsional untuk mesin biasa; di Android proot yang foldernya berada di `/sdcard`, biarkan dependensi berada di cache `~/.cache` karena binari native tidak bisa dimuat dari `/sdcard`.

## Perintah

```bash
node poster.mjs --help
node poster.mjs init [file.json]          # tulis config awal (tidak menimpa file yang ada)
node poster.mjs render <config.json>       # PNG + MP4 sesuai config
node poster.mjs render poster.json --format png
node poster.mjs render poster.json --format mp4 --name karyaku --out-dir hasil
node poster.mjs presets                    # daftar nilai ratio/layout/grade/ground/film/enhance/format
node poster.mjs models                     # unduh + verifikasi model ONNX
```

Opsi `render`:

| Opsi | Keterangan |
|---|---|
| `--format png\|mp4\|both` | Menimpa `format` di config |
| `--name <nama>` | Nama keluaran tanpa ekstensi (default `poster`) |
| `--out-dir <folder>` | Folder keluaran (relatif ke direktori kerja saat ini; tanpa opsi ini relatif ke folder config) |
| `--time <detik>` | Waktu frame untuk PNG (default frame hero: `duration × 0.3`, dibatasi 1.6–2.6 dtk) |
| `--seed <angka>` | Seed tata letak/partikel |
| `--no-cutout` | Matikan pemisahan orang; foto dipakai utuh full-bleed |
| `--no-lookup` | Jangan cari lagu ke internet; data manual saja/cover prosedural |
| `--refresh` | Paksa ambil ulang info, cover, dan preview lagu dari internet |

Keluaran ditulis atomik (file sementara di folder tujuan lalu `rename`), jadi PNG/MP4 lama tidak rusak kalau render gagal di tengah.

## Cache & unduhan otomatis

Default folder cache: `~/.cache/poster-lagu/` (mengikuti `XDG_CACHE_HOME`; bisa diganti seluruhnya lewat env `POSTER_LAGU_CACHE=/folder`).

| Bagian | Lokasi | Kapan |
|---|---|---|
| Dependensi npm | `deps/` | Saat pertama `poster.mjs` dijalankan, kalau `node_modules` lokal tidak berisi `@napi-rs/canvas` + `onnxruntime-node` |
| Model ONNX | `models/` | Saat pertama butuh cutout/`enhance: "hd"` atau saat `node poster.mjs models`; SHA-256 diverifikasi |
| Font Plus Jakarta Sans | `fonts/` | Saat render pertama; kalau gagal diunduh, otomatis jatuh ke font sistem (DejaVu Sans) |
| Lookup lagu | `lookup/` | Saat lookup pertama; cover, preview audio, dan metadata disimpan di sini |

Model yang diunduh: MODNet (`25.9 MB`, cutout orang) dari `https://huggingface.co/Xenova/modnet/resolve/main/onnx/model.onnx` dan Real-ESRGAN x4 (`4.9 MB`, `enhance: "hd"`) dari `https://huggingface.co/CoderViking/realesr-general-x4v3-onnx/resolve/main/realesr-general-x4v3.onnx`.

Setelah cache terisi, render berikutnya tidak mengunduh ulang. Hapus `~/.cache/poster-lagu/` untuk bersih-bersih.

## Config

Path relatif (`photo`, `cover`, `audio.file`, `lookup.cacheDir`) diresolusi terhadap folder tempat file config berada, kecuali cache lookup default yang berada di `~/.cache/poster-lagu/lookup/`.

```json
{
  "photo": "foto.jpg",
  "cutout": true,
  "enhance": "sharp",
  "layout": "halo",
  "seed": 7,
  "ratio": "9:16",
  "duration": 8,
  "fps": 30,
  "format": "both",
  "grade": "mono",
  "ground": "mesh",
  "film": ["bloom", "flare", "glints", "grain", "vignette"],
  "fade": 0.6,
  "lookup": { "country": "ID" },
  "text": { "title": "", "subtitle": "", "credit": "@handle" },
  "songs": [
    { "title": "Judul Lagu Pertama" },
    { "title": "Judul Lagu Kedua" },
    { "title": "Judul Lagu Ketiga", "artist": "Nama Artis", "duration": 210, "accent": "#8a6fc9" }
  ],
  "outDir": "out",
  "name": "poster"
}
```

Cukup isi `photo` dan `songs`; sisanya punya default. Untuk mode manual/offline penuh, isi `artist`, `cover`, dan `duration` tiap lagu, atur `"audio": null` (atau `{ "file": "musik.wav" }`), lalu pakai `--no-lookup` atau `"lookup": false`.

### Field utama

| Field | Default | Nilai / keterangan |
|---|---|---|
| `photo` | wajib | Path foto (jpg/png/webp). Dimuat maksimal sisi 2000 px. |
| `cutout` | `true` | `true` = pisahkan orang dengan MODNet; `false` = foto utuh full-bleed. Jika orang tidak terdeteksi, otomatis jatuh ke full-bleed. |
| `subjectScale` | `1` | Skala tinggi subjek cutout terhadap kanvas, 0.3–1.5 (mis. `0.55` untuk foto landscape/anime di `9:16`). Hanya saat cutout aktif. |
| `enhance` | `"sharp"` | `none`, `sharp` (unsharp ringan), `hd` (Real-ESRGAN x4 — sangat lambat di CPU). |
| `layout` | `"auto"` | `auto`, `hero`, `halo`, `pile`, `grid`. |
| `seed` | `1` | Bilangan bulat ≥ 0; mengubah fase partikel, kilau, dan ombak kartu. |
| `ratio` | `"9:16"` | `9:16` (1080×1920), `4:5` (1080×1350), `1:1` (1080×1080), `16:9` (1920×1080). |
| `duration` | `8` | 8–15 detik. |
| `fps` | `30` | 8–60 (disarankan 24/30/60). |
| `format` | `"both"` | `png`, `mp4`, `both`. |
| `grade` | `"natural"` | `natural`, `mono`, `golden`, `bluehour`, `vivid`, `faded` — hanya untuk subjek & latar; warna cover kartu tidak diubah. |
| `ground` | `"mist"` | Jenis panggung latar: `flat`, `mesh`, `mist`, `duotone`. |
| `film` | `["bloom","glints","grain","vignette"]` | Kombinasi `bloom`, `flare`, `glints`, `grain`, `vignette`; `[]` untuk polos. |
| `fade` | `0.6` | Fade in/out hitam, 0–2 detik. `0` = tanpa fade. |
| `audio` | otomatis | Kosong/`{}` = auto pakai preview lagu pertama hasil lookup (fallback hening). `{ song, start?, fadeOut?, volume? }` = preview lagu ke-N (1-based). `{ file, start?, fadeOut?, volume? }` = file lokal. `null`/`false` = tanpa suara. `start` default 0, `fadeOut` default 0.8 dtk, `volume` 0–2. |
| `lookup` | `true` | `false` = matikan lookup; atau objek `{ enabled?, country?, cacheDir?, refresh?, ttlDays? }`. `country` kode 2 huruf (default `ID`), `refresh` default `false`, `ttlDays` default 30. |
| `text` | `{}` | `{ title?, subtitle?, credit? }`. `title`/`subtitle` digambar kiri-atas; `credit` jadi pill di bawah tengah. Kosongkan `credit` untuk tanpa kredit. |
| `songs` | wajib | 1–5 lagu; tiap item boleh string judul saja atau objek `{ title, ... }`. |
| `outDir` | `"out"` | Folder keluaran, relatif ke folder config (kecuali pakai `--out-dir`). |
| `name` | `"poster"` | Nama file keluaran; spasi jadi `-`, karakter aneh dibuang. |

Key yang tidak dikenal hanya memunculkan peringatan dan diabaikan.

### Field `songs[i]`

| Field | Wajib | Keterangan |
|---|---|---|
| `title` | ya | Maks. 80 karakter; dipotong dengan `…` bila tak muat. |
| `artist` | tidak | Maks. 60 karakter. Kosong → diisi artis hasil lookup. |
| `cover` | tidak | Path gambar cover (persegi disarankan). Kosong → diunduh dari URL cover hasil lookup; kalau gagal/tanpa lookup → cover prosedural dari aksen + seed. |
| `accent` | tidak | Hex 6 digit `#rrggbb` untuk aksen kartu (EQ, progress, tombol). Tanpa `accent`, warna diekstrak dari cover lalu dari foto. |
| `duration` | tidak | Durasi lagu (detik) untuk waktu & progres; kosong → durasi lagu hasil lookup; tanpa lookup default 204. |
| `start` | tidak | Posisi awal lagu (detik) untuk tampilan progres; default 0, harus < `duration`. |

Field yang diisi manual menimpa hasil lookup. Kalau `artist`, `cover`, dan `duration` sudah terisi semua, lagu itu tidak perlu lookup (kecuali preview-nya dipaksa lewat `audio.song`).

### Tata letak

`layout: "auto"` memilih: 1 lagu → `hero`; 2 lagu → `halo`; ≥4 lagu pada `16:9` → `grid`; lainnya → `pile`.

| Layout | Ciri |
|---|---|
| `hero` | Satu kartu utama besar di depan (kiri), subjek di kanan; lagu ke-2 dst. jadi kartu latar kecil. |
| `halo` | Kartu mengapit di belakang subjek; mulai 3 lagu, kartu ke-3 ada di depan kiri bawah. |
| `pile` | Kartu tersebar timpang kiri-kanan, sebagian di depan subjek. |
| `grid` | Kartu tersusun 2 kolom di belakang subjek; paling pas untuk 4–5 lagu di `1:1`/`16:9`. |

Semua kartu diskalakan dari sisi terpendek kanvas dan dijepit agar tidak keluar bingkai. `title`/`subtitle` kiri-atas bisa menutupi baris kartu atas pada `grid`.

## Lookup lagu & audio

Kalau `songs` hanya berisi judul (string atau `{ "title": "..." }`), saat render `poster.mjs`:

1. Mencari lagu di iTunes Search API (`country` default `ID`), fallback ke Deezer kalau iTunes kosong/tidak lengkap.
2. Memilih kandidat paling cocok: judul dinormalisasi; varian `(Acoustic Version)`, `Live`, `Remix`, `Karaoke`, dll. dikalahkan judul asli. Kalau `artist` diisi, artis itu diprioritaskan.
3. Mengunduh cover persegi ±600 px dan preview audio ±30 dtk ke `~/.cache/poster-lagu/lookup/<hash>/` (`cover.jpg`, `preview.m4a`/`preview.mp3`, `info.json`).
4. Mengisi `artist` (kalau kosong), `cover`, `duration`, dan preview audio; `title` yang ditulis dipertahankan. `accent` diekstrak dari cover atau diisi manual.
5. Cache dipakai ulang selama 30 hari (`lookup.ttlDays`) tanpa menyentuh jaringan. Kalau jaringan gagal saat cache sudah ada, cache lama dipakai dengan peringatan; `--refresh` memaksa ambil ulang. Cover yang gagal diunduh jatuh ke cover prosedural.

**Audio:** kalau field `audio` tidak ditulis, video memakai preview audio **lagu pertama yang berhasil di-lookup**. Atur dengan `"audio": { "song": 2 }` (1-based), pakai file sendiri `{ "file": "musik.wav" }`, atau matikan suara dengan `"audio": null`/`false`. Sisa audio dari `start` harus ≥ `duration` (toleransi 0.05 dtk; kekurangan diisi hening via `apad`).

**Tanpa internet:** tambah `--no-lookup` (atau `"lookup": false`); lagu memakai data manual/cover prosedural dan tidak ada permintaan jaringan. Preview audio yang diunduh adalah potongan ±30 dtk, bukan lagu penuh; cover/metadata milik pemilik hak masing-masing.

## Catatan & batasan

- Satu foto per poster; 1–5 lagu; durasi video 8–15 detik; rasio `9:16`, `4:5`, `1:1`, `16:9`.
- Foto landscape + orang yang terpotong bisa terlalu besar di kanvas portrait; kecilkan dengan `subjectScale` (mis. `0.55` untuk `9:16`, `0.78` untuk `1:1`).
- `enhance: "hd"` (Real-ESRGAN) memakan puluhan detik per tile 256 px di CPU — pakai `sharp` untuk keseharian. Tidak ada akselerasi GPU; `onnxruntime-node` jalan di CPU.
- Font Plus Jakarta Sans diunduh dari repositori `tokotype/PlusJakartaSans` (lisensi SIL Open Font License 1.1); bila gagal, sistem memakai DejaVu Sans.
- Model adalah karya pihak ketiga dari Hugging Face (MODNet & Real-ESRGAN); lihat halaman model untuk lisensinya.
- Di Android proot, `onnxruntime` kadang mencetak peringatan stderr `GPU device discovery failed … /sys/class/drm` yang tidak berbahaya dan bisa disaring dengan `2>&1 | grep -v 'GPU device discovery'`.
- Folder cache harus berada di filesystem yang mengizinkan `mmap`/eksekusi binari native (default `~/.cache` aman; hindari `POSTER_LAGU_CACHE` di `/sdcard`).
- Paket ini hanya berisi runtime siap pakai; source build/test tidak disertakan.
