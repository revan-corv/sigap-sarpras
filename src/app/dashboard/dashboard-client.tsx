"use client";

import React, { useState, useTransition, useMemo, useRef } from "react";
import Link from "next/link";
import type { StaffUser } from "@/lib/auth";
import { logoutStaff } from "@/lib/auth";
import {
  type DashboardData,
  type DashboardComplaintItem,
  type ComplaintDetail,
  getComplaintDetail,
  updateComplaintStatus,
  getDashboardData,
} from "./actions";
import { LibraryLogo } from "@/components/library-assets";
import { SuggestedCategory } from "@/components/SuggestedCategory";
import { VALID_STATUS_TRANSITIONS } from "@/lib/validation";

interface DashboardClientProps {
  staff: StaffUser;
  initialData: DashboardData;
}

export default function DashboardClient({ staff, initialData }: DashboardClientProps) {
  const [data, setData] = useState<DashboardData>(initialData);
  const [searchTerm, setSearchTerm] = useState("");
  const [sarprasFilter, setSarprasFilter] = useState<string>("all");
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [locationFilter, setLocationFilter] = useState<string>("all");
  const [categoryFilter, setCategoryFilter] = useState<string>("all");
  const [currentPage, setCurrentPage] = useState<number>(1);
  const ITEMS_PER_PAGE = 10;

  // Agregasi jumlah pengaduan per kategori untuk panel ringkasan
  const categoryStats = useMemo(() => {
    const counts: Record<number, number> = {};
    let uncategorized = 0;
    for (const c of data.complaints) {
      if (c.category_id) {
        counts[c.category_id] = (counts[c.category_id] || 0) + 1;
      } else {
        uncategorized++;
      }
    }
    return { counts, uncategorized };
  }, [data.complaints]);

  // State modal detail
  const [selectedComplaintId, setSelectedComplaintId] = useState<number | null>(null);
  const [detailData, setDetailData] = useState<ComplaintDetail | null>(null);
  const [loadingDetail, setLoadingDetail] = useState(false);

  // State form update status di modal
  // newStatus diinisialisasi ke status tiket SAAT INI saat modal dibuka
  const [newStatus, setNewStatus] = useState<"baru" | "diproses" | "selesai" | "ditolak">("baru");
  const [selectedCategoryId, setSelectedCategoryId] = useState<number | null>(null);
  const [handlerName, setHandlerName] = useState("");
  const [note, setNote] = useState("");
  const [rejectionReason, setRejectionReason] = useState("");
  const [processPhotos, setProcessPhotos] = useState<File[]>([]);
  const processPhotoInputRef = useRef<HTMLInputElement>(null);
  const [finishPhoto, setFinishPhoto] = useState<File | null>(null);
  const finishPhotoInputRef = useRef<HTMLInputElement>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [formSuccess, setFormSuccess] = useState<string | null>(null);

  const handleClearProcessPhotos = () => {
    setProcessPhotos([]);
    if (processPhotoInputRef.current) {
      processPhotoInputRef.current.value = "";
    }
  };

  const handleClearFinishPhoto = () => {
    setFinishPhoto(null);
    if (finishPhotoInputRef.current) {
      finishPhotoInputRef.current.value = "";
    }
  };

  // Preview foto zoom
  const [previewImageUrl, setPreviewImageUrl] = useState<string | null>(null);
  const latestDetailReqRef = useRef(0);

  const [isUpdating, startUpdating] = useTransition();
  const [isRefreshing, startRefreshing] = useTransition();

  // Refresh data dari server
  const handleRefresh = () => {
    startRefreshing(async () => {
      try {
        const fresh = await getDashboardData();
        setData(fresh);
      } catch (err) {
        console.error("Gagal refresh:", err);
      }
    });
  };

  // Filter complaints
  const filteredComplaints = useMemo(() => {
    return data.complaints.filter((item) => {
      const q = searchTerm.toLowerCase().trim();
      const matchSearch =
        !q ||
        item.ticket_code.toLowerCase().includes(q) ||
        item.reporter_name.toLowerCase().includes(q) ||
        item.description.toLowerCase().includes(q) ||
        item.location_name.toLowerCase().includes(q) ||
        (item.handler_name && item.handler_name.toLowerCase().includes(q)) ||
        (item.category_name && item.category_name.toLowerCase().includes(q));

      const matchSarpras = sarprasFilter === "all" || item.sarpras_type === sarprasFilter;
      const matchStatus = statusFilter === "all" || item.status === statusFilter;
      const matchLocation =
        locationFilter === "all" || String(item.location_id) === locationFilter;
      const matchCategory =
        categoryFilter === "all" ||
        (categoryFilter === "none"
          ? item.category_id === null
          : String(item.category_id) === categoryFilter);

      return matchSearch && matchSarpras && matchStatus && matchLocation && matchCategory;
    });
  }, [data.complaints, searchTerm, sarprasFilter, statusFilter, locationFilter, categoryFilter]);

  const totalPages = Math.max(1, Math.ceil(filteredComplaints.length / ITEMS_PER_PAGE));
  const safeCurrentPage = Math.min(currentPage, totalPages);

  const paginatedComplaints = useMemo(() => {
    const start = (safeCurrentPage - 1) * ITEMS_PER_PAGE;
    return filteredComplaints.slice(start, start + ITEMS_PER_PAGE);
  }, [filteredComplaints, safeCurrentPage]);

  // Buka detail tiket
  const handleOpenDetail = async (complaint: DashboardComplaintItem) => {
    const reqId = ++latestDetailReqRef.current;
    setSelectedComplaintId(complaint.id);
    setDetailData(null);
    setLoadingDetail(true);
    setFormError(null);
    setFormSuccess(null);
    // Inisialisasi newStatus dengan status tiket saat ini agar tidak mengubah status secara tidak sengaja
    setNewStatus(complaint.status);
    setSelectedCategoryId(complaint.category_id);
    setHandlerName(complaint.handler_name || "");
    setNote("");
    setRejectionReason(complaint.rejection_reason || "");
    handleClearProcessPhotos();
    handleClearFinishPhoto();

    try {
      const detail = await getComplaintDetail(complaint.id);
      if (latestDetailReqRef.current !== reqId) return;
      setDetailData(detail);
      if (detail?.category_id) {
        setSelectedCategoryId(detail.category_id);
      }
      if (detail?.handler_name !== undefined) {
        setHandlerName(detail.handler_name || "");
      }
      // Perbarui status awal setelah data detail dimuat
      if (detail?.status) {
        setNewStatus(detail.status);
      }
    } catch (err) {
      console.error("Error loading detail:", err);
    } finally {
      if (latestDetailReqRef.current === reqId) {
        setLoadingDetail(false);
      }
    }
  };

  const handleCloseDetail = () => {
    latestDetailReqRef.current++;
    setSelectedComplaintId(null);
    setDetailData(null);
    setFormError(null);
    setFormSuccess(null);
    setHandlerName("");
    handleClearProcessPhotos();
    handleClearFinishPhoto();
  };

  // Submit update status
  const handleSubmitUpdate = (
    e?: React.FormEvent,
    directStatus?: "baru" | "diproses" | "selesai" | "ditolak"
  ) => {
    if (e) e.preventDefault();
    if (!detailData) return;
    setFormError(null);
    setFormSuccess(null);

    const targetStatus = directStatus || newStatus;

    if (targetStatus === "diproses" && !handlerName.trim()) {
      setFormError("Nama petugas yang menangani pembenahan wajib diisi saat memproses laporan.");
      return;
    }

    if (targetStatus === "ditolak" && !rejectionReason.trim()) {
      setFormError("Alasan penolakan wajib dicantumkan jika tiket ditolak.");
      return;
    }

    startUpdating(async () => {
      const fd = new FormData();
      fd.set("complaintId", String(detailData.id));
      fd.set("status", targetStatus);
      if (selectedCategoryId) {
        fd.set("categoryId", String(selectedCategoryId));
      }
      if (handlerName.trim()) {
        fd.set("handlerName", handlerName.trim());
      }
      if (note) fd.set("note", note);
      if (targetStatus === "ditolak" && rejectionReason) {
        fd.set("rejectionReason", rejectionReason);
      }
      if (targetStatus === "diproses" && processPhotos.length > 0) {
        processPhotos.forEach((f) => fd.append("photoProses", f));
      }
      if (targetStatus === "selesai" && finishPhoto) {
        fd.set("photoSelesai", finishPhoto);
      }

      const res = await updateComplaintStatus(fd);
      if (!res.success) {
        setFormError(res.error);
      } else {
        setFormSuccess("Perubahan berhasil disimpan!");
        setNote("");
        handleClearProcessPhotos();
        handleClearFinishPhoto();
        const [freshDetail, freshData] = await Promise.all([
          getComplaintDetail(detailData.id),
          getDashboardData(),
        ]);
        if (freshDetail) setDetailData(freshDetail);
        setData(freshData);
      }
    });
  };

  // Hitung persentase untuk batang proporsi ringkasan
  const totalCount = data.stats.total;
  const pctBaru = totalCount > 0 ? (data.stats.baru / totalCount) * 100 : 0;
  const pctDiproses = totalCount > 0 ? (data.stats.diproses / totalCount) * 100 : 0;
  const pctSelesai = totalCount > 0 ? (data.stats.selesai / totalCount) * 100 : 0;
  const pctDitolak = totalCount > 0 ? (data.stats.ditolak / totalCount) * 100 : 0;

  return (
    <div className="min-h-screen bg-[var(--bg)] text-[var(--ink)] flex flex-col font-sans selection:bg-[var(--teal)] selection:text-white">
      {/* ── TOP BAR (latar --card, border-b 1px --line) ── */}
      <header className="border-b border-[var(--line)] bg-[var(--card)] px-3 sm:px-8 py-3 sticky top-0 z-30">
        <div className="max-w-[1120px] mx-auto flex items-center justify-between gap-2 sm:gap-4">
          <div className="flex items-center gap-2.5 sm:gap-3 min-w-0 flex-1">
            <LibraryLogo className="w-7 h-7 shrink-0" />
            <div className="min-w-0">
              <div className="flex items-center gap-2 min-w-0">
                <span className="font-bold text-sm sm:text-base text-[var(--ink)] tracking-tight whitespace-nowrap truncate">
                  SIGAP SARPRAS
                </span>
                <span className="hidden sm:inline-flex text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-[6px] bg-[var(--sage-l)] text-[var(--teal-d)] border border-[var(--sage)] whitespace-nowrap">
                  Dashboard Petugas
                </span>
              </div>
              <p className="text-[11px] sm:text-xs text-[var(--ink-2)] truncate">
                Perpustakaan Daerah Kabupaten Bangkalan
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1 sm:gap-3 shrink-0">
            {/* Tautan kelola sarpras (khusus admin) */}
            {staff.role === "admin" && (
              <Link
                href="/dashboard/sarpras"
                title="Kelola sarpras"
                aria-label="Kelola sarpras"
                className="inline-flex items-center justify-center gap-1.5 text-xs font-semibold text-[var(--ink-2)] hover:text-[var(--teal-d)] px-2 sm:px-2.5 py-1.5 rounded-[8px] hover:bg-[var(--sage-l)] transition-colors min-w-[40px] min-h-[44px]"
              >
                <svg className="w-4 h-4 sm:w-3.5 sm:h-3.5 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 21V5a2 2 0 00-2-2H7a2 2 0 00-2 2v16m14 0h2m-2 0h-5m-9 0H3m2 0h5M9 7h1m-1 4h1m4-4h1m-1 4h1m-5 10v-5a1 1 0 011-1h2a1 1 0 011 1v5m-4 0h4" />
                </svg>
                <span className="hidden sm:inline whitespace-nowrap">Kelola sarpras</span>
              </Link>
            )}

            {/* Tautan laporan rekapitulasi untuk pimpinan */}
            <Link
              href="/dashboard/rekapitulasi"
              title="Rekapitulasi"
              aria-label="Rekapitulasi"
              className="inline-flex items-center justify-center gap-1.5 text-xs font-semibold text-[var(--ink-2)] hover:text-[var(--teal-d)] px-2 sm:px-2.5 py-1.5 rounded-[8px] hover:bg-[var(--sage-l)] transition-colors min-w-[40px] min-h-[44px]"
            >
              <svg className="w-4 h-4 sm:w-3.5 sm:h-3.5 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 17v-2m3 2v-4m3 4v-6m2 10H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
              </svg>
              <span className="hidden sm:inline whitespace-nowrap">Rekapitulasi</span>
            </Link>

            {/* Tautan kelola akun petugas */}
            <Link
              href="/dashboard/akun"
              title="Kelola akun"
              aria-label="Kelola akun"
              className="inline-flex items-center justify-center gap-1.5 text-xs font-semibold text-[var(--ink-2)] hover:text-[var(--teal-d)] px-2 sm:px-2.5 py-1.5 rounded-[8px] hover:bg-[var(--sage-l)] transition-colors min-w-[40px] min-h-[44px]"
            >
              <svg className="w-4 h-4 sm:w-3.5 sm:h-3.5 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4.354a4 4 0 110 5.292M15 21H3v-1a6 6 0 0112 0v1zm0 0h6v-1a6 6 0 00-9-5.197M13 7a4 4 0 11-8 0 4 4 0 018 0z" />
              </svg>
              <span className="hidden sm:inline whitespace-nowrap">Kelola akun</span>
            </Link>

            {/* Tautan navigasi ke beranda publik */}
            <Link
              href="/"
              target="_blank"
              rel="noopener noreferrer"
              className="hidden lg:inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--ink-2)] hover:text-[var(--teal-d)] px-2.5 py-1.5 rounded-[8px] hover:bg-[var(--sage-l)] transition-colors min-h-[44px]"
            >
              <span className="whitespace-nowrap">Beranda publik</span>
              <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10 6H6a2 2 0 00-2 2v10a2 2 0 002 2h10a2 2 0 002-2v-4M14 4h6m0 0v6m0-6L10 14" />
              </svg>
            </Link>

            {/* Profil Petugas & Tombol Keluar */}
            <div className="flex items-center gap-2 sm:gap-3 pl-1.5 sm:pl-3 border-l border-[var(--line)]">
              <div className="hidden md:block text-right">
                <p className="text-xs font-bold text-[var(--ink)] leading-tight flex items-center justify-end gap-1.5">
                  <span>{staff.fullName}</span>
                  <span
                    className={`text-[9px] uppercase px-1.5 py-0.5 rounded font-extrabold ${
                      staff.role === "admin"
                        ? "bg-[var(--teal)] text-white"
                        : "bg-[var(--sage-l)] text-[var(--ink-2)]"
                    }`}
                  >
                    {staff.role === "admin" ? "Admin" : "Petugas"}
                  </span>
                </p>
                <p className="text-[11px] text-[var(--ink-2)]">{staff.email}</p>
              </div>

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
        </div>
      </header>

      {/* ── KONTEN UTAMA ── */}
      <main className="flex-1 max-w-[1120px] w-full mx-auto p-4 sm:p-8 space-y-6">
        {/* Judul "Laporan masuk" (28 px, tebal 800) */}
        <div>
          <h1 className="text-2xl sm:text-[28px] font-extrabold text-[var(--ink)] tracking-tight">
            Laporan masuk
          </h1>
          <p className="text-xs sm:text-sm text-[var(--ink-2)] mt-0.5">
            Kelola dan perbarui perkembangan pengaduan sarana prasarana perpustakaan.
          </p>
        </div>

        {/* ── RINGKASAN: SATU KARTU HITUNGAN DENGAN BATANG PROPORSI ── */}
        <div className="card-v3 p-5 sm:p-6 space-y-4">
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-4">
            {/* Total */}
            <div
              onClick={() => {
                setStatusFilter("all");
                setCurrentPage(1);
              }}
              className={`p-3 rounded-[10px] cursor-pointer transition-colors ${
                statusFilter === "all" ? "bg-[var(--sage-l)]" : "hover:bg-[var(--bg)]"
              }`}
            >
              <div className="flex items-center gap-2 text-xs font-medium text-[var(--ink-2)]">
                <span className="w-2.5 h-2.5 rounded-[2px] bg-[var(--ink)] shrink-0" />
                <span>Total</span>
              </div>
              <div className="font-mono text-3xl sm:text-[34px] font-bold text-[var(--ink)] leading-none mt-2">
                {data.stats.total}
              </div>
            </div>

            {/* Baru */}
            <div
              onClick={() => {
                setStatusFilter("baru");
                setCurrentPage(1);
              }}
              className={`p-3 rounded-[10px] cursor-pointer transition-colors ${
                statusFilter === "baru" ? "bg-[var(--sage-l)]" : "hover:bg-[var(--bg)]"
              }`}
            >
              <div className="flex items-center gap-2 text-xs font-medium text-[var(--ink-2)]">
                <span className="w-2.5 h-2.5 rounded-[2px] bg-[var(--apricot)] shrink-0" />
                <span>Baru</span>
              </div>
              <div className="font-mono text-3xl sm:text-[34px] font-bold text-[var(--apricot-d)] leading-none mt-2">
                {data.stats.baru}
              </div>
            </div>

            {/* Diproses */}
            <div
              onClick={() => {
                setStatusFilter("diproses");
                setCurrentPage(1);
              }}
              className={`p-3 rounded-[10px] cursor-pointer transition-colors ${
                statusFilter === "diproses" ? "bg-[var(--sage-l)]" : "hover:bg-[var(--bg)]"
              }`}
            >
              <div className="flex items-center gap-2 text-xs font-medium text-[var(--ink-2)]">
                <span className="w-2.5 h-2.5 rounded-[2px] bg-[var(--blue)] shrink-0" />
                <span>Diproses</span>
              </div>
              <div className="font-mono text-3xl sm:text-[34px] font-bold text-[var(--st-proses-fg)] leading-none mt-2">
                {data.stats.diproses}
              </div>
            </div>

            {/* Selesai */}
            <div
              onClick={() => {
                setStatusFilter("selesai");
                setCurrentPage(1);
              }}
              className={`p-3 rounded-[10px] cursor-pointer transition-colors ${
                statusFilter === "selesai" ? "bg-[var(--sage-l)]" : "hover:bg-[var(--bg)]"
              }`}
            >
              <div className="flex items-center gap-2 text-xs font-medium text-[var(--ink-2)]">
                <span className="w-2.5 h-2.5 rounded-[2px] bg-[var(--teal)] shrink-0" />
                <span>Selesai</span>
              </div>
              <div className="font-mono text-3xl sm:text-[34px] font-bold text-[var(--teal-d)] leading-none mt-2">
                {data.stats.selesai}
              </div>
            </div>

            {/* Ditolak */}
            <div
              onClick={() => {
                setStatusFilter("ditolak");
                setCurrentPage(1);
              }}
              className={`p-3 rounded-[10px] cursor-pointer transition-colors ${
                statusFilter === "ditolak" ? "bg-[var(--sage-l)]" : "hover:bg-[var(--bg)]"
              }`}
            >
              <div className="flex items-center gap-2 text-xs font-medium text-[var(--ink-2)]">
                <span className="w-2.5 h-2.5 rounded-[2px] bg-[var(--terra)] shrink-0" />
                <span>Ditolak</span>
              </div>
              <div className="font-mono text-3xl sm:text-[34px] font-bold text-[var(--st-tolak-fg)] leading-none mt-2">
                {data.stats.ditolak}
              </div>
            </div>
          </div>

          {/* Batang Proporsi 12 px bersudut bulat */}
          <div className="pt-2">
            <div
              className="h-3 w-full rounded-full overflow-hidden bg-[var(--line)] flex"
              role="progressbar"
              aria-label="Proporsi status laporan"
            >
              {totalCount > 0 ? (
                <>
                  {pctBaru > 0 && (
                    <div
                      style={{ width: `${pctBaru}%` }}
                      className="bg-[var(--apricot)] h-full transition-all"
                      title={`Baru: ${data.stats.baru}`}
                    />
                  )}
                  {pctDiproses > 0 && (
                    <div
                      style={{ width: `${pctDiproses}%` }}
                      className="bg-[var(--blue)] h-full transition-all"
                      title={`Diproses: ${data.stats.diproses}`}
                    />
                  )}
                  {pctSelesai > 0 && (
                    <div
                      style={{ width: `${pctSelesai}%` }}
                      className="bg-[var(--teal)] h-full transition-all"
                      title={`Selesai: ${data.stats.selesai}`}
                    />
                  )}
                  {pctDitolak > 0 && (
                    <div
                      style={{ width: `${pctDitolak}%` }}
                      className="bg-[var(--terra)] h-full transition-all"
                      title={`Ditolak: ${data.stats.ditolak}`}
                    />
                  )}
                </>
              ) : (
                <div className="w-full h-full bg-[var(--line)]" />
              )}
            </div>
          </div>
        </div>

        {/* ── TOOLBAR FILTER ── */}
        <div className="card-v3 p-4 sm:p-5">
          <div className="filter-toolbar-grid">
            {/* 1. Kolom Cari */}
            <div className="filter-col-search min-w-0">
              <input
                type="text"
                value={searchTerm}
                onChange={(e) => {
                  setSearchTerm(e.target.value);
                  setCurrentPage(1);
                }}
                placeholder="Cari kode tiket, nama pelapor, atau fasilitas..."
                className="filter-control min-w-0"
              />
            </div>

            {/* 2. Select Jenis (Sarana / Prasarana) */}
            <div className="filter-col-status">
              <select
                value={sarprasFilter}
                onChange={(e) => {
                  setSarprasFilter(e.target.value);
                  setCurrentPage(1);
                }}
                className="filter-control cursor-pointer"
              >
                <option value="all">Semua jenis</option>
                <option value="sarana">Sarana</option>
                <option value="prasarana">Prasarana</option>
              </select>
            </div>

            {/* 3. Select Status */}
            <div className="filter-col-status">
              <select
                value={statusFilter}
                onChange={(e) => {
                  setStatusFilter(e.target.value);
                  setCurrentPage(1);
                }}
                className="filter-control cursor-pointer"
              >
                <option value="all">Semua status</option>
                <option value="baru">Baru ({data.stats.baru})</option>
                <option value="diproses">Diproses ({data.stats.diproses})</option>
                <option value="selesai">Selesai ({data.stats.selesai})</option>
                <option value="ditolak">Ditolak ({data.stats.ditolak})</option>
              </select>
            </div>

            {/* 3. Select Lokasi */}
            <div className="filter-col-location">
              <select
                value={locationFilter}
                onChange={(e) => {
                  setLocationFilter(e.target.value);
                  setCurrentPage(1);
                }}
                className="filter-control cursor-pointer"
              >
                <option value="all">Semua lokasi</option>
                {data.locations.map((loc) => (
                  <option key={loc.id} value={String(loc.id)}>
                    {loc.name}
                    {loc.is_active === false ? " (nonaktif)" : ""}
                  </option>
                ))}
              </select>
            </div>

            {/* 4. Select Kategori */}
            <div className="filter-col-category">
              <select
                value={categoryFilter}
                onChange={(e) => {
                  setCategoryFilter(e.target.value);
                  setCurrentPage(1);
                }}
                className="filter-control cursor-pointer"
              >
                <option value="all">Semua kategori</option>
                {data.categories
                  .filter((cat) => cat.is_active !== false || (categoryStats.counts[cat.id] || 0) > 0)
                  .map((cat) => (
                    <option key={cat.id} value={String(cat.id)}>
                      {cat.name}
                      {cat.is_active === false ? " (nonaktif)" : ""} ({categoryStats.counts[cat.id] || 0})
                    </option>
                  ))}
                <option value="none">
                  Belum dikategorikan ({categoryStats.uncategorized})
                </option>
              </select>
            </div>

            {/* 5. Tombol Refresh & Reset Filter */}
            <div className="filter-col-action flex flex-col md:flex-row items-stretch md:items-center gap-2">
              <button
                type="button"
                onClick={handleRefresh}
                disabled={isRefreshing}
                className="filter-btn-refresh cursor-pointer"
                title="Perbarui data"
              >
                <svg
                  className={`w-4 h-4 shrink-0 ${isRefreshing ? "animate-spin" : ""}`}
                  fill="none"
                  stroke="currentColor"
                  viewBox="0 0 24 24"
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth={2}
                    d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15"
                  />
                </svg>
                <span>Refresh</span>
              </button>

              {/* Reset Filter Link */}
              {(sarprasFilter !== "all" || statusFilter !== "all" || locationFilter !== "all" || categoryFilter !== "all" || searchTerm) && (
                <div className="flex justify-end md:justify-start">
                  <button
                    type="button"
                    onClick={() => {
                      setSarprasFilter("all");
                      setStatusFilter("all");
                      setLocationFilter("all");
                      setCategoryFilter("all");
                      setSearchTerm("");
                      setCurrentPage(1);
                    }}
                    className="text-xs font-bold text-[var(--teal)] hover:underline cursor-pointer whitespace-nowrap px-1 py-1"
                  >
                    Reset filter
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* ── TABEL LAPORAN (DESKTOP >= md) & KARTU RINGKAS (MOBILE < md) ── */}
        {filteredComplaints.length === 0 ? (
          <div className="card-v3 p-12 text-center text-[var(--ink-2)]">
            <p className="text-sm font-bold text-[var(--ink)]">Belum ada pengaduan yang cocok</p>
            <p className="text-xs mt-1">Coba sesuaikan kata kunci pencarian atau filter status Anda.</p>
          </div>
        ) : (
          <>
            {/* Desktop Table View (>= md) */}
            <div className="hidden md:block card-v3 overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs sm:text-sm">
                  <thead>
                    <tr className="bg-[var(--sage-l)]/40 border-b border-[#E1E8DF] text-[11px] font-bold text-[var(--ink-2)] uppercase tracking-wider">
                      <th className="px-4 py-3.5">Kode Tiket</th>
                      <th className="px-4 py-3.5">Pelapor</th>
                      <th className="px-4 py-3.5">Lokasi & Kategori</th>
                      <th className="px-4 py-3.5">Keluhan</th>
                      <th className="px-4 py-3.5">Status</th>
                      <th className="px-4 py-3.5 text-right">Tindakan</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E1E8DF]">
                    {paginatedComplaints.map((item) => {
                      const dateFormatted = new Date(item.created_at).toLocaleDateString("id-ID", {
                        day: "numeric",
                        month: "short",
                        year: "numeric",
                        hour: "2-digit",
                        minute: "2-digit",
                        timeZone: "Asia/Jakarta",
                      });

                      const isPendingAction = item.status === "baru" || item.status === "diproses";

                      return (
                        <tr
                          key={item.id}
                          onClick={() => handleOpenDetail(item)}
                          className="hover:bg-white transition-colors cursor-pointer"
                        >
                          {/* Kode Tiket (Courier Prime) */}
                          <td className="px-4 py-3.5 whitespace-nowrap">
                            <div className="flex items-center gap-1.5">
                              <span className="font-mono font-bold text-[var(--teal-d)] text-sm">
                                {item.ticket_code}
                              </span>
                              <span className="text-[10px] font-bold uppercase px-1.5 py-0.5 rounded bg-[var(--sage-l)] text-[var(--ink-2)]">
                                {item.sarpras_type === "prasarana" ? "Prasarana" : "Sarana"}
                              </span>
                            </div>
                            <p className="text-[11px] text-[var(--ink-2)] mt-0.5">{dateFormatted} WIB</p>
                          </td>

                          {/* Pelapor */}
                          <td className="px-4 py-3.5">
                            <p className="font-bold text-[var(--ink)]">{item.reporter_name}</p>
                            <p className="text-[11px] text-[var(--ink-2)] truncate max-w-[150px]">{item.reporter_area}</p>
                          </td>

                          {/* Lokasi & Kategori */}
                          <td className="px-4 py-3.5">
                            <div className="font-semibold text-[var(--ink)]">
                              {item.location_name}
                              {item.location_floor && (
                                <span className="text-[11px] text-[var(--ink-2)] ml-1">({item.location_floor})</span>
                              )}
                            </div>
                            <div className="text-[11px] mt-0.5">
                              {item.category_name ? (
                                <span className="text-[var(--ink-2)]">{item.category_name}</span>
                              ) : (
                                <span className="font-medium text-[var(--apricot-d)]">Belum dikategorikan</span>
                              )}
                            </div>
                          </td>

                          {/* Keluhan (line-clamp-2) */}
                          <td className="px-4 py-3.5 max-w-xs">
                            <p className="line-clamp-2 text-xs text-[var(--ink)]">
                              {item.description}
                            </p>
                            {item.handler_name && (
                              <p className="text-[11px] text-[var(--teal-d)] font-semibold mt-0.5">
                                Penangan: {item.handler_name}
                              </p>
                            )}
                          </td>

                          {/* Status */}
                          <td className="px-4 py-3.5 whitespace-nowrap">
                            {item.status === "baru" && (
                              <span className="status-badge status-badge-baru">Baru</span>
                            )}
                            {item.status === "diproses" && (
                              <span className="status-badge status-badge-diproses">Diproses</span>
                            )}
                            {item.status === "selesai" && (
                              <span className="status-badge status-badge-selesai">Selesai</span>
                            )}
                            {item.status === "ditolak" && (
                              <span className="status-badge status-badge-ditolak">Ditolak</span>
                            )}
                          </td>

                          {/* Tombol Tindakan: "Kelola" terisi --teal untuk Baru & Diproses; "Buka" outline --teal untuk Selesai & Ditolak */}
                          <td className="px-4 py-3.5 text-right whitespace-nowrap">
                            {isPendingAction ? (
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  handleOpenDetail(item);
                                }}
                                className="btn-teal py-1.5 px-3.5 text-xs min-h-[36px]"
                              >
                                Kelola
                              </button>
                            ) : (
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  handleOpenDetail(item);
                                }}
                                className="btn-ghost py-1.5 px-3.5 text-xs min-h-[36px]"
                              >
                                Buka
                              </button>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Mobile Cards View (< md) */}
            <div className="md:hidden space-y-3">
              {paginatedComplaints.map((item) => {
                const dateFormatted = new Date(item.created_at).toLocaleDateString("id-ID", {
                  day: "numeric",
                  month: "short",
                  year: "numeric",
                  timeZone: "Asia/Jakarta",
                });
                const isPendingAction = item.status === "baru" || item.status === "diproses";

                return (
                  <div
                    key={item.id}
                    onClick={() => handleOpenDetail(item)}
                    className="card-v3 p-4 space-y-2.5 cursor-pointer bg-white"
                  >
                    <div className="flex items-center justify-between gap-2 border-b border-[#E1E8DF] pb-2">
                      <div className="flex items-center gap-1.5">
                        <span className="font-mono font-bold text-[var(--teal-d)] text-sm">
                          {item.ticket_code}
                        </span>
                        <span className="text-[10px] font-bold uppercase px-1.5 py-0.5 rounded bg-[var(--sage-l)] text-[var(--ink-2)]">
                          {item.sarpras_type === "prasarana" ? "Prasarana" : "Sarana"}
                        </span>
                      </div>
                      {item.status === "baru" && (
                        <span className="status-badge status-badge-baru text-[11px]">Baru</span>
                      )}
                      {item.status === "diproses" && (
                        <span className="status-badge status-badge-diproses text-[11px]">Diproses</span>
                      )}
                      {item.status === "selesai" && (
                        <span className="status-badge status-badge-selesai text-[11px]">Selesai</span>
                      )}
                      {item.status === "ditolak" && (
                        <span className="status-badge status-badge-ditolak text-[11px]">Ditolak</span>
                      )}
                    </div>

                    <div className="text-xs text-[var(--ink-2)] flex justify-between">
                      <span className="font-semibold text-[var(--ink)]">{item.location_name}</span>
                      <span>{dateFormatted}</span>
                    </div>

                    <p className="line-clamp-2 text-xs text-[var(--ink)]">
                      {item.description}
                    </p>

                    <div className="flex items-center justify-between pt-1 border-t border-[#E1E8DF]">
                      <span className="text-xs text-[var(--ink-2)] truncate max-w-[160px]">
                        {item.reporter_name}
                      </span>
                      {isPendingAction ? (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleOpenDetail(item);
                          }}
                          className="btn-teal py-1 px-3 text-xs min-h-[36px]"
                        >
                          Kelola
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleOpenDetail(item);
                          }}
                          className="btn-ghost py-1 px-3 text-xs min-h-[36px]"
                        >
                          Buka
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>

            {/* ── KONTROL PAGINASI ── */}
            {totalPages > 1 && (
              <div className="card-v3 px-4 py-3.5 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs bg-white">
                <div className="text-[var(--ink-2)]">
                  Menampilkan{" "}
                  <span className="font-bold text-[var(--ink)]">
                    {(safeCurrentPage - 1) * ITEMS_PER_PAGE + 1}
                  </span>
                  {" - "}
                  <span className="font-bold text-[var(--ink)]">
                    {Math.min(safeCurrentPage * ITEMS_PER_PAGE, filteredComplaints.length)}
                  </span>
                  {" dari "}
                  <span className="font-bold text-[var(--ink)]">
                    {filteredComplaints.length}
                  </span>{" "}
                  laporan
                </div>

                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    disabled={safeCurrentPage <= 1}
                    onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                    className="px-3 py-1.5 rounded-[8px] border border-[var(--line)] font-semibold text-[var(--ink)] hover:bg-[var(--sage-l)] disabled:opacity-40 disabled:cursor-not-allowed transition-colors cursor-pointer"
                  >
                    Sebelumnya
                  </button>

                  {Array.from({ length: totalPages }, (_, i) => i + 1).map((pageNum) => {
                    if (
                      totalPages > 7 &&
                      pageNum !== 1 &&
                      pageNum !== totalPages &&
                      Math.abs(pageNum - safeCurrentPage) > 1
                    ) {
                      if (pageNum === 2 || pageNum === totalPages - 1) {
                        return (
                          <span key={pageNum} className="px-1 text-[var(--ink-2)]">
                            ...
                          </span>
                        );
                      }
                      return null;
                    }
                    return (
                      <button
                        key={pageNum}
                        type="button"
                        onClick={() => setCurrentPage(pageNum)}
                        className={`w-8 h-8 rounded-[8px] font-bold text-xs transition-colors cursor-pointer ${
                          pageNum === safeCurrentPage
                            ? "bg-[var(--teal)] text-white"
                            : "border border-[var(--line)] text-[var(--ink)] hover:bg-[var(--sage-l)]"
                        }`}
                      >
                        {pageNum}
                      </button>
                    );
                  })}

                  <button
                    type="button"
                    disabled={safeCurrentPage >= totalPages}
                    onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                    className="px-3 py-1.5 rounded-[8px] border border-[var(--line)] font-semibold text-[var(--ink)] hover:bg-[var(--sage-l)] disabled:opacity-40 disabled:cursor-not-allowed transition-colors cursor-pointer"
                  >
                    Selanjutnya
                  </button>
                </div>
              </div>
            )}
          </>
        )}
      </main>

      {/* ── MODAL / PANEL DETAIL & KELOLA (2 Kolom Desktop: 1fr dan 380 px) ── */}
      {selectedComplaintId !== null && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6 bg-black/60 overflow-y-auto">
          <div className="card-v3 bg-[var(--card)] w-full max-w-4xl my-auto overflow-hidden flex flex-col max-h-[92vh]">
            {/* Header Halaman Detail */}
            <div className="p-4 sm:p-6 border-b border-[var(--line)] flex items-center justify-between shrink-0 bg-white">
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-3">
                  <span className="font-mono text-2xl sm:text-[28px] font-bold text-[var(--ink)]">
                    {detailData ? detailData.ticket_code : "Memuat..."}
                  </span>
                  {detailData && (
                    <span className="text-xs font-bold uppercase px-2.5 py-1 rounded-[6px] bg-[var(--teal-l)] text-[var(--teal-d)] border border-[var(--teal)]/20">
                      {detailData.sarpras_type === "prasarana" ? "Prasarana" : "Sarana"}
                    </span>
                  )}
                  {detailData && (
                    <span
                      className={`status-badge ${
                        detailData.status === "baru"
                          ? "status-badge-baru"
                          : detailData.status === "diproses"
                          ? "status-badge-diproses"
                          : detailData.status === "selesai"
                          ? "status-badge-selesai"
                          : "status-badge-ditolak"
                      }`}
                    >
                      {detailData.status === "baru"
                        ? "Baru"
                        : detailData.status === "diproses"
                        ? "Diproses"
                        : detailData.status === "selesai"
                        ? "Selesai"
                        : "Ditolak"}
                    </span>
                  )}
                </div>

                <p className="text-xs text-[var(--ink-2)]">
                  {detailData
                    ? `Diajukan pada ${new Date(detailData.created_at).toLocaleDateString("id-ID", {
                        day: "numeric",
                        month: "long",
                        year: "numeric",
                        hour: "2-digit",
                        minute: "2-digit",
                        timeZone: "Asia/Jakarta",
                      })} WIB`
                    : "Mengambil data..."}
                </p>
              </div>

              <button
                type="button"
                onClick={handleCloseDetail}
                className="p-2 rounded-[8px] text-[var(--ink-2)] hover:text-[var(--ink)] hover:bg-[var(--sage-l)] transition-colors cursor-pointer"
                aria-label="Tutup modal"
              >
                <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>
            </div>

            {/* Body 2 Kolom (Scrollable) */}
            <div className="p-4 sm:p-6 overflow-y-auto space-y-6 flex-1 text-xs sm:text-sm">
              {loadingDetail || !detailData ? (
                <div className="py-20 text-center text-xs text-[var(--ink-2)]">
                  Memuat data dan berkas laporan...
                </div>
              ) : (
                <div className="grid grid-cols-1 lg:grid-cols-[1fr_380px] gap-6 items-start">
                  {/* ── KOLOM KIRI (1fr) ── */}
                  <div className="space-y-5">
                    {/* Keluhan & Lokasi */}
                    <div className="border border-[var(--line)] rounded-[12px] p-4 bg-white space-y-3">
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div>
                          <span className="text-[11px] font-bold uppercase tracking-wider text-[var(--ink-2)] block mb-1">
                            Lokasi Fasilitas
                          </span>
                          <p className="font-semibold text-[var(--ink)] text-sm">
                            {detailData.location_name} {detailData.location_floor ? `(${detailData.location_floor})` : ""}
                          </p>
                        </div>

                        <div>
                          <span className="text-[11px] font-bold uppercase tracking-wider text-[var(--ink-2)] block mb-1">
                            Petugas Penangan Pembenahan
                          </span>
                          <p className="font-semibold text-[var(--ink)] text-sm">
                            {detailData.handler_name || (
                              <span className="text-[var(--ink-2)] font-normal italic">Belum ditetapkan</span>
                            )}
                          </p>
                        </div>
                      </div>

                      <div>
                        <span className="text-[11px] font-bold uppercase tracking-wider text-[var(--ink-2)] block mb-1">
                          Keluhan Pelapor
                        </span>
                        <p className="text-[var(--ink)] leading-relaxed whitespace-pre-line bg-[var(--bg)] p-3 rounded-[8px] border border-[var(--line)]">
                          {detailData.description}
                        </p>
                      </div>
                    </div>

                    {/* Media Bukti (Foto / Video) */}
                    <div className="border border-[var(--line)] rounded-[12px] p-4 bg-white space-y-2">
                      <span className="text-[11px] font-bold uppercase tracking-wider text-[var(--ink-2)] block">
                        Media Bukti
                      </span>

                      {detailData.photos.length === 0 ? (
                        <p className="text-xs text-[var(--ink-2)] italic">Pelapor tidak melampirkan media pada tiket ini.</p>
                      ) : (
                        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 pt-1">
                          {detailData.photos.map((p) => {
                            const isVideo = /\.(mp4|mov)$/i.test(p.photo_path);
                            const photoLabel =
                              p.photo_type === "bukti_proses"
                                ? "Proses Perbaikan"
                                : p.photo_type === "bukti_selesai"
                                ? "Bukti Selesai"
                                : "Bukti Awal";

                            return (
                              <div
                                key={p.id}
                                className="rounded-[8px] overflow-hidden border border-[var(--line)] bg-[var(--bg)] aspect-video relative flex items-center justify-center"
                              >
                                <span
                                  className={`absolute top-1.5 left-1.5 z-10 text-[10px] font-bold px-2 py-0.5 rounded shadow-sm ${
                                    p.photo_type === "bukti_selesai"
                                      ? "bg-[var(--st-selesai-bg)] text-[var(--st-selesai-fg)]"
                                      : p.photo_type === "bukti_proses"
                                      ? "bg-[var(--st-proses-bg)] text-[var(--st-proses-fg)]"
                                      : "bg-white/90 text-[var(--ink)]"
                                  }`}
                                >
                                  {photoLabel}
                                </span>
                                {p.signed_url ? (
                                  isVideo ? (
                                    <video
                                      src={p.signed_url}
                                      controls
                                      preload="metadata"
                                      className="w-full h-full object-contain bg-black"
                                    />
                                  ) : (
                                    // eslint-disable-next-line @next/next/no-img-element
                                    <img
                                      src={p.signed_url}
                                      alt={photoLabel}
                                      className="w-full h-full object-cover cursor-pointer hover:opacity-90 transition-opacity"
                                      onClick={() => p.signed_url && setPreviewImageUrl(p.signed_url)}
                                    />
                                  )
                                ) : (
                                  <div className="w-full h-full flex items-center justify-center text-[var(--ink-2)] text-xs">
                                    Media tidak tersedia
                                  </div>
                                )}
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>

                    {/* Data Pelapor dengan Catatan "Hanya terlihat petugas" */}
                    <div className="border border-[var(--line)] rounded-[12px] p-4 bg-white space-y-2.5">
                      <div className="flex items-center justify-between border-b border-[var(--line)] pb-2">
                        <span className="text-[11px] font-bold uppercase tracking-wider text-[var(--ink)]">
                          Data Pelapor
                        </span>
                        <span className="text-[13px] font-bold text-[var(--apricot-d)]">
                          Hanya terlihat petugas
                        </span>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                        <div>
                          <span className="text-[var(--ink-2)] block">Nama lengkap:</span>
                          <span className="font-semibold text-[var(--ink)]">{detailData.reporter_name}</span>
                        </div>
                        <div>
                          <span className="text-[var(--ink-2)] block">Wilayah / Asal:</span>
                          <span className="font-semibold text-[var(--ink)]">{detailData.reporter_area}</span>
                        </div>
                        <div>
                          <span className="text-[var(--ink-2)] block">Nomor WhatsApp / HP:</span>
                          <span className="font-semibold text-[var(--ink)]">{detailData.reporter_contact}</span>
                        </div>
                        <div>
                          <span className="text-[var(--ink-2)] block">Alamat email:</span>
                          <span className="font-semibold text-[var(--ink)]">{detailData.reporter_email}</span>
                        </div>
                      </div>
                    </div>

                    {/* Riwayat Status sebagai Garis Waktu Vertikal (garis 2 px --field, titik 12 px --teal) */}
                    <div className="border border-[var(--line)] rounded-[12px] p-4 bg-white space-y-3">
                      <span className="text-[11px] font-bold uppercase tracking-wider text-[var(--ink-2)] block">
                        Riwayat Penanganan Tiket
                      </span>

                      {detailData.logs.length === 0 ? (
                        <p className="text-xs text-[var(--ink-2)] italic">Belum ada riwayat pembaruan status.</p>
                      ) : (
                        <div className="relative pl-6 space-y-4 before:content-[''] before:absolute before:left-[5px] before:top-2 before:bottom-2 before:w-[2px] before:bg-[var(--field)]">
                          {detailData.logs.map((log) => {
                            const logTime = new Date(log.changed_at).toLocaleDateString("id-ID", {
                              day: "numeric",
                              month: "short",
                              year: "numeric",
                              hour: "2-digit",
                              minute: "2-digit",
                              timeZone: "Asia/Jakarta",
                            });

                            return (
                              <div key={log.id} className="relative">
                                {/* Titik 12 px --teal */}
                                <div className="absolute -left-[25px] top-1 w-3 h-3 rounded-full bg-[var(--teal)] border-2 border-white" />

                                <div>
                                  <div className="flex items-center justify-between text-xs">
                                    <span className="font-bold text-[var(--ink)]">
                                      Status: {log.status_after}
                                    </span>
                                    <span className="text-[11px] text-[var(--ink-2)]">{logTime} WIB</span>
                                  </div>
                                  <p className="text-[11px] text-[var(--ink-2)] mt-0.5">
                                    Oleh: {log.changer_name || "Petugas Perpustakaan"}
                                  </p>
                                  {log.note && (
                                    <p className="text-xs text-[var(--ink)] mt-1.5 p-2 rounded-[6px] bg-[var(--bg)] border border-[var(--line)]">
                                      &ldquo;{log.note}&rdquo;
                                    </p>
                                  )}
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  </div>

                  {/* ── KOLOM KANAN (380 px): KARTU TINDAK LANJUT ── */}
                  <div className="space-y-4">
                    <div className="border border-[var(--line)] rounded-[12px] p-4 bg-white space-y-4">
                      <div className="border-b border-[var(--line)] pb-2">
                        <h3 className="text-sm font-bold text-[var(--ink)]">
                          Tindak lanjut
                        </h3>
                      </div>

                      {formError && (
                        <div className="p-3 rounded-[8px] border border-[var(--danger)] bg-[var(--st-tolak-bg)] text-[var(--st-tolak-fg)] text-xs font-semibold">
                          {formError}
                        </div>
                      )}

                      {formSuccess && (
                        <div className="p-3 rounded-[8px] border border-[var(--teal)] bg-[var(--st-selesai-bg)] text-[var(--st-selesai-fg)] text-xs font-semibold">
                          {formSuccess}
                        </div>
                      )}

                      {/* Saran Kategori Otomatis */}
                      {detailData && (
                        <SuggestedCategory
                          description={detailData.description}
                          categories={data.categories.filter((cat) => cat.is_active !== false)}
                          selectedCategoryId={selectedCategoryId}
                          onSelectCategory={(catId) => setSelectedCategoryId(catId)}
                        />
                      )}

                      {/* Tetapkan Kategori */}
                      <div>
                        <label className="field-label text-xs">
                          Kategori kerusakan
                        </label>
                        <select
                          value={selectedCategoryId ?? ""}
                          onChange={(e) => setSelectedCategoryId(e.target.value ? Number(e.target.value) : null)}
                          className="field-input py-2 text-xs"
                        >
                          <option value="">-- Tetapkan Kategori --</option>
                          {data.categories
                            .filter((cat) => cat.is_active !== false || cat.id === selectedCategoryId)
                            .map((cat) => (
                              <option key={cat.id} value={cat.id}>
                                {cat.name}
                                {cat.is_active === false ? " (nonaktif)" : ""}
                              </option>
                            ))}
                        </select>
                      </div>

                      {/* Ubah Status */}
                      <div>
                        <label className="field-label text-xs">
                          Status tiket
                        </label>
                        <select
                          value={newStatus}
                          onChange={(e) => setNewStatus(e.target.value as "baru" | "diproses" | "selesai" | "ditolak")}
                          className="field-input py-2 text-xs"
                        >
                          {(["baru", "diproses", "selesai", "ditolak"] as const).map((st) => {
                            const isAllowed =
                              st === detailData.status ||
                              (VALID_STATUS_TRANSITIONS[detailData.status]?.includes(st) ?? false);
                            const label =
                              st === "baru"
                                ? "Baru (Laporan masuk)"
                                : st === "diproses"
                                ? "Diproses (Sedang dikerjakan)"
                                : st === "selesai"
                                ? "Selesai (Perbaikan tuntas)"
                                : "Ditolak (Tidak memenuhi syarat)";
                            return (
                              <option key={st} value={st} disabled={!isAllowed}>
                                {label}
                              </option>
                            );
                          })}
                        </select>
                      </div>

                      {/* Nama Petugas yang Menangani (Wajib saat Diproses) */}
                      {(newStatus === "diproses" || newStatus === "selesai") && (
                        <div>
                          <label htmlFor="handler-name-input" className="field-label text-xs">
                            Nama petugas yang menangani pembenahan{" "}
                            {newStatus === "diproses" && (
                              <span className="text-[var(--danger)]">*</span>
                            )}
                          </label>
                          <input
                            id="handler-name-input"
                            type="text"
                            value={handlerName}
                            onChange={(e) => setHandlerName(e.target.value)}
                            placeholder="Ketik nama petugas / teknisi..."
                            required={newStatus === "diproses"}
                            className="field-input py-2 text-xs"
                          />
                          {newStatus === "diproses" && (
                            <p className="text-[11px] text-[var(--ink-2)] mt-1">
                              Wajib diisi sebelum memproses laporan.
                            </p>
                          )}
                        </div>
                      )}

                      {/* Foto Proses Perbaikan jika status diproses */}
                      {newStatus === "diproses" && (
                        <div className="space-y-1.5">
                          <div className="flex items-center justify-between">
                            <label className="field-label text-xs text-[var(--teal-d)] m-0">
                              Unggah Foto Proses Perbaikan (Opsional)
                            </label>
                            {processPhotos.length > 0 && (
                              <button
                                type="button"
                                onClick={handleClearProcessPhotos}
                                className="text-xs text-[var(--danger)] hover:underline font-bold cursor-pointer"
                              >
                                Hapus semua
                              </button>
                            )}
                          </div>
                          <input
                            ref={processPhotoInputRef}
                            type="file"
                            accept="image/jpeg,image/png,image/webp"
                            multiple
                            onChange={(e) => {
                              const files = Array.from(e.target.files || []);
                              if (files.length > 0) {
                                setProcessPhotos((prev) => [...prev, ...files].slice(0, 5));
                              }
                            }}
                            className="field-input text-xs"
                          />
                          <p className="text-[11px] text-[var(--ink-2)]">
                            JPG/PNG/WEBP maks 3 MB per foto (maks 5 foto).
                          </p>
                          {processPhotos.length > 0 && (
                            <div className="space-y-1">
                              {processPhotos.map((file, idx) => (
                                <div
                                  key={`${file.name}-${idx}`}
                                  className="flex items-center justify-between p-2 rounded-[8px] bg-[var(--sage-l)]/60 border border-[var(--teal)]/30 text-xs"
                                >
                                  <span className="font-semibold text-[var(--ink)] truncate pr-2">
                                    {file.name}{" "}
                                    <span className="font-normal text-[var(--ink-2)]">
                                      ({(file.size / 1024).toFixed(0)} KB)
                                    </span>
                                  </span>
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setProcessPhotos((prev) => prev.filter((_, i) => i !== idx))
                                    }
                                    className="text-[var(--danger)] font-bold cursor-pointer shrink-0 px-1"
                                    aria-label="Hapus foto proses"
                                  >
                                    ×
                                  </button>
                                </div>
                              ))}
                            </div>
                          )}
                        </div>
                      )}

                      {/* Alasan Penolakan jika ditolak */}
                      {newStatus === "ditolak" && (
                        <div>
                          <label className="field-label text-xs text-[var(--danger)]">
                            Alasan Penolakan *
                          </label>
                          <textarea
                            rows={3}
                            value={rejectionReason}
                            onChange={(e) => setRejectionReason(e.target.value)}
                            placeholder="Jelaskan alasan mengapa laporan ditolak..."
                            className="field-input text-xs"
                            required
                          />
                        </div>
                      )}

                      {/* Foto Selesai jika status selesai */}
                      {newStatus === "selesai" && (
                        <div className="space-y-1.5">
                          <div className="flex items-center justify-between">
                            <label className="field-label text-xs text-[var(--teal-d)] m-0">
                              Unggah Foto Bukti Selesai (Opsional)
                            </label>
                            {finishPhoto && (
                              <button
                                type="button"
                                onClick={handleClearFinishPhoto}
                                className="text-xs text-[var(--danger)] hover:underline font-bold inline-flex items-center gap-1 cursor-pointer"
                              >
                                <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                                </svg>
                                Hapus foto
                              </button>
                            )}
                          </div>
                          <input
                            ref={finishPhotoInputRef}
                            type="file"
                            accept="image/jpeg,image/png,image/webp"
                            onChange={(e) => setFinishPhoto(e.target.files?.[0] || null)}
                            className="field-input text-xs"
                          />
                          {finishPhoto && (
                            <div className="flex items-center justify-between p-2 rounded-[8px] bg-[var(--sage-l)]/60 border border-[var(--teal)]/30 text-xs">
                              <div className="flex items-center gap-2 truncate pr-2">
                                <svg className="w-4 h-4 text-[var(--teal-d)] shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z" />
                                </svg>
                                <span className="font-semibold text-[var(--ink)] truncate">
                                  {finishPhoto.name}
                                </span>
                                <span className="text-[11px] text-[var(--ink-2)] shrink-0">
                                  ({(finishPhoto.size / 1024).toFixed(0)} KB)
                                </span>
                              </div>
                              <button
                                type="button"
                                onClick={handleClearFinishPhoto}
                                className="text-[var(--danger)] hover:bg-[var(--st-tolak-bg)] p-1 rounded transition-colors cursor-pointer shrink-0"
                                title="Hapus foto terpilih"
                                aria-label="Hapus foto terpilih"
                              >
                                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M6 18L18 6M6 6l12 12" />
                                </svg>
                              </button>
                            </div>
                          )}
                        </div>
                      )}

                      {/* Catatan Internal */}
                      <div>
                        <label className="field-label text-xs">
                          Catatan internal petugas
                        </label>
                        <input
                          type="text"
                          value={note}
                          onChange={(e) => setNote(e.target.value)}
                          placeholder="Contoh: Menunggu suku cadang AC..."
                          className="field-input py-2 text-xs"
                        />
                        <p className="text-[11px] text-[var(--ink-2)] mt-1">
                          Catatan tidak dikirim ke pelapor
                        </p>
                      </div>

                      {/* Tombol Simpan / Tandai Selesai & Tombol Tolak Laporan */}
                      {(() => {
                        const hasChanges =
                          newStatus !== detailData.status ||
                          (selectedCategoryId !== null && selectedCategoryId !== detailData.category_id) ||
                          handlerName.trim() !== (detailData.handler_name ?? "") ||
                          (newStatus === "diproses" && processPhotos.length > 0) ||
                          (newStatus === "selesai" && finishPhoto !== null) ||
                          note.trim().length > 0;
                        const canReject =
                          VALID_STATUS_TRANSITIONS[detailData.status]?.includes("ditolak") ?? false;

                        return (
                          <div className="pt-2 space-y-2">
                            {newStatus === "selesai" && detailData.status !== "selesai" ? (
                              <button
                                type="button"
                                onClick={() => handleSubmitUpdate(undefined, "selesai")}
                                disabled={isUpdating}
                                className="btn-teal w-full min-h-[44px]"
                              >
                                {isUpdating ? "Menyimpan..." : "Tandai selesai"}
                              </button>
                            ) : newStatus === "ditolak" && detailData.status !== "ditolak" ? (
                              <button
                                type="button"
                                onClick={() => handleSubmitUpdate(undefined, "ditolak")}
                                disabled={isUpdating}
                                className="btn-danger-outline w-full min-h-[44px]"
                              >
                                {isUpdating ? "Menolak..." : "Tolak laporan"}
                              </button>
                            ) : (
                              <button
                                type="button"
                                onClick={() => handleSubmitUpdate()}
                                disabled={isUpdating || !hasChanges}
                                className="btn-teal w-full min-h-[44px]"
                              >
                                {isUpdating ? "Menyimpan..." : "Simpan perubahan"}
                              </button>
                            )}

                            {canReject && newStatus !== "ditolak" && (
                              <button
                                type="button"
                                onClick={() => {
                                  setNewStatus("ditolak");
                                }}
                                className="btn-danger-outline w-full text-xs min-h-[40px]"
                              >
                                Tolak laporan
                              </button>
                            )}

                            {newStatus === "ditolak" && detailData.status !== "ditolak" && (
                              <p className="text-[11px] text-[var(--danger)] text-center">
                                Menolak memerlukan alasan
                              </p>
                            )}
                          </div>
                        );
                      })()}
                    </div>
                  </div>
                </div>
              )}
            </div>

            {/* Modal Footer */}
            <div className="p-4 border-t border-[var(--line)] bg-white flex flex-wrap items-center justify-between gap-2 shrink-0">
              {detailData ? (
                <Link
                  href={`/dashboard/rekapitulasi?mode=item&id=${detailData.id}`}
                  className="btn-ghost py-2 px-4 text-xs min-h-[40px]"
                >
                  Cetak Rekapitulasi Item
                </Link>
              ) : (
                <span />
              )}
              <button
                type="button"
                onClick={handleCloseDetail}
                className="btn-ghost py-2 px-4 text-xs min-h-[40px]"
              >
                Tutup
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ── PREVIEW FOTO ZOOM ── */}
      {previewImageUrl && (
        <div
          className="fixed inset-0 z-60 bg-black/80 flex items-center justify-center p-4 cursor-zoom-out"
          onClick={() => setPreviewImageUrl(null)}
        >
          <div className="relative max-w-4xl max-h-[90vh] overflow-hidden rounded-[12px] border border-[var(--line)]">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={previewImageUrl}
              alt="Bukti foto pembesaran"
              className="max-w-full max-h-[85vh] object-contain mx-auto"
            />
            <button
              onClick={() => setPreviewImageUrl(null)}
              className="absolute top-3 right-3 p-2 rounded-full bg-black/60 text-white hover:bg-black/90 transition-colors cursor-pointer"
              aria-label="Tutup pratinjau foto"
            >
              <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
              </svg>
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
