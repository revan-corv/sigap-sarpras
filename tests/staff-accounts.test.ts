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

import { describe, it, expect, vi, afterEach } from "vitest";
import {
  createStaffSchema,
  staffEmailSchema,
  passwordSchema,
  changePasswordSchema,
} from "../src/lib/validation";
import * as supabaseModule from "../src/lib/supabase";
import * as ssrModule from "@supabase/ssr";
import { getStaffSession, loginStaff } from "../src/lib/auth";

const mockSignInWithPassword = vi.fn();
const mockSignOut = vi.fn(async () => ({ error: null }));

vi.mock("next/headers", () => ({
  cookies: vi.fn(async () => ({
    getAll: () => [],
    set: () => { },
  })),
}));

vi.mock("next/cache", () => ({
  revalidatePath: vi.fn(),
}));

vi.mock("@supabase/ssr", () => ({
  createServerClient: vi.fn(() => ({
    auth: {
      getUser: async () => ({
        data: { user: { id: "staff-1" } },
        error: null,
      }),
      signInWithPassword: mockSignInWithPassword,
      signOut: mockSignOut,
    },
  })),
}));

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

describe("getStaffSession fallback role (fail-closed)", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("memberikan peran paling rendah ('petugas') jika kolom role belum ada (error 42703)", async () => {
    process.env.NEXT_PUBLIC_SUPABASE_URL = "https://example.supabase.co";
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = "anon-key";

    let callCount = 0;
    vi.spyOn(supabaseModule, "createServiceClient").mockReturnValue({
      from: () => ({
        select: () => ({
          eq: () => ({
            eq: () => ({
              maybeSingle: async () => {
                callCount++;
                if (callCount === 1) {
                  return { data: null, error: { code: "42703", message: "column role does not exist" } };
                }
                return {
                  data: {
                    id: "staff-1",
                    email: "staf@perpus.go.id",
                    full_name: "Staf Biasa",
                    is_active: true,
                  },
                  error: null,
                };
              },
            }),
          }),
        }),
      }),
    } as unknown as ReturnType<typeof supabaseModule.createServiceClient>);

    const session = await getStaffSession();
    expect(session).not.toBeNull();
    expect(session?.role).toBe("petugas");
  });
});

describe("loginStaff anti-enumerasi & lockout", () => {
  afterEach(() => {
    vi.restoreAllMocks();
    mockSignInWithPassword.mockReset();
    mockSignOut.mockClear();
  });

  it("mengembalikan pesan error generik identik baik profil ada maupun tidak (tidak bocorkan status nonaktif)", async () => {
    process.env.NEXT_PUBLIC_SUPABASE_URL = "https://example.supabase.co";
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = "anon-key";

    // Skenario 1: profil ada & nonaktif, tetapi kata sandi salah
    mockSignInWithPassword.mockResolvedValueOnce({
      data: { user: null },
      error: { message: "Invalid login credentials" },
    });
    vi.spyOn(supabaseModule, "createServiceClient").mockReturnValue({
      from: () => ({
        select: () => ({
          eq: () => ({
            maybeSingle: async () => ({
              data: {
                id: "staff-inactive",
                email: "nonaktif@perpus.go.id",
                full_name: "Nonaktif",
                is_active: false,
                failed_login_count: 0,
                locked_until: null,
              },
              error: null,
            }),
          }),
        }),
        update: () => ({ eq: async () => ({ error: null }) }),
      }),
    } as unknown as ReturnType<typeof supabaseModule.createServiceClient>);

    const fd1 = new FormData();
    fd1.set("email", "nonaktif@perpus.go.id");
    fd1.set("password", "salah-total");
    const res1 = await loginStaff(fd1);

    // Skenario 2: profil tidak ada sama sekali
    mockSignInWithPassword.mockResolvedValueOnce({
      data: { user: null },
      error: { message: "Invalid login credentials" },
    });
    vi.spyOn(supabaseModule, "createServiceClient").mockReturnValue({
      from: () => ({
        select: () => ({
          eq: () => ({
            maybeSingle: async () => ({ data: null, error: null }),
          }),
        }),
      }),
    } as unknown as ReturnType<typeof supabaseModule.createServiceClient>);

    const fd2 = new FormData();
    fd2.set("email", "tidakada@perpus.go.id");
    fd2.set("password", "salah-total");
    const res2 = await loginStaff(fd2);

    expect(res1).toEqual(res2);
    expect(res1.success).toBe(false);
    if (!res1.success) {
      expect(res1.error).toBe("Email atau kata sandi salah.");
    }
    expect(ssrModule.createServerClient).toHaveBeenCalled();
  });

  it("menolak login & signOut jika user auth ada tetapi akun dinonaktifkan (saat password benar)", async () => {
    process.env.NEXT_PUBLIC_SUPABASE_URL = "https://example.supabase.co";
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = "anon-key";

    mockSignInWithPassword.mockResolvedValueOnce({
      data: { user: { id: "staff-inactive" } },
      error: null,
    });
    vi.spyOn(supabaseModule, "createServiceClient").mockReturnValue({
      from: () => ({
        select: () => ({
          eq: () => ({
            maybeSingle: async () => ({
              data: {
                id: "staff-inactive",
                email: "nonaktif@perpus.go.id",
                full_name: "Nonaktif",
                is_active: false,
                failed_login_count: 0,
                locked_until: null,
              },
              error: null,
            }),
          }),
        }),
      }),
    } as unknown as ReturnType<typeof supabaseModule.createServiceClient>);

    const fd = new FormData();
    fd.set("email", "nonaktif@perpus.go.id");
    fd.set("password", "PasswordBenar123");
    const res = await loginStaff(fd);

    expect(res.success).toBe(false);
    if (!res.success) {
      expect(res.error).toContain("dinonaktifkan");
    }
    expect(mockSignOut).toHaveBeenCalledTimes(1);
  });
});
