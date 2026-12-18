/**
 * proxy.ts — Proteksi rute & Content-Security-Policy dengan Nonce (Next.js 16+)
 *
 * 1. Menghasilkan cryptographic nonce acak per-request.
 * 2. Menerapkan Content-Security-Policy (CSP) yang ketat dengan nonce untuk inline scripts,
 *    serta mengizinkan skrip resmi Google reCAPTCHA dan koneksi Supabase & Brevo.
 * 3. Memberikan proteksi rute /dashboard/*: redirect ke /login jika tidak ada
 *    cookie sesi Supabase SSR.
 */

import { NextRequest, NextResponse } from "next/server";

export function generateCsp(nonce: string, isDev = false): string {
  return `
    default-src 'self';
    script-src 'self' 'nonce-${nonce}' 'strict-dynamic' https://www.google.com/recaptcha/ https://www.gstatic.com/recaptcha/ ${isDev ? "'unsafe-eval'" : ""};
    style-src 'self' 'unsafe-inline';
    img-src 'self' blob: data: https://*.supabase.co https://*.supabase.in;
    media-src 'self' blob: https://*.supabase.co https://*.supabase.in;
    font-src 'self';
    frame-src 'self' https://www.google.com/recaptcha/ https://recaptcha.google.com/recaptcha/;
    connect-src 'self' https://*.supabase.co https://*.supabase.in https://api.brevo.com https://www.google.com/recaptcha/;
    object-src 'none';
    base-uri 'self';
    form-action 'self';
    frame-ancestors 'none';
  `
    .replace(/\s{2,}/g, " ")
    .trim();
}

// Next.js 16+ menggunakan nama export "proxy" di src/proxy.ts
export function proxy(request: NextRequest) {
  const nonce = Buffer.from(crypto.randomUUID()).toString("base64");
  const isDev = process.env.NODE_ENV === "development";
  const cspHeader = generateCsp(nonce, isDev);

  const requestHeaders = new Headers(request.headers);
  requestHeaders.set("x-nonce", nonce);
  requestHeaders.set("Content-Security-Policy", cspHeader);

  const { pathname } = request.nextUrl;

  // Proteksi rute utama (wajib login) dan rute dashboard
  if (pathname === "/" || pathname.startsWith("/dashboard")) {
    const hasSbCookie = request.cookies
      .getAll()
      .some((c) => c.name.startsWith("sb-") && c.name.includes("-auth-token") && c.value.trim().length > 0);

    if (!hasSbCookie) {
      const loginUrl = new URL("/login", request.url);
      if (pathname !== "/") {
        loginUrl.searchParams.set("next", pathname);
      }
      const redirectResponse = NextResponse.redirect(loginUrl);
      redirectResponse.headers.set("Content-Security-Policy", cspHeader);
      return redirectResponse;
    }
  }

  const response = NextResponse.next({
    request: {
      headers: requestHeaders,
    },
  });

  response.headers.set("Content-Security-Policy", cspHeader);
  return response;
}

export const config = {
  matcher: [
    /*
     * Match all request paths except for:
     * - _next/static (static files)
     * - _next/image (image optimization files)
     * - favicon.ico, images, audio, video files
     */
    "/((?!_next/static|_next/image|favicon.ico).*)",
  ],
};
