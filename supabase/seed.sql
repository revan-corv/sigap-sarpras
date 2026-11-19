-- seed.sql: Data Awal SIGAP SARPRAS
-- Catatan: Daftar lokasi di bawah ini adalah contoh sementara karena denah resmi perpustakaan belum ada.

-- 1. Lokasi Awal (Contoh Sementara)
insert into locations (name, floor, is_active) values
  ('Lobi / Pintu masuk', 'Lantai 1', true),
  ('Ruang baca', 'Lantai 1', true),
  ('Area komputer', 'Lantai 1', true),
  ('Toilet', 'Lantai 1', true),
  ('Area anak', 'Lantai 1', true),
  ('Lainnya', null, true)
on conflict (name) do nothing;

-- 2. Kategori Awal Kerusakan Sarpras
insert into categories (name, is_active) values
  ('AC / pendingin', true),
  ('Toilet & kebersihan', true),
  ('Meja & kursi', true),
  ('WiFi / internet', true),
  ('Penerangan', true),
  ('Lainnya', true)
on conflict (name) do nothing;
