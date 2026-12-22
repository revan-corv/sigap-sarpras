"use server";

import { createServiceClient } from "@/lib/supabase";
import { requireStaff, requireAdmin, createServerAuthClient } from "@/lib/auth";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import {
  createStaffSchema,
  changePasswordSchema,
  passwordSchema,
  userPasswordSchema,
} from "@/lib/validation";

const staffIdSchema = z.string().uuid("ID akun petugas tidak valid.");
const staffRoleSchema = z.enum(["admin", "petugas"], {
  message: "Peran akun harus berupa admin atau petugas.",
});

export type StaffAccountItem = {
  id: string;
  email: string;
  full_name: string;
  role: "admin" | "petugas";
  is_active: boolean;
  failed_login_count: number;
  locked_until: string | null;
  created_at: string;
};

export type ReporterAccountItem = {
  id: string;
  email: string;
  full_name: string;
  area: string;
  phone: string;
  is_active: boolean;
  created_at: string;
  complaint_count: number;
};

export type StaffAuditLogView = {
  id: number;
  actor_name: string;
  target_name: string | null;
  action: string;
  note: string | null;
  created_at: string;
};

export type StaffManagementData = {
  currentUser: {
    id: string;
    email: string;
    fullName: string;
    role: "admin" | "petugas";
  };
  accounts: StaffAccountItem[];
  reporters: ReporterAccountItem[];
  auditLogs: StaffAuditLogView[];
};

export type ActionResult<T = unknown> =
  | { success: true; data?: T; message?: string }
  | { success: false; error: string };

/**
 * Mengambil data untuk halaman kelola akun:
 * - Admin: seluruh akun petugas & log audit
 * - Petugas biasa: hanya profil akun miliknya sendiri
 */
export async function getStaffManagementData(): Promise<StaffManagementData> {
  const current = await requireStaff();
  const supabase = createServiceClient();

  if (current.role === "admin") {
    // 1. Ambil seluruh akun
    let accounts: StaffAccountItem[] = [];
    const { data: accountsData, error: accErr } = await supabase
      .from("staff_profiles")
      .select("id, email, full_name, role, is_active, failed_login_count, locked_until, created_at")
      .order("created_at", { ascending: false });

    if (accErr) {
      // Fallback jika kolom 'role' belum ada di database (migrasi 002 belum dieksekusi)
      if (accErr.code === "42703" || accErr.message?.includes("role")) {
        const { data: fallbackAccounts } = await supabase
          .from("staff_profiles")
          .select("id, email, full_name, is_active, failed_login_count, locked_until, created_at")
          .order("created_at", { ascending: false });
        accounts = (fallbackAccounts ?? []).map((a) => ({
          ...a,
          role: "petugas" as const,
        }));
      } else {
        console.error("[SIGAP] Gagal mengambil daftar akun:", accErr.message);
      }
    } else {
      accounts = (accountsData ?? []) as StaffAccountItem[];
    }

    // 2. Ambil daftar akun pelapor (user_profiles) & hitung jumlah laporan per pelapor
    let reporters: ReporterAccountItem[] = [];
    const { data: repData, error: repErr } = await supabase
      .from("user_profiles")
      .select("id, email, full_name, area, phone, is_active, created_at")
      .order("created_at", { ascending: false });

    if (repErr) {
      if (repErr.code !== "42P01") {
        console.warn("[SIGAP] Gagal mengambil daftar pelapor:", repErr.message);
      }
    } else if (repData && repData.length > 0) {
      const reporterCounts = new Map<string, number>();
      const { data: compUserRows, error: compUserErr } = await supabase
        .from("complaints")
        .select("user_id")
        .not("user_id", "is", null);

      if (!compUserErr && compUserRows) {
        for (const row of compUserRows as Array<{ user_id: string | null }>) {
          if (row.user_id) {
            reporterCounts.set(row.user_id, (reporterCounts.get(row.user_id) || 0) + 1);
          }
        }
      }

      reporters = (
        repData as Array<{
          id: string;
          email: string;
          full_name: string;
          area: string;
          phone: string;
          is_active: boolean;
          created_at: string;
        }>
      ).map((r) => ({
        ...r,
        complaint_count: reporterCounts.get(r.id) || 0,
      }));
    }

    // 3. Ambil log audit terbaru (maks 50 entri)
    const { data: logsData, error: logErr } = await supabase
      .from("staff_audit_logs")
      .select("id, actor_id, target_id, action, note, created_at")
      .order("created_at", { ascending: false })
      .limit(50);

    if (logErr && logErr.code !== "42P01") {
      console.warn("[SIGAP] Gagal mengambil audit logs:", logErr.message);
    }

    // Petakan nama aktor & target dari daftar akun staf & pelapor
    const nameMap = new Map<string, string>();
    accounts.forEach((a) => nameMap.set(a.id, a.full_name));
    reporters.forEach((r) => nameMap.set(r.id, r.full_name));

    const auditLogs: StaffAuditLogView[] = (logsData ?? []).map((l) => ({
      id: l.id,
      actor_name: l.actor_id ? nameMap.get(l.actor_id) || "Petugas Terhapus" : "Sistem",
      target_name: l.target_id ? nameMap.get(l.target_id) || "Akun Terhapus" : null,
      action: l.action,
      note: l.note,
      created_at: l.created_at,
    }));

    return {
      currentUser: current,
      accounts,
      reporters,
      auditLogs,
    };
  } else {
    // Petugas biasa: hanya akun miliknya
    let ownProfile: StaffAccountItem | null = null;
    const { data: pData, error: pErr } = await supabase
      .from("staff_profiles")
      .select("id, email, full_name, role, is_active, failed_login_count, locked_until, created_at")
      .eq("id", current.id)
      .maybeSingle();

    if (pErr && (pErr.code === "42703" || pErr.message?.includes("role"))) {
      const { data: fallbackProfile } = await supabase
        .from("staff_profiles")
        .select("id, email, full_name, is_active, failed_login_count, locked_until, created_at")
        .eq("id", current.id)
        .maybeSingle();
      ownProfile = fallbackProfile ? { ...fallbackProfile, role: "petugas" as const } : null;
    } else {
      ownProfile = pData as StaffAccountItem | null;
    }

    return {
      currentUser: current,
      accounts: ownProfile ? [ownProfile] : [],
      reporters: [],
      auditLogs: [],
    };
  }
}

/**
 * Catat tindakan administratif ke tabel staff_audit_logs (helper server)
 */
async function recordAuditLog(params: {
  actorId: string;
  targetId: string | null;
  action: string;
  note?: string;
}): Promise<void> {
  try {
    const supabase = createServiceClient();
    await supabase.from("staff_audit_logs").insert({
      actor_id: params.actorId,
      target_id: params.targetId,
      action: params.action,
      note: params.note ?? null,
    });
  } catch (err) {
    console.error("[SIGAP Audit] Gagal mencatat log:", err);
  }
}

/**
 * Server Action: Tambah akun petugas baru (Khusus Admin)
 */
export async function createStaffAccount(formData: FormData): Promise<ActionResult> {
  let admin;
  try {
    admin = await requireAdmin();
  } catch (err) {
    return { success: false, error: (err as Error).message };
  }

  const raw = {
    fullName: String(formData.get("fullName") || "").trim(),
    email: String(formData.get("email") || "").trim(),
    password: String(formData.get("password") || ""),
    role: String(formData.get("role") || "petugas"),
  };

  const parsed = createStaffSchema.safeParse(raw);
  if (!parsed.success) {
    const firstIssue = parsed.error.issues[0];
    return { success: false, error: firstIssue?.message ?? "Input tidak valid." };
  }

  const { fullName, email, password, role } = parsed.data;
  const supabase = createServiceClient();

  // Cek apakah email sudah terdaftar di staff_profiles
  const { data: existingProfile } = await supabase
    .from("staff_profiles")
    .select("id")
    .eq("email", email)
    .maybeSingle();

  if (existingProfile) {
    return { success: false, error: "Alamat email ini sudah terdaftar sebagai petugas." };
  }

  // Buat akun di Supabase Auth via admin API
  const { data: authData, error: authErr } = await supabase.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
  });

  if (authErr || !authData.user) {
    console.error("[SIGAP] Gagal membuat auth user:", authErr?.message);
    return { success: false, error: "Gagal membuat akun autentikasi. Pastikan email belum digunakan." };
  }

  const newUserId = authData.user.id;

  // Simpan profil di staff_profiles
  const { error: profileErr } = await supabase.from("staff_profiles").insert({
    id: newUserId,
    email,
    full_name: fullName,
    role,
    is_active: true,
    failed_login_count: 0,
    locked_until: null,
  });

  if (profileErr) {
    console.error("[SIGAP] Gagal menyimpan staff_profiles:", profileErr.message);
    // Bersihkan user auth yang baru dibuat agar tidak menggantung
    await supabase.auth.admin.deleteUser(newUserId).catch(() => undefined);
    return { success: false, error: "Gagal menyimpan profil petugas ke database." };
  }

  // Catat audit log
  await recordAuditLog({
    actorId: admin.id,
    targetId: newUserId,
    action: "create",
    note: `Menambahkan akun ${role.toUpperCase()}: ${fullName} (${email})`,
  });

  revalidatePath("/dashboard/akun");
  return { success: true, message: `Akun untuk ${fullName} berhasil dibuat.` };
}

/**
 * Server Action: Aktifkan / Nonaktifkan akun petugas (Khusus Admin)
 */
export async function toggleStaffStatus(targetId: string, setActive: boolean): Promise<ActionResult> {
  let admin;
  try {
    admin = await requireAdmin();
  } catch (err) {
    return { success: false, error: (err as Error).message };
  }

  const parsedId = staffIdSchema.safeParse(targetId);
  if (!parsedId.success) {
    return { success: false, error: "ID akun petugas tidak valid." };
  }
  const activeFlag = Boolean(setActive);

  if (parsedId.data === admin.id) {
    return { success: false, error: "Anda tidak dapat menonaktifkan akun Anda sendiri." };
  }

  const supabase = createServiceClient();

  // Ambil profil target
  const { data: targetProfile, error: fetchErr } = await supabase
    .from("staff_profiles")
    .select("id, full_name, email, role, is_active")
    .eq("id", parsedId.data)
    .maybeSingle();

  if (fetchErr || !targetProfile) {
    return { success: false, error: "Akun petugas tidak ditemukan." };
  }

  if (targetProfile.is_active === activeFlag) {
    return {
      success: true,
      message: `Akun ${targetProfile.full_name} sudah ${activeFlag ? "aktif" : "nonaktif"}.`,
    };
  }

  // Jika menonaktifkan admin, pastikan ada minimal 1 admin aktif lain
  if (!activeFlag && targetProfile.role === "admin") {
    const { count } = await supabase
      .from("staff_profiles")
      .select("*", { count: "exact", head: true })
      .eq("role", "admin")
      .eq("is_active", true);

    if ((count ?? 0) <= 1) {
      return {
        success: false,
        error: "Tidak dapat menonaktifkan satu-satunya Administrator yang aktif.",
      };
    }
  }

  const { error: updateErr } = await supabase
    .from("staff_profiles")
    .update({ is_active: activeFlag })
    .eq("id", parsedId.data);

  if (updateErr) {
    console.error("[SIGAP] Gagal memperbarui status aktif akun:", updateErr.message);
    return { success: false, error: "Gagal memperbarui status akun." };
  }

  await recordAuditLog({
    actorId: admin.id,
    targetId: parsedId.data,
    action: activeFlag ? "enable" : "disable",
    note: `${activeFlag ? "Mengaktifkan" : "Menonaktifkan"} akun ${targetProfile.full_name} (${targetProfile.email})`,
  });

  revalidatePath("/dashboard/akun");
  return {
    success: true,
    message: `Akun ${targetProfile.full_name} berhasil ${activeFlag ? "diaktifkan" : "dinonaktifkan"}.`,
  };
}

/**
 * Server Action: Ubah peran petugas (admin / petugas) (Khusus Admin)
 */
export async function changeStaffRole(
  targetId: string,
  newRole: "admin" | "petugas"
): Promise<ActionResult> {
  let admin;
  try {
    admin = await requireAdmin();
  } catch (err) {
    return { success: false, error: (err as Error).message };
  }

  const parsedId = staffIdSchema.safeParse(targetId);
  if (!parsedId.success) {
    return { success: false, error: "ID akun petugas tidak valid." };
  }
  const parsedRole = staffRoleSchema.safeParse(newRole);
  if (!parsedRole.success) {
    return {
      success: false,
      error: parsedRole.error.issues[0]?.message ?? "Peran tidak valid.",
    };
  }
  const validTargetId = parsedId.data;
  const validNewRole = parsedRole.data;

  const supabase = createServiceClient();

  const { data: targetProfile, error: fetchErr } = await supabase
    .from("staff_profiles")
    .select("id, full_name, email, role, is_active")
    .eq("id", validTargetId)
    .maybeSingle();

  if (fetchErr || !targetProfile) {
    return { success: false, error: "Akun petugas tidak ditemukan." };
  }

  if (targetProfile.role === validNewRole) {
    return { success: false, error: "Peran akun tidak berubah." };
  }

  // Jika admin menurunkan perannya sendiri, pastikan masih ada admin aktif lain
  if (validTargetId === admin.id && validNewRole === "petugas") {
    const { count } = await supabase
      .from("staff_profiles")
      .select("*", { count: "exact", head: true })
      .eq("role", "admin")
      .eq("is_active", true);

    if ((count ?? 0) <= 1) {
      return {
        success: false,
        error: "Tidak dapat mengubah peran Anda sendiri karena Anda satu-satunya Administrator aktif.",
      };
    }
  }

  const { error: updateErr } = await supabase
    .from("staff_profiles")
    .update({ role: validNewRole })
    .eq("id", validTargetId);

  if (updateErr) {
    console.error("[SIGAP] Gagal mengubah peran akun:", updateErr.message);
    return { success: false, error: "Gagal mengubah peran akun." };
  }

  await recordAuditLog({
    actorId: admin.id,
    targetId: validTargetId,
    action: "change_role",
    note: `Mengubah peran ${targetProfile.full_name} menjadi ${validNewRole.toUpperCase()}`,
  });

  revalidatePath("/dashboard/akun");
  return {
    success: true,
    message: `Peran ${targetProfile.full_name} berhasil diubah menjadi ${validNewRole}.`,
  };
}

/**
 * Server Action: Reset kata sandi petugas lain oleh Admin (Khusus Admin)
 */
export async function adminResetStaffPassword(
  targetId: string,
  newPassword: string
): Promise<ActionResult> {
  let admin;
  try {
    admin = await requireAdmin();
  } catch (err) {
    return { success: false, error: (err as Error).message };
  }

  const parsedId = staffIdSchema.safeParse(targetId);
  if (!parsedId.success) {
    return { success: false, error: "ID akun petugas tidak valid." };
  }
  const validTargetId = parsedId.data;

  const parsed = passwordSchema.safeParse(newPassword);
  if (!parsed.success) {
    return {
      success: false,
      error: parsed.error.issues[0]?.message ?? "Kata sandi tidak memenuhi kriteria keamanan.",
    };
  }

  const supabase = createServiceClient();

  const { data: targetProfile, error: fetchErr } = await supabase
    .from("staff_profiles")
    .select("id, full_name, email")
    .eq("id", validTargetId)
    .maybeSingle();

  if (fetchErr || !targetProfile) {
    return { success: false, error: "Akun petugas tidak ditemukan." };
  }

  // Update password di Supabase Auth
  const { error: authErr } = await supabase.auth.admin.updateUserById(validTargetId, {
    password: newPassword,
  });

  if (authErr) {
    console.error("[SIGAP] Gagal reset kata sandi auth:", authErr.message);
    return { success: false, error: "Gagal menyetel ulang kata sandi." };
  }

  // Reset juga status lockout & hitungan gagal
  await supabase
    .from("staff_profiles")
    .update({ failed_login_count: 0, locked_until: null })
    .eq("id", validTargetId);

  await recordAuditLog({
    actorId: admin.id,
    targetId: validTargetId,
    action: "reset_password",
    note: `Mereset kata sandi akun ${targetProfile.full_name} (${targetProfile.email})`,
  });

  return {
    success: true,
    message: `Kata sandi untuk ${targetProfile.full_name} berhasil diperbarui.`,
  };
}

/**
 * Server Action: Ubah kata sandi sendiri (bisa dilakukan oleh Admin maupun Petugas biasa)
 */
export async function changeOwnPassword(formData: FormData): Promise<ActionResult> {
  const staff = await requireStaff();

  const raw = {
    currentPassword: String(formData.get("currentPassword") || ""),
    newPassword: String(formData.get("newPassword") || ""),
  };

  const parsed = changePasswordSchema.safeParse(raw);
  if (!parsed.success) {
    return {
      success: false,
      error: parsed.error.issues[0]?.message ?? "Input kata sandi tidak valid.",
    };
  }

  const { currentPassword, newPassword } = parsed.data;

  // Verifikasi kata sandi lama
  const authClient = await createServerAuthClient();
  const { error: verifyErr } = await authClient.auth.signInWithPassword({
    email: staff.email,
    password: currentPassword,
  });

  if (verifyErr) {
    return { success: false, error: "Kata sandi saat ini salah." };
  }

  // Update ke kata sandi baru lewat sesi user yang baru diverifikasi agar cookie sesi tetap sinkron
  const { error: updateErr } = await authClient.auth.updateUser({
    password: newPassword,
  });

  if (updateErr) {
    console.error("[SIGAP] Gagal perbarui kata sandi sendiri:", updateErr.message);
    return { success: false, error: "Gagal memperbarui kata sandi." };
  }

  // Reset hitungan gagal jika ada
  const supabase = createServiceClient();
  await supabase
    .from("staff_profiles")
    .update({ failed_login_count: 0, locked_until: null })
    .eq("id", staff.id);

  await recordAuditLog({
    actorId: staff.id,
    targetId: staff.id,
    action: "change_password",
    note: `Mengubah kata sandi mandiri`,
  });

  return { success: true, message: "Kata sandi Anda berhasil diperbarui." };
}

/**
 * Server Action: Aktifkan / Nonaktifkan akun pelapor (Khusus Admin)
 */
export async function toggleReporterStatus(
  targetId: string,
  setActive: boolean
): Promise<ActionResult> {
  let admin;
  try {
    admin = await requireAdmin();
  } catch (err) {
    return { success: false, error: (err as Error).message };
  }

  const parsedId = staffIdSchema.safeParse(targetId);
  if (!parsedId.success) {
    return { success: false, error: "ID akun pelapor tidak valid." };
  }
  const activeFlag = Boolean(setActive);
  const supabase = createServiceClient();

  const { data: targetProfile, error: fetchErr } = await supabase
    .from("user_profiles")
    .select("id, full_name, email, is_active")
    .eq("id", parsedId.data)
    .maybeSingle();

  if (fetchErr || !targetProfile) {
    return { success: false, error: "Akun pelapor tidak ditemukan." };
  }

  if (targetProfile.is_active === activeFlag) {
    return {
      success: true,
      message: `Akun pelapor ${targetProfile.full_name} sudah ${activeFlag ? "aktif" : "nonaktif"}.`,
    };
  }

  const { error: updateErr } = await supabase
    .from("user_profiles")
    .update({ is_active: activeFlag })
    .eq("id", parsedId.data);

  if (updateErr) {
    console.error("[SIGAP] Gagal mengubah status akun pelapor:", updateErr.message);
    return { success: false, error: "Gagal memperbarui status akun pelapor." };
  }

  await recordAuditLog({
    actorId: admin.id,
    targetId: parsedId.data,
    action: activeFlag ? "enable_reporter" : "disable_reporter",
    note: `${activeFlag ? "Mengaktifkan" : "Menonaktifkan"} akun pelapor ${targetProfile.full_name} (${targetProfile.email})`,
  });

  revalidatePath("/dashboard/akun");
  return {
    success: true,
    message: `Akun pelapor ${targetProfile.full_name} berhasil ${activeFlag ? "diaktifkan" : "dinonaktifkan"}.`,
  };
}

/**
 * Server Action: Reset kata sandi akun pelapor oleh Admin (Khusus Admin)
 */
export async function adminResetReporterPassword(
  targetId: string,
  newPassword: string
): Promise<ActionResult> {
  let admin;
  try {
    admin = await requireAdmin();
  } catch (err) {
    return { success: false, error: (err as Error).message };
  }

  const parsedId = staffIdSchema.safeParse(targetId);
  if (!parsedId.success) {
    return { success: false, error: "ID akun pelapor tidak valid." };
  }

  const parsedPass = userPasswordSchema.safeParse(newPassword);
  if (!parsedPass.success) {
    return {
      success: false,
      error:
        parsedPass.error.issues[0]?.message ??
        "Kata sandi tidak memenuhi kriteria keamanan (min. 8 karakter, huruf & angka).",
    };
  }

  const supabase = createServiceClient();

  const { data: targetProfile, error: fetchErr } = await supabase
    .from("user_profiles")
    .select("id, full_name, email")
    .eq("id", parsedId.data)
    .maybeSingle();

  if (fetchErr || !targetProfile) {
    return { success: false, error: "Akun pelapor tidak ditemukan." };
  }

  const { error: authErr } = await supabase.auth.admin.updateUserById(parsedId.data, {
    password: parsedPass.data,
  });

  if (authErr) {
    console.error("[SIGAP] Gagal reset kata sandi pelapor:", authErr.message);
    return { success: false, error: "Gagal menyetel ulang kata sandi pelapor." };
  }

  await recordAuditLog({
    actorId: admin.id,
    targetId: parsedId.data,
    action: "reset_reporter_password",
    note: `Mereset kata sandi pelapor ${targetProfile.full_name} (${targetProfile.email})`,
  });

  revalidatePath("/dashboard/akun");
  return {
    success: true,
    message: `Kata sandi pelapor ${targetProfile.full_name} berhasil diperbarui.`,
  };
}
