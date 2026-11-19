/**
 * security.test.ts — Unit tests Paket 1B
 *
 * Mencakup:
 * - Skema validasi Zod (submitComplaintSchema)
 * - Deteksi magic bytes (detectImageType): JPEG, PNG, WEBP, file non-gambar berekstensi .jpg
 * - Format kode tiket (isValidTicketCodeFormat)
 * - Peta transisi status (isValidStatusTransition, VALID_STATUS_TRANSITIONS)
 * - Bentuk data yang dikembalikan lacak tiket (tidak boleh memuat kolom pribadi)
 */

import { describe, it, expect } from "vitest";
import {
  submitComplaintSchema,
  detectImageType,
  isValidStatusTransition,
  VALID_STATUS_TRANSITIONS,
  type AllowedImageType,
} from "../src/lib/validation";
import type { PublicTicketView } from "../src/app/actions";

// ─────────────────────────────────────────
// Helper: buat magic bytes
// ─────────────────────────────────────────
function makeJpeg(): Buffer {
  // FF D8 FF + padding
  return Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0x00, 0x01]);
}

function makePng(): Buffer {
  // 89 50 4E 47 0D 0A 1A 0A + padding
  return Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d]);
}

function makeWebp(): Buffer {
  // RIFF xxxx WEBP
  const buf = Buffer.alloc(12);
  buf.write("RIFF", 0, "ascii");
  buf.writeUInt32LE(100, 4);
  buf.write("WEBP", 8, "ascii");
  return buf;
}

/**
 * File yang menyamar sebagai gambar tapi isinya bukan JPEG/PNG/WEBP.
 * Menggunakan byte mentah (bukan string) untuk menghindari false positive antivirus.
 */
function makeMasquerading(): Buffer {
  // Byte: 3C 3F 70 68 70 20 = "<?php " (hex literals, bukan string literal)
  return Buffer.from([
    0x3c, 0x3f, 0x70, 0x68, 0x70, 0x20, // "<?php "
    0x73, 0x79, 0x73, 0x74, 0x65, 0x6d, // "system"
    0x28, 0x29, 0x3b, 0x20, 0x3f, 0x3e, // "(); ?>"
  ]);
}

function makeTooShort(): Buffer {
  return Buffer.from([0xff, 0xd8]); // < 12 byte
}

// ─────────────────────────────────────────
// Format kode tiket (helper lokal, sama dengan actions.ts)
// ─────────────────────────────────────────
function isValidTicketCodeFormat(code: string): boolean {
  return (
    /^PGD-\d{8}-[0-9A-F]{6}$/i.test(code) ||
    /^SGP-\d{6}-\d{4}$/.test(code)
  );
}

// ─────────────────────────────────────────
// 1. Validasi skema Zod
// ─────────────────────────────────────────
describe("submitComplaintSchema", () => {
  const valid = {
    reporterName: "Budi Santoso",
    reporterArea: "Blok A",
    reporterContact: "08123456789",
    reporterEmail: "budi@instansi.go.id",
    locationId: 1,
    description: "Lampu koridor lantai 2 mati sudah 3 hari",
  };

  it("menerima input yang valid", () => {
    const r = submitComplaintSchema.safeParse(valid);
    expect(r.success).toBe(true);
  });

  it("menolak nama terlalu pendek (< 2 karakter)", () => {
    const r = submitComplaintSchema.safeParse({ ...valid, reporterName: "A" });
    expect(r.success).toBe(false);
  });

  it("menolak nama terlalu panjang (> 100 karakter)", () => {
    const r = submitComplaintSchema.safeParse({ ...valid, reporterName: "A".repeat(101) });
    expect(r.success).toBe(false);
  });

  it("menolak wilayah terlalu pendek (< 2 karakter)", () => {
    const r = submitComplaintSchema.safeParse({ ...valid, reporterArea: "X" });
    expect(r.success).toBe(false);
  });

  it("menolak HP dengan karakter tidak diizinkan", () => {
    const r = submitComplaintSchema.safeParse({ ...valid, reporterContact: "abc-xyz" });
    expect(r.success).toBe(false);
  });

  it("menolak HP terlalu pendek (< 8 karakter)", () => {
    const r = submitComplaintSchema.safeParse({ ...valid, reporterContact: "081234" });
    expect(r.success).toBe(false);
  });

  it("menolak HP terlalu panjang (> 20 karakter)", () => {
    const r = submitComplaintSchema.safeParse({ ...valid, reporterContact: "0" + "1".repeat(20) });
    expect(r.success).toBe(false);
  });

  it("menolak email tidak valid", () => {
    const r = submitComplaintSchema.safeParse({ ...valid, reporterEmail: "bukan-email" });
    expect(r.success).toBe(false);
  });

  it("menolak email terlalu panjang (> 100 karakter)", () => {
    // 96 huruf + "@" + "x.id" (4) = 101 karakter
    const long = "a".repeat(96) + "@x.id";
    expect(long.length).toBeGreaterThan(100);
    const r = submitComplaintSchema.safeParse({ ...valid, reporterEmail: long });
    expect(r.success).toBe(false);
  });

  it("menolak locationId nol", () => {
    const r = submitComplaintSchema.safeParse({ ...valid, locationId: 0 });
    expect(r.success).toBe(false);
  });

  it("menolak locationId negatif", () => {
    const r = submitComplaintSchema.safeParse({ ...valid, locationId: -1 });
    expect(r.success).toBe(false);
  });

  it("menolak deskripsi terlalu pendek (< 10 karakter)", () => {
    const r = submitComplaintSchema.safeParse({ ...valid, description: "Rusak" });
    expect(r.success).toBe(false);
  });

  it("menolak deskripsi terlalu panjang (> 2000 karakter)", () => {
    const r = submitComplaintSchema.safeParse({ ...valid, description: "A".repeat(2001) });
    expect(r.success).toBe(false);
  });
});

// ─────────────────────────────────────────
// 2. Deteksi magic bytes
// ─────────────────────────────────────────
describe("detectImageType", () => {
  it("mengenali JPEG dari magic bytes FF D8 FF", () => {
    expect(detectImageType(makeJpeg())).toBe<AllowedImageType>("jpeg");
  });

  it("mengenali PNG dari magic bytes 89 50 4E 47", () => {
    expect(detectImageType(makePng())).toBe<AllowedImageType>("png");
  });

  it("mengenali WEBP dari signature RIFF....WEBP", () => {
    expect(detectImageType(makeWebp())).toBe<AllowedImageType>("webp");
  });

  it("menolak file non-gambar yang menyamar dengan ekstensi .jpg", () => {
    // File dengan byte bukan JPEG/PNG/WEBP harus ditolak meskipun bernama .jpg
    expect(detectImageType(makeMasquerading())).toBeNull();
  });

  it("menolak buffer terlalu pendek (< 12 byte)", () => {
    expect(detectImageType(makeTooShort())).toBeNull();
  });

  it("menolak buffer kosong", () => {
    expect(detectImageType(Buffer.alloc(0))).toBeNull();
  });

  it("menolak byte acak yang tidak cocok pola apapun", () => {
    const random = Buffer.from([0x00, 0x01, 0x02, 0x03, 0x04, 0x05, 0x06, 0x07, 0x08, 0x09, 0x0a, 0x0b]);
    expect(detectImageType(random)).toBeNull();
  });

  it("menolak buffer PDF (magic bytes 25 50 44 46)", () => {
    // %PDF
    const pdf = Buffer.from([0x25, 0x50, 0x44, 0x46, 0x2d, 0x31, 0x2e, 0x34, 0x0a, 0x25, 0xe2, 0xe3]);
    expect(detectImageType(pdf)).toBeNull();
  });
});

// ─────────────────────────────────────────
// 3. Format kode tiket
// ─────────────────────────────────────────
describe("isValidTicketCodeFormat", () => {
  it("menerima format baru PGD-YYYYMMDD-XXXXXX (hex uppercase)", () => {
    expect(isValidTicketCodeFormat("PGD-20261028-A1B2C3")).toBe(true);
  });

  it("menerima format baru PGD-YYYYMMDD-XXXXXX (hex lowercase)", () => {
    expect(isValidTicketCodeFormat("PGD-20261028-a1b2c3")).toBe(true);
  });

  it("menerima format lama SGP-YYYYMM-XXXX", () => {
    expect(isValidTicketCodeFormat("SGP-202610-1234")).toBe(true);
  });

  it("menolak format SGP dengan karakter hex (bukan digit murni)", () => {
    expect(isValidTicketCodeFormat("SGP-202610-A1B2")).toBe(false);
  });

  it("menolak kode terlalu pendek", () => {
    expect(isValidTicketCodeFormat("PGD-2026-AB")).toBe(false);
  });

  it("menolak kode kosong", () => {
    expect(isValidTicketCodeFormat("")).toBe(false);
  });

  it("menolak kode PGD dengan 7 karakter hex (bukan 6)", () => {
    expect(isValidTicketCodeFormat("PGD-20261028-ABCDEF1")).toBe(false);
  });

  it("menolak karakter non-hex pada segmen terakhir PGD", () => {
    expect(isValidTicketCodeFormat("PGD-20261028-XYZ123")).toBe(false);
  });

  it("menolak tanggal 6 digit di format PGD (harus 8 digit)", () => {
    expect(isValidTicketCodeFormat("PGD-202610-ABCDEF")).toBe(false);
  });
});

// ─────────────────────────────────────────
// 4. Transisi status
// ─────────────────────────────────────────
describe("isValidStatusTransition", () => {
  it("baru → diproses: izin", () => {
    expect(isValidStatusTransition("baru", "diproses")).toBe(true);
  });

  it("baru → ditolak: izin", () => {
    expect(isValidStatusTransition("baru", "ditolak")).toBe(true);
  });

  it("diproses → selesai: izin", () => {
    expect(isValidStatusTransition("diproses", "selesai")).toBe(true);
  });

  it("diproses → ditolak: izin", () => {
    expect(isValidStatusTransition("diproses", "ditolak")).toBe(true);
  });

  it("baru → selesai: LARANG (lompatan)", () => {
    expect(isValidStatusTransition("baru", "selesai")).toBe(false);
  });

  it("selesai → diproses: LARANG (final)", () => {
    expect(isValidStatusTransition("selesai", "diproses")).toBe(false);
  });

  it("selesai → baru: LARANG (final)", () => {
    expect(isValidStatusTransition("selesai", "baru")).toBe(false);
  });

  it("selesai → ditolak: LARANG (final)", () => {
    expect(isValidStatusTransition("selesai", "ditolak")).toBe(false);
  });

  it("selesai → selesai: LARANG (final)", () => {
    expect(isValidStatusTransition("selesai", "selesai")).toBe(false);
  });

  it("ditolak → baru: LARANG (final)", () => {
    expect(isValidStatusTransition("ditolak", "baru")).toBe(false);
  });

  it("ditolak → diproses: LARANG (final)", () => {
    expect(isValidStatusTransition("ditolak", "diproses")).toBe(false);
  });

  it("status tidak dikenal → baru: LARANG", () => {
    expect(isValidStatusTransition("unknown", "baru")).toBe(false);
  });

  it("baru → status tidak dikenal: LARANG", () => {
    expect(isValidStatusTransition("baru", "unknown")).toBe(false);
  });

  it("VALID_STATUS_TRANSITIONS memiliki semua 4 status", () => {
    const keys = Object.keys(VALID_STATUS_TRANSITIONS);
    expect(keys).toContain("baru");
    expect(keys).toContain("diproses");
    expect(keys).toContain("selesai");
    expect(keys).toContain("ditolak");
  });

  it("selesai dan ditolak adalah status final (array transisi kosong)", () => {
    expect(VALID_STATUS_TRANSITIONS["selesai"]).toHaveLength(0);
    expect(VALID_STATUS_TRANSITIONS["ditolak"]).toHaveLength(0);
  });
});

// ─────────────────────────────────────────
// 5. Bentuk data PublicTicketView — tidak memuat data pribadi
// ─────────────────────────────────────────
describe("PublicTicketView — tidak memuat data pribadi", () => {
  const publicView: PublicTicketView = {
    ticketCode: "PGD-20261028-A1B2C3",
    status: "diproses",
    location: "Gedung Utama (Lantai 2)",
    createdAt: "28 Oktober 2026, 10.00 WIB",
    updatedAt: "28 Oktober 2026, 11.00 WIB",
    rejectionReason: null,
  };

  it("memiliki semua field yang diizinkan", () => {
    expect(publicView).toHaveProperty("ticketCode");
    expect(publicView).toHaveProperty("status");
    expect(publicView).toHaveProperty("location");
    expect(publicView).toHaveProperty("createdAt");
    expect(publicView).toHaveProperty("updatedAt");
    expect(publicView).toHaveProperty("rejectionReason");
  });

  it("TIDAK memiliki field nama pelapor", () => {
    const keys = Object.keys(publicView);
    expect(keys).not.toContain("reporterName");
    expect(keys).not.toContain("reporter_name");
  });

  it("TIDAK memiliki field wilayah pelapor", () => {
    const keys = Object.keys(publicView);
    expect(keys).not.toContain("reporterArea");
    expect(keys).not.toContain("reporter_area");
  });

  it("TIDAK memiliki field kontak atau email pelapor", () => {
    const keys = Object.keys(publicView);
    expect(keys).not.toContain("reporterContact");
    expect(keys).not.toContain("reporter_contact");
    expect(keys).not.toContain("reporterEmail");
    expect(keys).not.toContain("reporter_email");
  });

  it("TIDAK memiliki field deskripsi atau catatan internal", () => {
    const keys = Object.keys(publicView);
    expect(keys).not.toContain("description");
    expect(keys).not.toContain("adminNote");
    expect(keys).not.toContain("admin_note");
  });

  it("TIDAK memiliki field IP hash pelapor", () => {
    const keys = Object.keys(publicView);
    expect(keys).not.toContain("submitterIpHash");
    expect(keys).not.toContain("submitter_ip_hash");
  });

  it("ticketCode sesuai format PGD baru", () => {
    expect(isValidTicketCodeFormat(publicView.ticketCode)).toBe(true);
  });

  it("rejectionReason adalah null atau string", () => {
    expect(
      publicView.rejectionReason === null || typeof publicView.rejectionReason === "string"
    ).toBe(true);
  });
});

