<div align="center">

<img src="assets/icon.png" alt="Tic logo" width="120">

# Tic

**A lightweight browser with a Liquid Glass look.**

[Download](https://github.com/galstd/tic/releases/latest) · [Features](#features) · [Shortcuts](#keyboard-shortcuts) · [Privacy](#privacy--security) · [Bahasa Indonesia](#bahasa-indonesia)

</div>

Tic is a simple, fast desktop browser for Windows. It is built on [Electron](https://www.electronjs.org/) and Chromium, so websites work the way you expect, wrapped in a clean translucent interface with no clutter.

## Download

1. Open the [**Releases**](https://github.com/galstd/tic/releases/latest) page.
2. Download `Tic-Setup-<version>.exe` and run it. No administrator rights are needed.
3. Tic updates itself from then on.

> **Windows SmartScreen:** Tic is not code-signed yet, so Windows may warn you the first time. Click **More info → Run anyway**.

**Requirements:** Windows 10 or later.

## Features

- **Liquid Glass design** – A minimal, translucent interface that stays out of your way.
- **Smart tabs** – Auto-hiding sidebar, pinned tabs, tab badges, and background tabs that sleep to save memory.
- **Favorites** – Organize bookmarks into folders with quick access.
- **Profiles** – Keep browsing data, cookies, favorites, and pins separate for each profile. No account needed, and a profile can have its own password.
- **Built-in Shield** – Blocks known ad and tracking domains, unwanted popups, and suspicious redirects.
- **Secure DNS** – DNS-over-HTTPS with Cloudflare, Google, or Quad9.
- **Site permissions** – You decide, site by site, who can use your camera, microphone, location, notifications, clipboard, and local fonts.
- **Downloads** – Pause, resume, and cancel. Large files download faster on servers that support it.
- **Media controls** – Play, pause, and skip from the top bar on supported sites.
- **Screenshots** – Save the current page as a PNG with one click.
- **Automatic updates** – New versions download in the background, and Tic asks you to restart when they are ready.
- **Portable mode** – Keep the browser and all its data in one movable folder.
- **Languages** – English and Bahasa Indonesia.

## Keyboard shortcuts

| Shortcut | Action |
| --- | --- |
| `Ctrl` + `T` | New tab |
| `Ctrl` + `W` | Close tab |
| `Ctrl` + `L` | Focus the address bar |
| `Ctrl` + `D` | Add to favorites |
| `Ctrl` + `R` | Reload |
| `Alt` + `←` / `→` | Back / Forward |
| `Ctrl` + `Tab` | Switch tabs |
| `Ctrl` + `1`–`9` | Jump to a tab |
| `Ctrl` + `B` | Show / hide the tab sidebar |
| `Ctrl` + `Shift` + `B` | Show / hide favorites |
| `Ctrl` + `Shift` + `S` | Take a screenshot |
| `Ctrl` + `,` | Open settings |
| `F12` | Developer tools |

## Privacy & security

- Ad and tracker blocking, plus protection against popups and sneaky cross-site redirects.
- Automatic upgrade from HTTP to HTTPS where possible.
- Do Not Track and Global Privacy Control signals are sent to websites.
- WebRTC does not expose your local IP address.
- Sites must ask before using sensitive features, and you can revoke any permission in Settings.
- If you set a profile password, that profile's favorites, pins, permissions, and saved tabs are encrypted with AES-256-GCM.

> **Please note:** a profile password does **not** encrypt cookies, history, cache, or site logins. Those are managed by Chromium and protected by Windows (DPAPI). Tic is not a substitute for locking your computer.

## Your data

Everything is stored on your computer, in `%APPDATA%\Tic`.

**Portable mode:** create an empty file named `portable.txt` next to `Tic.exe`. Tic will then keep all its data in a `data` folder beside it, so you can move the whole folder together.

## Updates

Installed versions check for new releases when Tic starts and every 12 hours (you can turn this off in Settings). When an update has downloaded, Tic asks whether to restart now or later. Choose *Later* and it installs when you close the browser. Your open tabs come back after the restart.

Portable builds do not update themselves.

## Changelog

**v1.1.0**
- Perbaikan: `streamdl.js` dan `preload-video.js` ikut dikemas ke installer (sebelumnya hilang sehingga muncul error JS saat start).

**v1.0.9**
- **Split view**: tombol split di samping screenshot membagi layar 50:50. Ctrl+klik kanan pada tautan membukanya di panel kanan berukuran HP (UA & viewport mobile). Pembatas bisa digeser, klik ganda untuk 50:50.
- Hemat RAM: tab latar tidur setelah 5 menit (bawaan), sesi dipulihkan dalam keadaan tidur (100 tab tidak memuat 100 halaman), cache lebih kecil, throttling tab latar aktif.
- Pengaturan dirapikan: penjelasan panjang dan opsi kecil dihapus.
- Cloudflare: User-Agent kini dipangkas seperti Chrome asli (`Chrome/156.0.0.0`) agar konsisten dengan Client Hints.

**v1.0.8**
- Panel Pengaturan, Unduhan, dan isi folder favorit kini sejajar dengan tombol yang diklik (sebelumnya menempel di puncak). Panel bergeser naik otomatis bila jendela pendek.
- Browser default: pop-up sekali saat pertama dibuka (Jadikan default / Nanti), dan tombol di Pengaturan > Umum. Tautan dari aplikasi lain terbuka sebagai tab baru di Tic.
- Detektor video (gaya Video DownloadHelper): tab kecil di tepi kanan halaman muncul otomatis saat ada video dan menghilang bila tidak ada; autohide (mengintip di tepi, melebar saat disorot), bisa digeser naik-turun, bisa dimatikan di Pengaturan > Umum. Isinya daftar video terdeteksi (berkas langsung, HLS, DASH, blob, termasuk di iframe/shadow DOM) dengan format, resolusi, durasi, ukuran, dan pilihan kualitas. Video berproteksi DRM tetap terdeteksi tetapi ditandai tidak bisa diunduh. Tidak terpengaruh CSP situs.
- Paksa klik kanan (bisa dimatikan di Pengaturan > Umum): menu klik kanan terbuka di situs yang memblokirnya, dan di atas video ada item *Simpan video sebagai...*, *Salin alamat video*, *Buka video di tab baru*. Tidak aktif di aplikasi web seperti Google Docs/Figma.
- Unduh video streaming HLS (.m3u8, termasuk AES-128 standar) menjadi .ts, dan DASH (.mpd) menjadi video .mp4 + audio .m4a terpisah. Video DRM/live ditolak. Alamat manifest dicatat dari lalu lintas jaringan, tanpa mengubah halaman.
- Perbaikan verifikasi Cloudflare (penyebab terkuat): Electron tidak mengirim header client hints `Sec-CH-UA*` sama sekali, padahal Chrome/Chromium asli selalu mengirimnya. Kini Tic mengirimnya (nilai diambil dari `navigator.userAgentData` mesin ini sendiri), termasuk hint tingkat tinggi bila server meminta lewat `Accept-CH`/`Critical-CH` (dengan satu kali pengulangan seperti Chrome).
- Perbaikan verifikasi Cloudflare (header bahasa): header Accept-Language yang dikirim Tic cacat (`id;q=0.9;q=0.9,...`, nilai q ganda) dan tidak cocok dengan `navigator.languages`; kini satu bahasa polos yang konsisten. Header DNT/GPC juga tidak ditambahkan pada tantangan Cloudflare.
- Perbaikan verifikasi Cloudflare (tambahan): Tic tidak lagi mengubah fungsi bawaan browser di halaman/iframe tantangan Cloudflare (header `cf-mitigated`, `challenges.cloudflare.com`), dan perubahan di halaman lain dibungkus Proxy.
- Peringatan `safeStorage.isEncryptionAvailable` yang usang diganti `isAsyncEncryptionAvailable`; log error mojo `WidgetHost` yang tidak berbahaya disembunyikan.

**v1.0.7**
- Favorit pindah ke tab samping, di bawah Unduhan: klik bintang untuk membuka folder (drop-down), klik folder untuk melihat isinya.
- Nama favorit bisa diganti saat menambah favorit baru, juga lewat ikon pensil di daftar.
- Garis penanda kecil di tepi kiri menunjukkan letak tab samping; hilang saat tab muncul (bisa dimatikan di Pengaturan).
- Password manager bawaan: tawaran simpan sandi setelah login, isi otomatis dari daftar di bawah kolom login, terenkripsi Windows. Impor CSV dari Google Password Manager.

**v1.0.5**
- Tab samping tidak lagi menutupi tombol Back milik situs: muncul hanya bila kursor mentok di tepi kiri sebentar, dan tidak di bagian atas halaman.
- Nama favorit bisa diubah (ikon pensil).
- Panel Unduhan terbuka otomatis saat ada unduhan baru; file selesai bisa dibuka dengan klik dan diseret ke halaman unggah.
- Ctrl+A / salin di editor kode (Google Apps Script, Monaco, CodeMirror, Ace) kini menyeleksi seluruh isi editor.

**v1.0.3**
- Local fonts now work on sites like Photopea and Figma, with a permission prompt.
- One update path for everything, including Chromium. Updates download in the background and ask for a restart; open tabs are restored.
- New *Clear this site's data* button in Settings, to fix a site that shows an error or a blank page.
- Pages that crash reload automatically.
- New default homepage and new-tab page.

**v1.0.2** – English and Indonesian languages, a smaller download, lower memory use, portable mode.

**v1.0.1** – Chromium version shown in Settings.

**v1.0.0** – Native Windows website notifications, encrypted profile data, sleeping background tabs, better tab restore and stability.

**v0.9** – Screenshots (`Ctrl+Shift+S`), per-site permissions, tab restore when switching profiles.

**v0.8** – Secure DNS, improved sign-in popups (Google, Apple, Microsoft, GitHub and others), stronger permission defaults.

**v0.7** – Shield: ad, tracker, and popup protection; HTTPS upgrades; DNT/GPC.

**v0.6** – Profiles and the download manager.

**v0.5** – Media controls and tab/favorites visibility options.

## For developers

**Requirements:** [Node.js LTS](https://nodejs.org/) and npm.

```bash
git clone https://github.com/galstd/tic.git
cd tic
npm install
npm start            # run in development
npm run dist         # build the Windows installer
npm run dist:portable  # build the portable .exe
```

Builds are written to the `dist` folder.

### Releasing updates

Updates are published through GitHub Releases.

1. Make sure `build.publish.owner` in `package.json` is your GitHub username and the repository is public.
2. Raise `version` in `package.json` (it must be higher than the installed version).
3. Create a GitHub token with `repo` access and set it: `set GH_TOKEN=your_token`.
4. Run `npm run release`, then publish the draft on the GitHub Releases page.

**Automatic releases:** `.github/workflows/release.yml` runs every Monday. If a newer Electron (same major version) exists, it raises the app version, builds, and publishes a release. You can also start it by hand from the **Actions** tab. Enable *Read and write permissions* under **Settings → Actions → General** first.

### Project structure

```text
tic/
├── main.js          # main process
├── preload.js
├── shield.js        # ad / tracker blocking
├── downloads.js
├── profiles.js
├── vault.js         # profile encryption
├── ui/              # top bar, sidebar, favorites
├── assets/ build/   # icons
├── .github/workflows/release.yml
└── package.json
```

---

# Bahasa Indonesia

<div align="center">

**Tic — browser ringan dengan tampilan Liquid Glass.**

</div>

Tic adalah browser desktop untuk Windows yang sederhana dan cepat. Dibangun di atas [Electron](https://www.electronjs.org/) dan Chromium, sehingga situs web bekerja seperti biasa, dengan antarmuka transparan yang bersih dan tidak berantakan.

## Unduh

1. Buka halaman [**Releases**](https://github.com/galstd/tic/releases/latest).
2. Unduh `Tic-Setup-<versi>.exe`, lalu jalankan. Tidak perlu hak administrator.
3. Setelah itu Tic memperbarui dirinya sendiri.

> **Windows SmartScreen:** Tic belum ditandatangani (code signing), jadi Windows bisa menampilkan peringatan saat pertama kali. Klik **Informasi lainnya → Tetap jalankan**.

**Persyaratan:** Windows 10 atau lebih baru.

## Fitur

- **Desain Liquid Glass** – Antarmuka minimalis dan transparan yang tidak mengganggu.
- **Tab pintar** – Sidebar yang bisa menyembunyikan diri, tab yang di-pin, badge pada tab, dan tab latar belakang yang "tidur" untuk menghemat memori.
- **Favorit** – Susun bookmark dalam folder dengan akses cepat.
- **Profil** – Pisahkan data browsing, cookie, favorit, dan pin untuk tiap profil. Tanpa akun, dan setiap profil bisa diberi password sendiri.
- **Perisai bawaan** – Memblokir domain iklan dan pelacak, popup yang tidak diinginkan, serta pengalihan mencurigakan.
- **DNS aman** – DNS-over-HTTPS dengan Cloudflare, Google, atau Quad9.
- **Izin situs** – Kamu yang menentukan, per situs, siapa yang boleh memakai kamera, mikrofon, lokasi, notifikasi, clipboard, dan font lokal.
- **Unduhan** – Jeda, lanjutkan, dan batalkan. File besar diunduh lebih cepat pada server yang mendukung.
- **Kontrol media** – Putar, jeda, dan lewati dari bar atas pada situs yang didukung.
- **Screenshot** – Simpan halaman aktif sebagai PNG dengan satu klik.
- **Pembaruan otomatis** – Versi baru diunduh di latar belakang, lalu Tic meminta restart bila sudah siap.
- **Mode portabel** – Simpan browser beserta datanya dalam satu folder yang bisa dipindah.
- **Bahasa** – Bahasa Indonesia dan English.

## Pintasan keyboard

| Pintasan | Fungsi |
| --- | --- |
| `Ctrl` + `T` | Tab baru |
| `Ctrl` + `W` | Tutup tab |
| `Ctrl` + `L` | Fokus ke kolom alamat |
| `Ctrl` + `D` | Tambah ke favorit |
| `Ctrl` + `R` | Muat ulang |
| `Alt` + `←` / `→` | Mundur / Maju |
| `Ctrl` + `Tab` | Ganti tab |
| `Ctrl` + `1`–`9` | Loncat ke tab |
| `Ctrl` + `B` | Tampil / sembunyikan sidebar tab |
| `Ctrl` + `Shift` + `B` | Tampil / sembunyikan favorit |
| `Ctrl` + `Shift` + `S` | Ambil screenshot |
| `Ctrl` + `,` | Buka pengaturan |
| `F12` | Alat pengembang |

## Privasi & keamanan

- Pemblokiran iklan dan pelacak, serta perlindungan dari popup dan pengalihan lintas situs yang mencurigakan.
- Peningkatan otomatis dari HTTP ke HTTPS bila memungkinkan.
- Sinyal Do Not Track dan Global Privacy Control dikirim ke situs.
- WebRTC tidak membocorkan IP lokalmu.
- Situs harus meminta izin sebelum memakai fitur sensitif, dan semua izin bisa dicabut di Pengaturan.
- Bila kamu memberi password pada profil, favorit, pin, izin, dan tab tersimpan profil itu dienkripsi dengan AES-256-GCM.

> **Perlu diketahui:** password profil **tidak** mengenkripsi cookie, riwayat, cache, atau login situs. Data itu dikelola Chromium dan dilindungi oleh Windows (DPAPI). Tic bukan pengganti mengunci komputermu.

## Data kamu

Semua data disimpan di komputermu, di `%APPDATA%\Tic`.

**Mode portabel:** buat file kosong bernama `portable.txt` di sebelah `Tic.exe`. Tic akan menyimpan semua datanya di folder `data` di sebelahnya, sehingga seluruh folder bisa dipindahkan bersama.

## Pembaruan

Versi yang terpasang memeriksa rilis baru saat Tic dibuka dan tiap 12 jam (bisa dimatikan di Pengaturan). Setelah pembaruan selesai diunduh, Tic bertanya apakah mau restart sekarang atau nanti. Pilih *Nanti* dan pembaruan terpasang saat browser ditutup. Tab yang terbuka akan dibuka kembali setelah restart.

Versi portabel tidak memperbarui dirinya sendiri.

## Riwayat versi

**v1.0.3**
- Font lokal kini berfungsi di situs seperti Photopea dan Figma, dengan dialog izin.
- Satu jalur pembaruan untuk semuanya, termasuk Chromium. Pembaruan diunduh di latar belakang dan meminta restart; tab yang terbuka dipulihkan.
- Tombol baru *Hapus data situs ini* di Pengaturan, untuk memperbaiki situs yang error atau blank.
- Halaman yang crash dimuat ulang otomatis.
- Homepage dan halaman tab baru yang baru.

**v1.0.2** – Bahasa Indonesia dan English, ukuran unduhan lebih kecil, pemakaian memori lebih rendah, mode portabel.

**v1.0.1** – Versi Chromium tampil di Pengaturan.

**v1.0.0** – Notifikasi situs Windows, enkripsi data profil, tab latar belakang yang tidur, pemulihan tab dan stabilitas yang lebih baik.

**v0.9** – Screenshot (`Ctrl+Shift+S`), izin per situs, pemulihan tab saat berganti profil.

**v0.8** – DNS aman, popup login yang lebih baik (Google, Apple, Microsoft, GitHub, dan lainnya), izin bawaan lebih ketat.

**v0.7** – Perisai: perlindungan iklan, pelacak, dan popup; peningkatan ke HTTPS; DNT/GPC.

**v0.6** – Profil dan pengelola unduhan.

**v0.5** – Kontrol media dan opsi tampilan tab/favorit.

## Untuk pengembang

Persyaratan, perintah build, dan cara merilis pembaruan ada di bagian [For developers](#for-developers) di atas.

---

<div align="center">

*Tic — a lightweight browser built for a cleaner browsing experience.*

</div>
