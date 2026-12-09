-- 005_fk_on_delete_set_null.sql: Perbaiki foreign key log agar penghapusan user auth tidak terblokir
-- Perpustakaan Daerah Kabupaten Bangkalan
-- Jalankan di Supabase SQL Editor.

alter table complaint_status_logs
  drop constraint if exists complaint_status_logs_changed_by_fkey,
  add constraint complaint_status_logs_changed_by_fkey
    foreign key (changed_by) references auth.users(id) on delete set null;

alter table staff_audit_logs
  drop constraint if exists staff_audit_logs_actor_id_fkey,
  add constraint staff_audit_logs_actor_id_fkey
    foreign key (actor_id) references auth.users(id) on delete set null;

alter table staff_audit_logs
  drop constraint if exists staff_audit_logs_target_id_fkey,
  add constraint staff_audit_logs_target_id_fkey
    foreign key (target_id) references auth.users(id) on delete set null;
