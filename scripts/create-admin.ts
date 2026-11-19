import { createClient } from "@supabase/supabase-js";
import * as fs from "node:fs";
import * as path from "node:path";

function loadEnv() {
  const envLocal = path.resolve(process.cwd(), ".env.local");
  const envMain = path.resolve(process.cwd(), ".env");
  if (fs.existsSync(envLocal)) {
    try {
      process.loadEnvFile(envLocal);
    } catch {}
  } else if (fs.existsSync(envMain)) {
    try {
      process.loadEnvFile(envMain);
    } catch {}
  }
}

async function main() {
  loadEnv();

  const args = process.argv.slice(2);
  if (args.length < 3) {
    console.error('Penggunaan: npm run create-admin -- <email> <password> "<nama>"');
    process.exit(1);
  }

  const [email, password, fullName] = args;

  if (!email || !email.includes("@")) {
    console.error("Error: Alamat email tidak valid.");
    process.exit(1);
  }

  if (!password || password.length < 10) {
    console.error("Error: Kata sandi minimal 10 karakter.");
    process.exit(1);
  }

  if (!fullName || fullName.trim().length === 0) {
    console.error("Error: Nama lengkap tidak boleh kosong.");
    process.exit(1);
  }

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

  if (!supabaseUrl || !serviceRoleKey) {
    console.error(
      "Error: NEXT_PUBLIC_SUPABASE_URL dan SUPABASE_SERVICE_ROLE_KEY harus disetel di file environment (.env.local atau .env)."
    );
    process.exit(1);
  }

  const supabase = createClient(supabaseUrl, serviceRoleKey, {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
    },
  });

  console.log(`Membuat akun staff untuk ${email}...`);

  // 1. Buat user di Supabase Auth
  const { data: authData, error: authError } = await supabase.auth.admin.createUser({
    email: email.toLowerCase().trim(),
    password,
    email_confirm: true,
  });

  let userId: string;

  if (authError) {
    // Jika user auth sudah ada, cari user id berdasarkan email
    console.warn(`Pemberitahuan auth: ${authError.message}. Mencari user yang sudah ada...`);
    const { data: listData, error: listError } = await supabase.auth.admin.listUsers();
    if (listError) {
      console.error("Gagal memeriksa user yang sudah ada:", listError.message);
      process.exit(1);
    }
    const existing = listData.users.find(
      (u) => u.email?.toLowerCase() === email.toLowerCase().trim()
    );
    if (!existing) {
      console.error("Gagal membuat atau menemukan user:", authError.message);
      process.exit(1);
    }
    userId = existing.id;
  } else {
    userId = authData.user.id;
  }

  // 2. Masukkan / perbarui profil di staff_profiles
  const { error: profileError } = await supabase.from("staff_profiles").upsert(
    {
      id: userId,
      email: email.toLowerCase().trim(),
      full_name: fullName.trim(),
      role: "admin",
      is_active: true,
      failed_login_count: 0,
      locked_until: null,
    },
    { onConflict: "id" }
  );

  if (profileError) {
    console.error("Gagal membuat/memperbarui profil staff:", profileError.message);
    process.exit(1);
  }

  console.log(`Akun petugas berhasil dibuat/dikonfigurasi untuk ${email} (ID: ${userId})`);
}

main().catch((err) => {
  console.error("Unexpected error:", err);
  process.exit(1);
});
