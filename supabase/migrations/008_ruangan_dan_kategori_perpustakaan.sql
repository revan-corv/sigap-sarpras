-- 008_ruangan_dan_kategori_perpustakaan.sql:
-- Menambahkan ruangan gedung 3 lantai perpustakaan serta sarana & prasarana
-- beserta kategori kerusakan yang umumnya ada di perpustakaan.
-- Jalankan di Supabase SQL Editor.

-- 1. Tambah ruangan gedung 3 lantai & fasilitas perpustakaan pada tabel locations
insert into locations (name, floor, is_active, sarpras_type, sort_order) values
  ('Lobi Pendaftaran', 'Lantai 1', true, 'both', 9),
  ('Loket Layanan & Sirkulasi', 'Lantai 1', true, 'sarana', 10),
  ('Musholla', 'Lantai 1', true, 'both', 11),
  ('Ruang Serba Guna', 'Lantai 2', true, 'both', 12),
  ('Pojok Baca', 'Lantai 2', true, 'both', 13),
  ('Toilet Lantai 2', 'Lantai 2', true, 'prasarana', 14),
  ('Tangga menuju lantai 3', 'Lantai 2', true, 'prasarana', 15),
  ('Ruang Referensi', 'Lantai 3', true, 'both', 16),
  ('Ruang Digital', 'Lantai 3', true, 'both', 17),
  ('Ruang Baca (Lantai 3)', 'Lantai 3', true, 'both', 18),
  ('Perangkat Komputer & OPAC', 'Lantai 3', true, 'sarana', 19),
  ('Toilet Lantai 3', 'Lantai 3', true, 'prasarana', 20)
on conflict (name) do nothing;

-- 2. Tambah kategori sarana & prasarana umum perpustakaan pada tabel categories
insert into categories (name, is_active, sarpras_type, sort_order) values
  ('Komputer & Perangkat Digital (OPAC)', true, 'sarana', 11),
  ('Rak Buku & Koleksi Pustaka', true, 'sarana', 12),
  ('Proyektor & Audio Visual', true, 'sarana', 13),
  ('Kelistrikan & Stopkontak', true, 'sarana', 14),
  ('Loker & Perlengkapan Layanan', true, 'sarana', 15),
  ('Atap, Plafon & Kebocoran', true, 'prasarana', 16),
  ('Dinding, Lantai & Pintu/Jendela', true, 'prasarana', 17),
  ('Saluran Air & Sanitasi', true, 'prasarana', 18),
  ('Aksesibilitas (Tangga, Ramp & Railing)', true, 'prasarana', 19)
on conflict (name) do nothing;

-- Pastikan kategori pendingin dikelompokkan ke sarana
update categories
  set sarpras_type = 'sarana'
  where lower(name) like '%pendingin%'
    and sarpras_type = 'both';
