import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getStaffSession } from "@/lib/auth";
import { getTop2Suggestions } from "@/lib/classifier/server";

// Schema validasi input: teks keluhan wajib diisi, string non-kosong, maks 1000 karakter
const requestSchema = z.object({
  text: z
    .string()
    .trim()
    .min(1, "Teks keluhan tidak boleh kosong.")
    .max(1000, "Teks keluhan maksimal 1000 karakter."),
});

// Rate limiting in-memory: 60 permintaan per menit per akun petugas
const RATE_LIMIT_WINDOW_MS = 60 * 1000;
const MAX_REQUESTS_PER_WINDOW = 60;
const rateLimitMap = new Map<string, number[]>();

function isRateLimited(key: string): boolean {
  const now = Date.now();
  // Bersihkan entri kedaluwarsa secara berkala agar Map tidak membesar tanpa batas
  if (rateLimitMap.size > 200) {
    for (const [k, ts] of rateLimitMap.entries()) {
      const valid = ts.filter((t) => now - t < RATE_LIMIT_WINDOW_MS);
      if (valid.length === 0) rateLimitMap.delete(k);
      else rateLimitMap.set(k, valid);
    }
  }

  const timestamps = rateLimitMap.get(key) || [];
  const recent = timestamps.filter((t) => now - t < RATE_LIMIT_WINDOW_MS);

  if (recent.length >= MAX_REQUESTS_PER_WINDOW) {
    return true;
  }

  recent.push(now);
  rateLimitMap.set(key, recent);
  return false;
}

export async function POST(request: NextRequest) {
  // 1. Otorisasi: hanya petugas yang login yang diizinkan (endpoint tidak boleh publik)
  const staff = await getStaffSession();
  if (!staff) {
    return NextResponse.json(
      { error: "Akses ditolak. Silakan login sebagai petugas terlebih dahulu." },
      { status: 401 }
    );
  }

  // 2. Rate limit per ID petugas
  if (isRateLimited(staff.id)) {
    return NextResponse.json(
      { error: "Batas permintaan tercapai. Silakan coba beberapa saat lagi." },
      { status: 429, headers: { "Retry-After": "60" } }
    );
  }

  // 3. Validasi JSON payload
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { error: "Format payload JSON tidak valid." },
      { status: 400 }
    );
  }

  const parsed = requestSchema.safeParse(body);
  if (!parsed.success) {
    const errorMsg = parsed.error.issues[0]?.message ?? "Input tidak valid.";
    return NextResponse.json({ error: errorMsg }, { status: 400 });
  }

  // 4. Proses klasifikasi dengan model (PENTING: Jangan mencatat isi teks keluhan ke log)
  const { suggestions, mappedSuggestions, modelVersion } = getTop2Suggestions(
    parsed.data.text
  );

  return NextResponse.json({
    suggestions,
    mappedSuggestions,
    modelVersion,
  });
}
