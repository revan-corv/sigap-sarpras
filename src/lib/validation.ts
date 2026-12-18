/**
 * validation.ts - Skema validasi dan fungsi utilitas murni (dapat dipakai di server & test)
 *
 * Tidak ada import server-only di sini agar dapat diimpor oleh unit test.
 */

import { z } from "zod";

export const SARPRAS_TYPES = ["sarana", "prasarana"] as const;
export const sarprasTypeSchema = z.enum(SARPRAS_TYPES, {
  message: "Jenis pengaduan harus berupa Sarana atau Prasarana",
});

export const SARPRAS_MASTER_TYPES = ["sarana", "prasarana", "both"] as const;
export const sarprasMasterTypeSchema = z.enum(SARPRAS_MASTER_TYPES, {
  message: "Jenis harus berupa Sarana, Prasarana, atau Keduanya",
});

// ─────────────────────────────────────────
// Zod Schema: Submit Complaint
// ─────────────────────────────────────────
export const submitComplaintSchema = z.object({
  sarprasType: sarprasTypeSchema.optional().default("sarana"),
  reporterName: z
    .string()
    .min(2, "Nama minimal 2 karakter")
    .max(100, "Nama maksimal 100 karakter"),
  reporterArea: z
    .string()
    .min(2, "Wilayah minimal 2 karakter")
    .max(100, "Wilayah maksimal 100 karakter"),
  reporterContact: z
    .string()
    .regex(
      /^[\d\s+\-]{8,20}$/,
      "Nomor HP tidak valid (8–20 karakter, boleh digit, +, -, spasi)"
    ),
  reporterEmail: z
    .string()
    .email("Alamat email tidak valid")
    .max(100, "Email maksimal 100 karakter"),
  locationId: z
    .number()
    .int()
    .positive("Lokasi harus dipilih"),
  description: z
    .string()
    .min(10, "Deskripsi minimal 10 karakter")
    .max(2000, "Deskripsi maksimal 2000 karakter"),
});

export type SubmitComplaintInput = z.infer<typeof submitComplaintSchema>;

// ─────────────────────────────────────────
// Magic Bytes Detection — Gambar
// ─────────────────────────────────────────
const JPEG_MAGIC = [0xff, 0xd8, 0xff];
const PNG_MAGIC = [0x89, 0x50, 0x4e, 0x47];
// WEBP: bytes 0-3 = "RIFF", bytes 8-11 = "WEBP"
const WEBP_RIFF = [0x52, 0x49, 0x46, 0x46];
const WEBP_WEBP = [0x57, 0x45, 0x42, 0x50];

export type AllowedImageType = "jpeg" | "png" | "webp";

export const IMAGE_EXT: Record<AllowedImageType, string> = {
  jpeg: "jpg",
  png: "png",
  webp: "webp",
};

function bytesMatch(buf: Buffer, offset: number, magic: number[]): boolean {
  if (buf.length < offset + magic.length) return false;
  for (let i = 0; i < magic.length; i++) {
    if (buf[offset + i] !== magic[i]) return false;
  }
  return true;
}

/**
 * Deteksi jenis gambar berdasarkan magic bytes.
 * Mengembalikan null jika bukan gambar yang diizinkan (JPEG/PNG/WEBP).
 * File PHP/HTML/eksekutable yang diganti nama akan menghasilkan null.
 */
export function detectImageType(buf: Buffer): AllowedImageType | null {
  if (buf.length < 12) return null;
  if (bytesMatch(buf, 0, JPEG_MAGIC)) return "jpeg";
  if (bytesMatch(buf, 0, PNG_MAGIC)) return "png";
  if (bytesMatch(buf, 0, WEBP_RIFF) && bytesMatch(buf, 8, WEBP_WEBP)) return "webp";
  return null;
}

// ─────────────────────────────────────────
// Magic Bytes Detection — Video
// ─────────────────────────────────────────

// MP4/MOV: bytes 4-7 = "ftyp" (0x66 0x74 0x79 0x70)
// File size (4 bytes) di offset 0, tipe box "ftyp" di offset 4.
const FTYP_MAGIC = [0x66, 0x74, 0x79, 0x70];

// Daftar brand ftyp untuk MP4 vs MOV
const MP4_BRANDS = ["isom", "iso2", "mp41", "mp42", "M4V ", "f4v ", "avc1", "dash", "iso3", "iso4", "iso5", "iso6"];
const MOV_BRANDS = ["qt  "];

export type AllowedVideoType = "mp4" | "mov";
export type AllowedMediaType = AllowedImageType | AllowedVideoType;

export interface MediaDetectionResult {
  type: AllowedMediaType;
  contentType: string;
  ext: string;
  kind: "image" | "video";
}

/** Baca 4 byte sebagai ASCII string dari offset tertentu */
function read4Str(buf: Buffer, offset: number): string {
  if (buf.length < offset + 4) return "";
  return String.fromCharCode(buf[offset], buf[offset + 1], buf[offset + 2], buf[offset + 3]);
}

/**
 * Deteksi media (gambar, video) berdasarkan magic bytes.
 * Mengembalikan null untuk format yang tidak diizinkan.
 */
export function detectMediaType(buf: Buffer): MediaDetectionResult | null {
  if (buf.length < 12) return null;

  // ── Gambar ──
  const imgType = detectImageType(buf);
  if (imgType) {
    return {
      type: imgType,
      contentType: imgType === "jpeg" ? "image/jpeg" : imgType === "png" ? "image/png" : "image/webp",
      ext: IMAGE_EXT[imgType],
      kind: "image",
    };
  }

  // ── MP4 / MOV (ftyp box) ──
  if (buf.length >= 12 && bytesMatch(buf, 4, FTYP_MAGIC)) {
    const brand = read4Str(buf, 8);
    if (MP4_BRANDS.includes(brand) || brand.startsWith("mp4")) {
      return { type: "mp4", contentType: "video/mp4", ext: "mp4", kind: "video" };
    }
    if (MOV_BRANDS.includes(brand) || brand === "qt  ") {
      return { type: "mov", contentType: "video/quicktime", ext: "mov", kind: "video" };
    }
    // Brand tidak dikenal tapi ada ftyp box — anggap mp4
    return { type: "mp4", contentType: "video/mp4", ext: "mp4", kind: "video" };
  }

  return null;
}

// Batas ukuran per jenis media (bytes)
export const MEDIA_SIZE_LIMITS: Record<"image" | "video", number> = {
  image: 3 * 1024 * 1024,   // 3 MB
  video: 30 * 1024 * 1024,  // 30 MB
};

export const MEDIA_SIZE_LABELS: Record<"image" | "video", string> = {
  image: "3 MB",
  video: "30 MB",
};

// ─────────────────────────────────────────
// Status Transition Map
// ─────────────────────────────────────────
export const VALID_STATUS_TRANSITIONS: Record<string, string[]> = {
  baru: ["diproses", "ditolak"],
  diproses: ["selesai", "ditolak"],
  selesai: [], // final
  ditolak: [], // final
};

/**
 * Memeriksa apakah transisi status dari `from` ke `to` diizinkan.
 */
export function isValidStatusTransition(from: string, to: string): boolean {
  return VALID_STATUS_TRANSITIONS[from]?.includes(to) ?? false;
}

// ─────────────────────────────────────────
// Password Schema (untuk akun petugas)
// ─────────────────────────────────────────
export const passwordSchema = z
  .string()
  .min(10, "Kata sandi minimal 10 karakter")
  .regex(/[a-zA-Z]/, "Kata sandi harus mengandung huruf")
  .regex(/[0-9]/, "Kata sandi harus mengandung angka");

// ─────────────────────────────────────────
// Email normalization
// ─────────────────────────────────────────
export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

export const staffEmailSchema = z
  .string()
  .trim()
  .toLowerCase()
  .pipe(z.string().email("Email tidak valid").max(100));

// ─────────────────────────────────────────
// Skema Kelola Staf (Paket 3)
// ─────────────────────────────────────────
export const createStaffSchema = z.object({
  fullName: z
    .string()
    .min(2, "Nama minimal 2 karakter")
    .max(100, "Nama maksimal 100 karakter"),
  email: staffEmailSchema,
  password: passwordSchema,
  role: z.enum(["admin", "petugas"], {
    message: "Peran harus berupa admin atau petugas",
  }),
});

export const changePasswordSchema = z.object({
  currentPassword: z.string().min(1, "Kata sandi saat ini wajib diisi"),
  newPassword: passwordSchema,
});

// ─────────────────────────────────────────
// Skema Kelola Sarpras (Lokasi & Kategori)
// ─────────────────────────────────────────
export const locationSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, "Nama lokasi minimal 2 karakter")
    .max(100, "Nama lokasi maksimal 100 karakter"),
  floor: z
    .string()
    .trim()
    .max(50, "Keterangan lantai maksimal 50 karakter")
    .optional()
    .nullable()
    .transform((val) => (val && val.length > 0 ? val : null)),
  sarprasType: sarprasMasterTypeSchema.optional().default("both"),
});

export const categorySchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, "Nama kategori minimal 2 karakter")
    .max(100, "Nama kategori maksimal 100 karakter"),
  sarprasType: sarprasMasterTypeSchema.optional().default("both"),
});

/** Validasi format kode tiket: PGD-YYYYMMDD-XXXXXX atau SGP-YYYYMM-XXXX */
export function isValidTicketCodeFormat(code: string): boolean {
  return (
    /^PGD-\d{8}-[0-9A-F]{6}$/i.test(code) ||
    /^SGP-\d{6}-\d{4}$/.test(code)
  );
}

export const handlerNameSchema = z
  .string()
  .trim()
  .min(2, "Nama petugas minimal 2 karakter")
  .max(100, "Nama petugas maksimal 100 karakter");

export const userPasswordSchema = z
  .string()
  .min(8, "Kata sandi minimal 8 karakter")
  .regex(/[a-zA-Z]/, "Kata sandi harus mengandung huruf")
  .regex(/[0-9]/, "Kata sandi harus mengandung angka");

export const registerUserSchema = z.object({
  fullName: z
    .string()
    .trim()
    .min(2, "Nama lengkap minimal 2 karakter")
    .max(100, "Nama lengkap maksimal 100 karakter"),
  email: staffEmailSchema,
  phone: z
    .string()
    .trim()
    .regex(
      /^[\d\s+\-]{8,20}$/,
      "Nomor HP tidak valid (8–20 karakter, boleh digit, +, -, spasi)"
    ),
  area: z
    .string()
    .trim()
    .min(2, "Wilayah minimal 2 karakter")
    .max(100, "Wilayah maksimal 100 karakter"),
  password: userPasswordSchema,
});

/** Escape karakter wildcard SQL ILIKE (%, _, \) agar pencarian literal aman. */
export function escapeIlikePattern(value: string): string {
  return value.replace(/[\\%_]/g, (ch) => `\\${ch}`);
}

