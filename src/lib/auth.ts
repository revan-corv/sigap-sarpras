"use server";

import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { createServiceClient } from "./supabase";

export type StaffUser = {
  id: string;
  email: string;
  fullName: string;
  role: "admin" | "petugas";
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
    if (profileErr && (profileErr.code === "42703" || profileErr.message?.includes("role"))) {
      const fallback = await service
        .from("staff_profiles")
        .select("id, email, full_name, is_active")
        .eq("id", user.id)
        .eq("is_active", true)
        .maybeSingle();
      profile = fallback.data ? { ...fallback.data, role: "admin" } : null;
    }

    if (!profile) {
      return null;
    }

    return {
      id: profile.id,
      email: profile.email,
      fullName: profile.full_name,
      role: (profile.role as "admin" | "petugas") || "admin",
    };
  } catch (err) {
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

  // 1. Cek profil staff & status lockout
  const { data: profile } = await service
    .from("staff_profiles")
    .select("id, email, full_name, is_active, failed_login_count, locked_until")
    .eq("email", email)
    .maybeSingle();

  if (profile) {
    if (!profile.is_active) {
      return { success: false, error: "Akun petugas Anda dinonaktifkan. Hubungi administrator." };
    }

    if (profile.locked_until) {
      const lockTime = new Date(profile.locked_until).getTime();
      const now = Date.now();
      if (lockTime > now) {
        const remainingMinutes = Math.max(1, Math.ceil((lockTime - now) / 60000));
        return {
          success: false,
          error: `Akun terkunci sementara karena beberapa kali gagal login. Silakan coba ${remainingMinutes} menit lagi.`,
        };
      }
    }
  }

  // 2. Coba autentikasi Supabase Auth
  const authClient = await createServerAuthClient();
  const { data: authData, error: authError } = await authClient.auth.signInWithPassword({
    email,
    password,
  });

  if (authError || !authData.user) {
    // Tangani counter kegagalan jika profil ada
    if (profile) {
      const nextFailCount = (profile.failed_login_count || 0) + 1;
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
      } else {
        await service
          .from("staff_profiles")
          .update({ failed_login_count: nextFailCount })
          .eq("id", profile.id);

        return {
          success: false,
          error: `Email atau kata sandi salah.`,
        };
      }
    }

    return { success: false, error: "Email atau kata sandi tidak cocok." };
  }

  // 3. Login sukses: Reset failed_login_count & locked_until
  if (profile) {
    await service
      .from("staff_profiles")
      .update({ failed_login_count: 0, locked_until: null })
      .eq("id", profile.id);
  }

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
