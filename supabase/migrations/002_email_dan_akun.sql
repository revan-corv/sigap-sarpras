-- 002_email_dan_akun.sql: Fitur email notifikasi + kelola akun petugas + keamanan
-- Perpustakaan Daerah Kabupaten Bangkalan
-- Jalankan di Supabase SQL Editor (bukan otomatis oleh aplikasi).

-- ─────────────────────────────────────────
-- 1. Index unik pada tabel notifications
--    (idempotency: satu event per tiket, tidak duplikat)
-- ─────────────────────────────────────────
-- Bersihkan duplikat data lama jika ada sebelum membuat index unik
delete from notifications a
using notifications b
where a.complaint_id = b.complaint_id
  and a.event = b.event
  and a.id < b.id;

create unique index if not exists notifications_complaint_event_unique
  on notifications (complaint_id, event);

-- ─────────────────────────────────────────
-- 2. Tabel log audit akun petugas
--    (untuk Paket 3: kelola akun)
-- ─────────────────────────────────────────
create table if not exists staff_audit_logs (
  id bigserial primary key,
  actor_id uuid references auth.users(id),          -- petugas yang melakukan tindakan
  target_id uuid references auth.users(id),          -- akun yang ditindak (null = aksi sistem)
  action text not null,                              -- 'create', 'disable', 'enable', 'reset_password', 'change_password'
  note text,                                         -- keterangan opsional
  created_at timestamptz not null default now()
);
alter table staff_audit_logs enable row level security;
-- Tidak ada policy publik: hanya service role yang bisa mengakses.

-- ─────────────────────────────────────────
-- 3. Tabel rate limiting untuk lacak tiket
--    (Paket 1B: maks 30 lacak per jam per IP-hash)
-- ─────────────────────────────────────────
create table if not exists ticket_track_logs (
  id bigserial primary key,
  ip_hash text not null,
  attempted_at timestamptz not null default now()
);

create index if not exists ticket_track_logs_ip_hash_time
  on ticket_track_logs (ip_hash, attempted_at);

alter table ticket_track_logs enable row level security;
-- Tidak ada policy publik: hanya service role yang bisa mengakses.

-- ─────────────────────────────────────────
-- 4. Kolom role pada staff_profiles
--    (untuk Paket 3: pembeda admin vs petugas biasa)
-- ─────────────────────────────────────────
alter table staff_profiles
  add column if not exists role text not null default 'petugas'
    check (role in ('admin', 'petugas'));

-- Pastikan akun staf terdaftar pertama menjadi 'admin' agar dapat mengakses kelola akun
update staff_profiles
  set role = 'admin'
  where id in (
    select id from staff_profiles order by created_at asc limit 1
  );

-- ─────────────────────────────────────────
-- 5. Kolom email_confirmed di notifications
--    (idempotency flag untuk pengiriman email Paket 2)
-- ─────────────────────────────────────────
alter table notifications
  add column if not exists message_id text;          -- ID pesan dari Brevo (untuk resend check)

-- ─────────────────────────────────────────
-- Pembersihan otomatis ticket_track_logs
-- (opsional: jalankan manual atau buat pg_cron jika tersedia)
-- ─────────────────────────────────────────
-- delete from ticket_track_logs where attempted_at < now() - interval '24 hours';
