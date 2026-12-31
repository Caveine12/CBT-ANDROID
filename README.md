# CBT E-Ujian Android — Full Source

Aplikasi Android ini menggunakan WebView untuk membuka website CBT asli. Karena yang ditampilkan adalah website dari server, desain halaman, formulir, dashboard, ujian, dan hasil mengikuti sumber website yang ada di folder `cbt-server`.

## Build APK dan AAB
1. Upload seluruh isi folder ini ke repository GitHub (folder `.github` harus ikut terunggah).
2. Buka tab **Actions**.
3. Jalankan workflow **Build CBT E-Ujian Android**.
4. Unduh artifact `CBT-E-Ujian-Android`, berisi APK debug dan AAB release.

Konfigurasi Gradle memakai Java 17 dan Kotlin JVM target 17.

## Alamat server
Aplikasi pertama kali membuka alamat Pinggy yang pernah digunakan:
`https://bbzmn-203-33-35-84.run.pinggy-free.link`

Alamat tunnel gratis dapat berubah atau kedaluwarsa. Jika berubah, tekan tombol Back ketika sudah berada di halaman awal aplikasi, pilih **Ubah alamat server**, lalu masukkan alamat baru. Server tetap dijalankan terpisah melalui Acode Terminal.

## Menjalankan server dari Acode Terminal
Masuk ke folder `cbt-server`, lalu jalankan:

```bash
npm install
npm start
```

Server mendengarkan port 3000. Untuk akses dari luar jaringan, gunakan tunnel/hosting HTTPS yang aktif dan masukkan alamatnya ke aplikasi.

## Catatan
- File backend, CSS, logo, dan database pada `cbt-server` disalin dari `cbt.zip` tanpa mengubah isi sumbernya.
- Android WebView memerlukan koneksi internet ke server CBT.
- Untuk rilis Play Store, gunakan server HTTPS yang stabil, session store persisten, secret sesi kuat, dan pengamanan backend. Jangan mengandalkan tunnel gratis sebagai server produksi.
