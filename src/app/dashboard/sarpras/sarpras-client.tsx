"use client";

import React, { useState, useTransition, useRef, useCallback } from "react";
import Link from "next/link";
import type { SarprasMasterType } from "@/lib/supabase";
import { logoutStaff, type StaffUser } from "@/lib/auth";
import { LibraryLogo } from "@/components/library-assets";
import { Toast, type ToastItem } from "@/components/toast";
import {
  type SarprasData,
  type LocationItem,
  type CategoryItem,
  getSarprasData,
  createLocation,
  updateLocation,
  toggleLocationStatus,
  deleteLocation,
  moveLocation,
  reorderLocations,
  createCategory,
  updateCategory,
  toggleCategoryStatus,
  deleteCategory,
  moveCategory,
  reorderCategories,
} from "./actions";

interface SarprasClientProps {
  initialData: SarprasData;
  staff: StaffUser;
  initialTab?: "lokasi" | "kategori";
}

export default function SarprasClient({ initialData, staff, initialTab = "lokasi" }: SarprasClientProps) {
  const [data, setData] = useState<SarprasData>(initialData);
  const [activeTab, setActiveTab] = useState<"lokasi" | "kategori">(initialTab);

  // Sub-tab filter jenis Sarana / Prasarana & search filter
  const [typeFilter, setTypeFilter] = useState<"all" | "sarana" | "prasarana">("all");
  const [searchTerm, setSearchTerm] = useState("");

  // Toast Notification State
  const [toasts, setToasts] = useState<ToastItem[]>([]);

  const showToast = useCallback((message: string, type: "success" | "error") => {
    const id = `${Date.now()}-${Math.random()}`;
    setToasts((prev) => [...prev, { id, message, type }]);
  }, []);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const [isPending, startTransition] = useTransition();

  // Drag-and-drop state
  const dragIdRef = useRef<number | null>(null);

  // Modal State - Lokasi
  const [isLocationModalOpen, setIsLocationModalOpen] = useState(false);
  const [editingLocation, setEditingLocation] = useState<LocationItem | null>(null);
  const [locationName, setLocationName] = useState("");
  const [locationFloor, setLocationFloor] = useState("");
  const [locationSarprasType, setLocationSarprasType] = useState<SarprasMasterType>("both");

  // Modal State - Kategori
  const [isCategoryModalOpen, setIsCategoryModalOpen] = useState(false);
  const [editingCategory, setEditingCategory] = useState<CategoryItem | null>(null);
  const [categoryName, setCategoryName] = useState("");
  const [categorySarprasType, setCategorySarprasType] = useState<SarprasMasterType>("both");

  // Modal State - Hapus
  const [deleteTarget, setDeleteTarget] = useState<{
    type: "lokasi" | "kategori";
    item: LocationItem | CategoryItem;
  } | null>(null);

  const refreshData = async () => {
    try {
      const fresh = await getSarprasData();
      setData(fresh);
    } catch (err) {
      console.error("[SIGAP] Gagal memuat ulang data sarpras:", err);
    }
  };

  const clearFeedback = () => {
    // No-op; toast handles its own lifecycle
  };

  // ── Lokasi Modal Handlers ──
  const openAddLocationModal = () => {
    clearFeedback();
    setEditingLocation(null);
    setLocationName("");
    setLocationFloor("");
    setLocationSarprasType(typeFilter === "all" ? "both" : typeFilter);
    setIsLocationModalOpen(true);
  };

  const openEditLocationModal = (loc: LocationItem) => {
    clearFeedback();
    setEditingLocation(loc);
    setLocationName(loc.name);
    setLocationFloor(loc.floor || "");
    setLocationSarprasType(loc.sarpras_type || "both");
    setIsLocationModalOpen(true);
  };

  const handleSaveLocation = (e: React.FormEvent) => {
    e.preventDefault();
    clearFeedback();

    startTransition(async () => {
      const fd = new FormData();
      fd.append("name", locationName.trim());
      fd.append("floor", locationFloor.trim());
      fd.append("sarprasType", locationSarprasType);

      let res;
      if (editingLocation) {
        fd.append("id", String(editingLocation.id));
        res = await updateLocation(fd);
      } else {
        res = await createLocation(fd);
      }

      if (res.success) {
        showToast(res.message ?? "Data lokasi berhasil disimpan.", "success");
        setIsLocationModalOpen(false);
        await refreshData();
      } else {
        showToast(res.error, "error");
      }
    });
  };

  const handleToggleLocation = (loc: LocationItem) => {
    clearFeedback();
    startTransition(async () => {
      const res = await toggleLocationStatus(loc.id, loc.is_active);
      if (res.success) {
        showToast(res.message ?? "Status lokasi berhasil diperbarui.", "success");
        await refreshData();
      } else {
        showToast(res.error, "error");
      }
    });
  };

  // ── Kategori Modal Handlers ──
  const openAddCategoryModal = () => {
    clearFeedback();
    setEditingCategory(null);
    setCategoryName("");
    setCategorySarprasType(typeFilter === "all" ? "both" : typeFilter);
    setIsCategoryModalOpen(true);
  };

  const openEditCategoryModal = (cat: CategoryItem) => {
    clearFeedback();
    setEditingCategory(cat);
    setCategoryName(cat.name);
    setCategorySarprasType(cat.sarpras_type || "both");
    setIsCategoryModalOpen(true);
  };

  const handleSaveCategory = (e: React.FormEvent) => {
    e.preventDefault();
    clearFeedback();

    startTransition(async () => {
      const fd = new FormData();
      fd.append("name", categoryName.trim());
      fd.append("sarprasType", categorySarprasType);

      let res;
      if (editingCategory) {
        fd.append("id", String(editingCategory.id));
        res = await updateCategory(fd);
      } else {
        res = await createCategory(fd);
      }

      if (res.success) {
        showToast(res.message ?? "Data kategori berhasil disimpan.", "success");
        setIsCategoryModalOpen(false);
        await refreshData();
      } else {
        showToast(res.error, "error");
      }
    });
  };

  const handleToggleCategory = (cat: CategoryItem) => {
    clearFeedback();
    startTransition(async () => {
      const res = await toggleCategoryStatus(cat.id, cat.is_active);
      if (res.success) {
        showToast(res.message ?? "Status kategori berhasil diperbarui.", "success");
        await refreshData();
      } else {
        showToast(res.error, "error");
      }
    });
  };

  // ── Handler Hapus Permanen ──
  const handleConfirmDelete = () => {
    if (!deleteTarget) return;
    clearFeedback();

    startTransition(async () => {
      let res;
      if (deleteTarget.type === "lokasi") {
        res = await deleteLocation(deleteTarget.item.id);
      } else {
        res = await deleteCategory(deleteTarget.item.id);
      }

      if (res.success) {
        showToast(res.message ?? "Data berhasil dihapus.", "success");
        setDeleteTarget(null);
        await refreshData();
      } else {
        showToast(res.error, "error");
        setDeleteTarget(null);
      }
    });
  };

  // ── Handler Urutan (Naik / Turun) ──
  const handleMoveLocation = (id: number, direction: "up" | "down") => {
    startTransition(async () => {
      const res = await moveLocation(id, direction);
      if (res.success) {
        await refreshData();
      } else {
        showToast(res.error, "error");
      }
    });
  };

  const handleMoveCategory = (id: number, direction: "up" | "down") => {
    startTransition(async () => {
      const res = await moveCategory(id, direction);
      if (res.success) {
        await refreshData();
      } else {
        showToast(res.error, "error");
      }
    });
  };

  // ── Drag-and-Drop Handlers Lokasi ──
  const handleLocDragStart = useCallback((e: React.DragEvent, id: number) => {
    dragIdRef.current = id;
    e.dataTransfer.effectAllowed = "move";
    (e.currentTarget as HTMLElement).classList.add("drag-row-dragging");
  }, []);

  const handleLocDragEnd = useCallback((e: React.DragEvent) => {
    (e.currentTarget as HTMLElement).classList.remove("drag-row-dragging");
  }, []);

  const handleLocDragOver = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    e.dataTransfer.dropEffect = "move";
    (e.currentTarget as HTMLElement).classList.add("drag-row-over");
  }, []);

  const handleLocDragLeave = useCallback((e: React.DragEvent) => {
    (e.currentTarget as HTMLElement).classList.remove("drag-row-over");
  }, []);

  const handleLocDrop = useCallback((e: React.DragEvent, targetId: number) => {
    e.preventDefault();
    (e.currentTarget as HTMLElement).classList.remove("drag-row-over");
    const fromId = dragIdRef.current;
    if (!fromId || fromId === targetId) return;
    dragIdRef.current = null;

    // Pindahkan item ke posisi target dan simpan dalam 1 request
    const fromIndex = data.locations.findIndex((l) => l.id === fromId);
    const toIndex = data.locations.findIndex((l) => l.id === targetId);
    if (fromIndex === -1 || toIndex === -1) return;

    const reordered = [...data.locations];
    const [moved] = reordered.splice(fromIndex, 1);
    reordered.splice(toIndex, 0, moved);
    const orderedIds = reordered.map((l) => l.id);

    startTransition(async () => {
      const res = await reorderLocations(orderedIds);
      if (!res.success) {
        showToast(res.error, "error");
      }
      await refreshData();
    });
  }, [data.locations, showToast, startTransition]);

  // ── Drag-and-Drop Handlers Kategori ──
  const handleCatDragStart = useCallback((e: React.DragEvent, id: number) => {
    dragIdRef.current = id;
    e.dataTransfer.effectAllowed = "move";
    (e.currentTarget as HTMLElement).classList.add("drag-row-dragging");
  }, []);

  const handleCatDragEnd = useCallback((e: React.DragEvent) => {
    (e.currentTarget as HTMLElement).classList.remove("drag-row-dragging");
  }, []);

  const handleCatDragOver = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    e.dataTransfer.dropEffect = "move";
    (e.currentTarget as HTMLElement).classList.add("drag-row-over");
  }, []);

  const handleCatDragLeave = useCallback((e: React.DragEvent) => {
    (e.currentTarget as HTMLElement).classList.remove("drag-row-over");
  }, []);

  const handleCatDrop = useCallback((e: React.DragEvent, targetId: number) => {
    e.preventDefault();
    (e.currentTarget as HTMLElement).classList.remove("drag-row-over");
    const fromId = dragIdRef.current;
    if (!fromId || fromId === targetId) return;
    dragIdRef.current = null;

    const fromIndex = data.categories.findIndex((c) => c.id === fromId);
    const toIndex = data.categories.findIndex((c) => c.id === targetId);
    if (fromIndex === -1 || toIndex === -1) return;

    const reordered = [...data.categories];
    const [moved] = reordered.splice(fromIndex, 1);
    reordered.splice(toIndex, 0, moved);
    const orderedIds = reordered.map((c) => c.id);

    startTransition(async () => {
      const res = await reorderCategories(orderedIds);
      if (!res.success) {
        showToast(res.error, "error");
      }
      await refreshData();
    });
  }, [data.categories, showToast, startTransition]);

  const matchesTypeFilter = (itemType: SarprasMasterType) => {
    if (typeFilter === "all") return true;
    return itemType === typeFilter || itemType === "both";
  };

  const isReorderDisabled = !!searchTerm || typeFilter !== "all";

  // Filtered lists
  const filteredLocations = data.locations.filter((loc) => {
    if (!matchesTypeFilter(loc.sarpras_type)) return false;
    if (!searchTerm) return true;
    const term = searchTerm.toLowerCase();
    return (
      loc.name.toLowerCase().includes(term) ||
      (loc.floor && loc.floor.toLowerCase().includes(term))
    );
  });

  const filteredCategories = data.categories.filter((cat) => {
    if (!matchesTypeFilter(cat.sarpras_type)) return false;
    if (!searchTerm) return true;
    return cat.name.toLowerCase().includes(searchTerm.toLowerCase());
  });

  const renderTypeBadge = (sarprasType: SarprasMasterType) => {
    if (sarprasType === "sarana") {
      return (
        <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-[var(--teal-l)] text-[var(--teal-d)]">
          Sarana
        </span>
      );
    }
    if (sarprasType === "prasarana") {
      return (
        <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-[var(--st-proses-bg)] text-[var(--st-proses-fg)]">
          Prasarana
        </span>
      );
    }
    return (
      <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-[var(--sage-l)] text-[var(--ink-2)]">
        Keduanya
      </span>
    );
  };

  return (
    <div className="min-h-screen bg-[var(--cream)] pb-12">
      {/* ── Top Bar ── */}
      <header className="sticky top-0 z-30 bg-white/95 backdrop-blur-md border-b border-[var(--sand)]">
        <div className="max-w-7xl mx-auto px-3 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-2 sm:gap-4">
          <div className="flex items-center gap-2.5 sm:gap-3 min-w-0 flex-1">
            <LibraryLogo className="w-7 h-7 sm:w-8 sm:h-8 flex-shrink-0" />
            <div className="min-w-0">
              <div className="flex items-center gap-2 min-w-0">
                <span className="font-bold text-sm tracking-tight text-[var(--ink)] whitespace-nowrap truncate">
                  SIGAP SARPRAS
                </span>
                <span className="hidden sm:inline-flex text-[10px] uppercase font-bold tracking-wider px-2 py-0.5 rounded-full bg-[var(--teal-l)] text-[var(--teal-d)] whitespace-nowrap">
                  Admin
                </span>
              </div>
              <p className="text-[11px] text-[var(--ink-2)] truncate">
                Perpustakaan Daerah Kabupaten Bangkalan
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1 sm:gap-3 shrink-0">
            <div className="hidden md:block text-right pr-1">
              <p className="text-xs font-bold text-[var(--ink)] leading-tight">{staff.fullName}</p>
              <p className="text-[11px] text-[var(--ink-2)]">{staff.email}</p>
            </div>

            <Link
              href="/dashboard"
              title="Dasbor"
              aria-label="Dasbor"
              className="inline-flex items-center justify-center gap-1.5 text-xs font-semibold text-[var(--ink-2)] hover:text-[var(--teal-d)] px-2 sm:px-2.5 py-1.5 rounded-[8px] hover:bg-[var(--sage-l)] transition-colors min-w-[40px] min-h-[44px]"
            >
              <svg className="w-4 h-4 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 12l2-2m0 0l7-7 7 7M5 10v10a1 1 0 001 1h3m10-11l2 2m-2-2v10a1 1 0 01-1 1h-3m-6 0a1 1 0 001-1v-4a1 1 0 011-1h2a1 1 0 011 1v4a1 1 0 001 1m-6 0h6" />
              </svg>
              <span className="hidden sm:inline whitespace-nowrap">Dasbor</span>
            </Link>

            <Link
              href="/dashboard/rekapitulasi"
              title="Rekapitulasi"
              aria-label="Rekapitulasi"
              className="inline-flex items-center justify-center gap-1.5 text-xs font-semibold text-[var(--ink-2)] hover:text-[var(--teal-d)] px-2 sm:px-2.5 py-1.5 rounded-[8px] hover:bg-[var(--sage-l)] transition-colors min-w-[40px] min-h-[44px]"
            >
              <svg className="w-4 h-4 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 17v-2m3 2v-4m3 4v-6m2 10H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
              </svg>
              <span className="hidden sm:inline whitespace-nowrap">Rekapitulasi</span>
            </Link>

            <Link
              href="/dashboard/akun"
              title="Kelola akun"
              aria-label="Kelola akun"
              className="inline-flex items-center justify-center gap-1.5 text-xs font-semibold text-[var(--ink-2)] hover:text-[var(--teal-d)] px-2 sm:px-2.5 py-1.5 rounded-[8px] hover:bg-[var(--sage-l)] transition-colors min-w-[40px] min-h-[44px]"
            >
              <svg className="w-4 h-4 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4.354a4 4 0 110 5.292M15 21H3v-1a6 6 0 0112 0v1zm0 0h6v-1a6 6 0 00-9-5.197M13 7a4 4 0 11-8 0 4 4 0 018 0z" />
              </svg>
              <span className="hidden sm:inline whitespace-nowrap">Kelola akun</span>
            </Link>

            <button
              onClick={() => logoutStaff()}
              title="Keluar"
              aria-label="Keluar"
              className="inline-flex items-center justify-center gap-1.5 text-xs font-semibold text-[var(--danger)] hover:bg-[var(--st-tolak-bg)] px-2 sm:px-2.5 py-1.5 rounded-[8px] transition-colors min-w-[40px] min-h-[44px] cursor-pointer"
            >
              <svg className="w-4 h-4 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17 16l4-4m0 0l-4-4m4 4H7m6 4v1a3 3 0 01-3 3H6a3 3 0 01-3-3V7a3 3 0 013-3h4a3 3 0 013 3v1" />
              </svg>
              <span className="hidden sm:inline whitespace-nowrap">Keluar</span>
            </button>
          </div>
        </div>
      </header>

      {/* ── Main Content ── */}
      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-8">
        {/* Header Title */}
        <div className="mb-6 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <h1 className="text-xl sm:text-2xl font-bold text-[var(--ink)] tracking-tight">
              Kelola Sarana & Prasarana
            </h1>
            <p className="text-xs sm:text-sm text-[var(--ink-2)] mt-1">
              Pengelolaan master data lokasi fasilitas perpustakaan dan kategori kerusakan
            </p>
          </div>

          <div className="flex items-center gap-2">
            {activeTab === "lokasi" ? (
              <button
                type="button"
                onClick={openAddLocationModal}
                className="btn-teal inline-flex items-center gap-2 text-xs sm:text-sm px-4 py-2.5 rounded-[10px] font-bold shadow-xs hover:shadow-sm transition-all min-h-[44px] cursor-pointer"
              >
                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" />
                </svg>
                Tambah lokasi
              </button>
            ) : (
              <button
                type="button"
                onClick={openAddCategoryModal}
                className="btn-teal inline-flex items-center gap-2 text-xs sm:text-sm px-4 py-2.5 rounded-[10px] font-bold shadow-xs hover:shadow-sm transition-all min-h-[44px] cursor-pointer"
              >
                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" />
                </svg>
                Tambah kategori
              </button>
            )}
          </div>
        </div>

        {/* Feedback Banners → Toast */}
        {toasts.map((t) => (
          <Toast
            key={t.id}
            message={t.message}
            type={t.type}
            onClose={() => dismissToast(t.id)}
          />
        ))}

        {/* Tab Switcher & Search Bar */}
        <div className="bg-white rounded-[14px] border border-[var(--line)] p-3 sm:p-4 mb-6 shadow-xs">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
            <div className="inline-flex p-1 rounded-[10px] bg-[var(--sage-l)] gap-1">
              <button
                type="button"
                onClick={() => {
                  setActiveTab("lokasi");
                  setSearchTerm("");
                }}
                className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-[8px] text-xs sm:text-sm font-bold transition-all min-h-[38px] cursor-pointer ${
                  activeTab === "lokasi"
                    ? "bg-white text-[var(--teal-d)] shadow-xs"
                    : "text-[var(--ink-2)] hover:text-[var(--ink)]"
                }`}
              >
                <span>Lokasi fasilitas</span>
                <span
                  className={`px-2 py-0.5 rounded-full text-[11px] font-extrabold ${
                    activeTab === "lokasi"
                      ? "bg-[var(--teal)] text-white"
                      : "bg-[var(--line)] text-[var(--ink-2)]"
                  }`}
                >
                  {data.locations.length}
                </span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setActiveTab("kategori");
                  setSearchTerm("");
                }}
                className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-[8px] text-xs sm:text-sm font-bold transition-all min-h-[38px] cursor-pointer ${
                  activeTab === "kategori"
                    ? "bg-white text-[var(--teal-d)] shadow-xs"
                    : "text-[var(--ink-2)] hover:text-[var(--ink)]"
                }`}
              >
                <span>Kategori kerusakan</span>
                <span
                  className={`px-2 py-0.5 rounded-full text-[11px] font-extrabold ${
                    activeTab === "kategori"
                      ? "bg-[var(--teal)] text-white"
                      : "bg-[var(--line)] text-[var(--ink-2)]"
                  }`}
                >
                  {data.categories.length}
                </span>
              </button>
            </div>

            {/* Search Input with proper padding */}
            <div className="relative w-full sm:w-80">
              <input
                type="text"
                placeholder={activeTab === "lokasi" ? "Cari lokasi atau lantai..." : "Cari kategori..."}
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                style={{ paddingLeft: "2.5rem", paddingRight: "2rem" }}
                className="field-input py-2.5 text-xs sm:text-sm rounded-[10px]"
              />
              <svg
                className="w-4 h-4 text-[var(--ink-2)] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                fill="none"
                stroke="currentColor"
                viewBox="0 0 24 24"
              >
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
              </svg>
              {searchTerm && (
                <button
                  type="button"
                  onClick={() => setSearchTerm("")}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-[var(--ink-2)] hover:text-[var(--ink)] text-xs p-1 cursor-pointer"
                >
                  ✕
                </button>
              )}
            </div>
          </div>

          {/* Sub-tab Pembagi Jenis: Semua | Sarana | Prasarana */}
          <div className="mt-3 pt-3 border-t border-[var(--line)] flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-xs font-bold text-[var(--ink-2)] mr-1">
                Filter jenis:
              </span>
              {(
                [
                  { id: "all", label: "Semua" },
                  { id: "sarana", label: "Sarana" },
                  { id: "prasarana", label: "Prasarana" },
                ] as const
              ).map((opt) => {
                const sourceList = activeTab === "lokasi" ? data.locations : data.categories;
                const count =
                  opt.id === "all"
                    ? sourceList.length
                    : sourceList.filter(
                        (item) => item.sarpras_type === opt.id || item.sarpras_type === "both"
                      ).length;

                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setTypeFilter(opt.id)}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[8px] text-xs font-bold border transition-colors cursor-pointer ${
                      typeFilter === opt.id
                        ? "bg-[var(--teal-l)] text-[var(--teal-d)] border-[var(--teal)]"
                        : "bg-white text-[var(--ink-2)] border-[var(--line)] hover:border-[var(--teal)]/50"
                    }`}
                  >
                    <span>{opt.label}</span>
                    <span className="text-[11px] font-mono opacity-80">({count})</span>
                  </button>
                );
              })}
            </div>
            {typeFilter !== "all" && (
              <span className="text-[11px] text-[var(--ink-2)]">
                Menampilkan item {typeFilter === "sarana" ? "Sarana" : "Prasarana"} &amp; Keduanya
              </span>
            )}
          </div>
        </div>

        {/* ── TAB 1: LOKASI FASILITAS ── */}
        {activeTab === "lokasi" && (
          <div className="bg-white rounded-[14px] border border-[var(--line)] overflow-hidden shadow-xs">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs sm:text-sm">
                <thead>
                  <tr className="bg-[var(--card)] border-b border-[var(--line)] text-[var(--ink-2)] font-bold text-xs">
                    <th className="py-3.5 px-3 text-center w-24">Urutan</th>
                    <th className="py-3.5 px-4">Nama lokasi</th>
                    <th className="py-3.5 px-4">Lantai</th>
                    <th className="py-3.5 px-4 text-center">Jenis</th>
                    <th className="py-3.5 px-4 text-center">Status</th>
                    <th className="py-3.5 px-4 text-center">Tiket terkait</th>
                    <th className="py-3.5 px-4 text-right">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--line)]">
                  {filteredLocations.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="py-12 text-center text-[var(--ink-2)]">
                        {searchTerm || typeFilter !== "all" ? "Tidak ada lokasi yang cocok dengan filter." : "Belum ada lokasi yang ditambahkan."}
                      </td>
                    </tr>
                  ) : (
                    filteredLocations.map((loc, index) => (
                      <tr
                        key={loc.id}
                        draggable={!isReorderDisabled && !isPending}
                        onDragStart={(e) => handleLocDragStart(e, loc.id)}
                        onDragEnd={handleLocDragEnd}
                        onDragOver={handleLocDragOver}
                        onDragLeave={handleLocDragLeave}
                        onDrop={(e) => handleLocDrop(e, loc.id)}
                        className={`hover:bg-[var(--bg)]/40 transition-colors ${!isReorderDisabled && !isPending ? "cursor-grab active:cursor-grabbing" : ""}`}
                      >
                        <td className="py-3 px-3 text-center">
                          <div className="inline-flex items-center justify-center gap-1.5">
                            <span className="w-5 text-center text-xs font-bold text-[var(--ink-2)]">
                              {index + 1}
                            </span>
                            <div className="inline-flex flex-col gap-0.5">
                              <button
                                type="button"
                                title={isReorderDisabled ? "Pilih tab Semua dan kosongkan pencarian untuk mengubah urutan" : "Pindah ke atas"}
                                aria-label={`Pindahkan lokasi ${loc.name} ke atas`}
                                disabled={isPending || index === 0 || isReorderDisabled}
                                onClick={() => handleMoveLocation(loc.id, "up")}
                                className="p-1 rounded hover:bg-[var(--sage-l)] text-[var(--ink)] disabled:opacity-20 disabled:hover:bg-transparent cursor-pointer disabled:cursor-not-allowed transition-colors"
                              >
                                <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M5 15l7-7 7 7" />
                                </svg>
                              </button>
                              <button
                                type="button"
                                title={isReorderDisabled ? "Pilih tab Semua dan kosongkan pencarian untuk mengubah urutan" : "Pindah ke bawah"}
                                aria-label={`Pindahkan lokasi ${loc.name} ke bawah`}
                                disabled={isPending || index === filteredLocations.length - 1 || isReorderDisabled}
                                onClick={() => handleMoveLocation(loc.id, "down")}
                                className="p-1 rounded hover:bg-[var(--sage-l)] text-[var(--ink)] disabled:opacity-20 disabled:hover:bg-transparent cursor-pointer disabled:cursor-not-allowed transition-colors"
                              >
                                <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M19 9l-7 7-7-7" />
                                </svg>
                              </button>
                            </div>
                          </div>
                        </td>
                        <td className="py-3.5 px-4 font-bold text-[var(--ink)]">
                          {loc.name}
                        </td>
                        <td className="py-3.5 px-4 text-[var(--ink-2)]">
                          {loc.floor ? (
                            <span className="inline-block px-2.5 py-0.5 rounded-[6px] bg-[var(--sage-l)]/70 text-xs font-semibold text-[var(--teal-d)]">
                              {loc.floor}
                            </span>
                          ) : (
                            <span className="text-[var(--ink-2)] italic text-xs">-</span>
                          )}
                        </td>
                        <td className="py-3.5 px-4 text-center">
                          {renderTypeBadge(loc.sarpras_type)}
                        </td>
                        <td className="py-3.5 px-4 text-center">
                          {loc.is_active ? (
                            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-bold bg-[var(--st-selesai-bg)] text-[var(--st-selesai-fg)]">
                              <span className="w-1.5 h-1.5 rounded-full bg-[var(--teal)]"></span>
                              Aktif
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-bold bg-gray-100 text-gray-600">
                              <span className="w-1.5 h-1.5 rounded-full bg-gray-400"></span>
                              Nonaktif
                            </span>
                          )}
                        </td>
                        <td className="py-3.5 px-4 text-center">
                          <span className="inline-flex items-center px-2.5 py-1 rounded-[6px] bg-[var(--card)] border border-[var(--line)] text-xs font-semibold text-[var(--ink)]">
                            {loc.complaint_count} laporan
                          </span>
                        </td>
                        <td className="py-3.5 px-4 text-right">
                          <div className="flex items-center justify-end gap-1.5">
                            <button
                              type="button"
                              onClick={() => openEditLocationModal(loc)}
                              className="px-2.5 py-1.5 rounded-[6px] text-xs font-bold text-[var(--teal)] hover:bg-[var(--sage-l)] transition-colors min-h-[36px] cursor-pointer"
                            >
                              Edit
                            </button>
                            <button
                              type="button"
                              disabled={isPending}
                              onClick={() => handleToggleLocation(loc)}
                              className={`px-2.5 py-1.5 rounded-[6px] text-xs font-bold transition-colors min-h-[36px] cursor-pointer ${
                                loc.is_active
                                  ? "text-amber-800 hover:bg-amber-100/70"
                                  : "text-emerald-800 hover:bg-emerald-100/70"
                              }`}
                            >
                              {loc.is_active ? "Nonaktifkan" : "Aktifkan"}
                            </button>
                            <button
                              type="button"
                              onClick={() => setDeleteTarget({ type: "lokasi", item: loc })}
                              className="px-2.5 py-1.5 rounded-[6px] text-xs font-bold text-[var(--danger)] hover:bg-[var(--st-tolak-bg)] transition-colors min-h-[36px] cursor-pointer"
                            >
                              Hapus
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* ── TAB 2: KATEGORI KERUSAKAN ── */}
        {activeTab === "kategori" && (
          <div className="bg-white rounded-[14px] border border-[var(--line)] overflow-hidden shadow-xs">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs sm:text-sm">
                <thead>
                  <tr className="bg-[var(--card)] border-b border-[var(--line)] text-[var(--ink-2)] font-bold text-xs">
                    <th className="py-3.5 px-3 text-center w-24">Urutan</th>
                    <th className="py-3.5 px-4">Nama kategori</th>
                    <th className="py-3.5 px-4 text-center">Jenis</th>
                    <th className="py-3.5 px-4 text-center">Status</th>
                    <th className="py-3.5 px-4 text-center">Tiket terkait</th>
                    <th className="py-3.5 px-4 text-right">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--line)]">
                  {filteredCategories.length === 0 ? (
                      <tr>
                        <td colSpan={6} className="py-12 text-center text-[var(--ink-2)]">
                          {searchTerm || typeFilter !== "all" ? "Tidak ada kategori yang cocok dengan filter." : "Belum ada kategori yang ditambahkan."}
                        </td>
                      </tr>
                    ) : (
                      filteredCategories.map((cat, index) => (
                        <tr
                          key={cat.id}
                          draggable={!isReorderDisabled && !isPending}
                          onDragStart={(e) => handleCatDragStart(e, cat.id)}
                          onDragEnd={handleCatDragEnd}
                          onDragOver={handleCatDragOver}
                          onDragLeave={handleCatDragLeave}
                          onDrop={(e) => handleCatDrop(e, cat.id)}
                          className={`hover:bg-[var(--bg)]/40 transition-colors ${!isReorderDisabled && !isPending ? "cursor-grab active:cursor-grabbing" : ""}`}
                        >
                          <td className="py-3 px-3 text-center">
                            <div className="inline-flex items-center justify-center gap-1.5">
                              <span className="w-5 text-center text-xs font-bold text-[var(--ink-2)]">
                                {index + 1}
                              </span>
                              <div className="inline-flex flex-col gap-0.5">
                                <button
                                  type="button"
                                  title={isReorderDisabled ? "Pilih tab Semua dan kosongkan pencarian untuk mengubah urutan" : "Pindah ke atas"}
                                  aria-label={`Pindahkan kategori ${cat.name} ke atas`}
                                  disabled={isPending || index === 0 || isReorderDisabled}
                                  onClick={() => handleMoveCategory(cat.id, "up")}
                                  className="p-1 rounded hover:bg-[var(--sage-l)] text-[var(--ink)] disabled:opacity-20 disabled:hover:bg-transparent cursor-pointer disabled:cursor-not-allowed transition-colors"
                                >
                                  <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M5 15l7-7 7 7" />
                                  </svg>
                                </button>
                                <button
                                  type="button"
                                  title={isReorderDisabled ? "Pilih tab Semua dan kosongkan pencarian untuk mengubah urutan" : "Pindah ke bawah"}
                                  aria-label={`Pindahkan kategori ${cat.name} ke bawah`}
                                  disabled={isPending || index === filteredCategories.length - 1 || isReorderDisabled}
                                  onClick={() => handleMoveCategory(cat.id, "down")}
                                  className="p-1 rounded hover:bg-[var(--sage-l)] text-[var(--ink)] disabled:opacity-20 disabled:hover:bg-transparent cursor-pointer disabled:cursor-not-allowed transition-colors"
                                >
                                  <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M19 9l-7 7-7-7" />
                                  </svg>
                                </button>
                              </div>
                            </div>
                          </td>
                          <td className="py-3.5 px-4 font-bold text-[var(--ink)]">
                            {cat.name}
                          </td>
                          <td className="py-3.5 px-4 text-center">
                            {renderTypeBadge(cat.sarpras_type)}
                          </td>
                          <td className="py-3.5 px-4 text-center">
                            {cat.is_active ? (
                              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-bold bg-[var(--st-selesai-bg)] text-[var(--st-selesai-fg)]">
                                <span className="w-1.5 h-1.5 rounded-full bg-[var(--teal)]"></span>
                                Aktif
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-bold bg-gray-100 text-gray-600">
                                <span className="w-1.5 h-1.5 rounded-full bg-gray-400"></span>
                                Nonaktif
                              </span>
                            )}
                          </td>
                          <td className="py-3.5 px-4 text-center">
                            <span className="inline-flex items-center px-2.5 py-1 rounded-[6px] bg-[var(--card)] border border-[var(--line)] text-xs font-semibold text-[var(--ink)]">
                              {cat.complaint_count} laporan
                            </span>
                          </td>
                          <td className="py-3.5 px-4 text-right">
                            <div className="flex items-center justify-end gap-1.5">
                              <button
                                type="button"
                                onClick={() => openEditCategoryModal(cat)}
                                className="px-2.5 py-1.5 rounded-[6px] text-xs font-bold text-[var(--teal)] hover:bg-[var(--sage-l)] transition-colors min-h-[36px] cursor-pointer"
                              >
                                Edit
                              </button>
                              <button
                                type="button"
                                disabled={isPending}
                                onClick={() => handleToggleCategory(cat)}
                                className={`px-2.5 py-1.5 rounded-[6px] text-xs font-bold transition-colors min-h-[36px] cursor-pointer ${
                                  cat.is_active
                                    ? "text-amber-800 hover:bg-amber-100/70"
                                    : "text-emerald-800 hover:bg-emerald-100/70"
                                }`}
                              >
                                {cat.is_active ? "Nonaktifkan" : "Aktifkan"}
                              </button>
                              <button
                                type="button"
                                onClick={() => setDeleteTarget({ type: "kategori", item: cat })}
                                className="px-2.5 py-1.5 rounded-[6px] text-xs font-bold text-[var(--danger)] hover:bg-[var(--st-tolak-bg)] transition-colors min-h-[36px] cursor-pointer"
                              >
                                Hapus
                              </button>
                            </div>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
        )}
      </main>

      {/* ── MODAL LOKASI (TAMBAH / EDIT) ── */}
      {isLocationModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-xs">
          <div className="bg-white rounded-[14px] border border-[var(--sand)] w-full max-w-md p-6 shadow-xl animate-fade-in">
            <h2 className="text-base sm:text-lg font-bold text-[var(--ink)] mb-1">
              {editingLocation ? "Edit lokasi fasilitas" : "Tambah lokasi baru"}
            </h2>
            <p className="text-xs text-[var(--ink-2)] mb-4">
              {editingLocation
                ? "Perbarui nama atau informasi lantai lokasi fasilitas"
                : "Tambahkan area atau ruangan fasilitas baru perpustakaan"}
            </p>

            <form onSubmit={handleSaveLocation} className="space-y-4">
              <div>
                <label className="field-label text-xs">
                  Nama lokasi <span className="text-[var(--danger)]">*</span>
                </label>
                <input
                  type="text"
                  required
                  placeholder="Contoh: Ruang referensi, Area anak..."
                  value={locationName}
                  onChange={(e) => setLocationName(e.target.value)}
                  className="field-input py-2 text-xs sm:text-sm"
                />
              </div>

              <div>
                <label className="field-label text-xs">
                  Keterangan lantai (opsional)
                </label>
                <input
                  type="text"
                  placeholder="Contoh: Lantai 1, Lantai 2, Luar gedung..."
                  value={locationFloor}
                  onChange={(e) => setLocationFloor(e.target.value)}
                  className="field-input py-2 text-xs sm:text-sm"
                />
              </div>

              <div>
                <label className="field-label text-xs">
                  Kelompok Sarana / Prasarana <span className="text-[var(--danger)]">*</span>
                </label>
                <select
                  value={locationSarprasType}
                  onChange={(e) => setLocationSarprasType(e.target.value as SarprasMasterType)}
                  className="field-input py-2 text-xs sm:text-sm cursor-pointer"
                >
                  <option value="both">Keduanya (Sarana &amp; Prasarana)</option>
                  <option value="sarana">Khusus Sarana</option>
                  <option value="prasarana">Khusus Prasarana</option>
                </select>
              </div>

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setIsLocationModalOpen(false)}
                  className="px-4 py-2 rounded-[10px] border border-[var(--field)] text-xs font-bold text-[var(--ink-2)] hover:bg-[var(--cream)] min-h-[44px] cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={isPending || !locationName.trim()}
                  className="btn-teal text-xs px-4 py-2 min-h-[44px]"
                >
                  {isPending ? "Menyimpan..." : "Simpan lokasi"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ── MODAL KATEGORI (TAMBAH / EDIT) ── */}
      {isCategoryModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-xs">
          <div className="bg-white rounded-[14px] border border-[var(--sand)] w-full max-w-md p-6 shadow-xl animate-fade-in">
            <h2 className="text-base sm:text-lg font-bold text-[var(--ink)] mb-1">
              {editingCategory ? "Edit kategori kerusakan" : "Tambah kategori baru"}
            </h2>
            <p className="text-xs text-[var(--ink-2)] mb-4">
              {editingCategory
                ? "Perbarui nama kategori kerusakan sarpras"
                : "Tambahkan kelompok kategori kerusakan sarpras baru"}
            </p>

            <form onSubmit={handleSaveCategory} className="space-y-4">
              <div>
                <label className="field-label text-xs">
                  Nama kategori <span className="text-[var(--danger)]">*</span>
                </label>
                <input
                  type="text"
                  required
                  placeholder="Contoh: Kelistrikan & stopkontak, Komputer..."
                  value={categoryName}
                  onChange={(e) => setCategoryName(e.target.value)}
                  className="field-input py-2 text-xs sm:text-sm"
                />
              </div>

              <div>
                <label className="field-label text-xs">
                  Kelompok Sarana / Prasarana <span className="text-[var(--danger)]">*</span>
                </label>
                <select
                  value={categorySarprasType}
                  onChange={(e) => setCategorySarprasType(e.target.value as SarprasMasterType)}
                  className="field-input py-2 text-xs sm:text-sm cursor-pointer"
                >
                  <option value="sarana">Sarana (peralatan / perlengkapan)</option>
                  <option value="prasarana">Prasarana (bangunan / ruangan / fasilitas fisik)</option>
                  <option value="both">Keduanya (Sarana &amp; Prasarana)</option>
                </select>
              </div>

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setIsCategoryModalOpen(false)}
                  className="px-4 py-2 rounded-[10px] border border-[var(--field)] text-xs font-bold text-[var(--ink-2)] hover:bg-[var(--cream)] min-h-[44px] cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={isPending || !categoryName.trim()}
                  className="btn-teal text-xs px-4 py-2 min-h-[44px]"
                >
                  {isPending ? "Menyimpan..." : "Simpan kategori"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ── MODAL KONFIRMASI HAPUS ── */}
      {deleteTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-xs">
          <div className="bg-white rounded-[14px] border border-[var(--sand)] w-full max-w-md p-6 shadow-xl animate-fade-in">
            <div className="flex items-center gap-3 text-[var(--danger)] mb-2">
              <svg className="w-6 h-6 flex-shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
              </svg>
              <h2 className="text-base sm:text-lg font-bold text-[var(--ink)]">
                Hapus {deleteTarget.type === "lokasi" ? "lokasi" : "kategori"}
              </h2>
            </div>

            <p className="text-xs sm:text-sm text-[var(--ink-2)] mb-4 leading-relaxed">
              Apakah Anda yakin ingin menghapus permanen {deleteTarget.type === "lokasi" ? "lokasi" : "kategori"}{" "}
              <strong className="text-[var(--ink)]">&ldquo;{deleteTarget.item.name}&rdquo;</strong>?
            </p>

            {deleteTarget.item.complaint_count > 0 ? (
              <div className="p-3 rounded-[8px] bg-amber-50 border border-amber-200 text-amber-800 text-xs mb-4 leading-relaxed">
                <strong>Tidak dapat dihapus permanen:</strong> Terdapat{" "}
                <strong>{deleteTarget.item.complaint_count} laporan pengaduan</strong> yang terhubung dengan data ini.
                Gunakan tombol <strong>Nonaktifkan</strong> agar data ini tidak muncul lagi di formulir laporan baru tanpa merusak riwayat tiket lama.
              </div>
            ) : (
              <p className="text-xs text-[var(--ink-2)] mb-4 italic">
                Data ini belum pernah digunakan dalam laporan dan aman untuk dihapus secara permanen.
              </p>
            )}

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setDeleteTarget(null)}
                className="px-4 py-2 rounded-[10px] border border-[var(--field)] text-xs font-bold text-[var(--ink-2)] hover:bg-[var(--cream)] min-h-[44px] cursor-pointer"
              >
                Tutup
              </button>
              <button
                type="button"
                disabled={isPending || deleteTarget.item.complaint_count > 0}
                onClick={handleConfirmDelete}
                className="px-4 py-2 rounded-[10px] text-xs font-bold bg-[var(--danger)] text-white hover:opacity-90 disabled:opacity-40 disabled:cursor-not-allowed min-h-[44px] cursor-pointer"
              >
                {isPending ? "Menghapus..." : "Hapus permanen"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
