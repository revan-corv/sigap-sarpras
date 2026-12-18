import type { RekapitulasiItem } from "./actions";

/** Ambil tahun & bulan (0-based) saat ini pada zona waktu WIB (Asia/Jakarta). */
function getWibYearMonth(now: Date = new Date()): { year: number; month: number } {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: "Asia/Jakarta",
    year: "numeric",
    month: "numeric",
  }).formatToParts(now);

  const year = Number(parts.find((p) => p.type === "year")?.value ?? now.getFullYear());
  const month = Number(parts.find((p) => p.type === "month")?.value ?? now.getMonth() + 1) - 1;
  return { year, month };
}

/**
 * Filter daftar keluhan berdasarkan pilihan periode laporan (basis WIB UTC+7).
 */
export function filterComplaintsByPeriod<
  T extends Pick<RekapitulasiItem, "created_at">,
>(
  complaints: T[],
  periode: string,
  customStart: string = "",
  customEnd: string = "",
  now: Date = new Date()
): T[] {
  const { year: currentYear, month: currentMonth } = getWibYearMonth(now);

  return complaints.filter((item) => {
    const itemDate = new Date(item.created_at);
    const { year: itemYear, month: itemMonth } = getWibYearMonth(itemDate);

    if (periode === "bulan_ini") {
      return itemYear === currentYear && itemMonth === currentMonth;
    }
    if (periode === "bulan_lalu") {
      const lastMonth = currentMonth === 0 ? 11 : currentMonth - 1;
      const yearOfLastMonth = currentMonth === 0 ? currentYear - 1 : currentYear;
      return itemYear === yearOfLastMonth && itemMonth === lastMonth;
    }
    if (periode === "triwulan") {
      const quarterStartMonth = Math.floor(currentMonth / 3) * 3;
      const qStart = new Date(
        `${currentYear}-${String(quarterStartMonth + 1).padStart(2, "0")}-01T00:00:00.000+07:00`
      );
      const qEndYear = quarterStartMonth + 3 > 11 ? currentYear + 1 : currentYear;
      const qEndMonth = ((quarterStartMonth + 3) % 12) + 1;
      const qEndExclusive = new Date(
        `${qEndYear}-${String(qEndMonth).padStart(2, "0")}-01T00:00:00.000+07:00`
      );
      return itemDate >= qStart && itemDate < qEndExclusive;
    }
    if (periode === "tahun_ini") {
      return itemYear === currentYear;
    }
    if (periode === "custom") {
      if (customStart) {
        const start = new Date(`${customStart}T00:00:00.000+07:00`);
        if (itemDate < start) return false;
      }
      if (customEnd) {
        const end = new Date(`${customEnd}T23:59:59.999+07:00`);
        if (itemDate > end) return false;
      }
      return true;
    }
    return true;
  });
}

export type RekapitulasiStats = {
  total: number;
  baru: number;
  diproses: number;
  selesai: number;
  ditolak: number;
  completionRate: number;
  avgDurationHours: string;
  perCategory: Record<string, number>;
  perLocation: Record<string, number>;
  perSarprasType: { sarana: number; prasarana: number };
};

/**
 * Hitung ringkasan KPI dan distribusi kategori/lokasi/jenis sarpras untuk laporan rekapitulasi.
 */
export function computeRekapitulasiStats(
  filteredList: Array<
    Pick<
      RekapitulasiItem,
      "status" | "category_name" | "location_name" | "created_at" | "resolved_at"
    > & { sarpras_type?: "sarana" | "prasarana" }
  >
): RekapitulasiStats {
  const total = filteredList.length;
  let baru = 0;
  let diproses = 0;
  let selesai = 0;
  let ditolak = 0;
  let sarana = 0;
  let prasarana = 0;

  let totalDurationMs = 0;
  let resolvedWithDurationCount = 0;

  const perCategory: Record<string, number> = {};
  const perLocation: Record<string, number> = {};

  for (const c of filteredList) {
    if (c.status === "baru") baru++;
    else if (c.status === "diproses") diproses++;
    else if (c.status === "selesai") selesai++;
    else if (c.status === "ditolak") ditolak++;

    if (c.sarpras_type === "prasarana") prasarana++;
    else sarana++;

    if (c.status === "selesai" && c.resolved_at) {
      const start = new Date(c.created_at).getTime();
      const end = new Date(c.resolved_at).getTime();
      if (end >= start) {
        totalDurationMs += end - start;
        resolvedWithDurationCount++;
      }
    }

    const catKey = c.category_name || "Belum dikategorikan";
    perCategory[catKey] = (perCategory[catKey] || 0) + 1;

    const locKey = c.location_name;
    perLocation[locKey] = (perLocation[locKey] || 0) + 1;
  }

  const completionRate = total > 0 ? Math.round((selesai / total) * 100) : 0;
  const avgDurationHours =
    resolvedWithDurationCount > 0
      ? (totalDurationMs / (resolvedWithDurationCount * 3600000)).toFixed(1)
      : "-";

  return {
    total,
    baru,
    diproses,
    selesai,
    ditolak,
    completionRate,
    avgDurationHours,
    perCategory,
    perLocation,
    perSarprasType: { sarana, prasarana },
  };
}

/** Format label periode untuk header cetak laporan. */
export function formatPeriodLabel(
  periode: string,
  customStart: string = "",
  customEnd: string = "",
  now: Date = new Date()
): string {
  const monthNames = [
    "Januari", "Februari", "Maret", "April", "Mei", "Juni",
    "Juli", "Agustus", "September", "Oktober", "November", "Desember",
  ];
  const { year, month } = getWibYearMonth(now);

  if (periode === "bulan_ini") {
    return `Bulan ${monthNames[month]} ${year}`;
  }
  if (periode === "bulan_lalu") {
    const lastMonth = month === 0 ? 11 : month - 1;
    const prevYear = month === 0 ? year - 1 : year;
    return `Bulan ${monthNames[lastMonth]} ${prevYear}`;
  }
  if (periode === "triwulan") {
    const q = Math.floor(month / 3) + 1;
    return `Triwulan ${q} (Tahun ${year})`;
  }
  if (periode === "tahun_ini") {
    return `Tahun Anggaran ${year}`;
  }
  if (periode === "custom") {
    return `Periode ${customStart || "Awal"} s.d. ${customEnd || "Sekarang"}`;
  }
  return "Seluruh Periode";
}
