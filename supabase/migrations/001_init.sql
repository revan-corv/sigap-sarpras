-- 001_init.sql: Inisialisasi Skema Database SIGAP SARPRAS
-- Perpustakaan Daerah Kabupaten Bangkalan

create type complaint_status as enum ('baru','diproses','selesai','ditolak');

create table locations (
  id serial primary key,
  name text not null unique,
  floor text,
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);

create table categories (
  id serial primary key,
  name text not null unique,
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);

create table staff_profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  email text not null unique,
  full_name text not null,
  is_active boolean not null default true,
  failed_login_count int not null default 0,
  locked_until timestamptz,
  created_at timestamptz not null default now()
);

create table complaints (
  id bigserial primary key,
  ticket_code text not null unique,
  reporter_name text not null,
  reporter_area text not null,            -- wilayah umum, BUKAN alamat detail
  reporter_contact text not null,         -- no. HP
  reporter_email text not null,
  location_id int not null references locations(id),
  description text not null,              -- keluhan bebas dari pelapor
  category_id int references categories(id),   -- NULL saat submit, diisi petugas
  status complaint_status not null default 'baru',
  rejection_reason text,
  submitter_ip_hash text,                 -- untuk rate limiting, hasil hash, bukan IP asli
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  resolved_at timestamptz,
  constraint rejection_requires_reason check (status <> 'ditolak' or rejection_reason is not null)
);
create index on complaints (status, created_at desc);
create index on complaints (submitter_ip_hash, created_at);

create table complaint_photos (
  id bigserial primary key,
  complaint_id bigint not null references complaints(id) on delete cascade,
  photo_path text not null,
  photo_type text not null check (photo_type in ('bukti_awal','bukti_selesai')),
  uploaded_at timestamptz not null default now()
);

create table complaint_status_logs (
  id bigserial primary key,
  complaint_id bigint not null references complaints(id) on delete cascade,
  status_before complaint_status,
  status_after complaint_status not null,
  note text,                              -- catatan INTERNAL, tidak dikirim ke pelapor
  changed_by uuid references auth.users(id),   -- NULL = sistem/pelapor
  changed_at timestamptz not null default now()
);

create table notifications (
  id bigserial primary key,
  complaint_id bigint not null references complaints(id) on delete cascade,
  channel text not null default 'email',
  recipient text not null,
  event text not null check (event in ('laporan_diterima','diproses','selesai','ditolak')),
  send_status text not null default 'pending' check (send_status in ('pending','terkirim','gagal')),
  error_message text,
  sent_at timestamptz,
  created_at timestamptz not null default now()
);

-- KEAMANAN: aktifkan RLS di SEMUA tabel dan JANGAN buat policy publik.
-- Semua akses data lewat server memakai service role key.
alter table locations enable row level security;
alter table categories enable row level security;
alter table staff_profiles enable row level security;
alter table complaints enable row level security;
alter table complaint_photos enable row level security;
alter table complaint_status_logs enable row level security;
alter table notifications enable row level security;
