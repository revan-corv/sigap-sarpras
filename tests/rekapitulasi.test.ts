import { describe, it, expect } from "vitest";
import {
  computeRekapitulasiStats,
  filterComplaintsByPeriod,
  formatPeriodLabel,
} from "../src/app/dashboard/rekapitulasi/utils";

describe("Laporan Rekapitulasi untuk Pimpinan", () => {
  type ComplaintSample = {
    status: "baru" | "diproses" | "selesai" | "ditolak";
    category_name: string | null;
    location_name: string;
    created_at: string;
    resolved_at: string | null;
  };

  const sampleData: ComplaintSample[] = [
    {
      status: "selesai",
      category_name: "AC / Pendingin",
      location_name: "Area komputer",
      created_at: "2026-11-01T10:00:00Z",
      resolved_at: "2026-11-01T14:00:00Z",
    },
    {
      status: "diproses",
      category_name: "AC / Pendingin",
      location_name: "Ruang baca",
      created_at: "2026-11-02T10:00:00Z",
      resolved_at: null,
    },
    {
      status: "baru",
      category_name: null,
      location_name: "Toilet",
      created_at: "2026-11-03T10:00:00Z",
      resolved_at: null,
    },
    {
      status: "ditolak",
      category_name: "Furnitur",
      location_name: "Lobi",
      created_at: "2026-11-04T10:00:00Z",
      resolved_at: null,
    },
  ];

  it("menghitung metrik total, tingkat penyelesaian, dan durasi rata-rata dengan tepat", () => {
    const stats = computeRekapitulasiStats(sampleData);

    expect(stats.total).toBe(4);
    expect(stats.selesai).toBe(1);
    expect(stats.diproses).toBe(1);
    expect(stats.baru).toBe(1);
    expect(stats.ditolak).toBe(1);
    expect(stats.completionRate).toBe(25);
    expect(stats.avgDurationHours).toBe("4.0");
  });

  it("mengagregasi data berdasarkan kategori secara akurat", () => {
    const stats = computeRekapitulasiStats(sampleData);

    expect(stats.perCategory["AC / Pendingin"]).toBe(2);
    expect(stats.perCategory["Furnitur"]).toBe(1);
    expect(stats.perCategory["Belum dikategorikan"]).toBe(1);
  });

  it("mengagregasi data berdasarkan lokasi secara akurat", () => {
    const stats = computeRekapitulasiStats(sampleData);

    expect(stats.perLocation["Area komputer"]).toBe(1);
    expect(stats.perLocation["Ruang baca"]).toBe(1);
    expect(stats.perLocation["Toilet"]).toBe(1);
    expect(stats.perLocation["Lobi"]).toBe(1);
  });

  it("memfilter rentang tanggal kustom berdasarkan batas hari WIB (UTC+7)", () => {
    const items = [
      // 2026-11-01 23:30 UTC = 2026-11-02 06:30 WIB (masuk 2 Nov WIB)
      { id: 1, created_at: "2026-11-01T23:30:00Z" },
      // 2026-11-01 16:30 UTC = 2026-11-01 23:30 WIB (sebelum 2 Nov WIB)
      { id: 2, created_at: "2026-11-01T16:30:00Z" },
      // 2026-11-02 16:30 UTC = 2026-11-02 23:30 WIB (masih 2 Nov WIB)
      { id: 3, created_at: "2026-11-02T16:30:00Z" },
    ];

    const filtered = filterComplaintsByPeriod(items, "custom", "2026-11-02", "2026-11-02");
    expect(filtered.map((i) => i.id)).toEqual([1, 3]);
  });

  it("memformat label periode tahun berjalan secara dinamis", () => {
    const refDate = new Date("2026-12-08T05:00:00Z");
    expect(formatPeriodLabel("tahun_ini", "", "", refDate)).toBe("Tahun Anggaran 2026");
    expect(formatPeriodLabel("bulan_ini", "", "", refDate)).toBe("Bulan Desember 2026");
  });
});
