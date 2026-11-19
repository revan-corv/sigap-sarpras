import Link from "next/link";
import { redirect } from "next/navigation";
import { getStaffSession } from "@/lib/auth";
import LoginForm from "@/app/login/login-form";
import { LibraryLogo } from "@/components/library-assets";

export const metadata = {
  title: "Login Petugas | SIGAP SARPRAS Bangkalan",
  description: "Portal masuk petugas sarana dan prasarana Perpustakaan Daerah Kabupaten Bangkalan",
};

export default async function LoginPage() {
  const staff = await getStaffSession();
  if (staff) {
    redirect("/dashboard");
  }

  return (
    <main className="min-h-screen bg-[var(--bg)] text-[var(--ink)] flex flex-col justify-center items-center px-4 py-8 sm:py-12">
      <div className="w-full max-w-[420px] mx-auto space-y-6">
        {/* Kartu Login Petugas (420 px) */}
        <div className="card-v3 p-6 sm:p-8">
          {/* Logo & Judul */}
          <div className="text-center mb-6">
            <div className="inline-flex items-center justify-center mb-3">
              <LibraryLogo className="w-9 h-9" />
            </div>
            <h1 className="text-2xl font-bold text-[var(--ink)] tracking-tight">
              Masuk petugas
            </h1>
            <p className="text-xs sm:text-sm text-[var(--ink-2)] mt-1">
              Perpustakaan Daerah Kabupaten Bangkalan
            </p>
          </div>

          {/* Form */}
          <LoginForm />
        </div>

        {/* Footer info & link kembali */}
        <div className="text-center space-y-2">
          <Link
            href="/"
            className="inline-flex items-center gap-1.5 text-xs sm:text-sm font-bold text-[var(--teal)] hover:underline min-h-[44px] px-2"
          >
            <svg
              className="w-4 h-4"
              fill="none"
              stroke="currentColor"
              viewBox="0 0 24 24"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={2}
                d="M10 19l-7-7m0 0l7-7m-7 7h18"
              />
            </svg>
            Kembali ke formulir pengaduan
          </Link>
          <p className="text-[11px] text-[var(--ink-2)]">
            Dinas Perpustakaan dan Kearsipan Kabupaten Bangkalan
          </p>
        </div>
      </div>
    </main>
  );
}
