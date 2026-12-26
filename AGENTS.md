# Panduan untuk asisten AI (GPT / Codex / lainnya)

Repo ini adalah sumber utama game Sofia & Ali. Salinan lama di Claude (artifact) tidak tersinkron otomatis; jangan dijadikan acuan.

## Aturan kerja

- Repo ini **publik**, dan isi `main` tampil di https://adduranil-beep.github.io/. Jangan menaruh kunci API, kata sandi, atau data pribadi baru.
- Game berisi foto keluarga, termasuk anak-anak. Jangan menambah foto baru atau memakainya di tempat lain tanpa izin pemilik.
- Pemain utamanya anak-anak: isi cerita dan teks harus ramah anak, dalam bahasa Indonesia.
- Jangan mengganti nama kunci `localStorage`; progres pemain akan hilang.
- Ubah sekecil mungkin dan uji kedua game sebelum masuk ke `main`.

## Tokoh

- Kakak = **Sofia** (`girl`), Adik = **Ali** (`boy`). Nama lama "Kak Pemberani" dan "Dik Jagoan" tidak dipakai lagi.
- Orang tua dipanggil **Abi** (`abi`) dan **Ummi** (`ummi`), bukan Ayah/Bunda. Keduanya bisa dimainkan di platformer.
- Dalam cerita, Raja Usil (`man`) dan Ratu Jahil (`woman`) adalah Abi dan Ummi mereka.
- Peliharaan dari foto: Si Topeng, Si Moo, dan Si Unta (Si Unta di platformer).

## Platformer: `index.html`

Satu file HTML + CSS + JavaScript biasa, sekitar 22.600 baris (2,1 MB), tanpa framework dan tanpa build. Digambar di canvas 2D; Three.js r128 diambil dari cdnjs untuk mode 3D.

**Beberapa baris sangat panjang karena berisi gambar base64** (misalnya `IMG`, `PETS`, `MOORIG`, `UNTARIG`, `ALBIMG`; `ALBIMG` hampir 1 MB). Jangan membuka file ini utuh. Cari dengan `grep -n ... | cut -c1-200`.

Titik masuk (cari namanya, nomor baris bisa bergeser):

| Nama | Fungsi |
|---|---|
| `loop`, `update`, `draw` | putaran utama, logika, gambar |
| `gen(n)`, `genMech`, `startLevel(n)` | pembuatan dan mulai level |
| `NL` | jumlah level (30) |
| `STORY`, `SIG2`, `EPI`, `AREAS`, `MISS` | teks cerita dan misi |
| `HK`, `HDEF`, `HABL` | pahlawan dan kemampuannya |
| `PETS`, `PSK`, `EVO` | peliharaan, jurus, evolusi |
| `SKINS` | kostum |
| `FOE`, `BOSSV` | musuh dan bos |
| fungsi `f3...` | pertarungan 3D |
| fungsi `pn...` | permainan bersama antar pemain |
| fungsi `hm...` | menu beranda |
| `gameSave`, `gameLoad`, `PK()` | simpanan; `PK` menambahkan akhiran profil |

Simpanan memakai kunci berawalan `kkad` (`kkadProfiles`, `kkadCur`, `kkadSave`, `kkadBank`, `kkadMax`, `kkadAlb`, dll.).

### Main bersama

- `netRoomApi` dan `mqConnect` memakai broker MQTT publik lewat WebSocket (daftar di `NETSRV`, awalan topik `NETPFX`). Tidak ada server sendiri.
- Pemain otomatis masuk room umum lewat `autoJoin`. Keputusan pemilik: maksimal 4 orang per room, pahlawan tidak boleh kembar, chat dan suara untuk semua.
- Broker itu publik dan tidak terenkripsi antar pemain. Jangan mengirim data pribadi lewatnya. `CHBAD` adalah saringan kata kasar pada chat; pertahankan.

### Sisa dari Claude

`IN_CLAUDE`, `window.claude`, dan `GAME_URL` hanya berlaku saat game dibuka di Claude. Di GitHub Pages game memakai jalur MQTT dan `WEB_URL`.

## RPG: `legenda/index.html`

Satu file, sekitar 3.260 baris yang padat, plus `three.min.js` lokal. Bagian-bagiannya ditandai komentar `// ---------- nama ----------`; daftar cepat:

```
grep -n '^// ----------' legenda/index.html
```

- Dimainkan bertahap: peta, pertarungan bergiliran, peliharaan, Desaku (desa pribadi), dan main berdua (`CO`).
- Simpanan memakai kunci berawalan `kkadRPG`.
- Nama pemain diganti saat tampil oleh `nameFix`, yang mencari kata "Sofia" dan "Ali". Tulis teks baru dengan dua nama itu.

### Hubungan kedua game

Platformer membuka `legenda/?back=<alamat>#lanjut` lewat `lgAsk`. Tombol kembali di RPG (`#backPSA`) hanya menerima alamat `https://adduranil-beep.github.io/`. Saat kembali dengan `#lanjut`, platformer memuat simpanan terakhir.

## Desain: `desain/beranda/`

Sepuluh usulan beranda berukuran 390×844. Hanya rancangan statis; tombolnya tidak berfungsi. Fotonya sama persis dengan yang ada di game.

## Menguji

```
python3 -m http.server 8000
```

Periksa minimal:

1. `/` dan `/legenda/` terbuka tanpa error di console.
2. Mulai level 1 platformer dan permainan baru RPG.
3. Ukuran HP tegak (390×844) dan miring (844×390).
4. Bila menyentuh main bersama: buka dua tab dan pastikan keduanya saling terlihat.

## Yang tidak ada di repo

Proyek pembungkus APK Android tidak ditemukan saat serah terima. Kode game mendeteksi WebView Android lewat `IS_APP`.
