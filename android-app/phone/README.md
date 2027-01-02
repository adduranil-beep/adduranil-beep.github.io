# Skyways HP 4.63

Edisi uji Android memakai ID terpisah `id.sofiaali.skyways.hp463`. Pilih **Terbang offline** untuk cuaca simulasi dan radar SIM. Tekan **Cek pembaruan** di beranda untuk mengambil nomor versi dari berkas publik android-app/phone/version.txt di main. Pemeriksaan dilakukan hanya atas permintaan. Data satelit, peta malam, lokasi bandara, model, kontrol dan suara bawaan dibaca langsung dari APK tanpa jaringan. Wilayah tanpa cakupan 4K memakai citra 2K atau peta dunia bawaan. Citra EOX 2024 bersifat historis. Aplikasi ini untuk hiburan.

Versi 4.63 dipasang berdampingan dengan v4.62. Progres aplikasi lama tidak ikut disalin. Buka Detail saat terbang untuk melihat frekuensi render selama sekitar satu detik terakhir. Targetnya hingga 30 FPS. Resolusi 3D dan awan menyesuaikan jeda antar-frame tanpa mengubah laju simulasi 1×, resolusi HUD atau pilihan citra. Saat beban tinggi, awan jauh memakai sprite dan bayangan pesawat dibatasi 2048 piksel. Saat jelajah, pembaruan berkala medan dikerjakan bertahap dengan jumlah titik dan segitiga yang sama. Mode CITRA hanya melewatkan render 3D bila foto tegak lurus menutup layar sepenuhnya.

## Pembuatan APK

1. Dari checkout bersih dengan JDK 17 dan Android SDK 35, jalankan `bash android-app/phone/build.sh "$PWD/out"`. Basis khusus Skyways berisi 26 citra. Hasilnya belum ditandatangani.
2. Di mesin privat, jalankan `python3 android-app/phone/assemble.py out/base.apk Skyways-v4.58-Realism.zip phone.apk`. Arsip dibaca lokal dan harus cocok dengan hash paket asli. Tahap ini hanya menggunakan gambar, data elevasi serta keterangan lisensi. Tidak ada token atau akun Dropbox di dalam aplikasi.
3. Periksa dengan `zipalign -c 4 phone.apk`, tandatangani dengan `apksigner sign --ks KEYSTORE --out Skyways-v4.63-HP-Lancar.apk phone.apk`, lalu jalankan `apksigner verify --verbose Skyways-v4.63-HP-Lancar.apk`. Gunakan kunci uji sendiri dan simpan di luar repositori.
4. Ekstrak hanya subfolder assets/web ke folder sementara lalu jalankan `node android-app/phone/check.cjs TMP/assets/web/flight 31`. Angka pengujian untuk basis sebelum penambahan 4K adalah 26.

Uji penggunaan di HP dengan mode pesawat. Buka Terbang offline, periksa jumlah citra, isi nama pilot, pilih Terbang bebas, ubah kamera dan buka radar SIM. Hentikan aplikasi, buka kembali tanpa jaringan dan ulangi. Uji tampilan status HP LOKAL dan perubahan sudut kamera. Laju geografis 1× berlaku juga dalam CITRA. Tombol Langsung dekati tujuan tetap tersedia. Simulasi kecepatan memakai profil permainan, angin, hambatan dan ketinggian. Transisi ke pendekatan akhir merupakan penyederhanaan permainan.
