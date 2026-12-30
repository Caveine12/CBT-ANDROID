# CBT V2 Android (eksperimen)

Proyek ini menghubungkan aplikasi Android Kotlin ke REST API CBT-V2 Node.js/Express. Backend asli disertakan di folder `server/` dan tetap bisa dijalankan melalui Acode Terminal.

## Isi tahap ini
- Ikon launcher memakai logo Tut Wuri Handayani yang diberikan.
- Logo di dalam aplikasi dapat diganti dari galeri/file picker dan tersimpan setelah aplikasi ditutup.
- Tombol “Pulihkan logo Tut Wuri” mengembalikan logo bawaan.
- Login admin/siswa melalui endpoint `/api/v1/auth/login`.
- Cookie sesi `connect.sid` disimpan di CookieManager selama aplikasi berjalan.
- Dashboard admin: jumlah siswa, jumlah hasil, daftar ujian.
- Dashboard siswa: daftar ujian aktif dan riwayat hasil.
- Alur siswa: mulai ujian, memilih opsi jawaban, konfirmasi, lalu mengirim jawaban dan menerima nilai.
- Siswa dapat memulai ujian, memilih jawaban, dan mengirim jawaban.
- Workflow GitHub Actions untuk membangun APK debug dan AAB release (AAB belum ditandatangani untuk publikasi).

## 1. Jalankan server di Acode Terminal
Ekstrak proyek, masuk ke folder `server`, lalu jalankan:

```bash
npm install
npm start
```

Backend memakai `server/data/cbt.sqlite`. Jika database awal dari proyek CBT lama diperlukan, salin database `data/cbt.sqlite` milikmu ke `server/data/cbt.sqlite` sebelum menjalankan server. Jangan menimpa database yang berisi data penting.

Login awal sesuai dokumentasi backend:
- Username: `admin`
- Password: `admin123`

Segera ganti password awal. Untuk tes siswa, buat akun siswa melalui halaman admin web.

## 2. Bangun aplikasi melalui GitHub Actions
1. Buat repository GitHub baru.
2. Upload seluruh isi folder `CBT-ANDROID` ke repository (isi folder, bukan folder pembungkusnya).
3. Buka tab **Actions**.
4. Pilih workflow **Build CBT Android**, lalu tekan **Run workflow**. Push ke branch `main`/`master` juga memicu build otomatis.
5. Setelah selesai, unduh artifact `cbt-android-build`. Isinya APK debug dan AAB release unsigned.

## 3. Hubungkan aplikasi ke server
Pada layar login, isi alamat API:

- Aplikasi dan server pada HP yang sama: `http://127.0.0.1:3000/api/v1`
- Android Emulator di komputer: `http://10.0.2.2:3000/api/v1`
- Server di HP/perangkat lain pada Wi-Fi yang sama: `http://IP-SERVER:3000/api/v1`

Buka alamat berikut dari browser perangkat untuk memastikan server aktif:

`http://IP-SERVER:3000/api/v1/health`

Pastikan Android dan server berada pada jaringan yang bisa saling terhubung. Jika Acode Terminal tidak mengizinkan akses jaringan dari perangkat lain, gunakan server pada HP yang sama atau jaringan lokal lain.

## Catatan eksperimen dan keterbatasan
- Ini prototipe tahap awal, bukan aplikasi siap produksi.
- Koneksi HTTP lokal diizinkan untuk eksperimen. Jangan gunakan HTTP biasa untuk data nyata di internet.
- Session disimpan sementara dalam memori aplikasi; setelah aplikasi ditutup, pengguna mungkin perlu login lagi.
- Tampilan waktu ujian saat ini hanya menampilkan sisa waktu saat mulai; penghitung mundur dan penguncian otomatis UI belum dibuat. Server tetap memvalidasi durasi ketika jawaban dikirim.
- AAB yang dihasilkan workflow belum ditandatangani. Publikasi Play Store membutuhkan konfigurasi signing/release, HTTPS, kebijakan privasi, pengujian, dan pemenuhan persyaratan Play yang berlaku.
- Backend masih memakai konfigurasi sesi eksperimen. Jangan mengekspos server Acode ke internet publik.

## Ikon aplikasi
Ikon launcher CBT menggunakan adaptasi visual lambang Tut Wuri Handayani dalam gaya ikon aplikasi. Berkas adaptive icon berada di `app/src/main/res/mipmap-anydpi-v26/` dan aset raster berbagai densitas berada di folder `mipmap-*`.

## Mengganti logo dari aplikasi
Pada halaman login atau dashboard, tekan **Ganti logo aplikasi**, lalu pilih gambar PNG/JPG dari perangkat. Pilihan disimpan di perangkat dan digunakan kembali saat aplikasi dibuka. Tekan **Pulihkan logo Tut Wuri** untuk kembali ke logo bawaan.

Catatan: fitur ini mengganti logo yang tampil di dalam aplikasi. Ikon launcher Android tetap menggunakan logo Tut Wuri bawaan pada build ini; mengganti ikon launcher memerlukan build APK/AAB baru.
