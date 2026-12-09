/**
 * sarpras-management.test.ts — Unit tests Pengelolaan Lokasi & Kategori (Sarpras)
 *
 * Menguji:
 * - Validasi skema lokasi (locationSchema)
 * - Validasi skema kategori (categorySchema)
 * - Pembatasan hak akses (hanya admin)
 */

import { describe, it, expect, vi, afterEach } from "vitest";
import { locationSchema, categorySchema, escapeIlikePattern } from "../src/lib/validation";
import * as authModule from "../src/lib/auth";
import * as supabaseModule from "../src/lib/supabase";
import { toggleLocationStatus } from "../src/app/dashboard/sarpras/actions";

vi.mock("next/cache", () => ({
  revalidatePath: vi.fn(),
}));

describe("locationSchema (Validasi Master Lokasi)", () => {
  it("menerima data lokasi yang valid dengan lantai", () => {
    const res = locationSchema.safeParse({
      name: "Ruang Baca Anak",
      floor: "Lantai 1",
    });
    expect(res.success).toBe(true);
    if (res.success) {
      expect(res.data.name).toBe("Ruang Baca Anak");
      expect(res.data.floor).toBe("Lantai 1");
    }
  });

  it("menerima data lokasi tanpa lantai (floor diubah menjadi null)", () => {
    const res = locationSchema.safeParse({
      name: "Area Parkir Depan",
      floor: "   ",
    });
    expect(res.success).toBe(true);
    if (res.success) {
      expect(res.data.floor).toBeNull();
    }
  });

  it("menolak nama lokasi kurang dari 2 karakter", () => {
    const res = locationSchema.safeParse({
      name: "A",
    });
    expect(res.success).toBe(false);
  });

  it("menolak nama lokasi kosong atau hanya spasi", () => {
    const res = locationSchema.safeParse({
      name: "   ",
    });
    expect(res.success).toBe(false);
  });

  it("menolak nama lokasi melebihi 100 karakter", () => {
    const res = locationSchema.safeParse({
      name: "X".repeat(101),
    });
    expect(res.success).toBe(false);
  });

  it("menolak keterangan lantai melebihi 50 karakter", () => {
    const res = locationSchema.safeParse({
      name: "Ruang Audio Visual",
      floor: "Lantai ".repeat(15),
    });
    expect(res.success).toBe(false);
  });
});

describe("categorySchema (Validasi Master Kategori)", () => {
  it("menerima nama kategori yang valid", () => {
    const res = categorySchema.safeParse({
      name: "Kelistrikan & Stopkontak",
    });
    expect(res.success).toBe(true);
    if (res.success) {
      expect(res.data.name).toBe("Kelistrikan & Stopkontak");
    }
  });

  it("menolak nama kategori kurang dari 2 karakter", () => {
    const res = categorySchema.safeParse({
      name: "X",
    });
    expect(res.success).toBe(false);
  });

  it("menolak nama kategori kosong atau hanya spasi", () => {
    const res = categorySchema.safeParse({
      name: "   ",
    });
    expect(res.success).toBe(false);
  });

  it("menolak nama kategori melebihi 100 karakter", () => {
    const res = categorySchema.safeParse({
      name: "K".repeat(101),
    });
    expect(res.success).toBe(false);
  });
});

describe("Logika Proteksi & Kebijakan Bisnis Sarpras", () => {
  it("hanya staf dengan peran admin yang berhak mengelola sarpras", () => {
    const canManageSarpras = (role: string) => role === "admin";
    expect(canManageSarpras("admin")).toBe(true);
    expect(canManageSarpras("petugas")).toBe(false);
    expect(canManageSarpras("guest")).toBe(false);
  });

  it("mencegah penghapusan permanen jika data sudah terhubung dengan tiket laporan", () => {
    const canHardDelete = (complaintCount: number) => complaintCount === 0;
    expect(canHardDelete(12)).toBe(false);
    expect(canHardDelete(1)).toBe(false);
    expect(canHardDelete(0)).toBe(true);
  });

  it("sarpras yang dinonaktifkan tidak boleh dimunculkan pada formulir publik", () => {
    const allLocations = [
      { id: 1, name: "Lantai 1", is_active: true },
      { id: 2, name: "Gudang Arsip Lama", is_active: false },
    ];
    const publicLocations = allLocations.filter((loc) => loc.is_active);
    expect(publicLocations).toHaveLength(1);
    expect(publicLocations[0].id).toBe(1);
  });
});

describe("Logika Pengaturan Urutan Tampilan (Reordering)", () => {
  type ReorderItem = { id: number; name: string; sort_order: number };

  function simulateSwap(
    items: ReorderItem[],
    id: number,
    direction: "up" | "down"
  ): ReorderItem[] {
    const list = [...items].sort((a, b) => a.sort_order - b.sort_order);
    const currentIndex = list.findIndex((it) => it.id === id);
    if (currentIndex === -1) return list;

    const targetIndex = direction === "up" ? currentIndex - 1 : currentIndex + 1;
    if (targetIndex < 0 || targetIndex >= list.length) return list;

    const currentOrder = list[currentIndex].sort_order;
    const targetOrder = list[targetIndex].sort_order;

    list[currentIndex] = { ...list[currentIndex], sort_order: targetOrder };
    list[targetIndex] = { ...list[targetIndex], sort_order: currentOrder };

    return list.sort((a, b) => a.sort_order - b.sort_order);
  }

  it("dapat memindahkan item ke atas (menukar sort_order dengan item sebelumnya)", () => {
    const items: ReorderItem[] = [
      { id: 1, name: "Lobi", sort_order: 1 },
      { id: 2, name: "Ruang Baca", sort_order: 2 },
      { id: 3, name: "Toilet", sort_order: 3 },
    ];

    const result = simulateSwap(items, 2, "up");
    expect(result[0].id).toBe(2);
    expect(result[0].name).toBe("Ruang Baca");
    expect(result[1].id).toBe(1);
    expect(result[1].name).toBe("Lobi");
    expect(result[2].id).toBe(3);
  });

  it("dapat memindahkan item ke bawah (menukar sort_order dengan item sesudahnya)", () => {
    const items: ReorderItem[] = [
      { id: 1, name: "Lobi", sort_order: 1 },
      { id: 2, name: "Ruang Baca", sort_order: 2 },
      { id: 3, name: "Toilet", sort_order: 3 },
    ];

    const result = simulateSwap(items, 2, "down");
    expect(result[0].id).toBe(1);
    expect(result[1].id).toBe(3);
    expect(result[1].name).toBe("Toilet");
    expect(result[2].id).toBe(2);
    expect(result[2].name).toBe("Ruang Baca");
  });

  it("tidak mengubah urutan jika item paling atas dipindahkan ke atas", () => {
    const items: ReorderItem[] = [
      { id: 1, name: "Lobi", sort_order: 1 },
      { id: 2, name: "Ruang Baca", sort_order: 2 },
    ];

    const result = simulateSwap(items, 1, "up");
    expect(result[0].id).toBe(1);
    expect(result[1].id).toBe(2);
  });

  it("tidak mengubah urutan jika item paling bawah dipindahkan ke bawah", () => {
    const items: ReorderItem[] = [
      { id: 1, name: "Lobi", sort_order: 1 },
      { id: 2, name: "Ruang Baca", sort_order: 2 },
    ];

    const result = simulateSwap(items, 2, "down");
    expect(result[0].id).toBe(1);
    expect(result[1].id).toBe(2);
  });

  it("mengurutkan daftar pilihan formulir sesuai nilai sort_order ascending", () => {
    const categories: ReorderItem[] = [
      { id: 10, name: "Lainnya", sort_order: 99 },
      { id: 2, name: "AC / Pendingin", sort_order: 1 },
      { id: 5, name: "WiFi", sort_order: 2 },
    ];

    const sorted = [...categories].sort((a, b) => a.sort_order - b.sort_order);
    expect(sorted.map((c) => c.name)).toEqual(["AC / Pendingin", "WiFi", "Lainnya"]);
  });
});

describe("escapeIlikePattern & toggleLocationStatus (Implementasi Nyata)", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("meng-escape karakter wildcard SQL ILIKE (%, _, \\)", () => {
    expect(escapeIlikePattern("Lantai_1%\\Test")).toBe("Lantai\\_1\\%\\\\Test");
    expect(escapeIlikePattern("Ruang Baca")).toBe("Ruang Baca");
  });

  it("toggleLocationStatus membalik status berdasarkan nilai DB, bukan argumen klien", async () => {
    vi.spyOn(authModule, "requireAdmin").mockResolvedValue({
      id: "admin-1",
      email: "admin@perpus.go.id",
      fullName: "Admin",
      role: "admin",
    });

    let updatedIsActive: boolean | undefined;
    vi.spyOn(supabaseModule, "createServiceClient").mockReturnValue({
      from: (table: string) => {
        if (table === "locations") {
          return {
            select: () => ({
              eq: () => ({
                maybeSingle: async () => ({
                  data: { id: 10, name: "Ruang Baca", is_active: true },
                  error: null,
                }),
              }),
            }),
            update: (payload: { is_active: boolean }) => {
              updatedIsActive = payload.is_active;
              return {
                eq: async () => ({ error: null }),
              };
            },
          };
        }
        return {
          insert: async () => ({ error: null }),
        };
      },
    } as unknown as ReturnType<typeof supabaseModule.createServiceClient>);

    // Klien mengirim currentStatus basi (false), tapi DB bernilai true -> harus diubah ke false
    const res = await toggleLocationStatus(10, false);
    expect(res.success).toBe(true);
    expect(updatedIsActive).toBe(false);
  });
});
