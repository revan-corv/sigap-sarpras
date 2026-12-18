/**
 * supabase.ts - Helper untuk Supabase server-side client
 * Semua akses data dilakukan di server menggunakan service role key
 * yang melewati RLS karena tidak ada policy publik.
 */
import "server-only";
import { createClient } from "@supabase/supabase-js";

export function createServiceClient() {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!supabaseUrl || !serviceRoleKey) {
    throw new Error(
      "NEXT_PUBLIC_SUPABASE_URL dan SUPABASE_SERVICE_ROLE_KEY harus ada di environment."
    );
  }
  return createClient(supabaseUrl, serviceRoleKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
}

export type SarprasType = "sarana" | "prasarana";
export type SarprasMasterType = SarprasType | "both";

export type Database_Location = {
  id: number;
  name: string;
  floor: string | null;
  is_active: boolean;
  sarpras_type?: SarprasMasterType;
};

export type Database_Category = {
  id: number;
  name: string;
  is_active: boolean;
  sarpras_type?: SarprasMasterType;
};

export type TicketStatus = "baru" | "diproses" | "selesai" | "ditolak";

export type Database_Complaint = {
  id: number;
  ticket_code: string;
  reporter_name: string;
  reporter_area: string;
  location_id: number;
  category_id: number | null;
  sarpras_type?: SarprasType;
  handler_name?: string | null;
  description: string;
  status: TicketStatus;
  rejection_reason: string | null;
  created_at: string;
  updated_at: string;
  locations?: { name: string; floor: string | null } | null;
  categories?: { name: string } | null;
  complaint_status_logs?: { note: string | null; changed_at: string }[];
};
