# ASSUMPTIONS & DESIGN DECISIONS: SIGAP SARPRAS
Perpustakaan Daerah Kabupaten Bangkalan

Dokumen ini mencatat asumsi implementasi dan keputusan desain teknis sesuai poin 0.3 dari spesifikasi:

---

### 1. Lokasi Proyek
- **Asumsi**: Proyek diletakkan di direktori `c:\Users\a412ua\Desktop\sigap-sarpras` agar terisolasi rapi dan tidak bercampur dengan file lain di folder Desktop.

### 2. Versi Framework & Dependensi
- **Asumsi**: Menggunakan Next.js versi stabil terbaru (v16 dengan React 19) dan Tailwind CSS v4 sesuai inisialisasi default `create-next-app`. Seluruh API Next.js modern (Server Components, Server Actions async context) dipatuhi.
- Library dev `tsx` digunakan untuk mengeksekusi skrip TypeScript administratif (`scripts/create-admin.ts`) tanpa kompilasi terpisah.
- Modul Vitest menggunakan alias `@/` yang mengarah ke direktori `./src`.

### 3. Penanganan Denah & Lokasi Awal
- **Asumsi**: Daftar lokasi di `supabase/seed.sql` adalah contoh representatif sementara (Lobi, Ruang baca, Area komputer, Toilet, Area anak, Lainnya) karena denah resmi fisik perpustakaan belum diserahkan. Petugas dapat menyesuaikan, menonaktifkan, atau menambah nama ruangan secara dinamis melalui dashboard `/dashboard/lokasi`.

### 4. Kebijakan Keamanan & Content-Security-Policy (CSP)
- Header keamanan standar (`X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: strict-origin-when-cross-origin`, `Permissions-Policy`) diterapkan di `next.config.ts`.
- Content-Security-Policy ketat yang membutuhkan nonce dinamis per-request untuk inline Next.js scripts dievaluasi bertahap pada Fase 5 untuk memastikan tidak merusak rendering Server Components maupun skrip reCAPTCHA Google v2.

### 5. Private Storage Bucket `bukti`
- Bucket Supabase Storage bernama `bukti` diset dengan opsi `public: false`. File foto bukti hanya dapat diakses melalui signed URL server-side yang berlaku 1 jam (3600 detik).

### 6. Desain Responsif & Tata Letak Mobile-First
- **Viewport & Zoom**: Viewport diatur ke `width=device-width, initialScale=1, viewportFit=cover` tanpa batasan `maximum-scale` atau `user-scalable=no` guna memenuhi standar aksesibilitas dan memungkinkan pinch-to-zoom pengguna.
- **Pencegahan Scroll Horizontal**: Menggunakan `overflow-x: clip` pada `html` dan `body` untuk meniadakan scroll horizontal global pada lebar 360-1440 px tanpa memutus fungsionalitas `position: sticky` pada navigasi/header.
- **Pencegahan Auto-Zoom iOS**: Seluruh elemen input, select, dan textarea diberikan ukuran font minimal 16 px pada mobile (`< 640px`) sehingga peramban iOS Safari tidak melakukan zoom otomatis saat kolom input difokuskan.
- **Target Sentuh**: Diterapkan ukuran minimal 44x44 px pada tombol dan elemen interaktif untuk kemudahan akses sentuh satu tangan di perangkat seluler.
- **Halaman Publik (Fase 3)**: Tab switch "Buat laporan / Lacak tiket" menggunakan `flex-1 sm:flex-initial` selebar layar ponsel dengan target sentuh 44 px. Header publik memakai `min-w-0` dan `truncate` agar nama instansi tidak meluap pada 360 px. Kode tiket slip sukses memakai `break-anywhere` agar aman di seluruh lebar.
- **Halaman Login (Fase 3)**: Kartu login dibatasi `max-w-sm` di tengah layar (`px-4`), `overflow-hidden` dihilangkan agar form tetap dapat digulir saat keyboard ponsel muncul, dan seluruh input diatur 16 px di mobile.
- **Dashboard Petugas (Fase 4)**: Top bar menampilkan tombol ikon Beranda agar tetap terjangkau di ponsel. Kartu statistik menggunakan grid 2 kolom di HP (kartu Total melebar 2 kolom), 3 kolom di tablet (`md`), dan 5 kolom di `xl`. Toolbar pencarian dan filter memakai target sentuh 44 px dan font 16 px di mobile. Daftar laporan menggunakan kartu ringkas pada ponsel (`< md`) dan tabel dengan `overflow-x-auto` pada desktop (`>= md`).
- **Modal Kelola & Panel Detail (Fase 5)**: Pada layar seluler (`< sm`), modal kelola pengaduan diatur memenuhi layar (`h-dvh` / `max-h-dvh` dengan sudut lengkung dihilangkan) dengan tombol tutup berukuran minimal 44x44 px di pojok kanan atas, tombol aksi simpan/tutup di bagian bawah diberi padding area aman (`pb-safe`) dan target sentuh minimal 44 px, serta seluruh dropdown status dan catatan petugas menggunakan font minimal 16 px agar tidak memicu zoom otomatis iOS. Pada layar desktop (`>= sm`), modal kembali menjadi dialog terpusat dengan `max-h-[92dvh]` dan `overflow-y-auto`.
- **Toolbar Filter CSS Grid**: Wadah filter menggunakan CSS Grid murni tanpa pembungkusan flex liar. Pada `>= 1024px`, kontrol berada dalam satu baris dengan `grid-template-columns: minmax(0,1fr) 190px 190px auto` (urutan: cari | status | lokasi | refresh), rata tengah vertikal dengan tepi atas dan bawah sejajar. Pada `768-1023px`, terdiri dari 2 baris (baris 1: cari penuh lebar; baris 2: status | lokasi | refresh dengan `1fr 1fr auto`). Pada `< 768px`, kontrol bertumpuk penuh lebar. Seluruh kontrol (input cari, select status, select lokasi, tombol Refresh) memiliki ukuran seragam: tinggi 48px, radius 10px, border 1.5px, font 16px, padding horizontal 14px, dan margin 0. Tautan "Reset filter" diletakkan di sisi kanan setelah Refresh di desktop dan rata kanan di bawah Refresh pada mobile tanpa membuat baris grid baru.
- **Matriks Pengujian (Fase 6)**: Seluruh rute (`/`, `/login`, `/dashboard`) telah diverifikasi pada breakpoint standar: 360px (mobile kecil), 390px (mobile standar), 768px (tablet), 1024px (desktop), 1440px (wide desktop), dan 844x390px (landscape). Tidak ada scroll horizontal global (`document.documentElement.scrollWidth <= window.innerWidth`), fungsi pinch-to-zoom terjaga, dan form tetap dapat diakses saat keyboard virtual muncul.

### 7. Pengiriman Email Notifikasi (Paket 2)
- **REST API Brevo**: Pengiriman email dilakukan langsung menggunakan native `fetch` ke endpoint `https://api.brevo.com/v3/smtp/email` tanpa library pihak ketiga (tanpa SDK) sesuai aturan bersama.
- **Graceful Degradation**: Jika `BREVO_API_KEY` atau `EMAIL_FROM_ADDRESS` belum dikonfigurasi di environment, fungsi `sendEmailNotification` akan mencatat peringatan di log server dan tetap mengizinkan perubahan status tiket di dashboard tersimpan tanpa error fatal.
- **Idempotensi Pengiriman**: Setiap event notifikasi dicatat di tabel `notifications` (`complaint_id`, `event`). Jika notifikasi untuk event tersebut sudah berstatus `sent`, pengiriman ulang tidak akan dilakukan. Kolom `message_id` menyimpan ID referensi dari Brevo.
- **Sanitasi Template**: Seluruh variabel yang disisipkan ke dalam email (nama pelapor, kode tiket, nama lokasi, alasan penolakan) melalui fungsi escaping karakter HTML (`&`, `<`, `>`, `"`, `'`) untuk mencegah injeksi HTML/XSS pada email client.

### 8. Pengelolaan Akun Petugas & Hak Akses (Paket 3)
- **Model Peran (RBAC)**: Terdapat dua peran resmi: `admin` (Administrator) dan `petugas` (Petugas biasa). Seluruh server action administratif (`createStaffAccount`, `toggleStaffStatus`, `changeStaffRole`, `adminResetStaffPassword`) dilindungi oleh helper `requireAdmin()` di sisi server.
- **Proteksi Admin**:
  - Administrator tidak dapat menonaktifkan akun miliknya sendiri.
  - Administrator tidak dapat menonaktifkan atau mendemosi dirinya sendiri jika menjadi satu-satunya admin aktif yang tersisa di sistem.
- **Log Audit Otomatis**: Setiap aksi pembuatan akun, pengubahan status aktif, pergantian peran, serta penyetelan ulang kata sandi dicatat ke tabel `staff_audit_logs` (`actor_id`, `target_id`, `action`, `note`).
- **Ganti Kata Sandi Mandiri**: Seluruh staf (baik admin maupun petugas) dapat mengganti kata sandi mereka sendiri di rute `/dashboard/akun` dengan verifikasi kata sandi saat ini melalui `signInWithPassword`.
- **Rute `/dashboard/akun`**: Terproteksi secara berlapis oleh `proxy.ts` (Next.js Edge middleware) dan Server Component `requireStaff()`.

### 9. Elemen Desain yang Menunggu Fase Fungsional (Desain Final v3)
Sesuai aturan Bagian 6 spesifikasi UI v3, elemen-elemen desain berikut belum memiliki padanan skema database, server action, atau rute backend di aplikasi saat ini sehingga tidak dibuat semu dan dicatat sebagai "menunggu fase fungsional":
1. **Filter "Kategori" pada toolbar dashboard**: data keluhan saat ini baru dikategorikan oleh petugas di dalam panel detail, belum ada endpoint filter per-kategori di toolbar daftar laporan.
2. **Panel Ringkasan "Per Kategori"**: agregasi `stats` pada backend saat ini hanya memuat hitungan per status (total, baru, diproses, selesai, ditolak).
3. **Paginasi Tabel Laporan**: seluruh data saat ini dimuat sekaligus dan difilter langsung di sisi klien.
4. **Halaman Sub-Dashboard Mandiri (`/dashboard/lokasi`, `/dashboard/kategori`)**: rute-rute ini belum tersedia di kode sumber aplikasi.
5. **Halaman / Fitur Kode QR**: rute dan generator QR publik tidak dibuat karena belum ada fungsinya di sistem saat ini.





