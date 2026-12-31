# CBT E-Ujian Android Native Kotlin — v3.0.0

Aplikasi Android native Kotlin untuk CBT. Aplikasi **tidak menggunakan WebView** dan tidak memuat halaman HTML dari server. UI dibuat dengan komponen Android native; komunikasi ke server menggunakan HTTP JSON API dan session cookie `connect.sid`.

## Fitur Android
- Login admin/siswa melalui REST API.
- Menyimpan session cookie agar login tetap aktif.
- Dashboard siswa, daftar ujian, mulai ujian, pilihan jawaban, timer, pengiriman jawaban, dan riwayat hasil.
- Dashboard admin, ringkasan, daftar ujian, aktif/nonaktif ujian, pembuatan ujian, daftar akun, dan rekap hasil.
- Pengaturan alamat server dari aplikasi.

## Build APK
1. Upload seluruh isi folder ini ke repository GitHub (sertakan folder `.github`).
2. Buka **Actions** dan jalankan workflow **Build CBT E-Ujian Android**.
3. Unduh artifact `CBT-E-Ujian-Android`.

Project menggunakan Java 17, Kotlin 2.0.21, dan Android Gradle Plugin 8.7.3. Tidak membutuhkan dependency UI/network eksternal.

## Alamat server
Alamat awal diatur pada `app/build.gradle.kts` melalui `CBT_START_URL`. Default saat ini adalah `http://127.0.0.1:3000` karena backend dijalankan pada HP yang sama. Jika backend berada di perangkat lain, ganti alamat melalui menu pengaturan server. Alamat dapat diganti dari menu **Pengaturan alamat server**.

Base URL harus berupa alamat server saja, tanpa `/api/v1`, contoh `https://alamat-tunnel-aktif` atau `http://192.168.1.10:3000`.

## Menjalankan backend
Masuk ke `cbt-server`, kemudian:

```bash
npm install
npm start
```

API health check: `/api/v1/health`. Backend dan database pada folder `cbt-server` dipertahankan dari source yang diunggah.

## Catatan jaringan
- Jika server berjalan di HP yang sama dengan aplikasi: `http://127.0.0.1:3000`.
- Jika server berjalan di HP lain dalam Wi-Fi/hotspot yang sama: gunakan IP lokal HP server dan port 3000.
- Untuk akses internet, gunakan tunnel HTTPS yang aktif atau hosting HTTPS.
- Jangan gunakan HTTP/tunnel gratis sebagai infrastruktur produksi sekolah tanpa pengamanan, session store persisten, secret sesi kuat, rate limit, dan backup database.

## Akun awal backend
Lihat `cbt-server/README.md`. Ganti password admin awal sebelum penggunaan.
