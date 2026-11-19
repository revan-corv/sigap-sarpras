-- 003_saran_kategori.sql: Tambah kolom saran kategori otomatis untuk petugas
-- Perpustakaan Daerah Kabupaten Bangkalan
-- CATATAN: Jalankan file migrasi ini secara manual di Supabase SQL Editor.
-- Jangan jalankan otomatis pada saat deployment aplikasi.

-- ─────────────────────────────────────────
-- 1. Tambah kolom saran kategori pada tabel complaints
-- ─────────────────────────────────────────
alter table complaints
  add column if not exists category_suggested text,
  add column if not exists category_model_version text,
  add column if not exists category_suggestion_hit boolean;

comment on column complaints.category_suggested is 'Label saran kategori teratas (#1) yang dihasilkan model ML saat petugas mengelola tiket';
comment on column complaints.category_model_version is 'Versi model ML yang digunakan untuk membuat saran (mis. tfidf-lr-v1)';
comment on column complaints.category_suggestion_hit is 'Apakah kategori akhir yang dipilih petugas sesuai dengan saran teratas (#1)';

-- ─────────────────────────────────────────
-- 2. Kebijakan Row Level Security (RLS)
-- ─────────────────────────────────────────
-- Tabel complaints telah memiliki RLS aktif (alter table complaints enable row level security).
-- Tidak ada kebijakan (policy) SELECT atau UPDATE untuk peran anon (publik) pada kolom-kolom ini.
--
-- Akses terhadap kolom ini:
-- - Pelapor publik anonim (via trackTicket): Hanya dapat membaca kolom publik (ticket_code, status, lokasi, dll.)
--   dan sama sekali tidak memiliki akses ke category_suggested, category_model_version, maupun category_suggestion_hit.
-- - Petugas terautentikasi: Dibaca dan diperbarui murni melalui Server Action / API backend menggunakan
--   Supabase service role client setelah validasi sesi via getStaffSession().
--
-- Untuk memverifikasi status RLS:
-- select tablename, rowsecurity from pg_tables where schemaname = 'public' and tablename = 'complaints';
