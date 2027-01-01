# Sofia & Ali Android (edisi offline)

Satu APK dengan menu tiga game. Platformer 30 level dan RPG 20 level dikemas dari checkout GitHub yang sama; file game web di root tidak diubah. Pemain dapat berpindah lewat portal atau tombol kembali, dan simpanan localStorage memakai origin lokal tetap. Simpanan dari browser bukan dimigrasikan ke APK. Multiplayer publik tersedia melalui pilihan web online di browser; Sejak v2.4 APK membuka jalur HTTPS cuaca publik (dan sejak v2.5 citra satelit) hanya untuk Skyways; game lama tetap diblokir dari koneksi eksternal. Tidak ada izin mikrofon/GPS atau jembatan JavaScript.

- Paket: `id.sofiaali.games`, min Android 7 / API 24, target API 35.
- `prepare_assets.py` hanya menyesuaikan navigasi portal dan sumber Three.js lokal dari aset repo; foto, simpanan dan gameplay tidak diubah. Edisi 1.1 mengompresi audio asli milik proyek menjadi 64 kbps agar paket lebih kecil, tanpa mengubah lagu di web.
- `build.sh` memerlukan Android build-tools (aapt2, d8, zipalign, apksigner), android.jar API 35, Java, ECJ jar, FFmpeg serta keystore pribadi alias `sofia-ali`. Set variabel sebagaimana ditunjukkan di awal script. Keystore/password tidak boleh dikomit.
- Gunakan keystore yang sama dan naikkan versionCode untuk versi APK berikutnya.

Versi 1.1 (versionCode 2): tanda tangan v1/v2/v3, resources.arsc disimpan tanpa kompresi dan dialign, package ID dan kunci penandatanganan tetap sama. APK dapat diperiksa dengan apksigner; instalasi fisik tetap memerlukan tes perangkat.

Versi 1.2 (versionCode 3): launcher tidak menjalankan immersive/WebView sebelum siap. WebView dibuka setelah tombol game ditekan; renderer/main-frame error kembali ke layar diagnostik lokal. Tidak mencatat data pribadi dan tidak mereset simpanan.

Versi 1.3: aset game grafis lanjutan dikemas dalam APK. Perbaikan startup/diagnostik versi 1.2 dipertahankan.

Versi 1.4 (versionCode 5): peningkatan animasi, suasana dunia dan efek visual kedua game. Launcher dan diagnostik lokal tetap sama; uji fisik Android masih diperlukan.

Versi 1.5 (versionCode 6): latar sinematik dengan lapisan animasi khas setiap daerah. Launcher dan diagnostik lokal tetap sama; uji fisik Android masih diperlukan.

Versi 1.6 (versionCode 7): tantangan lari tiga dunia, dua portal wajib, enam pengejar, dan celah jalan. Simpanan dan launcher tetap sama.

Versi 1.7 (versionCode 8): tampilan lari responsif, HUD terpisah di HP tegak, portal lebih jelas, pencahayaan dan animasi bencana, serta tombol jeda. Mekanisme rute dan simpanan tidak berubah.

Versi 1.8 (versionCode 9): karakter lari dengan sendi, tekstur volumetrik, kostum dan peliharaan asli; pencahayaan karakter Platformer serta sendi dan animasi karakter RPG lebih hidup. Simpanan tetap sama.

Versi 1.9 (versionCode 10): peningkatan visual seluruh petualangan Platformer dan Legenda RPG, tidak terbatas pada tantangan lari. Mekanisme dan simpanan tetap sama.

Versi 2.0 (versionCode 11): karakter manusia dan hewan memiliki bentuk, detail material, serta rig animasi lebih natural di Platformer dan Legenda RPG. Mekanisme, data simpanan, foto dan audio tetap sama.

Versi 2.1 (versionCode 12): detail bentuk, tekstur, dan animasi musuh serta guardian kedua game diperbarui. Mekanisme, data simpanan, foto dan audio asli tetap sama.

Versi 2.2 (versionCode 13): Skyways, simulator jet penumpang 3D offline, tersedia lewat menu launcher. Platformer dan RPG tidak diubah.

Versi 2.3 (versionCode 14): jet penumpang lebih realistis, citra satelit NASA Blue Marble lokal dan 1.250 bandara (121 Indonesia), rute antar kota dengan fase lepas landas, jelajah dipercepat dan pendaratan. Tanpa izin jaringan baru.

Versi 2.4 (versionCode 15): runway/apron/terminal lebih detail, cuaca aktual Open-Meteo dan METAR pada APK, kondisi malam/siang, hujan, salju, kabut, angin dan jarak pandang; mode manual offline. Izin INTERNET hanya untuk dua endpoint cuaca yang dibangun dari lokasi bandara simulasi. Tidak ada GPS/akun.

Versi 2.5 (versionCode 16): 11 pilihan model jet komersial, 1.719 runway dari 1.156 bandara, peta navigasi posisi/heading aktif pada terbang bebas, dan citra EOX Sentinel-2 cloudless 2024 per lokasi jika online. Mode NASA dan geometri runway tetap offline. Izin INTERNET yang sama dipakai tiga endpoint tetap, tidak ada GPS atau akun.

Versi 2.6 (versionCode 17): kamera geser dan putar, cubit untuk zoom, tombol zoom/rotasi/reset pada empat mode kamera. Runway memiliki tekstur permukaan, marka aus, jejak roda, lampu pendekatan serta apron ilustratif lebih rinci. Geometri OurAirports, pilihan pesawat, cuaca, navigasi dan izin Android tetap sama.

Versi 2.7 (versionCode 18): flight deck orisinal dengan layar instrumen dan panel lebih realistis, kendali analog side-stick/yoke, pedal, tuas thrust bersama, gear/flaps/speedbrake, pitch trim serta penahan heading dan tinggi simulasi di udara. Mode tombol arah tetap tersedia. Semua adalah simulasi permainan; bukan sistem pesawat atau perangkat latihan bersertifikasi. Tidak ada izin baru.

Versi 2.8 (versionCode 19): bandara lebih hidup dengan pesawat AI dekoratif, kendaraan layanan, kru apron, windsock, pencahayaan terminal dan lampu malam. Langit dan awan prosedural berlapis merespons data cuaca/model/observasi yang telah tersedia serta mode manual. Lalu lintas dan awan adalah ilustrasi simulasi, bukan tracking pesawat atau citra awan langsung. Tidak ada izin baru.

Versi 2.9 (versionCode 20): tekstur rumput, rumpun rumput 3D, lingkungan perumahan beratap miring, gedung berkaca, jalan, pekarangan, lahan dan pepohonan lebih detail. Lingkungan ilustrasi prosedural, tidak mengubah runway, cuaca aktual, navigasi atau izin Android.

Versi 3.0 (versionCode 21): kontur geografis 3D dari DEM Mapzen Terrain Tiles (AWS Open Data); elevasi regional sembilan bandara dan global kasar tersimpan offline. Jalur HTTPS terbatas hanya tile PNG untuk Skyways, maksimum 600 kB; tanpa GPS atau izin baru. Runway dan apron tetap datar dalam koordinat simulasi.

Versi 3.0.1 (versionCode 22): label sumber elevasi diperbarui pada setiap frame HUD; kontur dan aset lain tetap sama.

Versi 3.1 (versionCode 23): permukaan DEM memakai tekstur hutan, batu, rumput, petak lahan, perairan dan citra Sentinel-2 historis yang diproyeksikan langsung pada geometri lokal dan regional. Mode offline memakai tekstur ilustrasi dan warna NASA; tidak ada izin tambahan.

Versi 3.2 (versionCode 24): kamera Bawah dengan mode CITRA (pandangan ke tanah, utara di atas dan zoom) atau 3D (pesawat/model ilustrasi). Detail citra dinamis .035/.06/.12 derajat dan regional .48 mengikuti posisi permainan ketika terbang bebas dan jelajah. Hanya endpoint WMS yang sudah diizinkan, ukuran respons tetap dibatasi, tanpa GPS atau izin baru.

Versi 3.2.1 (versionCode 25): kamera CITRA menyesuaikan lebar pandangan HP tegak/mendatar, memilih cakupan foto yang sesuai zoom dan sudut; kamera virtual tidak mengubah posisi/ketinggian pesawat.

Versi 3.3 (versionCode 26): model 3D seluruh sebelas pesawat disempurnakan; hidung dan badan lebih halus, lapisan kulit/fin/sayap, fan mesin dan permukaan kendali bergerak. Model tetap ilustrasi game, tidak mengubah izin atau fisika.

Versi 3.4 (versionCode 27): awan bervolume 3D dekat pesawat dengan batas lima volume ray-march, lapisan jauh ringan, pergeseran berdasarkan angin, kabut transisi masuk/keluar awan dan langit sesuai altitudo. Tidak ada izin tambahan atau perubahan mekanika penerbangan.

Versi 3.5 (versionCode 28): antarmuka Skyways lebih rapi dengan kartu instrumen, panel rute/cuaca/menu konsisten, mode Fokus, detail sumber yang dapat dibuka, dan kendali lebih kompak. Data dan mekanika penerbangan tetap.

- v3.6: efek suara prosedural asli (bukan rekaman/musik) mengikuti daya mesin, kecepatan, angin, cuaca hujan/badai, gear, flap, roda, rem, touchdown dan perbedaan kamera. Volume dan mute tersimpan lokal; suara dimulai setelah gestur pemain dan senyap saat jeda/latar belakang. Tombol MANUAL / LEPAS AP / LEPAS RUTE mengambil kendali dan mematikan bantuan; bila melepas rute, lokasi geografis, arah, tinggi dan kecepatan tetap, rute otomatis diakhiri tanpa kredit penyelesaian, lalu terbang bebas manual. Gerakan kemudi juga melepas AP/rute. Ini simulasi game, bukan suara/operasi penerbangan yang terukur. APK mempertahankan trek musik lama dengan kompresi 56 kbps supaya unduhan tetap di bawah batas 5 MiB.

- v3.7: FCU / SYS menyediakan tab lampu NAV, beacon, strobe, landing, taxi dan kokpit; lampu game dapat ditoggle independen, proyeksi landing/taxi menerangi permukaan terdekat di malam hari (visual ilustratif), panel kokpit lebih terang bila dinyalakan. Tab radio/ATC memainkan percakapan asli fiktif antara dua suara sintetis Inggris (Flite, rms/slt; filter band radio), terjemahan Indonesia, PTT tombol dan cuaca/ulang, auto fase siap/lepas landas/jelajah/pendekatan/mendarat/manual/bebas; efek lingkungan diturunkan saat dialog, tanpa mikrofon, internet, frekuensi atau ATC nyata. Tidak ada perubahan fisika atau instruksi operasional; dialog hanya untuk hiburan.

- v3.8: penghentian paksa ketinggian 5.500 m (sekitar 18.031 ft) dan batas jarak lokal dihapus. Saat keluar area bandara, penerbangan latihan/manual masuk terbang bebas geografis tanpa reset posisi, arah, daya, kecepatan atau ketinggian. Kamera/peta, cuaca, radio dan lampu tetap berjalan. Ketinggian maksimum game 14.000 m dibuat lembut: naik melambat, pesawat tetap bisa terbang, membelok dan turun; bukan batas resmi suatu tipe pesawat. Rute otomatis normal dan skor pendaratan dipertahankan. Setelah pendaratan berhasil, LANJUT BEBAS melanjutkan dari posisi berhenti tanpa memilih misi baru.
- v3.9: radar lalu lintas komersial opsional saat terbang, snapshot ADS-B publik adsb.lol melalui jalur HTTPS tetap beradius 100 NM dan pembaruan setiap 190 detik; 20/40/80 NM, sumber/usia terlihat, mode SIM terpisah. Tidak meminta izin GPS, tidak menyimpan lalu lintas atau menambah izin Android. Data publik terbatas jangkauan dan kuota; bukan radar ATC.
- v4.0: Coalworks, simulator tambang terbuka fiktif 3D dengan tujuh alat berat, pit berjenjang, hauling, crusher, stockpile, cuaca simulasi, audio mesin dan hujan, produksi, servis dan penyimpanan shift lokal. Game lama dan Skyways tetap tersedia. Tidak menambah izin.
- v4.1: Coalworks menambahkan geometri alat berat bertepi bevel, ban dan tapak detail, tekstur tanah dan jalan berelief, kontur erosi, kendaraan servis dan lalu lintas latar. Semua tujuh kabin memiliki posisi kamera 3D yang mengikuti bodi/putaran turret, instrumen, kemudi/tuas animasi, kontrol lampu/wiper, serta pandangan geser. Simpanan shift dan game lama dipertahankan.
- v4.2: Skyways flight deck 11 pesawat, profil panel dan instrumen, sidestick/yoke, FCU/MCP yang dapat ditekan, throttle terhubung 2/4 grip, lampu overhead, serta tata letak HP disesuaikan. Coalworks v4.1 tetap disertakan; tidak menambah izin.
- v4.3: Skyways panel sentuh OVERHEAD/PEDESTAL/FCU–MCP/INSTRUMEN/RADIO, tiap mesin/toggle, status simulasi, tampilan instrumen dan navigasi, dan lampu/wiper. Semua kontrol lokal, bukan sistem pesawat nyata; tanpa izin baru. Coalworks v4.1 tetap tersedia.
- v4.4: Skyways memisahkan atribusi peta, caption radio, status dan indikator alarm dari instrumen serta kontrol. Layout kokpit mengikuti tinggi aktual layar. Alarm dan klik konfirmasi orisinal, pengaturan Alarm ON/OFF terpisah dari volume efek; tidak menambah izin.

- v4.5: zoom peta NAV melalui tombol, cubit dua jari, roda mouse, serta layar besar dari tombol NAV. Skala dan pusat posisi simulasi tetap jelas.

- v4.6: garis putus-putus rencana rute NAV/ND, indikator dan bunyi peringatan penyimpangan simulasi, tetap terlihat saat manual.

- v4.7: cuaca aktual mengikuti koordinat pesawat simulasi, bukan GPS; detail memisahkan posisi dan sampel, dan transisi visual bertahap.

- v4.8: 24 maskapai penumpang Indonesia/internasional dengan pilihan 11 keluarga jet yang cocok, cat permainan orisinal, dan pilihan semua tipe Skyways.
  APK tetap di bawah batas unduhan 5 MiB: audio sumber milik pengguna tetap lengkap, dikodekan 48 kbps pada APK saja (file MP3 web asli tidak berubah).

- v4.9 (versionCode 42): Skyways mode kokpit LUAS/STD, bidang pandang kamera dan kaca depan lebih lapang, tiga instrumen utama dan panel lengkap tetap tersedia. Coalworks dan game keluarga tetap disertakan. Tidak ada izin baru.

- v4.10 (versionCode 43): Skyways kaca depan lebih luas, FOV LUAS 78°/88°, drawer Kamera tertutup saat terbang. Kontrol terbang, peta, kamera dan mode STD tetap tersedia.

- v4.11 (versionCode 44): logo referensi 24 maskapai dan QantasLink, 8 desain ekor, seluruhnya aset lokal offline.

- v4.12 (versionCode 45): tujuh livery Indonesia dengan logo, corak ekor, cat badan, dan warna mesin masing-masing; aset offline.

- v4.13 (versionCode 46): perbaikan daftar rute WebView untuk dua skrip livery dan raster maskapai. Logo dalam APK dilayani dari file WebP lokal, bukan data URL; tidak ada izin atau akses jaringan baru.

- v4.14 (versionCode 47): citra satelit dinamis di semua kamera, proyeksi geografis jelajah setara meter, DEM regional, warna geografis offline lebih dominan. Tetap menggunakan endpoint terbatas sebelumnya; bukan citra Google Earth.

- v4.15 (versionCode 48): profil awan 13 tekanan, dasar METAR/CB bila dilaporkan, puncak model/estimasi dan batas hujan cair estimasi. Efek hujan/suara mengikuti tinggi SIM; query Android tetap terbatas ke Open-Meteo yang ada.

- v4.16 (versionCode 49): skenario insiden fiktif, turbulensi CB sesuai volume game, gangguan mesin/kendali/rem, evaluasi benturan dan runway excursion/overrun, efek non-grafis dan alarm game. Modul baru ditambahkan pada daftar aset WebView.

- v4.17 (versionCode 50): efek insiden 3D berbeda (asap mesin/roda, debu dan percikan benturan, jejak selip, kilat CB dekoratif dan guncangan, indikator kokpit). Evaluasi muncul setelah animasi awal; dapat lihat ulang tanpa mengubah fisika. Tidak ada izin atau aset jaringan baru.

- v4.18 (versionCode 51): angin per tekanan, interpolasi vektor, awan pada tinggi dan cakupan model, perubahan ukuran/gerak antar lapisan serta HUD angin DARI. Ukuran horizontal tetap estimasi grid. Batas query native dan izin tetap.

- v4.19 (versionCode 52): NAV WX/Awan dengan area sel 3D lokal, panah pergeseran lima menit dan label waktu model/EST. Tidak ada izin, endpoint atau aset baru.

- v4.20 (versionCode 53): fase kedatangan taxi otomatis ke G6, NAV jalur apron, garbarata berartikulasi, pelepasan garbarata dan pushback simulasi. Skrip ground.js disertakan dan diizinkan secara spesifik; izin Android tetap sama.

- v4.21 (versionCode 54): taxi mengikuti roda hidung, permukaan taxiway dan marka, traktor pushback 3D dengan towbar, kurva mundur, dan traktor menyingkir setelah melepas. Tidak ada izin atau aset jaringan baru.

- v4.22 (versionCode 55): peta tutupan lahan historis 37 bandara offline, penempatan 3D mengikuti kelas lahan; bandara lain memakai estimasi citra EOX jika tersedia. Tidak ada izin jaringan baru.
  Audio sumber tetap utuh dan tidak diubah; hanya encoding salinan APK disesuaikan agar unduhan di bawah 5 MiB.

- v4.23 (versionCode 56): CGK memiliki apron, terminal dan jalur taxi berdasarkan peta OpenStreetMap, docking T3 SIM dan lapisan NAV; runway lebih kontras pada semua bandara. Tidak ada izin baru atau perubahan package/signing.

- v4.43 (versionCode 76): flight.js dipulihkan, pencahayaan siang dan warna langit Skyways lebih kuat, pesan nama pilot lebih jelas, dan workflow GitHub Actions "Build APK Android". prepare_assets.py menolak flight.js yang terpotong. Tidak ada izin baru.

Versi 4.44 (versionCode 77): SkyRealism diintegrasikan langsung dengan renderer, material, atmosfer, cuaca dan laut; exposure siang 1.38, pencahayaan fisik dan bayangan lokal pesawat. Mode offline mempertahankan origin, getar CB/landing dan ATC native. Pilihan Skyways online menggunakan WebView terpisah tanpa handler lokal/native; memerlukan internet, progres origin online terpisah, getar/ATC mengikuti dukungan browser. Build otomatis branch Android menguji simulator lalu menandatangani dengan keystore yang sudah ada; tanpa secret hanya APK uji.

Jika secret produksi tidak tersedia, workflow membuat **Sofia-Ali-v4.44-UJI.apk** dengan package ID `id.sofiaali.games.test`, label UJI dan kunci sementara. Bisa dipasang berdampingan dengan aplikasi produksi. Data simpanan uji terpisah. Kunci uji berubah antar-build; jangan menghapus aplikasi produksi untuk memasang APK uji.
Workflow memverifikasi package ID edisi uji dan sidik jari sertifikat publik produksi terhadap APK v4.42 sebelum upload, agar APK yang salah sertifikat tidak dianggap pembaruan produksi.

Versi 4.45 (versionCode 78): HDR Skyways memakai posisi matahari simulasi (bukan intensitas lampu yang berubah), exposure siang 1.32, senja 1.52, malam 1.72 dengan transisi halus; warna langit, cahaya, fog, refleksi dan clearcoat mengikuti waktu/cuaca. Shadow map lokal dan shader laut v4.44 dipertahankan. Night lighting tetap rendah untuk menjaga kontras lampu runway. Mode online dan offline, package ID, izin, dan data simpanan tidak berubah. Tanpa keystore produksi, hasil build adalah Sofia-Ali-v4.45-UJI.apk.

Versi 4.46 (versionCode 79): SkyRealismBoost dimuat setelah flight.js; startup engine menunggu DOMContentLoaded. Material airframe berlapis cat, grain mikro player, atmosfer dengan hamburan warna, awan berbayang dan kontras medan mengikuti LOD. Exposure HDR 1.32/1.52/1.72, 20 langkah ray march, shadow map, citra geografis, lampu runway, fisika dan native haptics/ATC dipertahankan. APK mengemas dan mengizinkan realism-boost.js; versi online tetap tersedia.

Versi 4.47 (versionCode 80): reflection cube prosedural 128px per sisi dengan arah kontinu, material cat pesawat clearcoat berbasis waktu/cuaca dan micro-normal bump halus; peningkatan visual volume awan lewat bentuk kepadatan, forward scattering dan powder, atmospheric depth serta kontras detail medan. HDR 1.32/1.52/1.72, 20 ray steps, rute, fisika, lampu, simpanan dan haptics tetap. Refleksi tidak menggunakan tangkapan foto/HDRI real-time.

Versi 4.48 (versionCode 81): normal relief PBR dari tekstur terrain yang sudah ada dengan masker citra, air, cuaca dan bandara; warna lahan sesuai kelas geografis bila tersedia; awan jauh lebih berlapis, hamburan horizon dan kilau cat basah yang pulih saat kering. Tidak ada langkah ray-march, aset eksternal atau izin tambahan.

Versi 4.49 (versionCode 82): siluet nose/radome sculpted, enam panel kaca kokpit 3D dengan bingkai dan wiper, sambungan radome melengkung, detail pitot, bilah fan bertwist dan spiral spinner. Seluruh tipe pemain menggunakan panel 3D; model dekoratif memakai tekstur ringan. Livery, fisika, roda, lampu dan kamera tetap.

Versi 4.50 (versionCode 83): bentuk pesawat pemain diperbaiki; radome membulat (Airbus lebih tumpul, Boeing lebih ramping), kaca kokpit gelap dengan ambang mendatar dan bingkai jelas, topeng kaca A350/787, bibir mesin logam poles, saluran masuk mesin tidak lagi tembus pandang, fairing perut lebih penuh, serta albedo cat yang tidak lagi terlalu terang. Fisika, livery, simpanan dan izin tetap.

Versi 4.51 (versionCode 84): suara mesin berlapis (putaran kipas, buzz-saw, gemuruh jet, dua mesin sedikit berbeda, inersia putaran), decit ban dan motor roda/flap; radio Inggris memakai bank suara neural lokal dengan frasa ATC, read-back pilot, serta efek radio VHF. Pengumuman kabin Inggris memakai suara neural; radio dan kabin bahasa Indonesia tetap memakai suara perangkat. Tanpa izin baru.

Versi 4.52 (versionCode 85): suara neural lokal berbahasa Indonesia untuk pilot, ATC dan kapten (Supertonic 3); suara perangkat hanya cadangan. Tanpa izin baru.

Versi 4.53 (versionCode 86): suara lebih keras dan terdengar di speaker HP, tombol Tes Suara di menu Skyways, tombol volume mengatur volume media, peringatan bila volume media 0, serta pemulihan otomatis bila keluaran audio macet. Tanpa izin baru.

Versi 4.54 (versionCode 87): profil radome per keluarga, fillet badan-sayap berloft, pylon dan lip/duct nacelle kontinu, cat PBR terkalibrasi, kaca depan gelap dan horizon jelajah yang memudar radial ke langit, tanpa memotong mode citra. Fisika, livery, radio neural v4.53, kendali, simpanan, izin tetap.

Versi 4.55 (versionCode 88): visual jelajah memakai DEM regional offline dan mesh relief 112×112, detail tekstur geografis yang mempertahankan citra foto, warna pegunungan/lereng dan salju berdasarkan elevasi, langit dengan kedalaman atmosfer, lapisan puncak awan pada ketinggian jelajah serta bentuk awan bervolume. DEM Jawa–Bali yang lebih luas (tiga grid 401×401, sumber Mapzen Terrain Tiles zoom 8, 38 tile, kuantisasi 4 m dan kompresi delta) menambah data offline kompak. Sumber: https://registry.opendata.aws/terrain-tiles/; atribusi https://github.com/tilezen/joerd/blob/master/docs/attribution.md. Data terrain historis dan visual simulasi, bukan informasi navigasi operasional. Tidak menambah izin atau mengubah fisika penerbangan.

Versi 4.56 (versionCode 89): Skyways Ultra default, 26 citra satelit 2048×2048 regional, empat DEM detail 401×401, mesh 176×176, awan 32 langkah dan enam volume maksimum, mode ringan opsional, aset offline dan kredit sumber di flight/ultra/ATTRIBUTION.txt.

Versi 4.57 (versionCode 90): PRO ULTRA default, 64 langkah volumetrik, 8 volume maksimum, mesh 288×288 (cruise), cap layar 3× DPR, model pesawat lebih rapat, bayangan 4K bila GPU mendukung. Citra 4K EOX diminta langsung di web; paket Dropbox opsional memuat citra offline 4K dan manifest. Ekstrak overlay di atas checkout v4.57 sebelum build.sh untuk APK dengan citra tambahan. Kunci tanda tangan asli tetap diperlukan untuk update produksi.

Versi 4.58 (91) • Pilih Skyways-v4.58-Realism.zip di Aset Dropbox lewat pemilih dokumen Android. Data 31 raster dan dua grid elevasi disalin ke IndexedDB per origin setelah verifikasi SHA-256. Kode dalam arsip tidak dijalankan. Jika penyimpanan gagal, data berlaku selama sesi. Mode web dan lokal memiliki cache terpisah. WebP individual tetap berlaku per sesi. Citra EOX 2024 dan data Mapzen mengikuti flight/ultra/ATTRIBUTION.txt.
