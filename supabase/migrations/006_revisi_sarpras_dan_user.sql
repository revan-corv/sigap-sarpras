-- 006_revisi_sarpras_dan_user.sql:
-- 1. Tabel user_profiles untuk akun pelapor (registrasi mandiri)
-- 2. Pemisahan jenis Sarana vs Prasarana pada complaints dan categories
-- 3. Kolom nama petugas yang menangani (handler_name) pada complaints
-- 4. Foto proses perbaikan ('bukti_proses') pada complaint_photos
-- Jalankan di Supabase SQL Editor.

-- ─────────────────────────────────────────
-- 1. Tabel user_profiles (pelapor terdaftar)
-- ─────────────────────────────────────────
create table if not exists user_profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  email text not null unique,
  full_name text not null,
  area text not null default '',
  phone text not null default '',
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);

alter table user_profiles enable row level security;
-- Tidak ada policy publik: semua akses lewat service role key di server.

-- ─────────────────────────────────────────
-- 2. Kolom tambahan pada complaints
-- ─────────────────────────────────────────
alter table complaints
  add column if not exists user_id uuid references auth.users(id) on delete set null;

alter table complaints
  add column if not exists sarpras_type text not null default 'sarana';

alter table complaints
  drop constraint if exists complaints_sarpras_type_check,
  add constraint complaints_sarpras_type_check
    check (sarpras_type in ('sarana', 'prasarana'));

alter table complaints
  add column if not exists handler_name text;

create index if not exists idx_complaints_sarpras_type
  on complaints (sarpras_type, created_at desc);

create index if not exists idx_complaints_user_id
  on complaints (user_id, created_at desc);

-- ─────────────────────────────────────────
-- 3. Penanda sarana vs prasarana pada categories
-- ─────────────────────────────────────────
alter table categories
  add column if not exists sarpras_type text not null default 'both';

alter table categories
  drop constraint if exists categories_sarpras_type_check,
  add constraint categories_sarpras_type_check
    check (sarpras_type in ('sarana', 'prasarana', 'both'));

update categories set sarpras_type = 'sarana'
  where name in ('AC / pendingin', 'Meja & kursi', 'WiFi / internet', 'Penerangan')
    and sarpras_type = 'both';

update categories set sarpras_type = 'prasarana'
  where name in ('Toilet & kebersihan')
    and sarpras_type = 'both';

insert into categories (name, is_active, sarpras_type) values
  ('Bangunan & ruangan', true, 'prasarana'),
  ('Area parkir & luar gedung', true, 'prasarana')
on conflict (name) do nothing;

-- ─────────────────────────────────────────
-- 4. Perluas photo_type pada complaint_photos untuk foto proses perbaikan
-- ─────────────────────────────────────────
alter table complaint_photos
  drop constraint if exists complaint_photos_photo_type_check;

alter table complaint_photos
  add constraint complaint_photos_photo_type_check
    check (photo_type in ('bukti_awal', 'bukti_proses', 'bukti_selesai'));
