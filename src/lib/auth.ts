"use server";

import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { createServiceClient } from "./supabase";
import { registerUserSchema, userPasswordSchema } from "./validation";

export type StaffUser = {
  id: string;
  email: string;
  fullName: string;
  role: "admin" | "petugas";
};

export type AuthenticatedUser = {
  id: string;
  email: string;
  fullName: string;
  area: string;
  phone: string;
  accountType: "pelapor" | "admin" | "petugas";
};

/**
 * Buat Supabase SSR Client yang menyimpan session ke cookies Next.js
 */
export async function createServerAuthClient() {
  const cookieStore = await cookies();
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

  if (!supabaseUrl || !anonKey) {
    throw new Error("NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_ANON_KEY must be set");
  }

  return createServerClient(supabaseUrl, anonKey, {
    cookies: {
      getAll() {
        return cookieStore.getAll();
      },
      setAll(cookiesToSet) {
        try {
          cookiesToSet.forEach(({ name, value, options }) => {
            cookieStore.set(name, value, options);
          });
        } catch {
          // Abaikan jika dipanggil dari Server Component murni
        }
      },
    },
  });
}

/**
 * Cek session staff yang sedang aktif
 */
export async function getStaffSession(): Promise<StaffUser | null> {
  try {
    const authClient = await createServerAuthClient();
    const {
      data: { user },
      error: userError,
    } = await authClient.auth.getUser();

    if (userError || !user) {
      return null;
    }

    const service = createServiceClient();
    const { data: initialProfile, error: profileErr } = await service
      .from("staff_profiles")
      .select("id, email, full_name, is_active, role")
      .eq("id", user.id)
      .eq("is_active", true)
      .maybeSingle();

    let profile = initialProfile;

    // Fallback jika kolom 'role' belum dibuat di database (migrasi 002 belum dijalankan)
    // Fail-closed: gunakan peran paling rendah ('petugas'), jangan pernah naikkan ke 'admin'
    if (profileErr && (profileErr.code === "42703" || profileErr.message?.includes("role"))) {
      const fallback = await service
        .from("staff_profiles")
        .select("id, email, full_name, is_active")
        .eq("id", user.id)
        .eq("is_active", true)
        .maybeSingle();
      profile = fallback.data ? { ...fallback.data, role: "petugas" } : null;
    }

    if (!profile) {
      return null;
    }

    return {
      id: profile.id,
      email: profile.email,
      fullName: profile.full_name,
      role: profile.role === "admin" ? "admin" : "petugas",
    };
  } catch (err) {
    if (
      err &&
      typeof err === "object" &&
      "digest" in err &&
      (err as { digest?: string }).digest === "DYNAMIC_SERVER_USAGE"
    ) {
      throw err;
    }
    console.error("Error getStaffSession:", err);
    return null;
  }
}

/**
 * Memastikan pengguna yang login adalah staf aktif (admin atau petugas).
 * Melempar error jika belum login / nonaktif.
 */
export async function requireStaff(): Promise<StaffUser> {
  const staff = await getStaffSession();
  if (!staff) {
    throw new Error("Sesi tidak valid atau telah berakhir.");
  }
  return staff;
}

/**
 * Memastikan pengguna yang login adalah Administrator aktif.
 * Melempar error jika bukan admin.
 */
export async function requireAdmin(): Promise<StaffUser> {
  const staff = await requireStaff();
  if (staff.role !== "admin") {
    throw new Error("Akses ditolak. Tindakan ini memerlukan hak akses Administrator.");
  }
  return staff;
}

export type LoginResult =
  | { success: true; redirect: string }
  | { success: false; error: string };

/**
 * Server Action: Login staff
 */
export async function loginStaff(formData: FormData): Promise<LoginResult> {
  const email = String(formData.get("email") || "").toLowerCase().trim();
  const password = String(formData.get("password") || "");

  if (!email || !password) {
    return { success: false, error: "Email dan kata sandi wajib diisi." };
  }

  const service = createServiceClient();

  // 1. Cek profil staff & status lockout aktif (jangan bocorkan is_active sebelum password valid)
  const { data: profile } = await service
    .from("staff_profiles")
    .select("id, email, full_name, is_active, failed_login_count, locked_until")
    .eq("email", email)
    .maybeSingle();

  const lockTime = profile?.locked_until ? new Date(profile.locked_until).getTime() : 0;
  const isCurrentlyLocked = Boolean(profile?.locked_until && lockTime > Date.now());

  if (isCurrentlyLocked) {
    const remainingMinutes = Math.max(1, Math.ceil((lockTime - Date.now()) / 60000));
    return {
      success: false,
      error: `Akun terkunci sementara karena beberapa kali gagal login. Silakan coba ${remainingMinutes} menit lagi.`,
    };
  }

  // 2. Coba autentikasi Supabase Auth terlebih dahulu
  const authClient = await createServerAuthClient();
  const { data: authData, error: authError } = await authClient.auth.signInWithPassword({
    email,
    password,
  });

  if (authError || !authData.user) {
    // Tangani counter kegagalan jika profil ada; reset hitungan dasar jika lockout lama sudah kedaluwarsa
    if (profile) {
      const lockExpired = Boolean(profile.locked_until && lockTime <= Date.now());
      const baseCount = lockExpired ? 0 : (profile.failed_login_count || 0);
      const nextFailCount = baseCount + 1;

      if (nextFailCount >= 5) {
        const lockUntil = new Date(Date.now() + 15 * 60 * 1000).toISOString();
        await service
          .from("staff_profiles")
          .update({ failed_login_count: 5, locked_until: lockUntil })
          .eq("id", profile.id);

        return {
          success: false,
          error: "Terlalu banyak percobaan gagal. Akun dikunci selama 15 menit demi keamanan.",
        };
      }

      await service
        .from("staff_profiles")
        .update({ failed_login_count: nextFailCount, locked_until: null })
        .eq("id", profile.id);
    }

    // Kembalikan pesan identik baik profil ada maupun tidak agar tidak membantu enumerasi email
    return { success: false, error: "Email atau kata sandi salah." };
  }

  // 3. Password valid: pastikan profil ada dan aktif sebelum izinkan masuk dashboard
  if (!profile) {
    await authClient.auth.signOut().catch(() => undefined);
    return { success: false, error: "Akun belum terdaftar sebagai petugas aktif. Hubungi administrator." };
  }

  if (!profile.is_active) {
    await authClient.auth.signOut().catch(() => undefined);
    return { success: false, error: "Akun petugas Anda dinonaktifkan. Hubungi administrator." };
  }

  // 4. Login sukses: Reset failed_login_count & locked_until
  await service
    .from("staff_profiles")
    .update({ failed_login_count: 0, locked_until: null })
    .eq("id", profile.id);

  return { success: true, redirect: "/dashboard" };
}

/**
 * Server Action: Logout staff
 */
export async function logoutStaff() {
  try {
    const authClient = await createServerAuthClient();
    await authClient.auth.signOut();
  } catch (err) {
    console.error("Error logoutStaff:", err);
  }
  redirect("/login");
}

/**
 * Ambil sesi pengguna yang terautentikasi (baik pelapor terdaftar maupun staf/admin).
 * Tidak pernah memberikan hak staf kepada akun pelapor.
 */
export async function getAuthenticatedUser(): Promise<AuthenticatedUser | null> {
  try {
    const authClient = await createServerAuthClient();
    const {
      data: { user },
      error: userError,
    } = await authClient.auth.getUser();

    if (userError || !user) {
      return null;
    }

    const service = createServiceClient();

    // 1. Cek apakah user ini adalah staf aktif
    const { data: staffProfile } = await service
      .from("staff_profiles")
      .select("id, email, full_name, is_active, role")
      .eq("id", user.id)
      .eq("is_active", true)
      .maybeSingle();

    if (staffProfile) {
      return {
        id: staffProfile.id,
        email: staffProfile.email,
        fullName: staffProfile.full_name,
        area: "Kecamatan Bangkalan",
        phone: "",
        accountType: staffProfile.role === "admin" ? "admin" : "petugas",
      };
    }

    // 2. Cek apakah user ini adalah pelapor terdaftar
    const { data: userProfile, error: upErr } = await service
      .from("user_profiles")
      .select("id, email, full_name, area, phone, is_active")
      .eq("id", user.id)
      .eq("is_active", true)
      .maybeSingle();

    if (userProfile) {
      return {
        id: userProfile.id,
        email: userProfile.email,
        fullName: userProfile.full_name,
        area: userProfile.area || "Kecamatan Bangkalan",
        phone: userProfile.phone || "",
        accountType: "pelapor",
      };
    }

    // Fallback bila tabel user_profiles belum dibuat di DB (migrasi 006 belum dijalankan)
    if (upErr && (upErr.code === "42P01" || upErr.message?.includes("user_profiles"))) {
      const meta = user.user_metadata as Record<string, unknown> | undefined;
      if (meta?.account_type === "pelapor" && user.email) {
        return {
          id: user.id,
          email: user.email,
          fullName: String(meta.full_name || user.email),
          area: String(meta.area || "Kecamatan Bangkalan"),
          phone: String(meta.phone || ""),
          accountType: "pelapor",
        };
      }
    }

    return null;
  } catch (err) {
    if (
      err &&
      typeof err === "object" &&
      "digest" in err &&
      (err as { digest?: string }).digest === "DYNAMIC_SERVER_USAGE"
    ) {
      throw err;
    }
    console.error("Error getAuthenticatedUser:", err);
    return null;
  }
}

export type RegisterResult =
  | { success: true; message: string; email: string }
  | { success: false; error: string };

/**
 * Server Action: Registrasi mandiri akun user (pelapor)
 */
export async function registerPublicUser(formData: FormData): Promise<RegisterResult> {
  const raw = {
    fullName: String(formData.get("fullName") || "").trim(),
    email: String(formData.get("email") || "").trim().toLowerCase(),
    phone: String(formData.get("phone") || "").trim(),
    area: String(formData.get("area") || "").trim(),
    password: String(formData.get("password") || ""),
  };
  const confirmPassword = String(formData.get("confirmPassword") || "");

  const parsed = registerUserSchema.safeParse(raw);
  if (!parsed.success) {
    return {
      success: false,
      error: parsed.error.issues[0]?.message ?? "Data pendaftaran tidak valid.",
    };
  }

  if (parsed.data.password !== confirmPassword) {
    return {
      success: false,
      error: "Konfirmasi kata sandi tidak cocok.",
    };
  }

  const service = createServiceClient();

  // Pastikan email belum dipakai akun staf atau user
  const { data: existingStaff } = await service
    .from("staff_profiles")
    .select("id")
    .eq("email", parsed.data.email)
    .maybeSingle();

  if (existingStaff) {
    return {
      success: false,
      error: "Email ini sudah terdaftar. Silakan masuk menggunakan akun Anda.",
    };
  }

  const { data: createdAuth, error: createAuthErr } = await service.auth.admin.createUser({
    email: parsed.data.email,
    password: parsed.data.password,
    email_confirm: true,
    user_metadata: {
      account_type: "pelapor",
      full_name: parsed.data.fullName,
      area: parsed.data.area,
      phone: parsed.data.phone,
    },
  });

  if (createAuthErr || !createdAuth.user) {
    const msg = createAuthErr?.message?.toLowerCase() ?? "";
    if (msg.includes("already") || msg.includes("exists") || msg.includes("registered")) {
      return {
        success: false,
        error: "Email ini sudah terdaftar. Silakan masuk menggunakan akun Anda.",
      };
    }
    console.error("[SIGAP] Error registerPublicUser auth:", createAuthErr?.message);
    return {
      success: false,
      error: "Gagal membuat akun. Silakan coba lagi.",
    };
  }

  const { error: profileErr } = await service.from("user_profiles").insert({
    id: createdAuth.user.id,
    email: parsed.data.email,
    full_name: parsed.data.fullName,
    area: parsed.data.area,
    phone: parsed.data.phone,
    is_active: true,
  });

  if (profileErr) {
    if (profileErr.code === "42P01" || profileErr.message?.includes("user_profiles")) {
      console.warn(
        "[SIGAP] Tabel user_profiles belum ada (migrasi 006 belum dijalankan); menggunakan user_metadata."
      );
    } else {
      await service.auth.admin.deleteUser(createdAuth.user.id).catch(() => undefined);
      console.error("[SIGAP] Error insert user_profiles:", profileErr.message);
      return {
        success: false,
        error: "Gagal menyimpan profil akun. Silakan coba lagi.",
      };
    }
  }

  return {
    success: true,
    email: parsed.data.email,
    message: "Akun berhasil dibuat! Silakan masuk menggunakan email dan kata sandi Anda.",
  };
}

/**
 * Server Action: Login terpadu untuk User (Pelapor) dan Petugas/Admin.
 * - Jika email ada di staff_profiles → delegasikan ke loginStaff (arah ke /dashboard)
 * - Jika tidak → login sebagai user pelapor (arah ke /)
 */
export async function loginPortalAccount(formData: FormData): Promise<LoginResult> {
  const email = String(formData.get("email") || "").toLowerCase().trim();
  const password = String(formData.get("password") || "");

  if (!email || !password) {
    return { success: false, error: "Email dan kata sandi wajib diisi." };
  }

  const service = createServiceClient();
  const { data: staffMatch } = await service
    .from("staff_profiles")
    .select("id")
    .eq("email", email)
    .maybeSingle();

  if (staffMatch) {
    return loginStaff(formData);
  }

  const authClient = await createServerAuthClient();
  const { data: authData, error: authError } = await authClient.auth.signInWithPassword({
    email,
    password,
  });

  if (authError || !authData.user) {
    return { success: false, error: "Email atau kata sandi salah." };
  }

  const { data: userProfile, error: upErr } = await service
    .from("user_profiles")
    .select("id, is_active")
    .eq("id", authData.user.id)
    .maybeSingle();

  if (upErr && (upErr.code === "42P01" || upErr.message?.includes("user_profiles"))) {
    const meta = authData.user.user_metadata as Record<string, unknown> | undefined;
    if (meta?.account_type === "pelapor") {
      return { success: true, redirect: "/" };
    }
  }

  if (!userProfile) {
    await authClient.auth.signOut().catch(() => undefined);
    return {
      success: false,
      error: "Akun belum terdaftar. Silakan buat akun terlebih dahulu pada tab Daftar.",
    };
  }

  if (!userProfile.is_active) {
    await authClient.auth.signOut().catch(() => undefined);
    return {
      success: false,
      error: "Akun Anda dinonaktifkan. Hubungi petugas perpustakaan.",
    };
  }

  return { success: true, redirect: "/" };
}

/**
 * Server Action: Ganti kata sandi mandiri oleh akun yang sedang login (pelapor / staf)
 */
export async function changeAuthenticatedUserPassword(
  formData: FormData
): Promise<{ success: true; message: string } | { success: false; error: string }> {
  const user = await getAuthenticatedUser();
  if (!user) {
    return { success: false, error: "Sesi login tidak valid. Silakan masuk ulang." };
  }

  const currentPassword = String(formData.get("currentPassword") || "");
  const newPassword = String(formData.get("newPassword") || "");
  const confirmPassword = String(formData.get("confirmPassword") || "");

  if (!currentPassword) {
    return { success: false, error: "Kata sandi saat ini wajib diisi." };
  }

  const parsedPass = userPasswordSchema.safeParse(newPassword);
  if (!parsedPass.success) {
    return {
      success: false,
      error: parsedPass.error.issues[0]?.message ?? "Kata sandi baru tidak valid.",
    };
  }

  if (newPassword !== confirmPassword) {
    return { success: false, error: "Konfirmasi kata sandi baru tidak cocok." };
  }

  const authClient = await createServerAuthClient();
  const { error: verifyErr } = await authClient.auth.signInWithPassword({
    email: user.email,
    password: currentPassword,
  });

  if (verifyErr) {
    return { success: false, error: "Kata sandi saat ini salah." };
  }

  const { error: updateErr } = await authClient.auth.updateUser({
    password: parsedPass.data,
  });

  if (updateErr) {
    console.error("[SIGAP] Gagal ubah kata sandi pengguna:", updateErr.message);
    return { success: false, error: "Gagal memperbarui kata sandi. Silakan coba lagi." };
  }

  return { success: true, message: "Kata sandi Anda berhasil diperbarui." };
}
