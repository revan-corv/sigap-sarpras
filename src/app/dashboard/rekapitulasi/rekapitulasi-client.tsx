"use client";

import React, { useState, useMemo, useEffect } from "react";
import Link from "next/link";
import { type StaffUser, logoutStaff } from "@/lib/auth";
import { LibraryLogo } from "@/components/library-assets";
import {
  getRekapitulasiItemDetail,
  type RekapitulasiData,
} from "./actions";
import type { ComplaintDetail } from "../actions";
import {
  filterComplaintsByPeriod,
  computeRekapitulasiStats,
  formatPeriodLabel,
} from "./utils";

interface RekapitulasiClientProps {
  initialData: RekapitulasiData;
  staff: StaffUser;
  initialMode?: "periode" | "item";
  initialItemId?: number | null;
}

export default function RekapitulasiClient({
  initialData,
  staff,
  initialMode = "periode",
  initialItemId = null,
}: RekapitulasiClientProps) {
  const [data] = useState<RekapitulasiData>(initialData);
  const [rekapMode, setRekapMode] = useState<"periode" | "item">(initialMode);

  // Filter mode periode
  const [periode, setPeriode] = useState<string>("bulan_ini");
  const [sarprasFilter, setSarprasFilter] = useState<string>("all");
  const [customStart, setCustomStart] = useState<string>("");
  const [customEnd, setCustomEnd] = useState<string>("");

  // State mode per item (1 laporan = 1 rekapitulasi)
  const [selectedItemId, setSelectedItemId] = useState<number | null>(
    initialItemId ?? initialData.complaints[0]?.id ?? null
  );
  const [itemDetail, setItemDetail] = useState<ComplaintDetail | null>(null);
  const [loadingItem, setLoadingItem] = useState<boolean>(false);

  // Ambil detail lengkap (foto bukti awal, proses perbaikan, selesai, serta log) saat mode item aktif
  useEffect(() => {
    if (rekapMode !== "item" || !selectedItemId) {
      return;
    }
    let cancelled = false;
    setLoadingItem(true);
    getRekapitulasiItemDetail(selectedItemId)
      .then((detail) => {
        if (!cancelled) {
          setItemDetail(detail);
          setLoadingItem(false);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setItemDetail(null);
          setLoadingItem(false);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [rekapMode, selectedItemId]);

  // Filter complaints berdasarkan periode waktu & jenis Sarana/Prasarana
  const filteredList = useMemo(() => {
    const byPeriod = filterComplaintsByPeriod(
      data.complaints,
      periode,
      customStart,
      customEnd
    );
    if (sarprasFilter === "all") return byPeriod;
    return byPeriod.filter((item) => item.sarpras_type === sarprasFilter);
  }, [data.complaints, periode, customStart, customEnd, sarprasFilter]);

  // Statistik & KPI Eksekutif
  const stats = useMemo(() => computeRekapitulasiStats(filteredList), [filteredList]);

  // Label periode untuk judul laporan
  const periodeLabel = useMemo(() => {
    const base = formatPeriodLabel(periode, customStart, customEnd);
    if (sarprasFilter === "sarana") return `${base} — Khusus Sarana`;
    if (sarprasFilter === "prasarana") return `${base} — Khusus Prasarana`;
    return base;
  }, [periode, customStart, customEnd, sarprasFilter]);

  const handlePrint = () => {
    window.print();
  };

  const selectedSummaryItem = useMemo(
    () => data.complaints.find((c) => c.id === selectedItemId) ?? null,
    [data.complaints, selectedItemId]
  );

  const formatDateTimeWib = (iso: string | null | undefined) => {
    if (!iso) return "-";
    return (
      new Date(iso).toLocaleDateString("id-ID", {
        day: "numeric",
        month: "long",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit",
        timeZone: "Asia/Jakarta",
      }) + " WIB"
    );
  };

  return (
    <div className="min-h-screen bg-[var(--bg)] text-[var(--ink)] flex flex-col font-sans">
      {/* ── TOP BAR (DISSEMBUNYIKAN SAAT CETAK) ── */}
      <header className="print:hidden border-b border-[var(--line)] bg-[var(--card)] px-3 sm:px-8 py-3 sticky top-0 z-30">
        <div className="max-w-[1120px] mx-auto flex items-center justify-between gap-2 sm:gap-4">
          <div className="flex items-center gap-2.5 sm:gap-3 min-w-0 flex-1">
            <LibraryLogo className="w-7 h-7 shrink-0" />
            <div className="min-w-0">
              <div className="flex items-center gap-2 min-w-0">
                <span className="font-bold text-sm sm:text-base text-[var(--ink)] tracking-tight whitespace-nowrap truncate">
                  SIGAP SARPRAS
                </span>
                <span className="hidden sm:inline-flex text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-[6px] bg-[var(--teal-l)] text-[var(--teal-d)] border border-[var(--teal)]/20 whitespace-nowrap">
                  Laporan Rekapitulasi
                </span>
              </div>
              <p className="text-[11px] sm:text-xs text-[var(--ink-2)] truncate">
                Perpustakaan Daerah Kabupaten Bangkalan
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-4 shrink-0">
            <Link
              href="/dashboard"
              title="Kembali ke dashboard"
              aria-label="Kembali ke dashboard"
              className="inline-flex items-center justify-center gap-1.5 text-xs font-semibold text-[var(--ink-2)] hover:text-[var(--teal-d)] px-2 sm:px-2.5 py-1.5 rounded-[8px] hover:bg-[var(--sage-l)] transition-colors min-w-[40px] min-h-[44px]"
            >
              <svg className="w-4 h-4 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10 19l-7-7m0 0l7-7m-7 7h18" />
              </svg>
              <span className="hidden sm:inline whitespace-nowrap">Kembali ke dashboard</span>
            </Link>

            <form action={logoutStaff}>
              <button
                type="submit"
                title="Keluar"
                aria-label="Keluar"
                className="inline-flex items-center justify-center gap-1.5 text-xs font-bold text-[var(--danger)] sm:text-[var(--teal)] hover:bg-[var(--st-tolak-bg)] sm:hover:bg-transparent sm:hover:text-[var(--teal-d)] sm:hover:underline cursor-pointer px-2 sm:p-1.5 rounded-[8px] min-w-[40px] min-h-[44px]"
              >
                <svg className="w-4 h-4 sm:hidden shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17 16l4-4m0 0l-4-4m4 4H7m6 4v1a3 3 0 01-3 3H6a3 3 0 01-3-3V7a3 3 0 013-3h4a3 3 0 013 3v1" />
                </svg>
                <span className="hidden sm:inline whitespace-nowrap">Keluar</span>
              </button>
            </form>
          </div>
        </div>
      </header>

      {/* ── KONTEN LAPORAN ── */}
      <main className="flex-1 max-w-[1120px] w-full mx-auto p-4 sm:p-8 space-y-6 print:p-0 print:max-w-none">
        {/* Toolbar Kontrol Cetak, Mode Rekapitulasi, & Filter (DISSEMBUNYIKAN SAAT CETAK) */}
        <div className="print:hidden card-v3 p-4 sm:p-5 space-y-4">
          <div className="flex flex-col md:flex-row items-stretch md:items-end justify-between gap-4">
            <div className="flex flex-wrap items-end gap-3">
              {/* Pilih Mode Rekapitulasi */}
              <div>
                <label htmlFor="rekap-mode" className="block text-xs font-bold text-[var(--ink-2)] mb-1">
                  Mode Rekapitulasi
                </label>
                <select
                  id="rekap-mode"
                  value={rekapMode}
                  onChange={(e) => setRekapMode(e.target.value as "periode" | "item")}
                  className="filter-control cursor-pointer min-w-[230px]"
                >
                  <option value="periode">Per Periode (Semua Laporan)</option>
                  <option value="item">Per Item (1 Laporan = 1 Rekapitulasi)</option>
                </select>
              </div>

              {rekapMode === "periode" ? (
                <>
                  <div>
                    <label htmlFor="filter-periode" className="block text-xs font-bold text-[var(--ink-2)] mb-1">
                      Pilih Periode Rekapitulasi
                    </label>
                    <select
                      id="filter-periode"
                      value={periode}
                      onChange={(e) => setPeriode(e.target.value)}
                      className="filter-control cursor-pointer min-w-[200px]"
                    >
                      <option value="bulan_ini">Bulan ini (berjalan)</option>
                      <option value="bulan_lalu">Bulan lalu</option>
                      <option value="triwulan">Triwulan berjalan</option>
                      <option value="tahun_ini">Tahun ini (berjalan)</option>
                      <option value="custom">Rentang tanggal kustom</option>
                      <option value="semua">Semua data</option>
                    </select>
                  </div>

                  <div>
                    <label htmlFor="filter-sarpras" className="block text-xs font-bold text-[var(--ink-2)] mb-1">
                      Jenis Sarpras
                    </label>
                    <select
                      id="filter-sarpras"
                      value={sarprasFilter}
                      onChange={(e) => setSarprasFilter(e.target.value)}
                      className="filter-control cursor-pointer min-w-[160px]"
                    >
                      <option value="all">Semua (Sarana &amp; Prasarana)</option>
                      <option value="sarana">Sarana saja</option>
                      <option value="prasarana">Prasarana saja</option>
                    </select>
                  </div>

                  {periode === "custom" && (
                    <div className="flex items-center gap-2">
                      <input
                        type="date"
                        value={customStart}
                        onChange={(e) => setCustomStart(e.target.value)}
                        className="filter-control text-xs"
                      />
                      <span className="text-xs text-[var(--ink-2)]">s.d.</span>
                      <input
                        type="date"
                        value={customEnd}
                        onChange={(e) => setCustomEnd(e.target.value)}
                        className="filter-control text-xs"
                      />
                    </div>
                  )}
                </>
              ) : (
                <div className="min-w-[280px] flex-1">
                  <label htmlFor="select-item-ticket" className="block text-xs font-bold text-[var(--ink-2)] mb-1">
                    Pilih Laporan (1 Laporan = 1 Rekapitulasi)
                  </label>
                  <select
                    id="select-item-ticket"
                    value={selectedItemId ?? ""}
                    onChange={(e) =>
                      setSelectedItemId(e.target.value ? Number(e.target.value) : null)
                    }
                    className="filter-control cursor-pointer w-full max-w-[460px]"
                  >
                    {data.complaints.length === 0 ? (
                      <option value="">Belum ada data laporan</option>
                    ) : (
                      data.complaints.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.ticket_code} — [{c.sarpras_type === "prasarana" ? "Prasarana" : "Sarana"}] {c.location_name} ({c.reporter_name})
                        </option>
                      ))
                    )}
                  </select>
                </div>
              )}
            </div>

            <div className="flex items-center gap-2 self-end md:self-auto">
              <button
                type="button"
                onClick={handlePrint}
                className="btn-teal py-2.5 px-4 text-xs font-bold flex items-center gap-2 shadow-sm cursor-pointer min-h-[44px]"
              >
                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17 17h2a2 2 0 002-2v-4a2 2 0 00-2-2H5a2 2 0 00-2 2v4a2 2 0 002 2h2m2 4h6a2 2 0 002-2v-4a2 2 0 00-2-2H9a2 2 0 00-2 2v4a2 2 0 002 2zm8-12V5a2 2 0 00-2-2H9a2 2 0 00-2 2v4h10z" />
                </svg>
                <span>Cetak / Simpan PDF</span>
              </button>
            </div>
          </div>
        </div>

        {/* ── KOP SURAT RESMI ── */}
        <div className="bg-white print:bg-white card-v3 print:shadow-none print:border-none p-6 sm:p-8 space-y-6">
          <div className="border-b-[3px] border-double border-black pb-4 text-center">
            <h3 className="text-base sm:text-lg font-bold uppercase tracking-wider text-black">
              Pemerintah Kabupaten Bangkalan
            </h3>
            <h2 className="text-lg sm:text-xl font-extrabold uppercase tracking-wide text-black">
              Dinas Perpustakaan dan Kearsipan
            </h2>
            <h1 className="text-xl sm:text-2xl font-black uppercase text-black">
              Perpustakaan Daerah Kabupaten Bangkalan
            </h1>
            <p className="text-xs text-black/80 mt-1">
              Jl. Soekarno Hatta No. 35, Wr 08, Mlajah, Kec. Bangkalan, Kabupaten Bangkalan, Jawa Timur 69116
            </p>
          </div>

          {rekapMode === "periode" ? (
            <>
              {/* Judul Laporan Mode Periode */}
              <div className="text-center space-y-1 py-2">
                <h2 className="text-base sm:text-lg font-bold text-black uppercase tracking-wide underline underline-offset-4">
                  Laporan Rekapitulasi Pengaduan &amp; Perbaikan Sarana Prasarana
                </h2>
                <p className="text-xs font-semibold text-black/70">{periodeLabel}</p>
              </div>

              {/* ── RINGKASAN EKSEKUTIF / KPI ── */}
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3 print:grid-cols-6 print:gap-2">
                <div className="border border-black/20 p-3 rounded-[8px] text-center bg-[var(--sage-l)]/20 print:bg-transparent">
                  <span className="block text-[11px] font-bold uppercase text-black/70">Total Laporan</span>
                  <span className="font-mono text-2xl font-black text-black">{stats.total}</span>
                  <span className="block text-[10px] text-black/60 mt-0.5">
                    {stats.perSarprasType.sarana} Sarana · {stats.perSarprasType.prasarana} Prasarana
                  </span>
                </div>
                <div className="border border-black/20 p-3 rounded-[8px] text-center bg-[var(--sage-l)]/20 print:bg-transparent">
                  <span className="block text-[11px] font-bold uppercase text-black/70">Baru Masuk</span>
                  <span className="font-mono text-2xl font-black text-amber-700 print:text-black">
                    {stats.baru}
                  </span>
                </div>
                <div className="border border-black/20 p-3 rounded-[8px] text-center bg-[var(--sage-l)]/20 print:bg-transparent">
                  <span className="block text-[11px] font-bold uppercase text-black/70">Sedang Diproses</span>
                  <span className="font-mono text-2xl font-black text-blue-700 print:text-black">
                    {stats.diproses}
                  </span>
                </div>
                <div className="border border-black/20 p-3 rounded-[8px] text-center bg-[var(--sage-l)]/20 print:bg-transparent">
                  <span className="block text-[11px] font-bold uppercase text-black/70">Selesai</span>
                  <span className="font-mono text-2xl font-black text-emerald-700 print:text-black">
                    {stats.selesai} ({stats.completionRate}%)
                  </span>
                </div>
                <div className="border border-black/20 p-3 rounded-[8px] text-center bg-[var(--sage-l)]/20 print:bg-transparent">
                  <span className="block text-[11px] font-bold uppercase text-black/70">Ditolak</span>
                  <span className="font-mono text-2xl font-black text-rose-700 print:text-black">
                    {stats.ditolak}
                  </span>
                </div>
                <div className="border border-black/20 p-3 rounded-[8px] text-center bg-[var(--sage-l)]/20 print:bg-transparent">
                  <span className="block text-[11px] font-bold uppercase text-black/70">Rata-rata Selesai</span>
                  <span className="font-mono text-2xl font-black text-black">
                    {stats.avgDurationHours === "-" ? "-" : `${stats.avgDurationHours} jam`}
                  </span>
                </div>
              </div>

              {/* ── DISTRIBUSI KATEGORI & LOKASI (GRID 2 KOLOM) ── */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
                <div className="border border-black/20 rounded-[8px] p-3 space-y-2">
                  <h4 className="font-bold text-black border-b border-black/10 pb-1 uppercase tracking-wider text-[11px]">
                    A. Distribusi Keluhan Berdasarkan Kategori
                  </h4>
                  <table className="w-full text-left">
                    <thead>
                      <tr className="border-b border-black/10 text-black/60">
                        <th className="py-1">Kategori</th>
                        <th className="py-1 text-right">Jumlah</th>
                        <th className="py-1 text-right">Proporsi</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-black/5">
                      {Object.entries(stats.perCategory).map(([cat, count]) => {
                        const pct = stats.total > 0 ? Math.round((count / stats.total) * 100) : 0;
                        return (
                          <tr key={cat}>
                            <td className="py-1 font-medium">{cat}</td>
                            <td className="py-1 text-right font-mono font-bold">{count}</td>
                            <td className="py-1 text-right font-mono text-black/70">{pct}%</td>
                          </tr>
                        );
                      })}
                      {Object.keys(stats.perCategory).length === 0 && (
                        <tr>
                          <td colSpan={3} className="py-2 text-center text-black/50">
                            Tidak ada data pada periode ini
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>

                <div className="border border-black/20 rounded-[8px] p-3 space-y-2">
                  <h4 className="font-bold text-black border-b border-black/10 pb-1 uppercase tracking-wider text-[11px]">
                    B. Distribusi Keluhan Berdasarkan Lokasi Fasilitas
                  </h4>
                  <table className="w-full text-left">
                    <thead>
                      <tr className="border-b border-black/10 text-black/60">
                        <th className="py-1">Lokasi Ruangan</th>
                        <th className="py-1 text-right">Jumlah</th>
                        <th className="py-1 text-right">Proporsi</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-black/5">
                      {Object.entries(stats.perLocation).map(([loc, count]) => {
                        const pct = stats.total > 0 ? Math.round((count / stats.total) * 100) : 0;
                        return (
                          <tr key={loc}>
                            <td className="py-1 font-medium">{loc}</td>
                            <td className="py-1 text-right font-mono font-bold">{count}</td>
                            <td className="py-1 text-right font-mono text-black/70">{pct}%</td>
                          </tr>
                        );
                      })}
                      {Object.keys(stats.perLocation).length === 0 && (
                        <tr>
                          <td colSpan={3} className="py-2 text-center text-black/50">
                            Tidak ada data pada periode ini
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* ── RINCIAN PENGADUAN ── */}
              <div className="space-y-2 pt-2">
                <h4 className="font-bold text-black uppercase tracking-wider text-[11px]">
                  C. Daftar Rincian Pengaduan Fasilitas ({filteredList.length} Berkas)
                </h4>
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-[11px] border border-black/20">
                    <thead className="bg-black/5 border-b border-black/20">
                      <tr>
                        <th className="p-2 border-r border-black/10 w-8 text-center">No</th>
                        <th className="p-2 border-r border-black/10">Kode Tiket &amp; Jenis</th>
                        <th className="p-2 border-r border-black/10">Tanggal</th>
                        <th className="p-2 border-r border-black/10">Pelapor / Wilayah</th>
                        <th className="p-2 border-r border-black/10">Lokasi &amp; Kategori</th>
                        <th className="p-2 border-r border-black/10">Deskripsi Keluhan</th>
                        <th className="p-2 border-r border-black/10">Petugas Penangan</th>
                        <th className="p-2 text-center">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-black/10">
                      {filteredList.map((item, index) => {
                        const dateFormatted = new Date(item.created_at).toLocaleDateString("id-ID", {
                          day: "numeric",
                          month: "short",
                          year: "numeric",
                          timeZone: "Asia/Jakarta",
                        });

                        return (
                          <tr key={item.id} className="align-top">
                            <td className="p-2 border-r border-black/10 text-center font-mono">
                              {index + 1}
                            </td>
                            <td className="p-2 border-r border-black/10">
                              <span className="font-mono font-bold block">{item.ticket_code}</span>
                              <span className="text-[10px] uppercase font-bold text-black/70">
                                {item.sarpras_type === "prasarana" ? "Prasarana" : "Sarana"}
                              </span>
                            </td>
                            <td className="p-2 border-r border-black/10 whitespace-nowrap">
                              {dateFormatted}
                            </td>
                            <td className="p-2 border-r border-black/10">
                              <span className="font-bold block">{item.reporter_name}</span>
                              <span className="text-black/60">{item.reporter_area}</span>
                            </td>
                            <td className="p-2 border-r border-black/10">
                              <span className="font-medium block">{item.location_name}</span>
                              <span className="text-black/60 text-[10px]">
                                {item.category_name || "Tanpa kategori"}
                              </span>
                            </td>
                            <td className="p-2 border-r border-black/10 max-w-xs print:max-w-none">
                              <p className="line-clamp-2 print:line-clamp-none">{item.description}</p>
                              {item.status === "ditolak" && item.rejection_reason && (
                                <p className="text-[10px] text-rose-700 italic mt-0.5">
                                  Ket: {item.rejection_reason}
                                </p>
                              )}
                            </td>
                            <td className="p-2 border-r border-black/10">
                              {item.handler_name || <span className="text-black/40">-</span>}
                            </td>
                            <td className="p-2 text-center whitespace-nowrap font-bold uppercase text-[10px]">
                              {item.status}
                            </td>
                          </tr>
                        );
                      })}
                      {filteredList.length === 0 && (
                        <tr>
                          <td colSpan={8} className="p-6 text-center text-black/50">
                            Tidak ada catatan pengaduan pada periode yang dipilih.
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </>
          ) : (
            /* ── MODE PER ITEM (1 LAPORAN = 1 REKAPITULASI) ── */
            <div className="space-y-6">
              <div className="text-center space-y-1 py-2">
                <h2 className="text-base sm:text-lg font-bold text-black uppercase tracking-wide underline underline-offset-4">
                  Laporan Rekapitulasi Per Item Sarana &amp; Prasarana
                </h2>
                <p className="text-xs font-semibold text-black/70">
                  Lembar Dokumentasi Penanganan 1 Laporan Pengaduan
                </p>
              </div>

              {!selectedItemId || !selectedSummaryItem ? (
                <div className="p-8 text-center text-xs text-black/60 border border-black/20 rounded-[8px]">
                  Belum ada laporan yang dipilih.
                </div>
              ) : loadingItem ? (
                <div className="p-8 text-center text-xs text-black/60 border border-black/20 rounded-[8px]">
                  Memuat rincian laporan dan foto dokumentasi...
                </div>
              ) : (
                (() => {
                  const detail = itemDetail;
                  const ticketCode = detail?.ticket_code ?? selectedSummaryItem.ticket_code;
                  const sarprasLabel =
                    (detail?.sarpras_type ?? selectedSummaryItem.sarpras_type) === "prasarana"
                      ? "Prasarana"
                      : "Sarana";
                  const statusLabel = (detail?.status ?? selectedSummaryItem.status).toUpperCase();
                  const locationText = detail
                    ? `${detail.location_name}${detail.location_floor ? ` (${detail.location_floor})` : ""}`
                    : `${selectedSummaryItem.location_name}${selectedSummaryItem.location_floor ? ` (${selectedSummaryItem.location_floor})` : ""}`;
                  const categoryText =
                    detail?.category_name ?? selectedSummaryItem.category_name ?? "Belum dikategorikan";
                  const handlerText =
                    detail?.handler_name ?? selectedSummaryItem.handler_name ?? "Belum ditetapkan";
                  const descriptionText = detail?.description ?? selectedSummaryItem.description;
                  const rejectionText =
                    detail?.rejection_reason ?? selectedSummaryItem.rejection_reason;

                  const photos = detail?.photos ?? [];
                  const logs = detail?.logs ?? [];

                  return (
                    <div className="space-y-5 text-xs">
                      {/* Tabel Identitas Item */}
                      <table className="w-full border border-black/25 text-left">
                        <tbody className="divide-y divide-black/15">
                          <tr>
                            <th className="p-2.5 w-48 bg-black/5 font-bold border-r border-black/15">
                              Kode Tiket
                            </th>
                            <td className="p-2.5 font-mono font-bold">{ticketCode}</td>
                            <th className="p-2.5 w-40 bg-black/5 font-bold border-x border-black/15">
                              Jenis Pengaduan
                            </th>
                            <td className="p-2.5 font-bold uppercase">{sarprasLabel}</td>
                          </tr>
                          <tr>
                            <th className="p-2.5 bg-black/5 font-bold border-r border-black/15">
                              Nama Pelapor
                            </th>
                            <td className="p-2.5">
                              <span className="font-semibold">
                                {detail?.reporter_name ?? selectedSummaryItem.reporter_name}
                              </span>{" "}
                              ({detail?.reporter_area ?? selectedSummaryItem.reporter_area})
                            </td>
                            <th className="p-2.5 bg-black/5 font-bold border-x border-black/15">
                              Status Terakhir
                            </th>
                            <td className="p-2.5 font-bold">{statusLabel}</td>
                          </tr>
                          <tr>
                            <th className="p-2.5 bg-black/5 font-bold border-r border-black/15">
                              Lokasi Fasilitas
                            </th>
                            <td className="p-2.5">{locationText}</td>
                            <th className="p-2.5 bg-black/5 font-bold border-x border-black/15">
                              Kategori Kerusakan
                            </th>
                            <td className="p-2.5">{categoryText}</td>
                          </tr>
                          <tr>
                            <th className="p-2.5 bg-black/5 font-bold border-r border-black/15">
                              Petugas Penangan
                            </th>
                            <td className="p-2.5 font-bold">{handlerText}</td>
                            <th className="p-2.5 bg-black/5 font-bold border-x border-black/15">
                              Tanggal Lapor
                            </th>
                            <td className="p-2.5">
                              {formatDateTimeWib(
                                detail?.created_at ?? selectedSummaryItem.created_at
                              )}
                            </td>
                          </tr>
                          <tr>
                            <th className="p-2.5 bg-black/5 font-bold border-r border-black/15">
                              Tanggal Selesai
                            </th>
                            <td className="p-2.5" colSpan={3}>
                              {formatDateTimeWib(
                                detail?.resolved_at ?? selectedSummaryItem.resolved_at
                              )}
                            </td>
                          </tr>
                        </tbody>
                      </table>

                      {/* Deskripsi Keluhan */}
                      <div className="border border-black/25 rounded-[6px] p-3 space-y-1">
                        <h4 className="font-bold uppercase tracking-wider text-[11px] text-black">
                          A. Uraian Keluhan / Kerusakan
                        </h4>
                        <p className="text-black leading-relaxed whitespace-pre-line">
                          {descriptionText}
                        </p>
                        {rejectionText && (
                          <p className="text-rose-700 italic pt-1">
                            Alasan Penolakan: {rejectionText}
                          </p>
                        )}
                      </div>

                      {/* Lampiran Foto Bukti (Awal, Proses Perbaikan, Selesai) */}
                      <div className="border border-black/25 rounded-[6px] p-3 space-y-2.5">
                        <h4 className="font-bold uppercase tracking-wider text-[11px] text-black">
                          B. Dokumentasi Foto (Bukti Awal, Proses Perbaikan, &amp; Bukti Selesai)
                        </h4>
                        {photos.length === 0 ? (
                          <p className="text-black/60 italic">
                            Tidak ada lampiran foto pada laporan ini.
                          </p>
                        ) : (
                          <div className="grid grid-cols-1 sm:grid-cols-3 print:grid-cols-3 gap-3">
                            {photos.map((p) => {
                              const isVideo = /\.(mp4|mov)$/i.test(p.photo_path);
                              const label =
                                p.photo_type === "bukti_proses"
                                  ? "Foto Proses Perbaikan"
                                  : p.photo_type === "bukti_selesai"
                                  ? "Foto Bukti Selesai"
                                  : "Foto Bukti Awal";
                              return (
                                <div
                                  key={p.id}
                                  className="border border-black/20 rounded-[6px] overflow-hidden flex flex-col"
                                >
                                  <div className="px-2 py-1 bg-black/5 border-b border-black/15 font-bold text-[10px] uppercase">
                                    {label}
                                  </div>
                                  {p.signed_url ? (
                                    isVideo ? (
                                      <div className="p-4 text-center text-[11px] text-black/70">
                                        Lampiran Video ({p.photo_path.split("/").pop()})
                                      </div>
                                    ) : (
                                      // eslint-disable-next-line @next/next/no-img-element
                                      <img
                                        src={p.signed_url}
                                        alt={label}
                                        className="w-full h-40 object-cover"
                                      />
                                    )
                                  ) : (
                                    <div className="p-4 text-center text-[11px] text-black/50">
                                      Media tidak tersedia
                                    </div>
                                  )}
                                </div>
                              );
                            })}
                          </div>
                        )}
                      </div>

                      {/* Riwayat Penanganan */}
                      <div className="border border-black/25 rounded-[6px] p-3 space-y-2">
                        <h4 className="font-bold uppercase tracking-wider text-[11px] text-black">
                          C. Riwayat Penanganan
                        </h4>
                        {logs.length === 0 ? (
                          <p className="text-black/60 italic">Belum ada riwayat penanganan.</p>
                        ) : (
                          <table className="w-full text-left border border-black/15 text-[11px]">
                            <thead className="bg-black/5 border-b border-black/15">
                              <tr>
                                <th className="p-1.5 border-r border-black/10">Waktu</th>
                                <th className="p-1.5 border-r border-black/10">Status</th>
                                <th className="p-1.5 border-r border-black/10">Dicatat Oleh</th>
                                <th className="p-1.5">Catatan</th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-black/10">
                              {logs.map((log) => (
                                <tr key={log.id}>
                                  <td className="p-1.5 border-r border-black/10 whitespace-nowrap">
                                    {formatDateTimeWib(log.changed_at)}
                                  </td>
                                  <td className="p-1.5 border-r border-black/10 font-bold uppercase">
                                    {log.status_after}
                                  </td>
                                  <td className="p-1.5 border-r border-black/10">
                                    {log.changer_name || "Sistem"}
                                  </td>
                                  <td className="p-1.5">{log.note || "-"}</td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        )}
                      </div>
                    </div>
                  );
                })()
              )}
            </div>
          )}

          {/* ── KOLOM TANDA TANGAN RESMI PIMPINAN ── */}
          <div className="pt-8 grid grid-cols-2 gap-8 text-center text-xs print:pt-12">
            <div>
              <p className="text-black/70">Mengetahui,</p>
              <p className="font-bold text-black mt-1">
                Kepala Dinas Perpustakaan dan Kearsipan
                <br />
                Kabupaten Bangkalan
              </p>
              <div className="h-20" />
              <p className="font-bold underline text-black">
                (......................................................)
              </p>
              <p className="text-[10px] text-black/70">NIP. .............................................</p>
            </div>

            <div>
              <p className="text-black/70">
                Bangkalan, {new Date().toLocaleDateString("id-ID", { day: "numeric", month: "long", year: "numeric", timeZone: "Asia/Jakarta" })}
              </p>
              <p className="font-bold text-black mt-1">
                Penanggung Jawab Sarana &amp; Prasarana
                <br />
                Perpustakaan Daerah
              </p>
              <div className="h-20" />
              <p className="font-bold underline text-black">
                {staff.fullName || "(......................................................)"}
              </p>
              <p className="text-[10px] text-black/70">
                {staff.role === "admin" ? "Administrator SIGAP SARPRAS" : "Petugas SIGAP SARPRAS"}
              </p>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}
