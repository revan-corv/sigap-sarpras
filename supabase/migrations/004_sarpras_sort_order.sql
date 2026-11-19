-- ============================================================================
-- Migration 004: Kolom sort_order untuk mengatur urutan lokasi dan kategori
-- ============================================================================

-- 1. Tambah kolom sort_order ke tabel locations
alter table locations add column if not exists sort_order int not null default 0;

-- 2. Tambah kolom sort_order ke tabel categories
alter table categories add column if not exists sort_order int not null default 0;

-- 3. Inisialisasi nilai sort_order awal berdasarkan ID agar urutan tidak berantakan
update locations set sort_order = id where sort_order = 0;
update categories set sort_order = id where sort_order = 0;

-- 4. Indeks untuk query urutan cepat
create index if not exists idx_locations_sort_order on locations(sort_order, id);
create index if not exists idx_categories_sort_order on categories(sort_order, id);
