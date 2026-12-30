# Game keluarga Sofia & Ali

Kumpulan game web buatan Arif Firman, dihosting lewat GitHub Pages.

| Folder | Isi | Alamat |
|---|---|---|
| `index.html` | **Petualangan Super Sofia & Ali**: platformer 30 level, main bersama online | https://adduranil-beep.github.io/ |
| `legenda/` | **Legenda Kakak & Adik**: RPG 20 level | https://adduranil-beep.github.io/legenda/ |
| `flight/` | **Skyways**: simulator jet 3D, misi latihan dan rute bandara dunia, peta satelit offline | https://adduranil-beep.github.io/flight/ |
| `mine/` | **Coalworks**: simulator 3D tambang batubara terbuka dengan tujuh alat berat dan misi shift | https://adduranil-beep.github.io/mine/ |
| `tetris/` | Neon Tetris | https://adduranil-beep.github.io/tetris/ |
| `proyek/` | Halaman daftar proyek | https://adduranil-beep.github.io/proyek/ |
| `desain/beranda/` | 10 usulan tampilan beranda (gambar rancangan, bukan bagian game) | |
| `alb/`, `tumbuhlah.mp3` | Foto album dan lagu untuk platformer | |

## Menjalankan di komputer

```
python3 -m http.server 8000
```

Lalu buka http://localhost:8000/ atau http://localhost:8000/legenda/.
Tidak ada proses build dan tidak ada paket yang perlu dipasang.

## Melanjutkan dengan asisten AI

Panduan teknis lengkap ada di [AGENTS.md](AGENTS.md). Minta asisten membacanya sebelum mengubah apa pun.

Skyways memakai Three.js dan aset lokal tanpa akun; cuaca aktual dan citra satelit lokal detail opsional memakai layanan publik via HTTPS, permainan tetap bisa berjalan offline. Peta dan koordinat berdasarkan data geografis; bandara 3D, pesawat dan instrumen disederhanakan untuk game, bukan instruksi penerbangan atau replika bersertifikasi. Lihat [kredit dan batas simulasi](flight/README.md).

Skyways v4.22: lingkungan lokal 3D mengikuti grid tutupan lahan ESA WorldCover 2021 pada 37 bandara; citra EOX historis dapat membantu bandara lain. Bentuk gedung tidak disurvei.

Skyways v4.23: CGK memakai bentuk terminal/apron dan jalur taxi berdasarkan OpenStreetMap, dengan stand latihan T3 SIM; bukan panduan navigasi nyata.
Skyways v4.24: detail permukaan dekat kamera, perkerasan taxi yang kontinu, fasad, atap dan garbarata lebih rinci (visual simulasi).
Skyways v4.25: lingkungan CGK memakai tambahan bentuk bangunan, jalan, parkir, badan air dan pohon dari peta publik; kendaraan dan parkir pesawat berupa aktivitas simulasi.
Skyways v4.26: ukuran visual varian representatif, material pantulan, mekanik luar beranimasi, bayangan mengikuti matahari, kendaraan dan pepohonan lebih rinci.
Skyways v4.27: enam ATR regional (42-300/500/600, 72-200/500/600), sayap tinggi, ekor-T, baling-baling empat atau enam bilah, suara turboprop dan pilihan operator regional.
Skyways v4.28: identitas visual 33 pilihan maskapai, judul badan, logo referensi dan ekor regional, termasuk ATR Indonesia.
Skyways v4.29: lampu depan landing dan taxi lebih terlihat pada seluruh 17 tipe pesawat, dengan efek cahaya malam dan kabut.
Skyways v4.30: cahaya malam geografis NASA Black Marble 2016, detail lampu kota/jalan simulasi, jendela dan lampu jalan CGK, transisi siang–malam.
Skyways v4.31: titik cahaya berdasarkan VIIRS 2016 detail area (8 daerah offline), jalan terpetakan Jakarta/Surabaya/Makassar, tanpa grid jalan buatan; detail NASA dimuat saat malam.
Skyways v4.32: ATC SIM respons situasional cuaca, posisi dan radar, TTS lokal dinamis, sumber/waktu laporan, ulang pesan sebelumnya.
Skyways v4.33: profil kecepatan 17 model, IAS EST/TAS/GS/Mach, jelajah sesuai referensi publik, akselerasi dan konfigurasi game per tipe.

Skyways v4.34: dialog pilot dan ATC SIM dinamis mengikuti rute, posisi, fase, progres, cuaca dan radar; laporan otomatis sepanjang perjalanan.
Skyways v4.35: radio SIM lebih jarang (jeda rutin 30 detik, laporan posisi tiap 5 menit), dialog ringkas, pilihan ATC EN/ID dan profil suara rendah berbeda untuk pilot, ATC, dan kabin.
Skyways v4.36: semua runway dengan data lengkap, tata letak OSM apron/taxiway/terminal/stand beberapa bandara offline dan pemuatan area bandara lain saat diperlukan; fallback berlabel SIM.
Skyways v4.37: getaran opsional saat benar-benar memasuki awan cumulonimbus SIM dan roda menyentuh daratan; tiga tingkat intensitas, berhenti saat keluar atau jeda.

Skyways v4.38: getar CB/pendaratan lebih kuat dengan Tes Getar HP dan status jalur Android/browser.

Skyways v4.39: pemicu getar dari kontak awan badai aktual dan roda; pulsa berkelanjutan seperti tombol Tes Getar, dengan status kejadian.

Skyways v4.40: HUD portrait satu susunan tanpa tumpang-tindih toolbar/status; getar CB 1,2–1,8 detik dan landing 1,4–2,2 detik.

Skyways v4.41: HUD tidak lagi memicu seleksi teks, dan rute manual memuat bandara tujuan saat mendekat tanpa mereset posisi, ketinggian MSL atau kontrol.

Skyways v4.42: setiap runway memiliki lampu panduan visual SIM yang terlihat dari atas, malam, dan mode satelit; termasuk bandara terpetakan.
