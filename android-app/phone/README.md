# Skyways HP 4.67

Edisi uji Android mempertahankan ID v4.63 `id.sofiaali.skyways.hp463`. Pilih **Terbang offline** untuk cuaca simulasi dan radar SIM. Tekan **Cek pembaruan** di beranda untuk mengambil nomor versi dari berkas publik android-app/phone/version.txt di main. Pemeriksaan dilakukan hanya atas permintaan. Data satelit, peta malam, lokasi bandara, model, kontrol dan suara bawaan dibaca langsung dari APK tanpa jaringan. Wilayah tanpa cakupan 4K memakai citra 2K atau peta dunia bawaan. Citra EOX 2024 bersifat historis. Aplikasi ini untuk hiburan.

Pilih **Terbang LIVE** untuk memakai cuaca berdasarkan posisi simulasi. Open-Meteo menyediakan model cuaca. Laporan METAR dari Aviation Weather Center dipakai jika tersedia di sekitar bandara. Waktu UTC dan zona waktu model dapat dilihat di Detail. Matahari mengikuti jam perangkat dan posisi simulasi. Informasi bandara LIVE terbatas pada cuaca.

Dalam **Terbang LIVE**, tekan **Buka** di NAV. Peta besar menampilkan kontak komersial ADS-B dalam cakupan sekitar 100 NM dari lokasi simulasi saat pengambilan data. Ikon kuning menunjukkan arah lintasan yang dilaporkan, titik kuning menandakan arah tidak diketahui, pesawat putih adalah pemain. Ketuk ikon untuk nomor penerbangan, tipe, tinggi, kecepatan dan usia laporan. Tombol ADS-B menyembunyikan lapisan. Peta dan radar berbagi satu permintaan setiap sekitar 190 detik saat digunakan. NAV tidak pernah mengisi kekosongan data dengan pesawat simulasi. Kontak hilang setelah 210 detik. Data adsb.lol, ODbL 1.0. Cakupan terbatas, untuk permainan saja.

Buka **RADAR** untuk mengambil posisi pesawat komersial dari adsb.lol setiap sekitar 190 detik saat panel terbuka. Ini cuplikan berkala. Periksa usia data. Jika sumber tidak tersedia, informasi terakhir yang masih relevan ditandai dan data kedaluwarsa diganti simulasi. Game hanya mengirim koordinat simulasi yang dibulatkan atau kode ICAO ke layanan terkait. Aplikasi tidak meminta GPS. Pilih **Terbang offline** untuk menonaktifkan pengambilan data selama sesi.

Pembaruan v4.66 memerlukan tanda tangan yang sama. Buka Detail saat terbang untuk melihat frekuensi render selama sekitar satu detik terakhir. Targetnya hingga 30 FPS. Resolusi 3D dan awan menyesuaikan jeda antar-frame tanpa mengubah laju simulasi 1×, resolusi HUD atau pilihan citra. Saat beban tinggi, awan jauh memakai sprite dan bayangan pesawat dibatasi 2048 piksel. Saat jelajah, pembaruan berkala medan dikerjakan bertahap dengan jumlah titik dan segitiga yang sama. Mode CITRA hanya melewatkan render 3D bila foto tegak lurus menutup layar sepenuhnya.

Dalam simulasi, akselerasi saat kecepatan rendah mengikuti daya mesin yang sudah tersalur, konfigurasi roda, flap, rem udara dan ketinggian. Pada BANTU ON, jika kecepatan udara terindikasi turun, batas anggukan ke atas berkurang bertahap. BANTU OFF mempertahankan kendali manual. Pengaturan ini tidak mengubah waktu 1× atau memaksa TAS minimum. Model permainan ini bukan acuan penerbangan nyata.

## Pengumuman kapten

Masukkan nama pilot saat memulai misi atau rute. Aktifkan Suara, RADIO, AUTO dan KABIN. Kapten menyapa dengan nama itu melalui suara lokal Indonesia lalu Inggris. Saat terbang, hujan, badai, salju, kabut atau turbulensi CB memicu permintaan kembali ke kursi dan memasang sabuk. SEAT BELTS di overhead menyala dan dapat diatur kembali secara manual. Cuaca LIVE menggunakan laporan yang masih relevan di sekitar posisi game. Cuaca latihan tetap bekerja offline.

Uji dengan Terbang bebas dalam kondisi cerah kemudian pilih Hujan. Tunggu percakapan yang sedang berlangsung selesai. Periksa teks, nama kapten, tanda sabuk dan suara. Pesan tidak diulang untuk laporan yang sama. Cuaca membaik selama satu menit membuka episode baru. Badai atau turbulensi dapat meningkatkan peringatan dengan jeda minimal 30 detik.

Nama hanya diproses di perangkat. Pelafalan memerlukan suara teks-ke-ucapan lokal yang terpasang untuk bahasa terkait. Jika tidak tersedia, rekaman umum dan transkrip bernama tetap berfungsi.

## Pembuatan APK

1. Dari checkout bersih dengan JDK 17 dan Android SDK 35, jalankan `bash android-app/phone/build.sh "$PWD/out"`. Basis khusus Skyways berisi 26 citra. Hasilnya belum ditandatangani.
2. Di mesin privat, jalankan `python3 android-app/phone/assemble.py out/base.apk Skyways-v4.58-Realism.zip phone.apk`. Arsip dibaca lokal dan harus cocok dengan hash paket asli. Tahap ini hanya menggunakan gambar, data elevasi serta keterangan lisensi. Tidak ada token atau akun Dropbox di dalam aplikasi.
3. Periksa dengan `zipalign -c 4 phone.apk`, tandatangani dengan `apksigner sign --ks KEYSTORE --out Skyways-v4.67-HP-Kapten.apk phone.apk`, lalu jalankan `apksigner verify --verbose Skyways-v4.67-HP-Kapten.apk`. Gunakan kunci uji sendiri dan simpan di luar repositori.
4. Ekstrak hanya subfolder assets/web ke folder sementara lalu jalankan `node android-app/phone/check.cjs TMP/assets/web/flight 31`. Angka pengujian untuk basis sebelum penambahan 4K adalah 26.

Uji penggunaan di HP dengan mode pesawat. Buka Terbang offline, periksa jumlah citra, isi nama pilot, pilih Terbang bebas, ubah kamera dan buka radar SIM. Hentikan aplikasi, buka kembali tanpa jaringan dan ulangi. Uji tampilan status HP LOKAL dan perubahan sudut kamera. Laju geografis 1× berlaku juga dalam CITRA. Tombol Langsung dekati tujuan tetap tersedia. Simulasi kecepatan memakai profil permainan, angin, hambatan dan ketinggian. Transisi ke pendekatan akhir merupakan penyederhanaan permainan.
