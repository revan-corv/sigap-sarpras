# SIGAP SARPRAS

**Sistem Informasi & Pengaduan Sarana Prasarana**  
*Perpustakaan Daerah Kabupaten Bangkalan*

Aplikasi web modern berbasis **Next.js 16 (App Router)** dan **Supabase** untuk memudahkan pemustaka dan masyarakat melaporkan kerusakan atau keluhan sarana prasarana perpustakaan secara transparan, serta membantu petugas perpustakaan mengelola penanganan perbaikan dan menyajikan laporan rekapitulasi berkala untuk pimpinan daerah.

---

## Daftar Isi
- [Fitur Utama](#fitur-utama)
- [Teknologi yang Digunakan](#teknologi-yang-digunakan)
- [Prasyarat Sistem](#prasyarat-sistem)
- [Panduan Instalasi & Konfigurasi](#panduan-instalasi--konfigurasi)
- [Struktur Database & Migrasi](#struktur-database--migrasi)
- [Konfigurasi Environment (.env.local)](#konfigurasi-environment-envlocal)
- [Pembuatan Akun Administrator Pertama](#pembuatan-akun-administrator-pertama)
- [Menjalankan Aplikasi](#menjalankan-aplikasi)
- [Pengujian Otomatis (Testing)](#pengujian-otomatis-testing)
- [Arsitektur Keamanan](#arsitektur-keamanan)
- [Struktur Direktori](#struktur-direktori)

---

## Fitur Utama

### 1. Portal Publik (Warga / Pemustaka)
- **Pelaporan Cepat & Mudah**: Formulir pengaduan dengan pemilihan lokasi/ruangan dinamis, unggah multi-media bukti (foto JPG/PNG/WEBP hingga 3 MB, video MP4/MOV hingga 30 MB).
- **Anti-Spam & Keamanan Berlapis**: Dilengkapi field honeypot tak terlihat, proteksi rate-limiting berbasis IP-hash terenkripsi, serta integrasi **Google reCAPTCHA v2/v3**.
- **Lacak Tiket Instan**: Cek perkembangan penanganan secara real-time menggunakan kode tiket resmi berformat aman `PGD-YYYYMMDD-XXXXXX`. Informasi pribadi pelapor diisolasi demi privasi.

### 2. Panel Petugas & Administrator (`/dashboard`)
- **Dashboard Operasional**: Ringkasan status interaktif (Total, Baru, Diproses, Selesai, Ditolak) dengan batang proporsi visual.
- **Paginasi & Filter Lengkap**: Filter laporan berdasarkan status, lokasi ruangan, kategori fasilitas, serta pencarian instan dan paginasi tabel yang rapi.
- **Panel Ringkasan Kategori**: Kartu visual agregasi keluhan per kategori sarpras dengan fungsi klik untuk filter cepat.
- **AI Suggestion (Saran Kategori Otomatis)**: Analisis teks deskripsi keluhan berbasis TF-IDF/klasifikasi cerdas untuk menyarankan kategori sarpras yang relevan kepada petugas.
- **Kelola Status & Bukti Selesai**: Form pembaruan status berurutan (State Transition Guard), unggah foto bukti penanganan selesai, dan catatan internal petugas.
- **Notifikasi Email Otomatis**: Integrasi REST API Brevo untuk mengirimkan email pemberitahuan ke pelapor saat tiket diproses, selesai, atau ditolak. Idempoten dengan tabel `notifications` (`pending`, `terkirim`, `gagal`).

### 3. Laporan Rekapitulasi untuk Pimpinan (`/dashboard/rekapitulasi`)
- **Laporan Eksekutif Berkala**: Filter data berdasarkan Bulan Ini, Bulan Lalu, Triwulan, Tahun Anggaran, atau rentang tanggal kustom.
- **Metrik Kinerja & Distribusi**: Tingkat persentase penyelesaian laporan, rata-rata durasi perbaikan, serta tabel sebaran keluhan per kategori dan lokasi.
- **Format Cetak Resmi (Print/PDF Ready)**: KOP Surat resmi Dinas Perpustakaan dan Kearsipan Kabupaten Bangkalan, tabel rincian arsip, dan lembar pengesahan tanda tangan pimpinan.

### 4. Manajemen Master Data Sarpras & Akun (`/dashboard/sarpras` & `/dashboard/akun`)
- **Master Lokasi & Kategori**: Tambah, ubah nama, aktifkan/nonaktifkan, dan atur urutan tampilan (*drag-and-drop / sort order*).
- **Role-Based Access Control (RBAC)**: Pembagian peran `admin` dan `petugas`, log audit otomatis setiap perubahan akun, serta mekanisme lockout login anti-brute force.

---

## Teknologi yang Digunakan

- **Framework**: [Next.js 16](https://nextjs.org/) (App Router, Server Actions, Server Components)
- **Bahasa**: [TypeScript 5](https://www.typescriptlang.org/)
- **UI Library & CSS**: [React 19](https://react.dev/), [Tailwind CSS v4](https://tailwindcss.com/)
- **Database & Storage**: [Supabase](https://supabase.com/) (PostgreSQL dengan Row Level Security, Supabase Auth, Supabase Storage)
- **Validasi Skema**: [Zod](https://zod.dev/)
- **Pengiriman Email**: [Brevo Transactional Email REST API](https://www.brevo.com/) (native fetch, tanpa SDK pihak ketiga)
- **Keamanan Anti-Bot**: Google reCAPTCHA
- **Testing**: [Vitest](https://vitest.dev/) (unit test & security assertions)

---

## Prasyarat Sistem

Sebelum menginstal, pastikan perangkat Anda memiliki:
1. **Node.js**: Versi `20.x` atau lebih baru (disarankan LTS).
2. **NPM**: Versi `10.x` atau lebih baru.
3. **Akun Supabase**: Proyek Supabase aktif dengan PostgreSQL.
4. **Akun Brevo (Opsional)**: Untuk fitur pengiriman email notifikasi.
5. **Akun Google reCAPTCHA (Opsional)**: Untuk fitur verifikasi bot pada formulir publik.

---

## Panduan Instalasi & Konfigurasi

### 1. Salin Proyek & Masuk Direktori
```bash
cd "C:\Users\a412ua\Desktop\sigap-sarpras"
```

### 2. Instalasi Dependensi Node.js
```bash
npm install
```

### 3. Konfigurasi Variabel Environment
Salin berkas `.env.example` menjadi `.env.local`:
```bash
cp .env.example .env.local
```
Buka `.env.local` dan isi nilainya sesuai proyek Supabase dan konfigurasi Anda.

---

## Konfigurasi Environment (`.env.local`)

| Nama Variabel | Wajib? | Keterangan |
|---|:---:|---|
| `NEXT_PUBLIC_SITE_URL` | Ya | URL publik aplikasi (contoh: `http://localhost:3000` atau domain produksi). |
| `NEXT_PUBLIC_SUPABASE_URL` | Ya | URL API Proyek Supabase (`https://<project-ref>.supabase.co`). |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Ya | Kunci anon publik Supabase untuk otentikasi browser. |
| `SUPABASE_SERVICE_ROLE_KEY` | Ya | **Rahasia server**. Digunakan di server actions untuk query ber-RLS. Jangan gunakan awalan `NEXT_PUBLIC_`. |
| `IP_HASH_SALT` | Ya | String acak panjang untuk hash IP pelapor guna rate limiting tanpa menyimpan IP asli. |
| `BREVO_API_KEY` | Opsional | API key Brevo (Sendinblue) untuk email notifikasi pelapor. |
| `EMAIL_FROM_ADDRESS` | Opsional | Email pengirim yang sudah diverifikasi di akun Brevo Anda. |
| `EMAIL_FROM_NAME` | Opsional | Nama pengirim (default: `Perpustakaan Daerah Kabupaten Bangkalan`). |
| `NEXT_PUBLIC_RECAPTCHA_SITE_KEY` | Opsional | Kunci situs Google reCAPTCHA v2/v3 untuk formulir publik. |
| `RECAPTCHA_SECRET_KEY` | Opsional | Kunci rahasia server Google reCAPTCHA untuk validasi `siteverify`. |

> **Tips Menghasilkan IP_HASH_SALT yang Aman:**
> ```bash
> node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
> ```

---

## Struktur Database & Migrasi

Jalankan skrip migrasi SQL berikut secara berurutan di **Supabase SQL Editor**:

1. `supabase/migrations/001_init.sql` — Tabel utama: `locations`, `categories`, `staff_profiles`, `complaints`, `complaint_photos`, `complaint_status_logs`, `notifications`, serta inisialisasi RLS.
2. `supabase/migrations/002_email_dan_akun.sql` — Index unik idempotensi notifikasi, tabel `staff_audit_logs`, tabel `ticket_track_logs`, dan kolom role admin/petugas.
3. `supabase/migrations/003_saran_kategori.sql` — Data pendukung fitur saran kategori.
4. `supabase/migrations/004_sarpras_sort_order.sql` — Kolom `sort_order` untuk pengurutan lokasi dan kategori.
5. `supabase/migrations/005_fk_on_delete_set_null.sql` — Memastikan penghapusan akun Auth tidak terblokir oleh log historis (`on delete set null`).
6. `supabase/seed.sql` *(Opsional)* — Data awal representatif lokasi dan kategori sarana prasarana.

### Konfigurasi Storage Supabase
Di dashboard Supabase:
1. Buka menu **Storage** → buat bucket baru bernama `bukti`.
2. Pastikan opsi **Public bucket = OFF** (private bucket).
3. Foto dan video hanya diakses melalui *signed URL* bertenggat waktu yang dibuat aman di sisi server.

---

## Pembuatan Akun Administrator Pertama

Untuk membuat akun administrator awal agar dapat login ke dashboard:

```bash
npm run create-admin -- <email> <password> "<nama>"
```
Contoh: `npm run create-admin -- admin@perpus.go.id KataSandiAman1 "Admin Sarpras"`.

---

## Menjalankan Aplikasi

### Mode Pengembangan (Development)
```bash
npm run dev
```
Buka browser di [http://localhost:3000](http://localhost:3000).

### Mode Produksi (Production Build)
```bash
npm run build
npm run start
```

---

## Pengujian Otomatis (Testing)

Proyek ini dilengkapi rangkaian pengujian unit dan keamanan menggunakan **Vitest**:

```bash
# Menjalankan seluruh pengujian
npm test

# Menjalankan pengujian classifier saran kategori
npm run test:classifier
```

Seluruh pengujian mencakup:
- Skema validasi Zod & perlindungan injeksi
- Verifikasi magic bytes berkas unggahan foto (JPEG, PNG, WEBP)
- State machine transisi status pengaduan
- Idempotensi notifikasi email & constraint status DB (`pending`, `terkirim`, `gagal`)
- Verifikasi proteksi server Google reCAPTCHA
- Verifikasi Content-Security-Policy (CSP) dengan nonce dinamis
- Perhitungan agregasi laporan rekapitulasi pimpinan
- Isolasi privasi data pelapor pada rute pelacakan tiket

---

## Arsitektur Keamanan

1. **Row Level Security (RLS)** diaktifkan pada semua tabel PostgreSQL. Akses publik ditutup sepenuhnya; seluruh interaksi basis data dikawal oleh server actions dengan Service Role Key di lingkungan terisolasi (`import "server-only"`).
2. **Content-Security-Policy (CSP)** diterapkan via `src/proxy.ts` (konvensi Next.js 16+) menggunakan nonce kriptografis unik per-permintaan.
3. **Deteksi Berkas Sejati (Magic Bytes)** memeriksa 12 byte pertama berkas gambar sebelum disimpan untuk mencegah penyamaran skrip/webshell.
4. **Anti-Enumerasi Tiket**: Format tiket `PGD-YYYYMMDD-XXXXXX` menggunakan 3 byte acak kriptografis (16 juta kombinasi per hari) dengan proteksi pembatasan laju (*rate limiting* 30 pencarian/jam per IP-hash).
5. **Anti-Brute Force Login**: Penguncian akun otomatis selama 15 menit setelah 5 kali kesalahan kata sandi berturut-turut.

---

## Struktur Direktori

```
sigap-sarpras/
├── public/                 # Aset statis & logo
├── scripts/                # Skrip administratif (create-admin.ts)
├── src/
│   ├── app/                # Next.js App Router
│   │   ├── api/            # API Route (suggest-category)
│   │   ├── dashboard/      # Dashboard petugas
│   │   │   ├── akun/       # Manajemen akun petugas (Admin)
│   │   │   ├── sarpras/    # Manajemen lokasi & kategori (Admin)
│   │   │   ├── kategori/   # Rute pintas kategori
│   │   │   ├── lokasi/     # Rute pintas lokasi
│   │   │   └── rekapitulasi/# Laporan rekapitulasi pimpinan
│   │   ├── login/          # Halaman masuk petugas
│   │   ├── actions.ts      # Server actions publik (lapor & lacak)
│   │   ├── home-client.tsx # Komponen klien portal publik
│   │   ├── layout.tsx      # Root layout & pemuatan font
│   │   └── page.tsx        # Entry portal publik warga (meneruskan CSP nonce)
│   ├── components/         # Komponen UI bersama
│   ├── lib/                # Utilitas (auth, email, supabase, validation, recaptcha)
│   └── proxy.ts            # Edge proxy & CSP generator dengan nonce
├── supabase/               # Berkas migrasi skema SQL & data seed
└── tests/                  # Rangkaian tes Vitest
```

---

*Dikembangkan untuk Dinas Perpustakaan dan Kearsipan Kabupaten Bangkalan.*
