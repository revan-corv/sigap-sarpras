"use server";

import { createServiceClient } from "@/lib/supabase";
import { getStaffSession } from "@/lib/auth";

export type RekapitulasiItem = {
  id: number;
  ticket_code: string;
  reporter_name: string;
  reporter_area: string;
  location_name: string;
  location_floor: string | null;
  category_name: string | null;
  description: string;
  status: "baru" | "diproses" | "selesai" | "ditolak";
  rejection_reason: string | null;
  created_at: string;
  resolved_at: string | null;
};

export type RekapitulasiData = {
  complaints: RekapitulasiItem[];
};

export async function getRekapitulasiData(): Promise<RekapitulasiData> {
  const staff = await getStaffSession();
  if (!staff) {
    throw new Error("Sesi tidak valid atau telah berakhir.");
  }

  const supabase = createServiceClient();

  const PAGE_SIZE = 1000;
  const allComplaints: unknown[] = [];
  let from = 0;

  while (true) {
    const { data: batch, error } = await supabase
      .from("complaints")
      .select(
        `
        id,
        ticket_code,
        reporter_name,
        reporter_area,
        description,
        status,
        rejection_reason,
        created_at,
        resolved_at,
        locations ( name, floor ),
        categories ( name )
      `
      )
      .order("created_at", { ascending: false })
      .range(from, from + PAGE_SIZE - 1);

    if (error) {
      console.error("[SIGAP] Gagal mengambil data rekapitulasi:", error.message);
      break;
    }
    if (!batch || batch.length === 0) break;
    allComplaints.push(...batch);
    if (batch.length < PAGE_SIZE) break;
    from += PAGE_SIZE;
  }

  const complaints: RekapitulasiItem[] = (
    allComplaints as Array<{
      id: number;
      ticket_code: string;
      reporter_name: string;
      reporter_area: string;
      description: string;
      status: "baru" | "diproses" | "selesai" | "ditolak";
      rejection_reason: string | null;
      created_at: string;
      resolved_at: string | null;
      locations: { name: string; floor: string | null } | null;
      categories: { name: string } | null;
    }>
  ).map((c) => ({
    id: c.id,
    ticket_code: c.ticket_code,
    reporter_name: c.reporter_name,
    reporter_area: c.reporter_area,
    location_name: c.locations?.name ?? "Tidak diketahui",
    location_floor: c.locations?.floor ?? null,
    category_name: c.categories?.name ?? null,
    description: c.description,
    status: c.status,
    rejection_reason: c.rejection_reason,
    created_at: c.created_at,
    resolved_at: c.resolved_at,
  }));

  return {
    complaints,
  };
}
