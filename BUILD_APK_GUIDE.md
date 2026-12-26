# Panduan Instalasi & Build Android APK — HADIRKU Portal (SDN 4 Kronggen)

Aplikasi ini sudah diadaptasi penuh untuk berjalan di **Android** dengan dua jalur:
1. **Native Android APK** via project Gradle/Capacitor di folder `android/` (siap dikompilasi menjadi `.apk` menggunakan Android Studio atau GitHub Actions).
2. **Offline-Ready Installable PWA** melalui Chrome Android (*Tambahkan ke Layar Utama* / tombol *Install App*).

---

## Cara 1: Build File `.apk` via Android Studio (Lokal)

1. Pastikan **Node.js 20+**, **JDK 21**, dan **Android Studio / Android SDK** sudah terpasang di komputer Anda.
2. Jalankan perintah berikut di terminal root project:
   ```bash
   npm install
   npm run cap:sync
   ```
3. Buka folder `android/` menggunakan **Android Studio** (atau jalankan langsung via Gradle):
   ```bash
   cd android
   ./gradlew assembleDebug
   ```
4. File APK siap pasang akan tersedia di:
   `android/app/build/outputs/apk/debug/app-debug.apk`
5. Untuk APK Rilis (*Play Store / Distribusi Sekolah*), buka Android Studio → **Build** → **Generate Signed Bundle / APK...** → pilih **APK**.

---

## Cara 2: Build File `.apk` Otomatis via GitHub Actions (Tanpa Install Android Studio)

1. Push repository project ini ke GitHub.
2. Buka tab **Actions** → pilih workflow **Build Android APK (HADIRKU Portal)** → klik **Run workflow**.
3. Setelah selesai, unduh file **`hadirku-portal-android-debug-apk`** dari bagian **Artifacts**.

---

## Fitur Adaptasi Android yang Sudah Diterapkan
- **100% Offline Bundle**: Tailwind CSS, QR Scanner (`html5-qrcode`), Excel Export (`xlsx`), PDF (`jsPDF`), ZIP (`JSZip`), serta seluruh model AI **FaceAccess Biometrik** (`public/models/*`) dibundel langsung di dalam APK/PWA tanpa bergantung pada CDN.
- **Perizinan Kamera & Penyimpanan Android**: `CAMERA`, `INTERNET`, `ACCESS_NETWORK_STATE`, `READ_MEDIA_IMAGES`, serta kompatibilitas `FileProvider` untuk berbagi/menyimpan PDF, Excel, dan Backup JSON melalui Android Share Sheet.
- **Hardware Back Button & Safe Area**: Tombol *Back* fisik Android menavigasi kembali ke Beranda terlebih dahulu sebelum meminimalkan aplikasi, serta mendukung *status bar* & *notch/navigation bar* Android modern.
- **Bebas Pop-up Pemblokir WebView**: Seluruh `alert()`, `confirm()`, `window.open()`, dan cetak iframe digantikan dengan modal non-blocking & share/export native Android.
