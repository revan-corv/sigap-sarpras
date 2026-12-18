import { redirect } from "next/navigation";
import { getAuthenticatedUser } from "@/lib/auth";
import LoginForm from "@/app/login/login-form";
import { LibraryLogo } from "@/components/library-assets";

export const metadata = {
  title: "Masuk & Daftar | SIGAP SARPRAS Bangkalan",
  description: "Portal masuk dan pendaftaran akun pelapor sarana dan prasarana Perpustakaan Daerah Kabupaten Bangkalan",
};

export default async function LoginPage() {
  const user = await getAuthenticatedUser();
  if (user) {
    if (user.accountType === "admin" || user.accountType === "petugas") {
      redirect("/dashboard");
    }
    redirect("/");
  }

  return (
    <main className="min-h-screen bg-[var(--bg)] text-[var(--ink)] flex flex-col justify-center items-center px-4 py-8 sm:py-12">
      <div className="w-full max-w-[460px] mx-auto space-y-6">
        {/* Kartu Masuk / Daftar (460 px) */}
        <div className="card-v3 p-6 sm:p-8">
          {/* Logo & Judul */}
          <div className="text-center mb-6">
            <div className="inline-flex items-center justify-center mb-3">
              <LibraryLogo className="w-9 h-9" />
            </div>
            <h1 className="text-2xl font-bold text-[var(--ink)] tracking-tight">
              SIGAP SARPRAS
            </h1>
            <p className="text-xs sm:text-sm text-[var(--ink-2)] mt-1">
              Perpustakaan Daerah Kabupaten Bangkalan
            </p>
          </div>

          {/* Form Masuk & Daftar */}
          <LoginForm />
        </div>

        {/* Footer info */}
        <div className="text-center space-y-1">
          <p className="text-xs text-[var(--ink-2)]">
            Silakan daftar terlebih dahulu jika belum memiliki akun, lalu masuk untuk melapor.
          </p>
          <p className="text-[11px] text-[var(--ink-2)]">
            Dinas Perpustakaan dan Kearsipan Kabupaten Bangkalan
          </p>
        </div>
      </div>
    </main>
  );
}
