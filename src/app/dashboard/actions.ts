"use server";

import { createServiceClient } from "@/lib/supabase";
import { getStaffSession } from "@/lib/auth";
import { revalidatePath } from "next/cache";
import { randomUUID } from "crypto";
import { isValidStatusTransition, detectImageType, IMAGE_EXT, handlerNameSchema } from "@/lib/validation";
import type { SarprasType } from "@/lib/supabase";
import { sendEmailNotification } from "@/lib/email";
import { getTop2Suggestions, isSuggestionHit } from "@/lib/classifier/server";

export type DashboardStats = {
  total: number;
  baru: number;
  diproses: number;
  selesai: number;
  ditolak: number;
};

export type DashboardComplaintItem = {
  id: number;
  ticket_code: string;
  reporter_name: string;
  reporter_contact: string;
  reporter_email: string;
  reporter_area: string;
  description: string;
  status: "baru" | "diproses" | "selesai" | "ditolak";
  rejection_reason: string | null;
  created_at: string;
  updated_at: string;
  resolved_at: string | null;
  location_id: number;
  category_id: number | null;
  sarpras_type: SarprasType;
  handler_name: string | null;
  location_name: string;
  location_floor: string | null;
  category_name: string | null;
  initial_photo_path: string | null;
  initial_photo_url: string | null;
};

export type ComplaintDetail = DashboardComplaintItem & {
  photos: {
    id: number;
    photo_path: string;
    photo_type: "bukti_awal" | "bukti_proses" | "bukti_selesai";
    signed_url: string | null;
    uploaded_at: string;
  }[];
  logs: {
    id: number;
    status_before: string | null;
    status_after: string;
    note: string | null;
    changed_at: string;
    changer_name: string | null;
  }[];
};

export type DashboardData = {
  stats: DashboardStats;
  complaints: DashboardComplaintItem[];
  locations: { id: number; name: string; is_active?: boolean }[];
  categories: { id: number; name: string; is_active?: boolean }[];
};

/**
 * Mengambil ringkasan data dashboard & daftar pengaduan
 */
export async function getDashboardData(): Promise<DashboardData> {
  const staff = await getStaffSession();
  if (!staff) {
    throw new Error("Sesi tidak valid atau telah berakhir.");
  }

  const supabase = createServiceClient();

  const fetchAllComplaints = async () => {
    const PAGE_SIZE = 1000;
    const allRows: unknown[] = [];
    let from = 0;

    while (true) {
      const res = await supabase
        .from("complaints")
        .select(
          `
          id,
          ticket_code,
          reporter_name,
          reporter_contact,
          reporter_email,
          reporter_area,
          description,
          status,
          rejection_reason,
          created_at,
          updated_at,
          resolved_at,
          location_id,
          category_id,
          sarpras_type,
          handler_name,
          locations ( name, floor ),
          categories ( name ),
          complaint_photos ( photo_path, photo_type )
        `
        )
        .order("created_at", { ascending: false })
        .range(from, from + PAGE_SIZE - 1);

      let batch: unknown[] | null = res.data;
      let error = res.error;

      if (error && error.code === "42703") {
        const fb = await supabase
          .from("complaints")
          .select(
            `
            id,
            ticket_code,
            reporter_name,
            reporter_contact,
            reporter_email,
            reporter_area,
            description,
            status,
            rejection_reason,
            created_at,
            updated_at,
            resolved_at,
            location_id,
            category_id,
            locations ( name, floor ),
            categories ( name ),
            complaint_photos ( photo_path, photo_type )
          `
          )
          .order("created_at", { ascending: false })
          .range(from, from + PAGE_SIZE - 1);
        batch = fb.data;
        error = fb.error;
      }

      if (error) {
        console.error("[SIGAP] Gagal mengambil daftar complaints:", error.message);
        break;
      }
      if (!batch || batch.length === 0) break;
      allRows.push(...batch);
      if (batch.length < PAGE_SIZE) break;
      from += PAGE_SIZE;
    }

    return allRows;
  };

  const [
    complaintsData,
    { data: rawLocData, error: locFilterErr },
    { data: rawCatData, error: catFilterErr },
  ] = await Promise.all([
    fetchAllComplaints(),
    supabase
      .from("locations")
      .select("id, name, is_active")
      .order("sort_order", { ascending: true })
      .order("id", { ascending: true }),
    supabase
      .from("categories")
      .select("id, name, is_active")
      .order("sort_order", { ascending: true })
      .order("id", { ascending: true }),
  ]);

  let locationsData = rawLocData;
  if (locFilterErr && locFilterErr.code === "42703") {
    const fb = await supabase.from("locations").select("id, name, is_active").order("id");
    locationsData = fb.data;
  }

  let categoriesData = rawCatData;
  if (catFilterErr && catFilterErr.code === "42703") {
    const fb = await supabase.from("categories").select("id, name, is_active").order("id");
    categoriesData = fb.data;
  }

  const rawList = complaintsData ?? [];

  const stats: DashboardStats = {
    total: rawList.length,
    baru: 0,
    diproses: 0,
    selesai: 0,
    ditolak: 0,
  };

  const complaints: DashboardComplaintItem[] = (rawList as unknown as Array<{
    id: number;
    ticket_code: string;
    reporter_name: string;
    reporter_contact: string;
    reporter_email: string;
    reporter_area: string;
    description: string;
    status: string;
    rejection_reason: string | null;
    created_at: string;
    updated_at: string;
    resolved_at: string | null;
    location_id: number;
    category_id: number | null;
    sarpras_type?: string | null;
    handler_name?: string | null;
    locations: { name: string; floor: string | null } | null;
    categories: { name: string } | null;
    complaint_photos: Array<{ photo_type: string; photo_path: string }> | null;
  }>).map((c) => {
    const status = c.status as "baru" | "diproses" | "selesai" | "ditolak";
    if (stats[status] !== undefined) {
      stats[status]++;
    }

    const loc = c.locations;
    const cat = c.categories;
    const initialPhoto = c.complaint_photos?.find(
      (p) => p.photo_type === "bukti_awal"
    );

    return {
      id: c.id,
      ticket_code: c.ticket_code,
      reporter_name: c.reporter_name,
      reporter_contact: c.reporter_contact,
      reporter_email: c.reporter_email,
      reporter_area: c.reporter_area,
      description: c.description,
      status,
      rejection_reason: c.rejection_reason,
      created_at: c.created_at,
      updated_at: c.updated_at,
      resolved_at: c.resolved_at,
      location_id: c.location_id,
      category_id: c.category_id,
      sarpras_type: c.sarpras_type === "prasarana" ? "prasarana" : "sarana",
      handler_name: c.handler_name ?? null,
      location_name: loc?.name ?? "Lokasi belum ditentukan",
      location_floor: loc?.floor ?? null,
      category_name: cat?.name ?? null,
      initial_photo_path: initialPhoto?.photo_path ?? null,
      initial_photo_url: null,
    };
  });

  return {
    stats,
    complaints,
    locations: locationsData ?? [],
    categories: categoriesData ?? [],
  };
}

/**
 * Mengambil detail lengkap satu tiket pengaduan beserta signed photo URL & log status
 */
export async function getComplaintDetail(complaintId: number): Promise<ComplaintDetail | null> {
  const staff = await getStaffSession();
  if (!staff) {
    throw new Error("Sesi tidak valid.");
  }

  const supabase = createServiceClient();

  const [complaintRes, { data: photosData }, { data: logsData }] = await Promise.all([
    (async () => {
      const primary = await supabase
        .from("complaints")
        .select(
          `
          id,
          ticket_code,
          reporter_name,
          reporter_contact,
          reporter_email,
          reporter_area,
          description,
          status,
          rejection_reason,
          created_at,
          updated_at,
          resolved_at,
          location_id,
          category_id,
          sarpras_type,
          handler_name,
          locations ( name, floor ),
          categories ( name )
        `
        )
        .eq("id", complaintId)
        .single();
      if (primary.error && primary.error.code === "42703") {
        return supabase
          .from("complaints")
          .select(
            `
            id,
            ticket_code,
            reporter_name,
            reporter_contact,
            reporter_email,
            reporter_area,
            description,
            status,
            rejection_reason,
            created_at,
            updated_at,
            resolved_at,
            location_id,
            category_id,
            locations ( name, floor ),
            categories ( name )
          `
          )
          .eq("id", complaintId)
          .single();
      }
      return primary;
    })(),
    supabase
      .from("complaint_photos")
      .select("id, photo_path, photo_type, uploaded_at")
      .eq("complaint_id", complaintId)
      .order("uploaded_at", { ascending: true }),
    supabase
      .from("complaint_status_logs")
      .select("id, status_before, status_after, note, changed_at, changed_by")
      .eq("complaint_id", complaintId)
      .order("changed_at", { ascending: false }),
  ]);

  const c = complaintRes.data as (Record<string, unknown> & {
    id: number;
    ticket_code: string;
    reporter_name: string;
    reporter_contact: string;
    reporter_email: string;
    reporter_area: string;
    description: string;
    status: "baru" | "diproses" | "selesai" | "ditolak";
    rejection_reason: string | null;
    created_at: string;
    updated_at: string;
    resolved_at: string | null;
    location_id: number;
    category_id: number | null;
    sarpras_type?: string | null;
    handler_name?: string | null;
    locations: unknown;
    categories: unknown;
  }) | null;
  const cErr = complaintRes.error;

  if (cErr || !c) return null;

  // Generate signed URLs untuk semua foto (berlaku 1 jam)
  const photosWithUrls = await Promise.all(
    (photosData as Array<{ id: number; photo_path: string; photo_type: string; uploaded_at: string }> ?? []).map(async (p) => {
      let signedUrl: string | null = null;
      try {
        const { data: urlData } = await supabase.storage
          .from("bukti")
          .createSignedUrl(p.photo_path, 3600);
        signedUrl = urlData?.signedUrl ?? null;
      } catch (err) {
        console.error("Gagal buat signed URL:", err);
      }
      return {
        id: p.id,
        photo_path: p.photo_path,
        photo_type: p.photo_type as "bukti_awal" | "bukti_proses" | "bukti_selesai",
        signed_url: signedUrl,
        uploaded_at: p.uploaded_at,
      };
    })
  );

  // Ambil data staf untuk seluruh logs sekaligus (hindari query N+1)
  const rawLogs = (logsData ?? []) as Array<{
    id: number;
    changed_by: string | null;
    status_before: string;
    status_after: string;
    note: string | null;
    changed_at: string;
  }>;

  const changerIds = Array.from(
    new Set(rawLogs.map((l) => l.changed_by).filter((id): id is string => Boolean(id)))
  );
  const changerNameMap = new Map<string, string>();
  if (changerIds.length > 0) {
    const { data: profiles } = await supabase
      .from("staff_profiles")
      .select("id, full_name")
      .in("id", changerIds);
    for (const prof of profiles ?? []) {
      changerNameMap.set(prof.id, prof.full_name);
    }
  }

  const logsWithNames = rawLogs.map((log) => ({
    id: log.id,
    status_before: log.status_before,
    status_after: log.status_after,
    note: log.note,
    changed_at: log.changed_at,
    changer_name: log.changed_by
      ? changerNameMap.get(log.changed_by) ?? "Petugas Terhapus"
      : "Sistem / Pelapor",
  }));

  const loc = c.locations as unknown as { name: string; floor: string | null } | null;
  const cat = c.categories as unknown as { name: string } | null;

  return {
    id: c.id,
    ticket_code: c.ticket_code,
    reporter_name: c.reporter_name,
    reporter_contact: c.reporter_contact,
    reporter_email: c.reporter_email,
    reporter_area: c.reporter_area,
    description: c.description,
    status: c.status,
    rejection_reason: c.rejection_reason,
    created_at: c.created_at,
    updated_at: c.updated_at,
    resolved_at: c.resolved_at,
    location_id: c.location_id,
    category_id: c.category_id,
    sarpras_type: c.sarpras_type === "prasarana" ? "prasarana" : "sarana",
    handler_name: c.handler_name ?? null,
    location_name: loc?.name ?? "Tidak diketahui",
    location_floor: loc?.floor ?? null,
    category_name: cat?.name ?? null,
    initial_photo_path: photosWithUrls[0]?.photo_path ?? null,
    initial_photo_url: photosWithUrls[0]?.signed_url ?? null,
    photos: photosWithUrls,
    logs: logsWithNames,
  };
}

export type UpdateStatusResult =
  | { success: true }
  | { success: false; error: string };

async function uploadComplaintEvidencePhoto(
  supabase: ReturnType<typeof createServiceClient>,
  complaintId: number,
  file: File,
  photoType: "bukti_proses" | "bukti_selesai",
  label: string
): Promise<{ ok: true } | { ok: false; error: string }> {
  const MAX_BYTES = 3 * 1024 * 1024;
  if (file.size > MAX_BYTES) {
    return { ok: false, error: `Ukuran ${label} terlalu besar. Maksimal 3 MB.` };
  }

  const arrayBuffer = await file.arrayBuffer();
  const buffer = Buffer.from(arrayBuffer);
  const imageType = detectImageType(buffer);

  if (!imageType) {
    return {
      ok: false,
      error: `Format ${label} tidak didukung. Unggah file JPEG, PNG, atau WEBP yang valid.`,
    };
  }

  const ext = IMAGE_EXT[imageType];
  const fileName = `${complaintId}/${randomUUID()}.${ext}`;
  const { error: uploadErr } = await supabase.storage
    .from("bukti")
    .upload(fileName, buffer, {
      contentType: `image/${ext === "jpg" ? "jpeg" : ext}`,
      upsert: true,
    });

  if (uploadErr) {
    console.error(`[SIGAP] Gagal upload ${label}:`, uploadErr.message);
    return { ok: false, error: `Gagal mengunggah ${label}. Silakan coba lagi.` };
  }

  const { error: dbErr } = await supabase.from("complaint_photos").insert({
    complaint_id: complaintId,
    photo_path: fileName,
    photo_type: photoType,
  });

  if (dbErr) {
    await supabase.storage.from("bukti").remove([fileName]).catch(() => undefined);
    console.error(`[SIGAP] Gagal simpan metadata ${label}:`, dbErr.message);
    if (dbErr.code === "23514" && photoType === "bukti_proses") {
      return {
        ok: false,
        error: "Database belum mendukung foto proses perbaikan. Jalankan migrasi 006 terlebih dahulu.",
      };
    }
    return { ok: false, error: `Gagal menyimpan ${label}. Silakan coba lagi.` };
  }

  return { ok: true };
}

/**
 * Server Action: Update status pengaduan, kategori, nama petugas penangan, dan upload foto proses/selesai
 */
export async function updateComplaintStatus(formData: FormData): Promise<UpdateStatusResult> {
  const staff = await getStaffSession();
  if (!staff) {
    return { success: false, error: "Akses ditolak. Sesi login telah berakhir." };
  }

  const complaintId = Number(formData.get("complaintId"));
  const newStatus = formData.get("status") as "baru" | "diproses" | "selesai" | "ditolak";
  const categoryIdRaw = formData.get("categoryId");
  const hasCategoryInput = categoryIdRaw !== null && String(categoryIdRaw).trim() !== "";
  const categoryId = hasCategoryInput ? Number(categoryIdRaw) : null;
  const handlerName = String(formData.get("handlerName") || "").trim();
  const note = String(formData.get("note") || "").trim();
  const rejectionReason = String(formData.get("rejectionReason") || "").trim();
  const photoProsesFiles = (formData.getAll("photoProses") as File[]).filter(
    (f) => f && f.size > 0
  );
  const photoSelesai = formData.get("photoSelesai") as File | null;

  if (!Number.isInteger(complaintId) || complaintId <= 0 || !newStatus) {
    return { success: false, error: "Data status atau ID tiket tidak lengkap." };
  }

  if (hasCategoryInput && (categoryId === null || !Number.isInteger(categoryId) || categoryId <= 0)) {
    return { success: false, error: "Kategori yang dipilih tidak valid." };
  }

  // Validasi nilai status yang diterima
  const VALID_STATUSES = ["baru", "diproses", "selesai", "ditolak"] as const;
  if (!VALID_STATUSES.includes(newStatus as (typeof VALID_STATUSES)[number])) {
    return { success: false, error: "Nilai status tidak valid." };
  }

  if (newStatus === "diproses") {
    if (!handlerName) {
      return {
        success: false,
        error: "Nama petugas yang menangani pembenahan wajib diisi saat memproses laporan.",
      };
    }
    const parsedHandler = handlerNameSchema.safeParse(handlerName);
    if (!parsedHandler.success) {
      return {
        success: false,
        error: parsedHandler.error.issues[0]?.message ?? "Nama petugas tidak valid.",
      };
    }
  } else if (handlerName) {
    const parsedHandler = handlerNameSchema.safeParse(handlerName);
    if (!parsedHandler.success) {
      return {
        success: false,
        error: parsedHandler.error.issues[0]?.message ?? "Nama petugas tidak valid.",
      };
    }
  }

  if (newStatus === "ditolak" && !rejectionReason) {
    return { success: false, error: "Alasan penolakan wajib dicantumkan jika tiket ditolak." };
  }

  const supabase = createServiceClient();

  if (categoryId !== null) {
    const { data: catRow } = await supabase
      .from("categories")
      .select("id")
      .eq("id", categoryId)
      .maybeSingle();
    if (!catRow) {
      return { success: false, error: "Kategori yang dipilih tidak ditemukan." };
    }
  }

  // Ambil complaint saat ini (dengan fallback bila kolom handler_name belum dimigrasi)
  let currentComplaint: {
    id: number;
    ticket_code: string;
    status: string;
    category_id: number | null;
    reporter_email: string;
    handler_name?: string | null;
  } | null = null;
  let fetchErr: { message: string; code?: string } | null = null;

  const primaryFetch = await supabase
    .from("complaints")
    .select("id, ticket_code, status, category_id, reporter_email, handler_name")
    .eq("id", complaintId)
    .single();

  if (primaryFetch.error && primaryFetch.error.code === "42703") {
    const fbFetch = await supabase
      .from("complaints")
      .select("id, ticket_code, status, category_id, reporter_email")
      .eq("id", complaintId)
      .single();
    currentComplaint = fbFetch.data;
    fetchErr = fbFetch.error;
  } else {
    currentComplaint = primaryFetch.data;
    fetchErr = primaryFetch.error;
  }

  if (fetchErr || !currentComplaint) {
    return { success: false, error: "Tiket pengaduan tidak ditemukan." };
  }

  const statusBefore = currentComplaint.status as string;
  const statusChanged = statusBefore !== newStatus;
  const categoryChanged =
    categoryId !== null && categoryId !== currentComplaint.category_id;
  const handlerChanged = Boolean(
    handlerName && handlerName !== (currentComplaint.handler_name ?? "")
  );
  const hasProcessPhotos = photoProsesFiles.length > 0 && newStatus === "diproses";
  const hasFinishPhoto = Boolean(photoSelesai && photoSelesai.size > 0 && newStatus === "selesai");

  // ── Validasi transisi status & perubahan ──
  if (!statusChanged) {
    if (!categoryChanged && !note && !handlerChanged && !hasProcessPhotos && !hasFinishPhoto) {
      return {
        success: false,
        error: "Tidak ada perubahan status, kategori, petugas, foto, atau catatan.",
      };
    }
  } else if (!isValidStatusTransition(statusBefore, newStatus)) {
    return {
      success: false,
      error: `Perubahan dari "${statusBefore}" ke "${newStatus}" tidak diizinkan.`,
    };
  }

  // 1a. Upload foto proses perbaikan (saat status diproses, boleh lebih dari 1 foto)
  if (hasProcessPhotos) {
    if (photoProsesFiles.length > 5) {
      return { success: false, error: "Maksimal 5 foto proses perbaikan per simpan." };
    }
    for (const file of photoProsesFiles) {
      const uploadRes = await uploadComplaintEvidencePhoto(
        supabase,
        complaintId,
        file,
        "bukti_proses",
        "foto proses perbaikan"
      );
      if (!uploadRes.ok) {
        return { success: false, error: uploadRes.error };
      }
    }
  }

  // 1b. Upload foto bukti selesai
  if (statusChanged && hasFinishPhoto && photoSelesai) {
    const uploadRes = await uploadComplaintEvidencePhoto(
      supabase,
      complaintId,
      photoSelesai,
      "bukti_selesai",
      "foto bukti selesai"
    );
    if (!uploadRes.ok) {
      return { success: false, error: uploadRes.error };
    }
  }

  // 2. Perbarui tabel complaints — payload utama
  const coreUpdatePayload: Record<string, unknown> = {
    updated_at: new Date().toISOString(),
  };

  if (statusChanged) {
    coreUpdatePayload.status = newStatus;
    if (newStatus === "ditolak") {
      coreUpdatePayload.rejection_reason = rejectionReason;
    } else if (newStatus === "selesai") {
      coreUpdatePayload.resolved_at = new Date().toISOString();
      coreUpdatePayload.rejection_reason = null;
    } else {
      coreUpdatePayload.rejection_reason = null;
    }
  }

  if (categoryId) {
    coreUpdatePayload.category_id = categoryId;
  }

  if (handlerName) {
    coreUpdatePayload.handler_name = handlerName;
  }

  let { error: updateErr } = await supabase
    .from("complaints")
    .update(coreUpdatePayload)
    .eq("id", complaintId);

  if (updateErr && updateErr.code === "42703" && "handler_name" in coreUpdatePayload) {
    const fallbackPayload = { ...coreUpdatePayload };
    delete fallbackPayload.handler_name;
    const retry = await supabase
      .from("complaints")
      .update(fallbackPayload)
      .eq("id", complaintId);
    updateErr = retry.error;
  }

  if (updateErr) {
    console.error("[SIGAP] Error updating complaint:", updateErr.message);
    return { success: false, error: "Gagal memperbarui status. Silakan coba lagi." };
  }

  // ── Hitung saran kategori & category_suggestion_hit (di-await agar tuntas sebelum respons serverless selesai) ──
  // Kolom ini hanya ada setelah migrasi 003 dijalankan; error diabaikan agar update utama tidak terganggu.
  try {
    const { data: complaintDetail } = await supabase
      .from("complaints")
      .select("description")
      .eq("id", complaintId)
      .maybeSingle();

    const description = (complaintDetail as { description?: string } | null)?.description;
    if (description) {
      const { suggestions, modelVersion } = getTop2Suggestions(description);
      const top1ModelLabel = suggestions[0];

      const suggestionPayload: Record<string, unknown> = {
        category_suggested: top1ModelLabel,
        category_model_version: modelVersion,
      };

      const effectiveCategoryId = categoryId ?? currentComplaint.category_id;
      if (effectiveCategoryId) {
        const { data: chosenCategory } = await supabase
          .from("categories")
          .select("name")
          .eq("id", effectiveCategoryId)
          .maybeSingle();

        if (chosenCategory?.name) {
          suggestionPayload.category_suggestion_hit = isSuggestionHit(
            chosenCategory.name,
            top1ModelLabel
          );
        }
      }

      const { error: suggErr } = await supabase
        .from("complaints")
        .update(suggestionPayload)
        .eq("id", complaintId);

      if (suggErr) {
        console.warn(
          "[SIGAP] Update kolom saran kategori diabaikan (migrasi 003 belum dijalankan?):",
          suggErr.message
        );
      }
    }
  } catch (clfErr) {
    console.warn("[SIGAP] Gagal menghitung saran kategori server-side:", clfErr);
  }

  // 3. Masukkan ke complaint_status_logs
  const baseLogNote =
    statusChanged && newStatus === "ditolak"
      ? rejectionReason
      : note ||
        (statusChanged
          ? newStatus === "selesai"
            ? "Penanganan selesai dikerjakan."
            : newStatus === "diproses"
            ? "Laporan mulai diproses."
            : "Status diperbarui oleh petugas."
          : hasProcessPhotos
          ? `Menambahkan ${photoProsesFiles.length} foto proses perbaikan.`
          : handlerChanged
          ? "Petugas penangan pembenahan diperbarui."
          : "Kategori tiket diperbarui oleh petugas.");

  const logNote =
    handlerName && newStatus !== "ditolak"
      ? `${baseLogNote} (Petugas penangan: ${handlerName})`
      : baseLogNote;

  await supabase.from("complaint_status_logs").insert({
    complaint_id: complaintId,
    status_before: statusBefore,
    status_after: newStatus,
    note: logNote,
    changed_by: staff.id,
  });

  // 4. Catat & kirim notifikasi email hanya jika status benar-benar berubah
  if (
    statusChanged &&
    currentComplaint.reporter_email &&
    (newStatus === "diproses" || newStatus === "selesai" || newStatus === "ditolak")
  ) {
    await supabase.from("notifications").insert({
      complaint_id: complaintId,
      recipient: currentComplaint.reporter_email,
      channel: "email",
      event: newStatus,
      send_status: "pending",
    });

    // 5. Kirim email notifikasi ke pelapor (non-blocking: error email tidak gagalkan request)
    try {
      await sendEmailNotification(complaintId, newStatus);
    } catch (emailErr) {
      console.error(
        `[SIGAP] Gagal kirim email notifikasi untuk complaint ${complaintId}:`,
        emailErr instanceof Error ? emailErr.message : String(emailErr)
      );
      // Lanjutkan — perubahan status sudah berhasil disimpan
    }
  }

  revalidatePath("/dashboard");
  return { success: true };
}
