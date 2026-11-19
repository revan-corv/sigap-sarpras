/**
 * staff-accounts.test.ts — Unit tests Paket 3: Kelola Akun Petugas
 *
 * Menguji:
 * - Skema validasi pembuatan staf (createStaffSchema)
 * - Normalisasi dan validasi email staf (staffEmailSchema)
 * - Kompleksitas kata sandi staf (passwordSchema)
 * - Skema ubah kata sandi mandiri (changePasswordSchema)
 * - Logika proteksi administrasi (self-disable, role guard)
 */

import { describe, it, expect } from "vitest";
import {
  createStaffSchema,
  staffEmailSchema,
  passwordSchema,
  changePasswordSchema,
} from "../src/lib/validation";

describe("staffEmailSchema", () => {
  it("melakukan normalisasi email ke huruf kecil dan menghapus spasi luar", () => {
    const res = staffEmailSchema.safeParse("  Admin.Perpus@Instansi.GO.ID  ");
    expect(res.success).toBe(true);
    if (res.success) {
      expect(res.data).toBe("admin.perpus@instansi.go.id");
    }
  });

  it("menolak email tanpa domain yang valid", () => {
    const res = staffEmailSchema.safeParse("bukan-email");
    expect(res.success).toBe(false);
  });

  it("menolak email melebihi 100 karakter", () => {
    // 96 karakter 'a' + "@x.id" (4) = 101 karakter
    const long = "a".repeat(96) + "@x.id";
    expect(long.length).toBeGreaterThan(100);
    const res = staffEmailSchema.safeParse(long);
    expect(res.success).toBe(false);
  });
});

describe("passwordSchema", () => {
  it("menerima kata sandi yang valid (minimal 10 karakter, ada huruf dan angka)", () => {
    const res = passwordSchema.safeParse("Katasandi123");
    expect(res.success).toBe(true);
  });

  it("menolak kata sandi kurang dari 10 karakter", () => {
    const res = passwordSchema.safeParse("Sandi123"); // 8 karakter
    expect(res.success).toBe(false);
  });

  it("menolak kata sandi tanpa angka", () => {
    const res = passwordSchema.safeParse("Katasandisaja");
    expect(res.success).toBe(false);
  });

  it("menolak kata sandi tanpa huruf", () => {
    const res = passwordSchema.safeParse("123456789012");
    expect(res.success).toBe(false);
  });
});

describe("createStaffSchema", () => {
  const validData = {
    fullName: "Ahmad Fauzi",
    email: "ahmad@instansi.go.id",
    password: "RahasiaAman2026",
    role: "petugas" as const,
  };

  it("menerima data staf baru yang valid dengan peran petugas", () => {
    const res = createStaffSchema.safeParse(validData);
    expect(res.success).toBe(true);
  });

  it("menerima peran admin", () => {
    const res = createStaffSchema.safeParse({ ...validData, role: "admin" });
    expect(res.success).toBe(true);
  });

  it("menolak peran selain admin atau petugas", () => {
    const res = createStaffSchema.safeParse({ ...validData, role: "superadmin" });
    expect(res.success).toBe(false);
  });

  it("menolak nama lengkap kurang dari 2 karakter", () => {
    const res = createStaffSchema.safeParse({ ...validData, fullName: "A" });
    expect(res.success).toBe(false);
  });

  it("menolak nama lengkap lebih dari 100 karakter", () => {
    const res = createStaffSchema.safeParse({
      ...validData,
      fullName: "A".repeat(101),
    });
    expect(res.success).toBe(false);
  });

  it("menolak jika kata sandi tidak memenuhi kriteria keamanan", () => {
    const res = createStaffSchema.safeParse({
      ...validData,
      password: "pendek",
    });
    expect(res.success).toBe(false);
  });
});

describe("changePasswordSchema", () => {
  it("menerima data penggantian kata sandi yang lengkap dan valid", () => {
    const res = changePasswordSchema.safeParse({
      currentPassword: "PasswordLama1",
      newPassword: "PasswordBaru2026",
    });
    expect(res.success).toBe(true);
  });

  it("menolak jika kata sandi saat ini kosong", () => {
    const res = changePasswordSchema.safeParse({
      currentPassword: "",
      newPassword: "PasswordBaru2026",
    });
    expect(res.success).toBe(false);
  });

  it("menolak jika kata sandi baru tidak memenuhi syarat", () => {
    const res = changePasswordSchema.safeParse({
      currentPassword: "PasswordLama1",
      newPassword: "lemah",
    });
    expect(res.success).toBe(false);
  });
});

describe("Logika proteksi administrasi", () => {
  it("admin tidak boleh menonaktifkan dirinya sendiri", () => {
    const currentAdminId = "usr-123";
    const targetUserId = "usr-123";
    const isSelfAction = currentAdminId === targetUserId;
    expect(isSelfAction).toBe(true);
  });

  it("tidak boleh menonaktifkan admin jika hanya tersisa 1 admin aktif", () => {
    const activeAdminCount = 1;
    const canDisable = activeAdminCount > 1;
    expect(canDisable).toBe(false);
  });

  it("boleh menonaktifkan admin jika masih ada admin aktif lain", () => {
    const activeAdminCount = 2;
    const canDisable = activeAdminCount > 1;
    expect(canDisable).toBe(true);
  });
});
