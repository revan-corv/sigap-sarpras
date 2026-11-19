/**
 * proxy.ts — Proteksi rute /dashboard/* (Next.js 16+)
 *
 * Memberikan lapisan perlindungan awal: redirect ke /login jika tidak ada
 * cookie sesi Supabase SSR. Verifikasi sesi yang sesungguhnya (via getStaffSession)
 * tetap dilakukan di Server Component — file ini hanyalah lapisan tambahan
 * untuk menghindari rendering Server Component yang tidak perlu.
 *
 * Catatan: File proxy berjalan di Edge runtime dan tidak memiliki akses
 * ke Supabase service role key. Pengecekan di sini hanya berbasis keberadaan cookie;
 * otentikasi penuh tetap diverifikasi di dashboard/page.tsx melalui getStaffSession().
 */

import { NextRequest, NextResponse } from "next/server";

// Next.js 16+ menggunakan nama export "proxy" di src/proxy.ts
export function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;

  if (pathname.startsWith("/dashboard")) {
    // Supabase SSR menyimpan sesi di cookie dengan awalan "sb-"
    const hasSbCookie = request.cookies
      .getAll()
      .some((c) => c.name.startsWith("sb-"));

    if (!hasSbCookie) {
      const loginUrl = new URL("/login", request.url);
      loginUrl.searchParams.set("next", pathname);
      return NextResponse.redirect(loginUrl);
    }
  }

  return NextResponse.next();
}

export const config = {
  matcher: ["/dashboard/:path*"],
};
