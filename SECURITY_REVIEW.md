# SECURITY_REVIEW.md — SIGAP SARPRAS
Audit Paket 1A · 26 Oktober 2026 · Dibuat AI, perlu verifikasi manual pemilik

---

## A. TABEL TEMUAN

| No | Area | Temuan | Tingkat | File / Baris | Perbaikan yang diusulkan | Status |
|----|------|--------|---------|--------------|--------------------------|--------|
| 1 | Data publik | `trackTicket` mengembalikan `reporterName`, `reporterArea`, `description`, `adminNote`, `category` ke klien publik — data pelapor bisa dibaca siapa saja yang menebak kode tiket | **Kritis** | `src/app/actions.ts:190-202, 255-270` | Hapus kolom pribadi dari tipe `PublicTicketView` dan dari query; kembalikan hanya: `ticketCode`, `status`, `location`, `createdAt`, `updatedAt`, `rejectionReason` | ✅ 1B |
| 2 | Kode tiket | Format `SGP-YYYYMM-XXXX` dihasilkan dari `Math.random()` 4 digit (9.000 kemungkinan/bulan) — mudah dienumerasi dengan skrip sederhana | **Kritis** | `src/app/actions.ts:19-38` | Ganti ke `PGD-YYYYMMDD-XXXXXX` dengan `crypto.randomBytes(3).toString('hex')` (6 hex ~16 juta kemungkinan/hari); gunakan tanggal WIB | ✅ 1B |
| 3 | Unggahan foto | Tidak ada pengecekan **magic bytes** di server; ekstensi diambil dari nama file klien; file webshell `.php` yang diubah nama ke `.jpg` diterima | **Kritis** | `src/app/actions.ts:153, 350` | Cek 12 byte pertama buffer: JPEG (`FF D8 FF`), PNG (`89 50 4E 47`), WEBP (`52494646....57454250`). Tolak jika tidak cocok. Abaikan ekstensi dan Content-Type dari klien | ✅ 1B |
| 4 | Salt hardcoded | `IP_HASH_SALT` punya nilai default hardcoded `"sigap-sarpras-default-salt"` — jika env tidak diisi, aplikasi tetap jalan dengan salt lemah | **Tinggi** | `src/app/actions.ts:50` | Hapus nilai default; jika env kosong, lempar error dan tolak `submitComplaint` dengan respons 500 | ✅ 1B |
| 5 | Transisi status | Tidak ada validasi urutan status di server — bisa `baru→selesai` langsung | **Tinggi** | `src/app/dashboard/actions.ts:311-428` | Peta transisi valid: `baru→{diproses,ditolak}`, `diproses→{selesai,ditolak}`, `selesai` dan `ditolak` final | ✅ 1B |
| 6 | Dropdown status | `newStatus` diinisialisasi `"diproses"` untuk tiket `"baru"` — klik "Simpan" tanpa pilihan eksplisit mengubah status secara tidak sengaja | **Tinggi** | `src/app/dashboard/dashboard-client.tsx:85` | Inisialisasi `newStatus` dengan status tiket **saat ini** (`complaint.status`); tombol "Simpan" hanya aktif jika status benar-benar berubah | ✅ 1B |
| 7 | Rate limit lacak | `trackTicket` tidak memiliki rate limit — penyerang dapat mengenumerasi jutaan kode tiket | **Tinggi** | `src/app/actions.ts:204-271` | Rate limit 30 percobaan/jam per IP-hash; respons identik untuk "tidak ditemukan" dan "format salah" | ✅ 1B |
| 8 | Validasi input | Validasi server hanya cek kehadiran nilai, tidak memakai Zod: tidak ada batas panjang, tidak ada validasi format HP/email, `locationId` tidak divalidasi terhadap database | **Tinggi** | `src/app/actions.ts:103-109` | Zod schema: nama 2-100; wilayah 2-100; HP digit/spasi/+/- 8-20; email valid maks 100; keluhan 10-2000; `locationId` harus ada dan `is_active = true` | ✅ 1B |
| 9 | Ukuran foto server | Batas 3 MB hanya di sisi klien; tidak ada validasi ukuran di server action sebelum `arrayBuffer()` | **Tinggi** | `src/app/actions.ts:152`, `src/app/page.tsx:70` | Periksa `photoFile.size > 3*1024*1024` di server sebelum `arrayBuffer()`; tolak jika melebihi | ✅ 1B |
| 10 | Rate limit submit | Rate limit 3/hari (seharusnya 5/jam); ketika `ipHash` null, rate limiting dilewati sepenuhnya | **Sedang** | `src/app/actions.ts:112-126` | Ubah ke 5/jam; jika IP tidak bisa ditentukan, tolak submission | ✅ 1B |
| 11 | Honeypot | Tidak ada honeypot di formulir publik | **Sedang** | `src/app/page.tsx` | Field tersembunyi (CSS `display:none`) yang harus kosong; jika terisi tolak diam-diam | ✅ 1B |
| 12 | Pesan error login | Pesan bocorkan hitungan: `"Sisa percobaan: 2 kali"` — membantu brute force | **Sedang** | `src/lib/auth.ts:154` | Ganti ke `"Email atau kata sandi salah."` tanpa hitungan | ✅ 1B |
| 13 | Error DB ke klien | `` `Gagal memperbarui status: ${updateErr.message}` `` — membocorkan detail error database | **Sedang** | `src/app/dashboard/actions.ts:396` | Catat di `console.error`; kembalikan pesan generik ke klien | ✅ 1B |
| 14 | Nama file foto | Ekstensi dari nama file klien bisa berisi karakter berbahaya; nama tidak menggunakan UUID | **Sedang** | `src/app/actions.ts:153, 350-351` | Gunakan `${complaint_id}/${crypto.randomUUID()}.{ext_dari_magic}` | ✅ 1B |
| 15 | CSP | Tidak ada Content-Security-Policy header | **Sedang** | `src/proxy.ts`, `src/middleware.ts` | Implementasikan CSP dengan nonce dinamis per-request Next.js dan izin reCAPTCHA & Supabase | ✅ Selesai |
| 16 | Zod rentan | `zod < 4.6.6` memiliki kerentanan **tinggi** (GHSA-mrhx-c7xc-m3w5): DoS via memory exhaustion | **Sedang** | `package.json:21` | `npm install zod@latest` | ✅ 1B |
| 17 | Middleware | Tidak ada `middleware.ts` — perlindungan dashboard hanya dari Server Component | **Rendah** | `src/` (tidak ada file) | Tambahkan `src/middleware.ts` untuk proteksi berlapis pada `/dashboard/*` | ✅ 1B |
| 18 | Font mismatch | `layout.tsx` memuat Geist; `globals.css` mereferensikan `--font-plus-jakarta` dan `--font-courier-prime` yang tidak didefinisikan | **Rendah** | `src/app/layout.tsx:5-13`, `src/app/globals.css:35-36` | Muat `Plus_Jakarta_Sans` dan `Courier_Prime` di layout, atau sesuaikan `globals.css` | ✅ 1B |
| 19 | Library tak terpakai | `qrcode` dan `@types/qrcode` terpasang tapi tidak diimpor di manapun | **Rendah** | `package.json:17` | `npm uninstall qrcode @types/qrcode` | ✅ 1B |

---

## B. HAL YANG SUDAH BENAR ✅

| # | Area | Detail |
|---|------|--------|
| 1 | Service role key | `supabase.ts` memakai `import "server-only"` — key tidak bisa bocor ke bundle klien |
| 2 | Auth method | `getStaffSession()` menggunakan `auth.getUser()` (verifikasi ke server Supabase), bukan `getSession()` |
| 3 | Profil aktif | `getStaffSession()` memeriksa `staff_profiles.is_active = true` |
| 4 | Guard server action | Semua server action petugas memanggil `getStaffSession()` |
| 5 | Redirect tanpa login | `dashboard/page.tsx` redirect ke `/login` jika tidak ada sesi |
| 6 | Lockout login | Lockout 15 menit setelah 5 kegagalan; counter di-reset saat sukses |
| 7 | Akun nonaktif | Login ditolak dengan pesan jelas jika `is_active = false` |
| 8 | RLS aktif | Semua tabel mengaktifkan RLS di migrasi `001_init.sql` |
| 9 | Header keamanan | `X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy`, `Permissions-Policy` di `next.config.ts` |
| 10 | devIndicators | `devIndicators: false` ✅ |
| 11 | Body size limit | `serverActions.bodySizeLimit: "3mb"` ✅ |
| 12 | .env di gitignore | `.env*` ada di `.gitignore`; `.env.example` tidak memuat nilai asli |
| 13 | Tidak ada XSS | Tidak ada `dangerouslySetInnerHTML`; React meng-escape output |
| 14 | Signed URL foto | Foto diakses via signed URL 1 jam dibuat di server |
| 15 | Constraint DB | `constraint rejection_requires_reason` memastikan alasan wajib saat status `ditolak` |
| 16 | Status log | `complaint_status_logs` diisi untuk setiap perubahan status dengan `changed_by` |
| 17 | Hash IP | IP di-hash SHA-256 sebelum disimpan — IP asli tidak tersimpan di database |
| 18 | Error login generik | Login mengembalikan pesan generik untuk user yang tidak ada di profil |
| 19 | Password tidak bocor | Respons server action tidak pernah menyertakan data password |
| 20 | SQL injection | Semua query menggunakan Supabase client dengan parameter — tidak ada string concatenation |

---

## C. PEMETAAN KE LIMA RISIKO ANALISIS RISIKO

### Risiko 1: Penyisipan konten judi online / defacement
| | |
|---|---|
| **Kontrol yang ada** | React escape output otomatis; `X-Frame-Options: DENY`; RLS di semua tabel; Content-Security-Policy (CSP) ketat dengan cryptographic nonce per-request (`src/proxy.ts`); validasi input ketat dengan Zod |
| **Celah saat ini** | Tidak ada |
| **Sisa risiko** | **Sangat Rendah** — CSP dengan nonce dinamis mencegah eksekusi skrip inline ilegal atau injeksi pihak ketiga |

### Risiko 2: SQL Injection
| | |
|---|---|
| **Kontrol yang ada** | Supabase JS client dengan parameter terikat di seluruh kode; RLS aktif |
| **Celah saat ini** | Tidak ada (query sudah parameterized) |
| **Sisa risiko** | **Rendah** — Supabase client parameterizes secara default; risiko SQL injection langsung sangat kecil |

### Risiko 3: Brute force akun admin
| | |
|---|---|
| **Kontrol yang ada** | Lockout 15 menit setelah 5 kegagalan; `getUser()` bukan `getSession()`; `is_active` dicek |
| **Celah saat ini** | Pesan error bocorkan hitungan percobaan (Temuan 12); tidak ada middleware (Temuan 17) |
| **Sisa risiko** | **Rendah-Sedang** — Mekanisme lockout sudah ada; info hitungan sedikit membantu penyerang |

### Risiko 4: Unggah webshell
| | |
|---|---|
| **Kontrol yang ada** | File disimpan di Supabase Storage (tidak dieksekusi); bucket diset private; signed URL 1 jam |
| **Celah saat ini** | **Tidak ada pengecekan magic bytes** (Temuan 3, Kritis); ekstensi dari klien; nama tidak diacak (Temuan 14) |
| **Sisa risiko** | **Tinggi saat ini** — File `.php` berganti nama `.jpg` diterima; meski Supabase Storage tidak mengeksekusi skrip, file berbahaya tersimpan dan dapat dibagikan via signed URL |

### Risiko 5: Pergerakan lateral (akses data lintas pelapor)
| | |
|---|---|
| **Kontrol yang ada** | RLS di semua tabel; `getStaffSession()` di setiap server action; satu level akses (semua petugas aktif setara) |
| **Celah saat ini** | `trackTicket` mengembalikan data pribadi pelapor (Temuan 1, **Kritis**); kode tiket mudah dienumerasi (Temuan 2, **Kritis**) |
| **Sisa risiko** | **Tinggi saat ini** — Siapapun yang menebak kode tiket dapat membaca nama, wilayah, deskripsi, dan catatan laporan pelapor lain |

---

## D. DAFTAR PEMERIKSAAN MANUAL PEMILIK

Hal-hal berikut **tidak bisa diverifikasi oleh AI** dan harus dilakukan pemilik secara langsung:

- [ ] **Supabase Auth**: nonaktifkan pendaftaran pengguna baru — Authentication > Providers/Settings > matikan "Allow new users to sign up"
- [ ] **RLS**: verifikasi di Supabase Table Editor bahwa tidak ada policy `FOR SELECT USING (true)` atau sejenis di tabel manapun
- [ ] **Bucket `bukti`**: di Supabase Storage → Buckets → `bukti` → Settings → pastikan **Public bucket = OFF**
- [ ] **Rotasi `SUPABASE_SERVICE_ROLE_KEY`**: jika key pernah dibagikan atau masuk arsip/zip — rotasi di Supabase Project Settings → API, perbarui `.env.local` dan variabel di hosting
- [ ] **Rotasi `IP_HASH_SALT`**: hasilkan string acak panjang: `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"` — perbarui di `.env.local` dan hosting
- [ ] **Password petugas**: pastikan semua akun petugas menggunakan password kuat dan unik; ganti password awal jika belum
- [ ] **Scan riwayat Git**: pastikan tidak ada secret yang pernah ter-commit: `git log --all --oneline` dan `git show HEAD~5:.env.local` (sesuaikan)
- [ ] **Verifikasi npm audit**: jalankan `npm audit` dan update Zod: `npm install zod@latest`

---

*Laporan ini dibuat berdasarkan analisis kode statis. Pentest dinamis dan verifikasi konfigurasi Supabase harus dilakukan secara terpisah.*
