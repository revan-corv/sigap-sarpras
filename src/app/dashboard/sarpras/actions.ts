"use server";

import { createServiceClient, type SarprasMasterType } from "@/lib/supabase";
import { requireAdmin } from "@/lib/auth";
import { revalidatePath } from "next/cache";
import { locationSchema, categorySchema, escapeIlikePattern } from "@/lib/validation";

export type LocationItem = {
  id: number;
  name: string;
  floor: string | null;
  is_active: boolean;
  sarpras_type: SarprasMasterType;
  created_at: string;
  complaint_count: number;
  sort_order: number;
};

export type CategoryItem = {
  id: number;
  name: string;
  is_active: boolean;
  sarpras_type: SarprasMasterType;
  created_at: string;
  complaint_count: number;
  sort_order: number;
};

export type SarprasData = {
  locations: LocationItem[];
  categories: CategoryItem[];
};

export type ActionResult<T = unknown> =
  | { success: true; data?: T; message?: string }
  | { success: false; error: string };

/**
 * Mengambil data master lokasi & kategori beserta statistik penggunaan tiket.
 * Hanya dapat diakses oleh Administrator.
 */
export async function getSarprasData(): Promise<SarprasData> {
  await requireAdmin();
  const supabase = createServiceClient();

  // Query lokasi dengan sort_order & sarpras_type (dengan fallback jika kolom belum ada)
  let locData: Array<{ id: number; name: string; floor: string | null; is_active: boolean; sarpras_type?: string | null; created_at: string; sort_order?: number }> | null = null;
  let locErr: { message: string; code?: string } | null = null;

  const locRes = await supabase
    .from("locations")
    .select("id, name, floor, is_active, sarpras_type, created_at, sort_order")
    .order("sort_order", { ascending: true })
    .order("id", { ascending: true });

  if (locRes.error && locRes.error.code === "42703") {
    const fb = await supabase
      .from("locations")
      .select("id, name, floor, is_active, created_at")
      .order("id", { ascending: true });
    locData = fb.data;
    locErr = fb.error;
  } else {
    locData = locRes.data;
    locErr = locRes.error;
  }

  // Query kategori dengan sort_order & sarpras_type (dengan fallback)
  let catData: Array<{ id: number; name: string; is_active: boolean; sarpras_type?: string | null; created_at: string; sort_order?: number }> | null = null;
  let catErr: { message: string; code?: string } | null = null;

  const catRes = await supabase
    .from("categories")
    .select("id, name, is_active, sarpras_type, created_at, sort_order")
    .order("sort_order", { ascending: true })
    .order("id", { ascending: true });

  if (catRes.error && catRes.error.code === "42703") {
    const fb = await supabase
      .from("categories")
      .select("id, name, is_active, created_at")
      .order("id", { ascending: true });
    catData = fb.data;
    catErr = fb.error;
  } else {
    catData = catRes.data;
    catErr = catRes.error;
  }

  const { data: compData, error: compErr } = await supabase
    .from("complaints")
    .select("location_id, category_id");

  if (locErr) {
    console.error("[SIGAP] Gagal mengambil data lokasi:", locErr.message);
  }
  if (catErr) {
    console.error("[SIGAP] Gagal mengambil data kategori:", catErr.message);
  }
  if (compErr) {
    console.warn("[SIGAP] Peringatan hitung tiket sarpras:", compErr.message);
  }

  // Hitung jumlah pengaduan per lokasi & per kategori
  const locationCounts = new Map<number, number>();
  const categoryCounts = new Map<number, number>();

  if (compData) {
    for (const c of compData) {
      if (c.location_id) {
        locationCounts.set(c.location_id, (locationCounts.get(c.location_id) || 0) + 1);
      }
      if (c.category_id) {
        categoryCounts.set(c.category_id, (categoryCounts.get(c.category_id) || 0) + 1);
      }
    }
  }

  const normalizeType = (val?: string | null): SarprasMasterType =>
    val === "sarana" || val === "prasarana" ? val : "both";

  const locations: LocationItem[] = (locData ?? []).map((loc, idx) => ({
    id: loc.id,
    name: loc.name,
    floor: loc.floor ?? null,
    is_active: loc.is_active,
    sarpras_type: normalizeType(loc.sarpras_type),
    created_at: loc.created_at,
    complaint_count: locationCounts.get(loc.id) || 0,
    sort_order: loc.sort_order ?? idx + 1,
  }));

  const categories: CategoryItem[] = (catData ?? []).map((cat, idx) => ({
    id: cat.id,
    name: cat.name,
    is_active: cat.is_active,
    sarpras_type: normalizeType(cat.sarpras_type),
    created_at: cat.created_at,
    complaint_count: categoryCounts.get(cat.id) || 0,
    sort_order: cat.sort_order ?? idx + 1,
  }));

  return { locations, categories };
}

/**
 * Catat tindakan admin ke tabel audit log
 */
async function logAudit(
  adminId: string,
  action: string,
  note: string
): Promise<void> {
  try {
    const supabase = createServiceClient();
    await supabase.from("staff_audit_logs").insert({
      actor_id: adminId,
      action,
      note,
    });
  } catch (err) {
    console.warn("[SIGAP] Gagal mencatat log audit sarpras:", err);
  }
}

// ─────────────────────────────────────────
// CRUD Lokasi Fasilitas
// ─────────────────────────────────────────

export async function createLocation(formData: FormData): Promise<ActionResult> {
  const admin = await requireAdmin();

  const raw = {
    name: String(formData.get("name") || "").trim(),
    floor: String(formData.get("floor") || "").trim() || null,
    sarprasType: String(formData.get("sarprasType") || "both").trim(),
  };

  const parsed = locationSchema.safeParse(raw);
  if (!parsed.success) {
    return { success: false, error: parsed.error.issues[0]?.message ?? "Input lokasi tidak valid." };
  }

  const { name, floor, sarprasType } = parsed.data;
  const supabase = createServiceClient();

  // Cek keunikan nama lokasi (escape wildcard ILIKE agar karakter % / _ diperlakukan literal)
  const { data: existing } = await supabase
    .from("locations")
    .select("id")
    .ilike("name", escapeIlikePattern(name))
    .maybeSingle();

  if (existing) {
    return { success: false, error: `Lokasi "${name}" sudah terdaftar.` };
  }

  // Hitung sort_order berikutnya
  let nextSortOrder = 1;
  try {
    const { data: maxLoc } = await supabase
      .from("locations")
      .select("sort_order")
      .order("sort_order", { ascending: false })
      .limit(1)
      .maybeSingle();
    if (maxLoc && typeof (maxLoc as { sort_order?: number }).sort_order === "number") {
      nextSortOrder = ((maxLoc as { sort_order: number }).sort_order || 0) + 1;
    }
  } catch {
    // Abaikan jika kolom belum ada
  }

  let { error } = await supabase.from("locations").insert({
    name,
    floor,
    is_active: true,
    sort_order: nextSortOrder,
    sarpras_type: sarprasType,
  });

  if (error && error.code === "42703") {
    // Fallback jika migrasi 004 / 007 belum dijalankan
    const fallback = await supabase.from("locations").insert({
      name,
      floor,
      is_active: true,
    });
    error = fallback.error;
  }

  if (error) {
    console.error("[SIGAP] Gagal menambah lokasi:", error.message);
    return { success: false, error: "Gagal menyimpan lokasi baru. Silakan coba lagi." };
  }

  await logAudit(admin.id, "create_location", `Menambahkan lokasi baru: ${name}${floor ? ` (${floor})` : ""}`);

  revalidatePath("/dashboard/sarpras");
  revalidatePath("/dashboard");
  revalidatePath("/");
  return { success: true, message: `Lokasi "${name}" berhasil ditambahkan.` };
}

export async function updateLocation(formData: FormData): Promise<ActionResult> {
  const admin = await requireAdmin();

  const id = Number(formData.get("id"));
  if (!id) {
    return { success: false, error: "ID lokasi tidak valid." };
  }

  const raw = {
    name: String(formData.get("name") || "").trim(),
    floor: String(formData.get("floor") || "").trim() || null,
    sarprasType: String(formData.get("sarprasType") || "both").trim(),
  };

  const parsed = locationSchema.safeParse(raw);
  if (!parsed.success) {
    return { success: false, error: parsed.error.issues[0]?.message ?? "Input lokasi tidak valid." };
  }

  const { name, floor, sarprasType } = parsed.data;
  const supabase = createServiceClient();

  // Cek duplikat nama pada ID lain
  const { data: duplicate } = await supabase
    .from("locations")
    .select("id")
    .ilike("name", escapeIlikePattern(name))
    .neq("id", id)
    .maybeSingle();

  if (duplicate) {
    return { success: false, error: `Nama lokasi "${name}" sudah digunakan oleh lokasi lain.` };
  }

  let { error } = await supabase
    .from("locations")
    .update({ name, floor, sarpras_type: sarprasType })
    .eq("id", id);

  if (error && error.code === "42703") {
    const fallback = await supabase
      .from("locations")
      .update({ name, floor })
      .eq("id", id);
    error = fallback.error;
  }

  if (error) {
    console.error("[SIGAP] Gagal mengubah lokasi:", error.message);
    return { success: false, error: "Gagal memperbarui data lokasi. Silakan coba lagi." };
  }

  await logAudit(admin.id, "update_location", `Mengubah lokasi ID ${id} menjadi: ${name}${floor ? ` (${floor})` : ""}`);

  revalidatePath("/dashboard/sarpras");
  revalidatePath("/dashboard");
  revalidatePath("/");
  return { success: true, message: `Lokasi "${name}" berhasil diperbarui.` };
}

export async function toggleLocationStatus(id: number, _currentStatus?: boolean): Promise<ActionResult> {
  void _currentStatus;
  const admin = await requireAdmin();
  if (!Number.isInteger(id) || id <= 0) {
    return { success: false, error: "ID lokasi tidak valid." };
  }

  const supabase = createServiceClient();

  const { data: existingLoc, error: fetchErr } = await supabase
    .from("locations")
    .select("id, name, is_active")
    .eq("id", id)
    .maybeSingle();

  if (fetchErr || !existingLoc) {
    return { success: false, error: "Lokasi tidak ditemukan." };
  }

  const nextStatus = !existingLoc.is_active;
  const { error } = await supabase
    .from("locations")
    .update({ is_active: nextStatus })
    .eq("id", id);

  if (error) {
    console.error("[SIGAP] Gagal mengubah status lokasi:", error.message);
    return { success: false, error: "Gagal mengubah status lokasi." };
  }

  const statusLabel = nextStatus ? "mengaktifkan" : "menonaktifkan";
  await logAudit(admin.id, nextStatus ? "enable_location" : "disable_location", `Berhasil ${statusLabel} lokasi "${existingLoc.name}" (ID ${id})`);

  revalidatePath("/dashboard/sarpras");
  revalidatePath("/dashboard");
  revalidatePath("/");
  return { success: true, message: `Lokasi "${existingLoc.name}" berhasil di${nextStatus ? "aktifkan" : "nonaktifkan"}.` };
}

export async function deleteLocation(id: number): Promise<ActionResult> {
  const admin = await requireAdmin();
  const supabase = createServiceClient();

  // Cek apakah ada pengaduan yang mereferensikan lokasi ini
  const { count, error: countErr } = await supabase
    .from("complaints")
    .select("*", { count: "exact", head: true })
    .eq("location_id", id);

  if (countErr) {
    console.error("[SIGAP] Gagal memeriksa keterkaitan pengaduan:", countErr.message);
    return { success: false, error: "Gagal memeriksa keterkaitan data pengaduan." };
  }

  if ((count ?? 0) > 0) {
    return {
      success: false,
      error: `Lokasi tidak dapat dihapus permanen karena terdapat ${count} laporan pengaduan yang terhubung. Silakan nonaktifkan lokasi ini agar tidak muncul lagi pada formulir baru.`,
    };
  }

  const { error } = await supabase
    .from("locations")
    .delete()
    .eq("id", id);

  if (error) {
    console.error("[SIGAP] Gagal menghapus lokasi:", error.message);
    return { success: false, error: "Gagal menghapus lokasi dari database." };
  }

  await logAudit(admin.id, "delete_location", `Menghapus permanen lokasi ID ${id} (0 tiket terkait)`);

  revalidatePath("/dashboard/sarpras");
  revalidatePath("/dashboard");
  revalidatePath("/");
  return { success: true, message: "Lokasi berhasil dihapus permanen." };
}

// ─────────────────────────────────────────
// CRUD Kategori Kerusakan
// ─────────────────────────────────────────

export async function createCategory(formData: FormData): Promise<ActionResult> {
  const admin = await requireAdmin();

  const raw = {
    name: String(formData.get("name") || "").trim(),
    sarprasType: String(formData.get("sarprasType") || "both").trim(),
  };

  const parsed = categorySchema.safeParse(raw);
  if (!parsed.success) {
    return { success: false, error: parsed.error.issues[0]?.message ?? "Input kategori tidak valid." };
  }

  const { name, sarprasType } = parsed.data;
  const supabase = createServiceClient();

  // Cek keunikan nama kategori
  const { data: existing } = await supabase
    .from("categories")
    .select("id")
    .ilike("name", escapeIlikePattern(name))
    .maybeSingle();

  if (existing) {
    return { success: false, error: `Kategori "${name}" sudah terdaftar.` };
  }

  // Hitung sort_order berikutnya
  let nextSortOrder = 1;
  try {
    const { data: maxCat } = await supabase
      .from("categories")
      .select("sort_order")
      .order("sort_order", { ascending: false })
      .limit(1)
      .maybeSingle();
    if (maxCat && typeof (maxCat as { sort_order?: number }).sort_order === "number") {
      nextSortOrder = ((maxCat as { sort_order: number }).sort_order || 0) + 1;
    }
  } catch {
    // Abaikan jika kolom belum ada
  }

  let { error } = await supabase.from("categories").insert({
    name,
    is_active: true,
    sort_order: nextSortOrder,
    sarpras_type: sarprasType,
  });

  if (error && error.code === "42703") {
    // Fallback jika migrasi 004 / 006 belum dijalankan
    const fallback = await supabase.from("categories").insert({
      name,
      is_active: true,
    });
    error = fallback.error;
  }

  if (error) {
    console.error("[SIGAP] Gagal menambah kategori:", error.message);
    return { success: false, error: "Gagal menyimpan kategori baru. Silakan coba lagi." };
  }

  await logAudit(admin.id, "create_category", `Menambahkan kategori baru: ${name}`);

  revalidatePath("/dashboard/sarpras");
  revalidatePath("/dashboard");
  revalidatePath("/");
  return { success: true, message: `Kategori "${name}" berhasil ditambahkan.` };
}

export async function updateCategory(formData: FormData): Promise<ActionResult> {
  const admin = await requireAdmin();

  const id = Number(formData.get("id"));
  if (!id) {
    return { success: false, error: "ID kategori tidak valid." };
  }

  const raw = {
    name: String(formData.get("name") || "").trim(),
    sarprasType: String(formData.get("sarprasType") || "both").trim(),
  };

  const parsed = categorySchema.safeParse(raw);
  if (!parsed.success) {
    return { success: false, error: parsed.error.issues[0]?.message ?? "Input kategori tidak valid." };
  }

  const { name, sarprasType } = parsed.data;
  const supabase = createServiceClient();

  // Cek duplikat nama pada ID lain
  const { data: duplicate } = await supabase
    .from("categories")
    .select("id")
    .ilike("name", escapeIlikePattern(name))
    .neq("id", id)
    .maybeSingle();

  if (duplicate) {
    return { success: false, error: `Nama kategori "${name}" sudah digunakan oleh kategori lain.` };
  }

  let { error } = await supabase
    .from("categories")
    .update({ name, sarpras_type: sarprasType })
    .eq("id", id);

  if (error && error.code === "42703") {
    const fallback = await supabase
      .from("categories")
      .update({ name })
      .eq("id", id);
    error = fallback.error;
  }

  if (error) {
    console.error("[SIGAP] Gagal mengubah kategori:", error.message);
    return { success: false, error: "Gagal memperbarui kategori. Silakan coba lagi." };
  }

  await logAudit(admin.id, "update_category", `Mengubah kategori ID ${id} menjadi: ${name}`);

  revalidatePath("/dashboard/sarpras");
  revalidatePath("/dashboard");
  revalidatePath("/");
  return { success: true, message: `Kategori "${name}" berhasil diperbarui.` };
}

export async function toggleCategoryStatus(id: number, _currentStatus?: boolean): Promise<ActionResult> {
  void _currentStatus;
  const admin = await requireAdmin();
  if (!Number.isInteger(id) || id <= 0) {
    return { success: false, error: "ID kategori tidak valid." };
  }

  const supabase = createServiceClient();

  const { data: existingCat, error: fetchErr } = await supabase
    .from("categories")
    .select("id, name, is_active")
    .eq("id", id)
    .maybeSingle();

  if (fetchErr || !existingCat) {
    return { success: false, error: "Kategori tidak ditemukan." };
  }

  const nextStatus = !existingCat.is_active;
  const { error } = await supabase
    .from("categories")
    .update({ is_active: nextStatus })
    .eq("id", id);

  if (error) {
    console.error("[SIGAP] Gagal mengubah status kategori:", error.message);
    return { success: false, error: "Gagal mengubah status kategori." };
  }

  const statusLabel = nextStatus ? "mengaktifkan" : "menonaktifkan";
  await logAudit(admin.id, nextStatus ? "enable_category" : "disable_category", `Berhasil ${statusLabel} kategori "${existingCat.name}" (ID ${id})`);

  revalidatePath("/dashboard/sarpras");
  revalidatePath("/dashboard");
  revalidatePath("/");
  return { success: true, message: `Kategori "${existingCat.name}" berhasil di${nextStatus ? "aktifkan" : "nonaktifkan"}.` };
}

export async function deleteCategory(id: number): Promise<ActionResult> {
  const admin = await requireAdmin();
  const supabase = createServiceClient();

  // Cek apakah ada pengaduan yang mereferensikan kategori ini
  const { count, error: countErr } = await supabase
    .from("complaints")
    .select("*", { count: "exact", head: true })
    .eq("category_id", id);

  if (countErr) {
    console.error("[SIGAP] Gagal memeriksa keterkaitan pengaduan:", countErr.message);
    return { success: false, error: "Gagal memeriksa keterkaitan data pengaduan." };
  }

  if ((count ?? 0) > 0) {
    return {
      success: false,
      error: `Kategori tidak dapat dihapus permanen karena terdapat ${count} laporan pengaduan yang terhubung. Silakan nonaktifkan kategori ini agar tidak muncul lagi pada pilihan baru.`,
    };
  }

  const { error } = await supabase
    .from("categories")
    .delete()
    .eq("id", id);

  if (error) {
    console.error("[SIGAP] Gagal menghapus kategori:", error.message);
    return { success: false, error: "Gagal menghapus kategori dari database." };
  }

  await logAudit(admin.id, "delete_category", `Menghapus permanen kategori ID ${id} (0 tiket terkait)`);

  revalidatePath("/dashboard/sarpras");
  revalidatePath("/dashboard");
  revalidatePath("/");
  return { success: true, message: "Kategori berhasil dihapus permanen." };
}

// ─────────────────────────────────────────
// Pengaturan Urutan Tampilan (Reordering)
// ─────────────────────────────────────────

export async function moveLocation(
  id: number,
  direction: "up" | "down"
): Promise<ActionResult> {
  const admin = await requireAdmin();
  const supabase = createServiceClient();

  // Ambil semua lokasi berurutan berdasarkan sort_order lalu id
  const { data: items, error } = await supabase
    .from("locations")
    .select("id, name, sort_order")
    .order("sort_order", { ascending: true })
    .order("id", { ascending: true });

  if (error && error.code === "42703") {
    return {
      success: false,
      error: "Fitur atur urutan memerlukan kolom sort_order. Jalankan migrasi 004_sarpras_sort_order.sql di Supabase.",
    };
  }

  if (error || !items) {
    console.error("[SIGAP] Gagal mengambil daftar lokasi untuk reorder:", error?.message);
    return { success: false, error: "Gagal memuat urutan lokasi saat ini." };
  }

  const currentIndex = items.findIndex((it) => it.id === id);
  if (currentIndex === -1) {
    return { success: false, error: "Lokasi tidak ditemukan." };
  }

  const targetIndex = direction === "up" ? currentIndex - 1 : currentIndex + 1;
  if (targetIndex < 0 || targetIndex >= items.length) {
    return { success: true }; // Sudah paling atas atau paling bawah
  }

  const currentItem = items[currentIndex];
  const targetItem = items[targetIndex];

  // Jika sort_order sama (misalnya semuanya default 0), normalisasi seluruh daftar
  if (currentItem.sort_order === targetItem.sort_order) {
    const normResults = await Promise.all(
      items.map((item, i) => {
        let orderVal = i + 1;
        if (i === currentIndex) orderVal = targetIndex + 1;
        else if (i === targetIndex) orderVal = currentIndex + 1;
        return supabase.from("locations").update({ sort_order: orderVal }).eq("id", item.id);
      })
    );
    const normErr = normResults.find((r) => r.error)?.error;
    if (normErr) {
      console.error("[SIGAP] Gagal memperbarui urutan lokasi:", normErr.message);
      return { success: false, error: "Gagal menyimpan urutan lokasi." };
    }
  } else {
    // Tukar sort_order antara currentItem dan targetItem
    const currentOrder = currentItem.sort_order;
    const targetOrder = targetItem.sort_order;

    const swapResults = await Promise.all([
      supabase.from("locations").update({ sort_order: targetOrder }).eq("id", currentItem.id),
      supabase.from("locations").update({ sort_order: currentOrder }).eq("id", targetItem.id),
    ]);
    const swapErr = swapResults.find((r) => r.error)?.error;
    if (swapErr) {
      console.error("[SIGAP] Gagal menukar urutan lokasi:", swapErr.message);
      return { success: false, error: "Gagal menyimpan urutan lokasi." };
    }
  }

  await logAudit(
    admin.id,
    "reorder_location",
    `Mengubah urutan lokasi "${currentItem.name}" (${direction === "up" ? "naik" : "turun"})`
  );

  revalidatePath("/dashboard/sarpras");
  revalidatePath("/dashboard");
  revalidatePath("/");
  return { success: true, message: `Urutan lokasi "${currentItem.name}" berhasil dipindahkan.` };
}

export async function moveCategory(
  id: number,
  direction: "up" | "down"
): Promise<ActionResult> {
  const admin = await requireAdmin();
  const supabase = createServiceClient();

  // Ambil semua kategori berurutan berdasarkan sort_order lalu id
  const { data: items, error } = await supabase
    .from("categories")
    .select("id, name, sort_order")
    .order("sort_order", { ascending: true })
    .order("id", { ascending: true });

  if (error && error.code === "42703") {
    return {
      success: false,
      error: "Fitur atur urutan memerlukan kolom sort_order. Jalankan migrasi 004_sarpras_sort_order.sql di Supabase.",
    };
  }

  if (error || !items) {
    console.error("[SIGAP] Gagal mengambil daftar kategori untuk reorder:", error?.message);
    return { success: false, error: "Gagal memuat urutan kategori saat ini." };
  }

  const currentIndex = items.findIndex((it) => it.id === id);
  if (currentIndex === -1) {
    return { success: false, error: "Kategori tidak ditemukan." };
  }

  const targetIndex = direction === "up" ? currentIndex - 1 : currentIndex + 1;
  if (targetIndex < 0 || targetIndex >= items.length) {
    return { success: true }; // Sudah paling atas atau paling bawah
  }

  const currentItem = items[currentIndex];
  const targetItem = items[targetIndex];

  // Jika sort_order sama (misalnya semuanya default 0), normalisasi seluruh daftar
  if (currentItem.sort_order === targetItem.sort_order) {
    const normResults = await Promise.all(
      items.map((item, i) => {
        let orderVal = i + 1;
        if (i === currentIndex) orderVal = targetIndex + 1;
        else if (i === targetIndex) orderVal = currentIndex + 1;
        return supabase.from("categories").update({ sort_order: orderVal }).eq("id", item.id);
      })
    );
    const normErr = normResults.find((r) => r.error)?.error;
    if (normErr) {
      console.error("[SIGAP] Gagal memperbarui urutan kategori:", normErr.message);
      return { success: false, error: "Gagal menyimpan urutan kategori." };
    }
  } else {
    // Tukar sort_order antara currentItem dan targetItem
    const currentOrder = currentItem.sort_order;
    const targetOrder = targetItem.sort_order;

    const swapResults = await Promise.all([
      supabase.from("categories").update({ sort_order: targetOrder }).eq("id", currentItem.id),
      supabase.from("categories").update({ sort_order: currentOrder }).eq("id", targetItem.id),
    ]);
    const swapErr = swapResults.find((r) => r.error)?.error;
    if (swapErr) {
      console.error("[SIGAP] Gagal menukar urutan kategori:", swapErr.message);
      return { success: false, error: "Gagal menyimpan urutan kategori." };
    }
  }

  await logAudit(
    admin.id,
    "reorder_category",
    `Mengubah urutan kategori "${currentItem.name}" (${direction === "up" ? "naik" : "turun"})`
  );

  revalidatePath("/dashboard/sarpras");
  revalidatePath("/dashboard");
  revalidatePath("/");
  return { success: true, message: `Urutan kategori "${currentItem.name}" berhasil dipindahkan.` };
}

/** Helper bersama untuk menyimpan urutan baru dalam satu panggilan */
async function reorderSarprasTable(
  table: "locations" | "categories",
  orderedIds: number[],
  auditAction: string,
  label: string
): Promise<ActionResult> {
  const admin = await requireAdmin();
  if (!Array.isArray(orderedIds) || orderedIds.length === 0) {
    return { success: false, error: `Daftar urutan ${label} tidak valid.` };
  }

  const supabase = createServiceClient();
  const { error: probeErr } = await supabase
    .from(table)
    .select("id, sort_order")
    .limit(1);

  if (probeErr && probeErr.code === "42703") {
    return {
      success: false,
      error: "Fitur atur urutan memerlukan kolom sort_order. Jalankan migrasi 004_sarpras_sort_order.sql di Supabase.",
    };
  }

  const updateResults = await Promise.all(
    orderedIds.map((itemId, idx) =>
      supabase.from(table).update({ sort_order: idx + 1 }).eq("id", itemId)
    )
  );

  const updateErr = updateResults.find((r) => r.error)?.error;
  if (updateErr) {
    console.error(`[SIGAP] Gagal reorder ${label}:`, updateErr.message);
    return { success: false, error: `Gagal menyimpan urutan ${label}.` };
  }

  await logAudit(
    admin.id,
    auditAction,
    `Memperbarui urutan ${orderedIds.length} ${label} via drag-and-drop`
  );

  revalidatePath("/dashboard/sarpras");
  revalidatePath("/dashboard");
  revalidatePath("/");
  return { success: true, message: `Urutan ${label} berhasil diperbarui.` };
}

export async function reorderLocations(orderedIds: number[]): Promise<ActionResult> {
  return reorderSarprasTable("locations", orderedIds, "reorder_location", "lokasi");
}

export async function reorderCategories(orderedIds: number[]): Promise<ActionResult> {
  return reorderSarprasTable("categories", orderedIds, "reorder_category", "kategori");
}
