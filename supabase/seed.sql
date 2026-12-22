-- seed.sql: Data Awal SIGAP SARPRAS
-- Perpustakaan Daerah Kabupaten Bangkalan (Gedung 3 Lantai)

-- 1. Lokasi Awal Ruangan & Fasilitas Perpustakaan
insert into locations (name, floor, is_active, sarpras_type) values
  ('Lobi / Pintu masuk', 'Lantai 1', true, 'both'),
  ('Lobi Pendaftaran', 'Lantai 1', true, 'both'),
  ('Loket Layanan & Sirkulasi', 'Lantai 1', true, 'sarana'),
  ('Ruang baca', 'Lantai 1', true, 'both'),
  ('Area komputer', 'Lantai 1', true, 'both'),
  ('Area anak', 'Lantai 1', true, 'both'),
  ('Toilet', 'Lantai 1', true, 'prasarana'),
  ('Musholla', 'Lantai 1', true, 'both'),
  ('Ruang Serba Guna', 'Lantai 2', true, 'both'),
  ('Pojok Baca', 'Lantai 2', true, 'both'),
  ('Toilet Lantai 2', 'Lantai 2', true, 'prasarana'),
  ('Tangga menuju lantai 2', null, true, 'prasarana'),
  ('Tangga menuju lantai 3', 'Lantai 2', true, 'prasarana'),
  ('Ruang Referensi', 'Lantai 3', true, 'both'),
  ('Ruang Digital', 'Lantai 3', true, 'both'),
  ('Ruang Baca (Lantai 3)', 'Lantai 3', true, 'both'),
  ('Perangkat Komputer & OPAC', 'Lantai 3', true, 'sarana'),
  ('Toilet Lantai 3', 'Lantai 3', true, 'prasarana'),
  ('Tempat parkir', 'Luar gedung', true, 'prasarana'),
  ('Lainnya', null, true, 'both')
on conflict (name) do nothing;

-- 2. Kategori Awal Kerusakan Sarpras Perpustakaan
insert into categories (name, is_active, sarpras_type) values
  ('AC / pendingin', true, 'sarana'),
  ('Meja & kursi', true, 'sarana'),
  ('WiFi / internet', true, 'sarana'),
  ('Penerangan', true, 'sarana'),
  ('Komputer & Perangkat Digital (OPAC)', true, 'sarana'),
  ('Rak Buku & Koleksi Pustaka', true, 'sarana'),
  ('Proyektor & Audio Visual', true, 'sarana'),
  ('Kelistrikan & Stopkontak', true, 'sarana'),
  ('Loker & Perlengkapan Layanan', true, 'sarana'),
  ('Toilet & kebersihan', true, 'prasarana'),
  ('Bangunan & ruangan', true, 'prasarana'),
  ('Area parkir & luar gedung', true, 'prasarana'),
  ('Atap, Plafon & Kebocoran', true, 'prasarana'),
  ('Dinding, Lantai & Pintu/Jendela', true, 'prasarana'),
  ('Saluran Air & Sanitasi', true, 'prasarana'),
  ('Aksesibilitas (Tangga, Ramp & Railing)', true, 'prasarana'),
  ('Lainnya', true, 'both')
on conflict (name) do nothing;
