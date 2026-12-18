-- 007_locations_sarpras_type.sql:
-- Menambahkan penanda jenis (sarana / prasarana / both) pada tabel locations
-- agar master lokasi dapat difilter dan dibagi per Sarana vs Prasarana.
-- Jalankan di Supabase SQL Editor.

alter table locations
  add column if not exists sarpras_type text not null default 'both';

alter table locations
  drop constraint if exists locations_sarpras_type_check,
  add constraint locations_sarpras_type_check
    check (sarpras_type in ('sarana', 'prasarana', 'both'));

-- Inisialisasi beberapa lokasi khusus prasarana jika ada
update locations set sarpras_type = 'prasarana'
  where lower(name) like '%parkir%'
     or lower(name) like '%toilet%'
     or lower(name) like '%tangga%'
  and sarpras_type = 'both';

-- Pastikan kategori seperti Tangga jika ada ikut terklasifikasi ke prasarana
update categories set sarpras_type = 'prasarana'
  where lower(name) like '%tangga%'
    and sarpras_type = 'both';
