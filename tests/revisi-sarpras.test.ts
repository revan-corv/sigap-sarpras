import { describe, it, expect } from "vitest";
import {
  sarprasTypeSchema,
  sarprasMasterTypeSchema,
  locationSchema,
  categorySchema,
  submitComplaintSchema,
  registerUserSchema,
  handlerNameSchema,
} from "../src/lib/validation";
import { computeRekapitulasiStats } from "../src/app/dashboard/rekapitulasi/utils";

describe("Revisi Dosen — Validasi Sarana/Prasarana, Registrasi User, & Petugas Penangan", () => {
  it("sarprasTypeSchema hanya menerima 'sarana' atau 'prasarana'", () => {
    expect(sarprasTypeSchema.safeParse("sarana").success).toBe(true);
    expect(sarprasTypeSchema.safeParse("prasarana").success).toBe(true);
    expect(sarprasTypeSchema.safeParse("lainnya").success).toBe(false);
    expect(sarprasTypeSchema.safeParse("").success).toBe(false);
  });

  it("submitComplaintSchema menerima sarprasType sarana dan prasarana", () => {
    const base = {
      reporterName: "Siti Aminah",
      reporterArea: "Kecamatan Bangkalan",
      reporterContact: "081234567890",
      reporterEmail: "siti@example.com",
      locationId: 1,
      description: "Atap ruang baca bocor saat hujan deras",
    };

    const resPrasarana = submitComplaintSchema.safeParse({
      ...base,
      sarprasType: "prasarana",
    });
    expect(resPrasarana.success).toBe(true);
    if (resPrasarana.success) {
      expect(resPrasarana.data.sarprasType).toBe("prasarana");
    }
  });

  it("registerUserSchema memvalidasi pendaftaran mandiri user", () => {
    const validUser = {
      fullName: "Ahmad Fauzi",
      email: "Ahmad@Example.COM",
      phone: "08123456789",
      area: "Kecamatan Bangkalan",
      password: "Password123",
    };
    const ok = registerUserSchema.safeParse(validUser);
    expect(ok.success).toBe(true);
    if (ok.success) {
      expect(ok.data.email).toBe("ahmad@example.com");
    }

    expect(
      registerUserSchema.safeParse({ ...validUser, password: "short" }).success
    ).toBe(false);
    expect(
      registerUserSchema.safeParse({ ...validUser, password: "onlyletters" }).success
    ).toBe(false);
    expect(
      registerUserSchema.safeParse({ ...validUser, phone: "123" }).success
    ).toBe(false);
  });

  it("handlerNameSchema mewajibkan nama petugas minimal 2 karakter", () => {
    expect(handlerNameSchema.safeParse("Pak Budi (Teknisi)").success).toBe(true);
    expect(handlerNameSchema.safeParse("A").success).toBe(false);
    expect(handlerNameSchema.safeParse("   ").success).toBe(false);
  });

  it("computeRekapitulasiStats menghitung distribusi Sarana vs Prasarana", () => {
    const stats = computeRekapitulasiStats([
      {
        status: "selesai",
        category_name: "AC / pendingin",
        location_name: "Ruang baca",
        sarpras_type: "sarana",
        created_at: "2026-12-01T08:00:00Z",
        resolved_at: "2026-12-01T10:00:00Z",
      },
      {
        status: "diproses",
        category_name: "Toilet & kebersihan",
        location_name: "Toilet",
        sarpras_type: "prasarana",
        created_at: "2026-12-02T08:00:00Z",
        resolved_at: null,
      },
    ]);

    expect(stats.perSarprasType.sarana).toBe(1);
    expect(stats.perSarprasType.prasarana).toBe(1);
  });

  it("locationSchema & categorySchema mendukung sarprasMasterType (sarana/prasarana/both)", () => {
    expect(sarprasMasterTypeSchema.safeParse("both").success).toBe(true);
    expect(sarprasMasterTypeSchema.safeParse("invalid").success).toBe(false);

    const locRes = locationSchema.safeParse({
      name: "Tempat Parkir",
      floor: "Luar gedung",
      sarprasType: "prasarana",
    });
    expect(locRes.success).toBe(true);
    if (locRes.success) {
      expect(locRes.data.sarprasType).toBe("prasarana");
    }

    const catRes = categorySchema.safeParse({
      name: "Tangga",
      sarprasType: "prasarana",
    });
    expect(catRes.success).toBe(true);
    if (catRes.success) {
      expect(catRes.data.sarprasType).toBe("prasarana");
    }
  });
});
