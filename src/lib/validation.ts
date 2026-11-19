/**
 * validation.ts - Skema validasi dan fungsi utilitas murni (dapat dipakai di server & test)
 *
 * Tidak ada import server-only di sini agar dapat diimpor oleh unit test.
 */

import { z } from "zod";

// ─────────────────────────────────────────
// Zod Schema: Submit Complaint
// ─────────────────────────────────────────
export const submitComplaintSchema = z.object({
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
// Magic Bytes Detection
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
});

export const categorySchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, "Nama kategori minimal 2 karakter")
    .max(100, "Nama kategori maksimal 100 karakter"),
});

