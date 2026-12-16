# Tic

Browser pribadi ringan (Chromium via Electron), tema liquid glass.

    npm install
    npm start
    npm run dist     # di Windows -> dist\Tic-0.1.0.exe (portable)

## Susunan
- Bar atas (32px): [search] [back] [refresh] [favorit] [pin] [tab yang di-pin x5] ...judul di tengah...
- Kolom kiri: search (di bar) > pengaturan (gear) > daftar tab (auto-hide) > tombol +
- Pojok kiri bawah: favorit (klik: tumpukan [+] dan ikon folder naik ke atas; folder terbuka di samping)
- Scroll di kolom tab kiri = pindah tab. Badge 1-9+ muncul dari judul halaman seperti "(3) WhatsApp".

## Pintasan
Ctrl+T tab baru, Ctrl+W tutup, Ctrl+L alamat, Ctrl+D favorit, Ctrl+R muat ulang,
Alt+Left kembali, Ctrl+Tab ganti tab, Ctrl+B sembunyikan tab, Ctrl+Shift+B sembunyikan favorit,
Ctrl+, pengaturan, F12 DevTools.

## Data
settings.json, favorites.json, dan pins.json disimpan di folder userData aplikasi (%APPDATA%\Tic).

## Berkas
main.js, preload.js, ui/topbar.html, ui/rail.html, ui/favs.html, ui/lib.js, ui/common.css


## Versi 5
- Tombol pengaturan ikut auto-hide (opsi "Tombol pengaturan selalu tampil" di Pengaturan).
- Favorit kiri bawah: Auto-hide / Selalu / Sembunyi, dengan animasi geser seperti tab kiri.
- Tooltip pin tidak lagi menempel (posisi kursor dibaca dari proses utama).
- Kontrol musik di kanan atas saat ada media diputar (YouTube dll lewat Media Session): sebelumnya - judul (klik = putar/jeda) - berikutnya - ulangi.

## Versi 6
- Profil lokal (tanpa login): tombol bulat di kanan atas (samping kanan kontrol musik). Tiap profil punya favorit, pin, dan cookie/login sendiri. Foto profil bisa diunggah, password opsional (hanya mengunci pembukaan profil di aplikasi, bukan enkripsi data), bisa ganti profil kapan saja. Profil berpassword menampilkan layar kunci saat aplikasi dibuka.
- Unduhan: tombol di bawah tombol pengaturan (kolom kiri). Menampilkan 5 unduhan terakhir (jeda/lanjut/batal/tampilkan di folder). Yang lebih lama hilang dari daftar, file yang sudah tersimpan tidak dihapus. File >= 4MB dari server yang mendukung Range diunduh lewat beberapa koneksi sekaligus.
- Klik kanan gambar: Simpan gambar, Salin gambar, Buka di tab baru, Salin alamat. Klik kanan tautan: Unduh tautan.
- File disimpan otomatis ke folder Unduhan tanpa dialog.

## Versi 7 - Perisai
- Pengaturan > Keamanan > "Perisai" (aktif secara default): blokir domain iklan/pelacak (daftar ringkas di shield.js; tambah sendiri di %APPDATA%\Tic\blocklist-extra.txt, satu domain per baris), sembunyikan kotak iklan umum, blokir popup tanpa klik, blokir pindah halaman lintas-situs tanpa klik, upgrade http ke https (kembali ke http bila situs tidak punya https), header DNT/GPC.
- YouTube tidak difilter (iklannya dibiarkan agar video tetap jalan).
- File program (.exe, .msi, .bat, .js, .jar, dll) meminta konfirmasi sebelum diunduh.
- WebRTC tidak membocorkan IP lokal; Cast/MediaRouter dimatikan (mengurangi permintaan izin firewall).

## Versi 7.1
- Perisai lebih longgar: popup diizinkan sampai 10 detik setelah klik, pindah halaman lintas-situs sampai 30 detik setelah klik (untuk halaman download yang memakai hitung mundur). Tanpa interaksi sama sekali tetap diblokir.
- Pengecualian per situs: Pengaturan > Keamanan > "Perisai aktif di <situs>" (matikan untuk situs yang bermasalah; halaman dimuat ulang).
- Daftar 8 item terakhir yang diblokir ditampilkan di panel pengaturan.

## Versi 7.2
- Popup hanya diizinkan bila baru saja ada klik KIRI asli (atau Enter) pada tombol/tautan sungguhan di halaman utama. Klik kanan, klik di area kosong, klik di overlay transparan seukuran halaman, dan klik di dalam iframe tidak lagi membuka tab baru (trik "popunder" iklan).

## Versi 8
- Popup iklan "ditelan" (jendela tersembunyi lalu dihancurkan) sehingga skrip iklan mengira berhasil dan tidak mengalihkan halaman sendiri. Klik tautan yang disusupi popup situs lain juga ditelan. Pindah halaman lintas-situs yang tidak sesuai tautan yang diklik diblokir.
- Izinkan salin teks, klik kanan, dan pintasan Ctrl+C/A/S/U/F12 walau situs melarangnya (bisa dimatikan).
- Belajar otomatis: tab yang dibuka halaman lalu kamu tutup 3 kali dalam 25 detik, domainnya diblokir (blocklist-learned.txt).
- Pengaturan dirapikan jadi 4 tab: Umum, Tampilan, Keamanan, Pintasan; scrollbar dihapus.
- Perbaikan: status "Perisai di situs ini" tadinya salah tampil.

## Versi 8.1
- DNS aman (DNS-over-HTTPS): Pengaturan > Keamanan. Pilihan: Sistem, Cloudflare (default), Cloudflare+Aman (blokir malware), Google, Quad9 (blokir malware). Mode "automatic": jika DoH gagal, jatuh ke DNS sistem.

## Versi 8.2
- Login lewat popup (Google, Apple, Microsoft, GitHub, dll.) kini diizinkan: dibuka sebagai jendela sungguhan agar hasil login kembali ke halaman asal, walau popup muncul beberapa detik setelah klik (hingga 60 dtk). Perpindahan halaman dari/ke situs login tidak diblokir.
- Bluetooth web dimatikan (mengurangi pesan error "Bluetooth: Getting Default Adapter failed" di konsol).

## Versi 8.3
- Popup kosong (`window.open('')`) dari situs login seperti claude.ai kini dibuka sebagai jendela sungguhan; sebelumnya ditolak sehingga muncul "Popup was blocked". Situs lain yang membuka popup kosong tanpa klik tetap "ditelan".

## Versi 8.4
- Popup berukuran/berfitur (window.open dengan width/height) dan URL login selalu dibuka sebagai jendela sungguhan yang tetap terhubung ke halaman asal (window.opener), baik perisai aktif maupun mati. Sebelumnya dijadikan tab biasa sehingga login Google di claude.ai tidak kembali ("Popup was blocked").

## Versi 8.5
- Pengecekan izin diam-diam (permission check) dan izin perangkat USB/serial/HID/Bluetooth ditolak.
- Catatan keamanan: tidak ada auto-update. Jalankan `npm update electron` lalu build ulang tiap 1-2 bulan agar tambalan keamanan Chromium ikut.

## Versi 8.6
- Tombol profil di kanan atas diperkecil (22px) dengan margin 5px.

## Versi 9
- Izin situs (kamera, mikrofon, lokasi, notifikasi, isi clipboard): selalu tanya lewat kartu di bar atas (Blokir / Sekali ini / Selalu izinkan). "Selalu izinkan" tersimpan per situs & per profil; cabut di Pengaturan > Izin (per izin, per situs, atau semua). Toggle "Tanyakan dulu" mati = semua ditolak. Berbagi layar belum didukung.
- Tab dipulihkan hanya saat berpindah profil (tab profil yang ditinggalkan disimpan dan dibuka lagi saat kembali). Buka ulang aplikasi tetap mulai bersih.
- Perbaikan "blank" saat minimize/resize/dibuka: mematikan deteksi oklusi jendela Windows (CalculateNativeWinOcclusion) dan renderer backgrounding, serta menggambar ulang tampilan saat restore/show/focus/maximize/resize/buka kunci layar/ganti monitor.

## Versi 9.1
- Tombol screenshot (ikon kamera) di bar atas, di kiri kontrol musik (bila tak ada musik, bergeser ke samping profil). Juga Ctrl+Shift+S. Menyimpan PNG halaman aktif ke folder Unduhan, menyalin ke clipboard, dan mencatatnya di daftar unduhan.
- Daftar unduhan: baris yang selesai/batal/gagal tidak lagi menampilkan garis loading; hanya nama file, status, tombol buka di folder, dan hapus dari daftar.

## Versi 10

- **Tooltip favorit** tidak lagi terpotong (lebar tooltip kini diukur sebelum ditampilkan).
- **Pembatas** tipis antara tombol favorit dan pin: `← ⟳ ★ | 📌 pin pin pin`.
- **Notifikasi situs**: ID aplikasi Windows diset (`local.glassbrowser`) agar toast tampil; klik notifikasi membawa kamu ke tab situs itu (bila situs memanggil `window.focus()`, hanya situs berizin notifikasi). Pengaturan > Izin > *Bisukan notifikasi situs*.
- **Password profil mengenkripsi data**: `favorites.json`, `pins.json`, `permissions.json`, `session.json` profil berpassword disimpan terenkripsi AES-256-GCM (kunci dari scrypt(password), hanya di memori). Mengubah/menghapus password otomatis meng-enkripsi ulang / membuka enkripsi. Profil lama dimigrasikan saat dibuka. **Batas:** cookie, login situs, riwayat, dan cache dikelola Chromium (hanya dilindungi DPAPI Windows), bukan password profil. Lupa password = data favorit/pin profil itu tidak bisa dipulihkan.
- **Tidurkan tab latar belakang** (Pengaturan > Umum): Mati / 5 / 15 / 30 / 60 menit. Tidak ditidurkan: tab aktif, situs di-pin, memutar suara/media, sedang memuat, berizin notifikasi, DevTools terbuka, layar penuh, dan situs pilihanmu ("Jangan tidurkan situs ini"). Tab tidur tampil redup dan dimuat ulang saat diklik (isian form yang belum dikirim hilang).

### Versi 10.1 — cek pembaruan Chromium
- Kartu "Chromium N · Cek pembaruan" selalu tampil di atas semua tab pengaturan. Membandingkan versi Electron (mesin Chromium) yang terpasang dengan yang terbaru di registry npm; titik hijau muncul di tombol gear bila ada versi baru.
- Pengaturan > Izin: *Cek pembaruan otomatis* (saat mulai + tiap 12 jam).
- Browser hanya **memberi tahu**; memasang = `npm update electron` lalu `npm run dist` (belum ada pemasang otomatis karena butuh server rilis/penandatanganan kode).

## Versi 10.2 — ringan, bahasa, font lokal

- **Font lokal (Photopea, Figma, dll.)**: izin `local-fonts` kini ikut alur "tanya dulu" (Blokir / Sekali ini / Selalu izinkan) dan bisa dicabut di Pengaturan > Izin. Sebelumnya ditolak diam-diam karena tidak terdaftar.
- **Bahasa**: Pengaturan > Tampilan > Indonesia / English (US) — mengatur Accept-Language situs seketika dan bahasa menu Chromium setelah restart. Paket bahasa lain dibuang dari build (`electronLanguages`).
- **Hemat ukuran & RAM**: kompresi maksimum, asar, bahasa hanya en-US+id, LICENSES.chromium.html dibuang; fitur Chromium yang tidak dipakai dimatikan (Translate, OptimizationHints, MediaRouter, update komponen, sync, ping, back-forward cache, cek ejaan).
- **Mode portabel**: taruh berkas kosong `portable.txt` di sebelah .exe → semua data (profil, favorit, unduhan, pengaturan, cookie) disimpan di folder `data` di sebelahnya. Pindahkan satu folder = pindah browser beserta datanya.

### Versi 10.3 — perbaikan font lokal
- **Font lokal di Photopea/Figma**: pengecekan diam-diam (`permissions.query('local-fonts')`) kini tidak lagi dijawab "ditolak" sebelum pengguna memutuskan, sehingga situs benar-benar memanggil `queryLocalFonts()` dan dialog izin (Blokir / Sekali ini / Selalu izinkan) muncul. Keputusan tetap ada di tanganmu lewat dialog itu.
- **Photopea blank saat dibuka lagi**: pengecekan di atas kini hanya "terbuka" bila kamu baru saja mengklik di tab itu (atau situs sudah *Selalu izinkan*). Tanpa klik (situs baru dibuka) tetap ditolak, jadi situs tidak otomatis menyedot semua font dan menunggu dialog sambil tampak kosong.
- **Hapus data situs ini** (Pengaturan > Umum): menghapus cookie/login/IndexedDB/cache hanya untuk situs di tab aktif lalu memuat ulang. Obat bila data situs rusak (mis. Photopea error `reading 'imap'` setelah browser ditutup saat memuat font).
- **Tab crash** (renderer mati, mis. karena ribuan font): dimuat ulang otomatis (maks 2x per menit) alih-alih tertinggal blank.

### Versi 10.3.1 — pembaruan otomatis di dalam browser
- Browser mengecek rilis baru saat dibuka & tiap 12 jam (bisa dimatikan: Pengaturan > Izin > *Cek pembaruan otomatis*), mengunduhnya diam-diam di latar belakang, lalu muncul dialog **"Restart sekarang / Nanti"**. Setelah restart, tab yang terbuka dibuka lagi. Pilih "Nanti" = terpasang otomatis saat browser ditutup.
- Pengaturan menampilkan kartu "Tic <versi>" dengan status (memeriksa / mengunduh % / siap dipasang) dan tombol *Restart & pasang*.
- Hanya aktif pada versi **terpasang** (installer). Versi portabel dan `npm start` tidak bisa memperbarui diri.

### Versi 10.3.2 — satu pembaruan untuk semua, homepage
- **Update Electron/Chromium tidak lagi terpisah.** Electron ikut terkemas di dalam aplikasi, jadi memperbaruinya = merilis versi Tic baru. Kartu "Chromium" yang hanya memberi tahu (dan butuh build manual) dihapus; versi Chromium kini tampil di kartu Tic. Satu tombol **Cek pembaruan**: bila ada rilis, diunduh di latar belakang lalu muncul dialog **Restart sekarang / Nanti**.
- **Otomatis ikut Electron terbaru:** berkas `.github/workflows/release.yml` (GitHub Actions) tiap Senin memeriksa Electron terbaru dalam major yang sama, menaikkan versi, mem-build, dan merilis. Naik major (mis. 45 → 46) tetap manual: ubah versi `electron` di `package.json`.
- Galat 404 saat cek pembaruan = rilis belum ada di GitHub (repo belum dibuat/privat, atau rilis masih *draft*, atau `owner` di `package.json` belum diganti). Pesannya kini dijelaskan di kartu.
- **Halaman utama & tab baru:** `https://homepage.masgal.workers.dev`. Pengaturan lama yang masih Google otomatis diganti.

### Cara menjadi .exe (Windows)
1. Pasang Node.js LTS (nodejs.org).
2. Ekstrak zip, buka CMD di folder `tic`, jalankan `npm install`.
3. `npm run dist` → `dist\Tic-Setup-<versi>.exe` (installer 1 klik, per-pengguna, tanpa admin). Pasang dengan membukanya.
   - Versi portabel tanpa update otomatis: `npm run dist:portable` → `dist\Tic-Portable-<versi>.exe`.
4. SmartScreen mungkin muncul (belum ditandatangani): Informasi lainnya > Tetap jalankan.

### Menyiapkan update otomatis (sekali saja)
Update diambil dari **Rilis GitHub** (gratis). Repo harus **publik** (repo privat butuh token di setiap komputer pengguna).
1. Buat repo GitHub bernama `tic` (publik). Di `package.json`, ganti `GANTI_DENGAN_USERNAME_GITHUB` pada `build.publish.owner` dengan username-mu.
2. Buat token: GitHub > Settings > Developer settings > Personal access tokens > scope `repo`.
3. Di CMD: `set GH_TOKEN=tokenmu` (PowerShell: `$env:GH_TOKEN="tokenmu"`).
4. Rilis pertama: `npm run release` → menaikkan ke GitHub Releases sebagai draft; buka halaman Releases di GitHub dan klik **Publish release**. Pasang `Tic-Setup-<versi>.exe` dari sana.

### Merilis versi baru
1. Naikkan `version` di `package.json` (mis. 10.3.0 → 10.4.0). **Wajib lebih besar**, kalau tidak browser menganggap tidak ada update.
2. `npm run release`, lalu **Publish release** di GitHub.
3. Browser yang terpasang akan mengunduhnya sendiri dan menanyakan restart.
Tanpa GitHub: ganti `build.publish` dengan `{"provider":"generic","url":"https://situsmu.com/updates/"}` dan unggah isi `dist` (`.exe`, `.blockmap`, `latest.yml`) ke URL itu.

### Yang boleh dihapus setelah build
Folder `node_modules`, `dist` (setelah .exe disalin), `package-lock.json`. Yang wajib disimpan hanya .exe (+ `portable.txt` dan folder `data` bila portabel).
