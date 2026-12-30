# CBT Node.js v2.0.0

## Menjalankan di Acode Terminal
1. Ekstrak folder `cbt-nodejs-v2`.
2. Buka terminal pada folder proyek.
3. Jalankan `npm install`.
4. Jalankan `npm start`.
5. Buka browser Android ke `http://localhost:3000`.

## Login awal admin
- Username: `admin`
- Password: `admin123`

Segera ubah password awal melalui menu **Akun**.

## Pendaftaran admin baru
Buka `http://localhost:3000/admin/signup`. Pendaftaran memerlukan kode akses admin:
- Kode awal: `CBT-ADMIN-DAFTAR-2026`
- Ganti kode dengan mengatur variabel `ADMIN_SIGNUP_KEY` sebelum menjalankan server.
- Contoh di Acode Terminal: `ADMIN_SIGNUP_KEY="kode-rahasia-baru" npm start`

Jangan membagikan kode pendaftaran admin kepada siswa. Password admin minimal 8 karakter.

## Import Excel/CSV
Kolom baris pertama harus bernama:
`question, A, B, C, D, E, answer, explanation`

Kolom E dan explanation boleh kosong. Isi `answer` dengan A/B/C/D/E.
File maksimal 5 MB.

## Input soal massal
Pisahkan soal dengan satu baris kosong. Setiap soal berisi:
- Baris pertanyaan
- Pilihan A) sampai D) (E opsional)
- `KUNCI: A`

## Catatan
- Database disimpan pada `data/cbt.sqlite`.
- Catatan pengembangan ada pada `logs/development.log`.
- Untuk pemakaian sekolah melalui jaringan, atur keamanan server, secret sesi, backup database, dan uji akses beberapa perangkat terlebih dahulu.


## REST API Android (v1)

Base URL: `http://ALAMAT-SERVER:3000/api/v1`

API memakai session cookie `connect.sid`. Aplikasi Kotlin harus menyimpan cookie dari respons login dan mengirimkannya pada permintaan berikutnya (misalnya memakai OkHttp CookieJar). Semua respons berbentuk JSON: sukses memakai `{ "success": true, "data": ... }`; gagal memakai `{ "success": false, "message": "..." }`.

### Endpoint tersedia

| Method | Endpoint | Akses | Keterangan |
|---|---|---|---|
| GET | `/health` | Publik | Status server |
| POST | `/auth/login` | Publik | Login dengan `username`, `password`, `role` (`admin`/`student`) |
| POST | `/auth/logout` | Login | Logout |
| GET | `/auth/me` | Login | Profil sesi aktif |
| GET | `/student/exams` | Siswa | Daftar ujian aktif untuk kelas siswa |
| POST | `/student/exams/:id/start` | Siswa | Mulai ujian dan mengambil soal tanpa kunci |
| POST | `/student/exams/:id/submit` | Siswa | Kirim jawaban, body `{ "answers": { "ID_SOAL": "A" } }` |
| GET | `/student/results` | Siswa | Daftar hasil milik sendiri |
| GET | `/student/results/:id` | Siswa | Detail hasil milik sendiri |
| GET | `/admin/dashboard` | Admin | Ringkasan, daftar ujian |
| POST | `/admin/exams` | Admin | Membuat ujian |
| GET | `/admin/exams/:id` | Admin | Detail ujian dan bank soal |
| PATCH | `/admin/exams/:id` | Admin | Memperbarui pengaturan ujian/status aktif |
| DELETE | `/admin/exams/:id` | Admin | Menghapus ujian beserta soal dan hasil |
| POST | `/admin/exams/:id/questions` | Admin | Menambah satu soal |
| GET | `/admin/results` | Admin | Rekap hasil seluruh siswa |
| GET | `/admin/users` | Admin | Daftar akun |
| POST | `/admin/users` | Admin | Membuat akun siswa/admin |

Contoh login:

```json
{ "username": "admin", "password": "admin123", "role": "admin" }
```

Contoh membuat soal:

```json
{
  "question": "Apa kepanjangan CBT?",
  "options": { "A": "Computer Based Test", "B": "Central Basic Tool", "C": "Computer Binary Text", "D": "Central Browser Test" },
  "answer": "A",
  "explanation": "CBT adalah Computer Based Test."
}
```

### Pengujian dari HP Android

1. Jalankan `npm install` lalu `npm start` di Acode Terminal.
2. Cari alamat IP lokal HP server melalui pengaturan Wi-Fi atau aplikasi terminal.
3. Pastikan HP Android klien dan HP server berada pada jaringan Wi-Fi/hotspot yang sama.
4. Buka `http://IP-SERVER:3000/api/v1/health` dari browser klien.
5. Jika server berjalan pada HP yang sama dengan aplikasi Android, gunakan `http://127.0.0.1:3000`. Jika memakai Android Emulator di komputer, alamat host biasanya `10.0.2.2`.

Catatan: API ini untuk eksperimen lokal. Express MemoryStore dan HTTP biasa tidak cocok untuk server produksi/Google Play yang dipakai publik. Sebelum publikasi, pindahkan backend ke hosting HTTPS, gunakan session store persisten, secret acak, rate limiting, dan pengamanan tambahan.
