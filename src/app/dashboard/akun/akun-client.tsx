"use client";

import React, { useState, useTransition } from "react";
import Link from "next/link";
import { logoutStaff } from "@/lib/auth";
import { LibraryLogo } from "@/components/library-assets";
import {
  type StaffManagementData,
  type StaffAccountItem,
  type ReporterAccountItem,
  createStaffAccount,
  toggleStaffStatus,
  changeStaffRole,
  adminResetStaffPassword,
  toggleReporterStatus,
  adminResetReporterPassword,
  changeOwnPassword,
  getStaffManagementData,
} from "./actions";

interface AkunClientProps {
  initialData: StaffManagementData;
}

export default function AkunClient({ initialData }: AkunClientProps) {
  const [data, setData] = useState<StaffManagementData>(initialData);
  const currentUser = data.currentUser;
  const isAdmin = currentUser.role === "admin";

  const [activeTab, setActiveTab] = useState<"daftar" | "pelapor" | "tambah" | "sandi" | "audit">(
    isAdmin ? "daftar" : "sandi"
  );
  const [reporterSearch, setReporterSearch] = useState("");

  // State Form Tambah Petugas
  const [newFullName, setNewFullName] = useState("");
  const [newEmail, setNewEmail] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [newRole, setNewRole] = useState<"admin" | "petugas">("petugas");

  // State Form Ubah Kata Sandi Sendiri
  const [currentPassword, setCurrentPassword] = useState("");
  const [newOwnPassword, setNewOwnPassword] = useState("");
  const [confirmOwnPassword, setConfirmOwnPassword] = useState("");

  // State Modal Reset Password Petugas (Admin)
  const [resetTarget, setResetTarget] = useState<StaffAccountItem | null>(null);
  const [resetPasswordInput, setResetPasswordInput] = useState("");

  // State Modal Reset Password Pelapor (Admin)
  const [resetReporterTarget, setResetReporterTarget] = useState<ReporterAccountItem | null>(null);
  const [resetReporterPasswordInput, setResetReporterPasswordInput] = useState("");

  // Feedback State
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  const [isPending, startTransition] = useTransition();

  const refreshData = async () => {
    try {
      const fresh = await getStaffManagementData();
      setData(fresh);
    } catch (err) {
      console.error("Gagal memuat ulang data:", err);
    }
  };

  const clearFeedback = () => {
    setErrorMessage(null);
    setSuccessMessage(null);
  };

  // ── Handler Tambah Petugas ──
  const handleCreateStaff = (e: React.FormEvent) => {
    e.preventDefault();
    clearFeedback();

    startTransition(async () => {
      const fd = new FormData();
      fd.append("fullName", newFullName.trim());
      fd.append("email", newEmail.trim());
      fd.append("password", newPassword);
      fd.append("role", newRole);

      const res = await createStaffAccount(fd);
      if (res.success) {
        setSuccessMessage(res.message ?? "Akun petugas berhasil dibuat.");
        setNewFullName("");
        setNewEmail("");
        setNewPassword("");
        setNewRole("petugas");
        await refreshData();
        setActiveTab("daftar");
      } else {
        setErrorMessage(res.error);
      }
    });
  };

  // ── Handler Ubah Status Aktif/Nonaktif ──
  const handleToggleStatus = (target: StaffAccountItem) => {
    const actionText = target.is_active ? "menonaktifkan" : "mengaktifkan";
    if (!window.confirm(`Apakah Anda yakin ingin ${actionText} akun ${target.full_name}?`)) {
      return;
    }

    clearFeedback();
    startTransition(async () => {
      const res = await toggleStaffStatus(target.id, !target.is_active);
      if (res.success) {
        setSuccessMessage(res.message ?? "Status akun berhasil diperbarui.");
        await refreshData();
      } else {
        setErrorMessage(res.error);
      }
    });
  };

  // ── Handler Ubah Peran ──
  const handleChangeRole = (target: StaffAccountItem) => {
    const newRoleTarget: "admin" | "petugas" = target.role === "admin" ? "petugas" : "admin";
    const roleLabel = newRoleTarget === "admin" ? "Administrator" : "Petugas biasa";
    if (
      !window.confirm(
        `Ubah peran ${target.full_name} menjadi ${roleLabel}?`
      )
    ) {
      return;
    }

    clearFeedback();
    startTransition(async () => {
      const res = await changeStaffRole(target.id, newRoleTarget);
      if (res.success) {
        setSuccessMessage(res.message ?? "Peran akun berhasil diubah.");
        await refreshData();
      } else {
        setErrorMessage(res.error);
      }
    });
  };

  // ── Handler Reset Password Petugas (Admin) ──
  const handleAdminResetPassword = (e: React.FormEvent) => {
    e.preventDefault();
    if (!resetTarget) return;

    clearFeedback();
    startTransition(async () => {
      const res = await adminResetStaffPassword(resetTarget.id, resetPasswordInput);
      if (res.success) {
        setSuccessMessage(res.message ?? "Kata sandi berhasil direset.");
        setResetTarget(null);
        setResetPasswordInput("");
        await refreshData();
      } else {
        setErrorMessage(res.error);
      }
    });
  };

  // ── Handler Kelola Akun Pelapor (Admin) ──
  const handleToggleReporterStatus = (target: ReporterAccountItem) => {
    const actionText = target.is_active ? "menonaktifkan" : "mengaktifkan";
    if (!window.confirm(`Apakah Anda yakin ingin ${actionText} akun pelapor ${target.full_name}?`)) {
      return;
    }

    clearFeedback();
    startTransition(async () => {
      const res = await toggleReporterStatus(target.id, !target.is_active);
      if (res.success) {
        setSuccessMessage(res.message ?? "Status akun pelapor berhasil diperbarui.");
        await refreshData();
      } else {
        setErrorMessage(res.error);
      }
    });
  };

  const handleAdminResetReporterPassword = (e: React.FormEvent) => {
    e.preventDefault();
    if (!resetReporterTarget) return;

    clearFeedback();
    startTransition(async () => {
      const res = await adminResetReporterPassword(
        resetReporterTarget.id,
        resetReporterPasswordInput
      );
      if (res.success) {
        setSuccessMessage(res.message ?? "Kata sandi pelapor berhasil direset.");
        setResetReporterTarget(null);
        setResetReporterPasswordInput("");
        await refreshData();
      } else {
        setErrorMessage(res.error);
      }
    });
  };

  const filteredReporters = data.reporters.filter((rep) => {
    const q = reporterSearch.toLowerCase().trim();
    if (!q) return true;
    return (
      rep.full_name.toLowerCase().includes(q) ||
      rep.email.toLowerCase().includes(q) ||
      rep.area.toLowerCase().includes(q) ||
      rep.phone.toLowerCase().includes(q)
    );
  });

  // ── Handler Ubah Kata Sandi Sendiri ──
  const handleChangeOwnPassword = (e: React.FormEvent) => {
    e.preventDefault();
    clearFeedback();

    if (newOwnPassword !== confirmOwnPassword) {
      setErrorMessage("Konfirmasi kata sandi baru tidak cocok.");
      return;
    }

    startTransition(async () => {
      const fd = new FormData();
      fd.append("currentPassword", currentPassword);
      fd.append("newPassword", newOwnPassword);

      const res = await changeOwnPassword(fd);
      if (res.success) {
        setSuccessMessage(res.message ?? "Kata sandi berhasil diperbarui.");
        setCurrentPassword("");
        setNewOwnPassword("");
        setConfirmOwnPassword("");
      } else {
        setErrorMessage(res.error);
      }
    });
  };

  const formatDate = (iso: string) => {
    try {
      return new Intl.DateTimeFormat("id-ID", {
        day: "numeric",
        month: "short",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit",
        timeZone: "Asia/Jakarta",
      }).format(new Date(iso)) + " WIB";
    } catch {
      return iso;
    }
  };

  return (
    <div className="min-h-screen flex flex-col bg-[var(--bg)] text-[var(--ink)]">
      {/* ── HEADER ── */}
      <header className="sticky top-0 z-30 bg-white/95 backdrop-blur-md border-b border-[var(--line)] px-3 sm:px-8 py-3 transition-colors">
        <div className="max-w-[1120px] mx-auto flex items-center justify-between gap-2 sm:gap-4">
          {/* Logo & Judul Dashboard */}
          <div className="flex items-center gap-2.5 sm:gap-3 min-w-0 flex-1">
            <LibraryLogo className="w-8 h-8 sm:w-9 sm:h-9 shrink-0" />
            <div className="min-w-0">
              <div className="flex items-center gap-2 min-w-0">
                <span className="font-bold text-sm sm:text-base text-[var(--ink)] tracking-tight whitespace-nowrap truncate">
                  SIGAP SARPRAS
                </span>
                <span className="hidden sm:inline-flex text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-[6px] bg-[var(--sage-l)] text-[var(--teal-d)] border border-[var(--sage)] whitespace-nowrap">
                  Kelola akun
                </span>
              </div>
              <p className="text-[11px] sm:text-xs text-[var(--ink-2)] truncate">
                Perpustakaan Daerah Kabupaten Bangkalan
              </p>
            </div>
          </div>

          {/* Navigasi & Profil */}
          <div className="flex items-center gap-1 sm:gap-4 shrink-0">
            {isAdmin && (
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

            <Link
              href="/dashboard"
              title="Laporan masuk"
              aria-label="Laporan masuk"
              className="inline-flex items-center justify-center gap-1.5 text-xs font-semibold text-[var(--ink-2)] hover:text-[var(--teal-d)] px-2 sm:px-2.5 py-1.5 rounded-[8px] hover:bg-[var(--sage-l)] transition-colors min-w-[40px] min-h-[44px]"
            >
              <svg className="w-4 h-4 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10 19l-7-7m0 0l7-7m-7 7h18" />
              </svg>
              <span className="hidden sm:inline whitespace-nowrap">Laporan masuk</span>
            </Link>

            <div className="flex items-center gap-2 sm:gap-3 pl-1.5 sm:pl-3 border-l border-[var(--line)]">
              <div className="hidden md:block text-right">
                <p className="text-xs font-bold text-[var(--ink)] leading-tight flex items-center justify-end gap-1.5">
                  <span>{currentUser.fullName}</span>
                  <span
                    className={`text-[9px] uppercase px-1.5 py-0.5 rounded font-extrabold ${
                      isAdmin
                        ? "bg-[var(--teal)] text-white"
                        : "bg-[var(--sage-l)] text-[var(--ink-2)]"
                    }`}
                  >
                    {isAdmin ? "Admin" : "Petugas"}
                  </span>
                </p>
                <p className="text-[11px] text-[var(--ink-2)]">{currentUser.email}</p>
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
        <div>
          <h1 className="text-2xl sm:text-[28px] font-extrabold text-[var(--ink)] tracking-tight">
            Kelola akun petugas
          </h1>
          <p className="text-xs sm:text-sm text-[var(--ink-2)] mt-0.5">
            {isAdmin
              ? "Kelola hak akses petugas, penambahan akun baru, serta riwayat log audit sistem."
              : "Perbarui pengaturan profil dan kata sandi akun petugas Anda."}
          </p>
        </div>

        {/* Notifikasi Sukses / Error */}
        {errorMessage && (
          <div className="card-v3 bg-red-50/80 border-red-200 p-4 flex items-start gap-3">
            <svg className="w-5 h-5 text-[var(--danger)] shrink-0 mt-0.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
            </svg>
            <div className="flex-1 text-sm text-red-800">{errorMessage}</div>
            <button
              type="button"
              onClick={clearFeedback}
              className="text-red-500 hover:text-red-700 text-xs font-bold"
            >
              Tutup
            </button>
          </div>
        )}

        {successMessage && (
          <div className="card-v3 bg-emerald-50/80 border-emerald-200 p-4 flex items-start gap-3">
            <svg className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
            </svg>
            <div className="flex-1 text-sm text-emerald-800">{successMessage}</div>
            <button
              type="button"
              onClick={clearFeedback}
              className="text-emerald-600 hover:text-emerald-800 text-xs font-bold"
            >
              Tutup
            </button>
          </div>
        )}

        {/* ── TAB SWITCHER ── */}
        <div className="flex flex-wrap items-center gap-2 border-b border-[var(--line)] pb-3">
          {isAdmin && (
            <>
              <button
                type="button"
                onClick={() => {
                  clearFeedback();
                  setActiveTab("daftar");
                }}
                className={`px-4 py-2 text-xs sm:text-sm font-bold rounded-[8px] min-h-[44px] transition-colors ${
                  activeTab === "daftar"
                    ? "bg-[var(--teal)] text-white"
                    : "text-[var(--ink-2)] hover:bg-[var(--sage-l)]"
                }`}
              >
                Daftar petugas ({data.accounts.length})
              </button>

              <button
                type="button"
                onClick={() => {
                  clearFeedback();
                  setActiveTab("pelapor");
                }}
                className={`px-4 py-2 text-xs sm:text-sm font-bold rounded-[8px] min-h-[44px] transition-colors ${
                  activeTab === "pelapor"
                    ? "bg-[var(--teal)] text-white"
                    : "text-[var(--ink-2)] hover:bg-[var(--sage-l)]"
                }`}
              >
                Akun pelapor ({data.reporters.length})
              </button>

              <button
                type="button"
                onClick={() => {
                  clearFeedback();
                  setActiveTab("tambah");
                }}
                className={`px-4 py-2 text-xs sm:text-sm font-bold rounded-[8px] min-h-[44px] transition-colors ${
                  activeTab === "tambah"
                    ? "bg-[var(--teal)] text-white"
                    : "text-[var(--ink-2)] hover:bg-[var(--sage-l)]"
                }`}
              >
                + Tambah petugas
              </button>
            </>
          )}

          <button
            type="button"
            onClick={() => {
              clearFeedback();
              setActiveTab("sandi");
            }}
            className={`px-4 py-2 text-xs sm:text-sm font-bold rounded-[8px] min-h-[44px] transition-colors ${
              activeTab === "sandi"
                ? "bg-[var(--teal)] text-white"
                : "text-[var(--ink-2)] hover:bg-[var(--sage-l)]"
            }`}
          >
            Kata sandi saya
          </button>

          {isAdmin && (
            <button
              type="button"
              onClick={() => {
                clearFeedback();
                setActiveTab("audit");
              }}
              className={`px-4 py-2 text-xs sm:text-sm font-bold rounded-[8px] min-h-[44px] transition-colors ${
                activeTab === "audit"
                  ? "bg-[var(--teal)] text-white"
                  : "text-[var(--ink-2)] hover:bg-[var(--sage-l)]"
              }`}
            >
              Log audit ({data.auditLogs.length})
            </button>
          )}
        </div>

        {/* ── KONTEN TAB 1: DAFTAR PETUGAS (ADMIN) ── */}
        {isAdmin && activeTab === "daftar" && (
          <div className="card-v3 p-4 sm:p-6 space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-base sm:text-lg font-bold text-[var(--ink)]">
                  Akun staf terdaftar
                </h2>
                <p className="text-xs text-[var(--ink-2)]">
                  Seluruh akun petugas yang memiliki akses ke dashboard internal SIGAP SARPRAS.
                </p>
              </div>
            </div>

            {/* Tabel Desktop (>= 768px) */}
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs sm:text-sm">
                <thead>
                  <tr className="border-b border-[var(--line)] text-[var(--ink-2)] font-semibold">
                    <th className="py-3 px-3">Petugas</th>
                    <th className="py-3 px-3">Peran</th>
                    <th className="py-3 px-3">Status akun</th>
                    <th className="py-3 px-3">Terdaftar</th>
                    <th className="py-3 px-3 text-right">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--line)]">
                  {data.accounts.map((acc) => {
                    const isSelf = acc.id === currentUser.id;
                    return (
                      <tr key={acc.id} className="hover:bg-[var(--bg)]/50 transition-colors">
                        <td className="py-3 px-3">
                          <p className="font-bold text-[var(--ink)] flex items-center gap-2">
                            <span>{acc.full_name}</span>
                            {isSelf && (
                              <span className="text-[10px] font-semibold text-[var(--teal-d)] bg-[var(--sage-l)] px-1.5 py-0.5 rounded">
                                Anda
                              </span>
                            )}
                          </p>
                          <p className="text-xs text-[var(--ink-2)]">{acc.email}</p>
                        </td>

                        <td className="py-3 px-3">
                          <span
                            className={`inline-flex items-center px-2 py-0.5 rounded text-xs font-semibold ${
                              acc.role === "admin"
                                ? "bg-purple-100 text-purple-800 border border-purple-200"
                                : "bg-blue-100 text-blue-800 border border-blue-200"
                            }`}
                          >
                            {acc.role === "admin" ? "Administrator" : "Petugas"}
                          </span>
                        </td>

                        <td className="py-3 px-3">
                          <span
                            className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded text-xs font-semibold ${
                              acc.is_active
                                ? "bg-emerald-100 text-emerald-800"
                                : "bg-red-100 text-red-800"
                            }`}
                          >
                            <span
                              className={`w-1.5 h-1.5 rounded-full ${
                                acc.is_active ? "bg-emerald-600" : "bg-red-600"
                              }`}
                            />
                            <span>{acc.is_active ? "Aktif" : "Nonaktif"}</span>
                          </span>
                        </td>

                        <td className="py-3 px-3 text-xs text-[var(--ink-2)]">
                          {formatDate(acc.created_at)}
                        </td>

                        <td className="py-3 px-3 text-right">
                          <div className="inline-flex items-center gap-1.5 justify-end">
                            {/* Tombol Ganti Peran */}
                            <button
                              type="button"
                              disabled={isPending || isSelf}
                              onClick={() => handleChangeRole(acc)}
                              className="px-2 py-1 text-xs font-semibold rounded border border-[var(--line)] text-[var(--ink-2)] hover:bg-[var(--sage-l)] hover:text-[var(--ink)] disabled:opacity-40 disabled:cursor-not-allowed min-h-[36px]"
                              title={isSelf ? "Tidak dapat mengubah peran sendiri" : "Ubah peran petugas"}
                            >
                              {acc.role === "admin" ? "Jadikan petugas" : "Jadikan admin"}
                            </button>

                            {/* Tombol Reset Password */}
                            <button
                              type="button"
                              disabled={isPending}
                              onClick={() => {
                                setResetTarget(acc);
                                setResetPasswordInput("");
                              }}
                              className="px-2 py-1 text-xs font-semibold rounded border border-[var(--teal)] text-[var(--teal)] hover:bg-[var(--sage-l)] disabled:opacity-40 min-h-[36px]"
                            >
                              Reset kata sandi
                            </button>

                            {/* Tombol Aktifkan / Nonaktifkan */}
                            <button
                              type="button"
                              disabled={isPending || isSelf}
                              onClick={() => handleToggleStatus(acc)}
                              className={`px-2 py-1 text-xs font-semibold rounded min-h-[36px] transition-colors ${
                                acc.is_active
                                  ? "text-[var(--danger)] border border-[var(--danger)] hover:bg-red-50 disabled:opacity-40"
                                  : "text-emerald-700 border border-emerald-600 hover:bg-emerald-50 disabled:opacity-40"
                              }`}
                              title={isSelf ? "Tidak dapat menonaktifkan akun sendiri" : undefined}
                            >
                              {acc.is_active ? "Nonaktifkan" : "Aktifkan"}
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Tampilan Kartu Mobile (< 768px) */}
            <div className="md:hidden space-y-3">
              {data.accounts.map((acc) => {
                const isSelf = acc.id === currentUser.id;
                return (
                  <div
                    key={acc.id}
                    className="p-4 rounded-[10px] border border-[var(--line)] bg-white space-y-3"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="font-bold text-sm text-[var(--ink)] flex items-center gap-1.5">
                          <span>{acc.full_name}</span>
                          {isSelf && (
                            <span className="text-[10px] font-semibold text-[var(--teal-d)] bg-[var(--sage-l)] px-1.5 py-0.5 rounded">
                              Anda
                            </span>
                          )}
                        </p>
                        <p className="text-xs text-[var(--ink-2)] break-all">{acc.email}</p>
                      </div>

                      <div className="flex flex-col items-end gap-1">
                        <span
                          className={`inline-flex items-center px-2 py-0.5 rounded text-[11px] font-semibold ${
                            acc.role === "admin"
                              ? "bg-purple-100 text-purple-800"
                              : "bg-blue-100 text-blue-800"
                          }`}
                        >
                          {acc.role === "admin" ? "Admin" : "Petugas"}
                        </span>
                        <span
                          className={`text-[10px] font-semibold px-1.5 py-0.5 rounded ${
                            acc.is_active
                              ? "bg-emerald-100 text-emerald-800"
                              : "bg-red-100 text-red-800"
                          }`}
                        >
                          {acc.is_active ? "Aktif" : "Nonaktif"}
                        </span>
                      </div>
                    </div>

                    <div className="pt-2 border-t border-[var(--line)] flex flex-wrap gap-2">
                      <button
                        type="button"
                        disabled={isPending}
                        onClick={() => {
                          setResetTarget(acc);
                          setResetPasswordInput("");
                        }}
                        className="flex-1 min-h-[44px] px-3 text-xs font-semibold rounded border border-[var(--teal)] text-[var(--teal)] hover:bg-[var(--sage-l)]"
                      >
                        Reset kata sandi
                      </button>

                      {!isSelf && (
                        <>
                          <button
                            type="button"
                            disabled={isPending}
                            onClick={() => handleChangeRole(acc)}
                            className="min-h-[44px] px-3 text-xs font-semibold rounded border border-[var(--line)] text-[var(--ink-2)]"
                          >
                            {acc.role === "admin" ? "Ke petugas" : "Ke admin"}
                          </button>
                          <button
                            type="button"
                            disabled={isPending}
                            onClick={() => handleToggleStatus(acc)}
                            className={`min-h-[44px] px-3 text-xs font-semibold rounded border ${
                              acc.is_active
                                ? "text-[var(--danger)] border-[var(--danger)]"
                                : "text-emerald-700 border-emerald-600"
                            }`}
                          >
                            {acc.is_active ? "Nonaktifkan" : "Aktifkan"}
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* ── KONTEN TAB 2: TAMBAH PETUGAS (ADMIN) ── */}
        {isAdmin && activeTab === "tambah" && (
          <div className="card-v3 p-5 sm:p-7 max-w-xl mx-auto space-y-5">
            <div>
              <h2 className="text-lg font-bold text-[var(--ink)]">Tambah petugas baru</h2>
              <p className="text-xs text-[var(--ink-2)]">
                Daftarkan akun staf baru untuk mengelola laporan dan fasilitas perpustakaan.
              </p>
            </div>

            <form onSubmit={handleCreateStaff} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-[var(--ink)] mb-1">
                  Nama lengkap <span className="text-[var(--danger)]">*</span>
                </label>
                <input
                  type="text"
                  required
                  value={newFullName}
                  onChange={(e) => setNewFullName(e.target.value)}
                  placeholder="Misal: Ahmad Fauzi"
                  className="field-input w-full"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[var(--ink)] mb-1">
                  Alamat email <span className="text-[var(--danger)]">*</span>
                </label>
                <input
                  type="email"
                  required
                  value={newEmail}
                  onChange={(e) => setNewEmail(e.target.value)}
                  placeholder="nama@instansi.go.id"
                  className="field-input w-full"
                />
                <p className="text-[11px] text-[var(--ink-2)] mt-1">
                  Gunakan email resmi kedinasan perpustakaan.
                </p>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[var(--ink)] mb-1">
                  Peran akun <span className="text-[var(--danger)]">*</span>
                </label>
                <select
                  value={newRole}
                  onChange={(e) => setNewRole(e.target.value as "admin" | "petugas")}
                  className="field-input w-full bg-white cursor-pointer"
                >
                  <option value="petugas">Petugas biasa (mengelola tiket dan status)</option>
                  <option value="admin">Administrator (kelola tiket + kelola akun petugas)</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[var(--ink)] mb-1">
                  Kata sandi awal <span className="text-[var(--danger)]">*</span>
                </label>
                <input
                  type="password"
                  required
                  minLength={10}
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  placeholder="Minimal 10 karakter (huruf dan angka)"
                  className="field-input w-full"
                />
                <p className="text-[11px] text-[var(--ink-2)] mt-1">
                  Minimal 10 karakter dan wajib mengandung huruf serta angka.
                </p>
              </div>

              <div className="pt-2 flex justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setActiveTab("daftar")}
                  className="btn-ghost"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={isPending}
                  className="btn-teal"
                >
                  {isPending ? "Menyimpan..." : "Buat akun petugas"}
                </button>
              </div>
            </form>
          </div>
        )}

        {/* ── KONTEN TAB 1B: AKUN PELAPOR (ADMIN) ── */}
        {isAdmin && activeTab === "pelapor" && (
          <div className="card-v3 p-4 sm:p-6 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
              <div>
                <h2 className="text-base sm:text-lg font-bold text-[var(--ink)]">
                  Akun pelapor terdaftar
                </h2>
                <p className="text-xs text-[var(--ink-2)]">
                  Kelola akun warga/pemustaka hasil registrasi mandiri (aktivasi/nonaktifkan akun dan reset kata sandi).
                </p>
              </div>
              <input
                type="text"
                value={reporterSearch}
                onChange={(e) => setReporterSearch(e.target.value)}
                placeholder="Cari nama, email, wilayah, HP..."
                className="field-input py-2 text-xs sm:w-72"
              />
            </div>

            {filteredReporters.length === 0 ? (
              <p className="text-xs text-[var(--ink-2)] py-8 text-center">
                {reporterSearch
                  ? "Tidak ada akun pelapor yang cocok dengan pencarian."
                  : "Belum ada akun pelapor yang mendaftar."}
              </p>
            ) : (
              <>
                <div className="hidden md:block overflow-x-auto">
                  <table className="w-full text-left border-collapse text-xs sm:text-sm">
                    <thead>
                      <tr className="border-b border-[var(--line)] text-[var(--ink-2)] font-semibold">
                        <th className="py-3 px-3">Pelapor</th>
                        <th className="py-3 px-3">Wilayah &amp; Kontak</th>
                        <th className="py-3 px-3 text-center">Laporan</th>
                        <th className="py-3 px-3">Status akun</th>
                        <th className="py-3 px-3">Terdaftar</th>
                        <th className="py-3 px-3 text-right">Aksi</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[var(--line)]">
                      {filteredReporters.map((rep) => (
                        <tr key={rep.id} className="hover:bg-[var(--bg)]/50 transition-colors">
                          <td className="py-3 px-3">
                            <p className="font-bold text-[var(--ink)]">{rep.full_name}</p>
                            <p className="text-xs text-[var(--ink-2)]">{rep.email}</p>
                          </td>
                          <td className="py-3 px-3">
                            <p className="text-xs font-medium text-[var(--ink)]">{rep.area || "-"}</p>
                            <p className="text-[11px] text-[var(--ink-2)]">{rep.phone || "-"}</p>
                          </td>
                          <td className="py-3 px-3 text-center">
                            <span className="inline-flex items-center px-2.5 py-0.5 rounded-[6px] bg-[var(--card)] border border-[var(--line)] text-xs font-semibold text-[var(--ink)]">
                              {rep.complaint_count} laporan
                            </span>
                          </td>
                          <td className="py-3 px-3">
                            {rep.is_active ? (
                              <span className="inline-flex items-center gap-1.5 text-xs font-bold text-emerald-700">
                                <span className="w-2 h-2 rounded-full bg-emerald-500" />
                                Aktif
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1.5 text-xs font-bold text-red-700">
                                <span className="w-2 h-2 rounded-full bg-red-500" />
                                Nonaktif
                              </span>
                            )}
                          </td>
                          <td className="py-3 px-3 text-xs text-[var(--ink-2)] whitespace-nowrap">
                            {formatDate(rep.created_at)}
                          </td>
                          <td className="py-3 px-3 text-right">
                            <div className="flex items-center justify-end gap-2">
                              <button
                                type="button"
                                disabled={isPending}
                                onClick={() => {
                                  setResetReporterTarget(rep);
                                  setResetReporterPasswordInput("");
                                }}
                                className="text-xs font-semibold text-[var(--ink-2)] hover:text-[var(--teal-d)] px-2 py-1 rounded hover:bg-[var(--sage-l)] transition-colors cursor-pointer"
                              >
                                Reset sandi
                              </button>
                              <button
                                type="button"
                                disabled={isPending}
                                onClick={() => handleToggleReporterStatus(rep)}
                                className={`text-xs font-bold px-2.5 py-1 rounded transition-colors cursor-pointer ${
                                  rep.is_active
                                    ? "text-[var(--danger)] hover:bg-[var(--st-tolak-bg)]"
                                    : "text-emerald-700 hover:bg-emerald-50"
                                }`}
                              >
                                {rep.is_active ? "Nonaktifkan" : "Aktifkan"}
                              </button>
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                {/* Mobile Cards View (< md) */}
                <div className="md:hidden space-y-3">
                  {filteredReporters.map((rep) => (
                    <div key={rep.id} className="p-3.5 rounded-[10px] border border-[var(--line)] bg-white space-y-2.5">
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <p className="font-bold text-sm text-[var(--ink)]">{rep.full_name}</p>
                          <p className="text-xs text-[var(--ink-2)]">{rep.email}</p>
                        </div>
                        <span
                          className={`text-[11px] font-bold px-2 py-0.5 rounded-full ${
                            rep.is_active
                              ? "bg-emerald-50 text-emerald-700"
                              : "bg-red-50 text-red-700"
                          }`}
                        >
                          {rep.is_active ? "Aktif" : "Nonaktif"}
                        </span>
                      </div>
                      <div className="text-xs text-[var(--ink-2)] flex flex-wrap gap-x-3 gap-y-1">
                        <span>{rep.area || "-"}</span>
                        <span>•</span>
                        <span>{rep.phone || "-"}</span>
                        <span>•</span>
                        <span className="font-semibold text-[var(--ink)]">{rep.complaint_count} laporan</span>
                      </div>
                      <div className="flex items-center justify-end gap-2 pt-2 border-t border-[var(--line)]">
                        <button
                          type="button"
                          disabled={isPending}
                          onClick={() => {
                            setResetReporterTarget(rep);
                            setResetReporterPasswordInput("");
                          }}
                          className="text-xs font-semibold text-[var(--ink-2)] hover:text-[var(--teal-d)] px-2.5 py-1.5 rounded border border-[var(--line)] cursor-pointer"
                        >
                          Reset sandi
                        </button>
                        <button
                          type="button"
                          disabled={isPending}
                          onClick={() => handleToggleReporterStatus(rep)}
                          className={`text-xs font-bold px-2.5 py-1.5 rounded cursor-pointer ${
                            rep.is_active
                              ? "text-[var(--danger)] bg-[var(--st-tolak-bg)]"
                              : "text-emerald-700 bg-emerald-50"
                          }`}
                        >
                          {rep.is_active ? "Nonaktifkan" : "Aktifkan"}
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </>
            )}
          </div>
        )}

        {/* ── KONTEN TAB 3: KATA SANDI SAYA (SEMUA STAF) ── */}
        {activeTab === "sandi" && (
          <div className="card-v3 p-5 sm:p-7 max-w-xl mx-auto space-y-5">
            <div>
              <h2 className="text-lg font-bold text-[var(--ink)]">Perbarui kata sandi saya</h2>
              <p className="text-xs text-[var(--ink-2)]">
                Ganti kata sandi akun Anda secara berkala untuk menjaga keamanan data SIGAP SARPRAS.
              </p>
            </div>

            <form onSubmit={handleChangeOwnPassword} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-[var(--ink)] mb-1">
                  Kata sandi saat ini <span className="text-[var(--danger)]">*</span>
                </label>
                <input
                  type="password"
                  required
                  value={currentPassword}
                  onChange={(e) => setCurrentPassword(e.target.value)}
                  placeholder="Masukkan kata sandi lama Anda"
                  className="field-input w-full"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[var(--ink)] mb-1">
                  Kata sandi baru <span className="text-[var(--danger)]">*</span>
                </label>
                <input
                  type="password"
                  required
                  minLength={10}
                  value={newOwnPassword}
                  onChange={(e) => setNewOwnPassword(e.target.value)}
                  placeholder="Minimal 10 karakter (kombinasi huruf & angka)"
                  className="field-input w-full"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[var(--ink)] mb-1">
                  Konfirmasi kata sandi baru <span className="text-[var(--danger)]">*</span>
                </label>
                <input
                  type="password"
                  required
                  minLength={10}
                  value={confirmOwnPassword}
                  onChange={(e) => setConfirmOwnPassword(e.target.value)}
                  placeholder="Ulangi kata sandi baru"
                  className="field-input w-full"
                />
              </div>

              <div className="pt-2 flex justify-end">
                <button
                  type="submit"
                  disabled={isPending}
                  className="btn-teal w-full sm:w-auto"
                >
                  {isPending ? "Menyimpan..." : "Perbarui kata sandi"}
                </button>
              </div>
            </form>
          </div>
        )}

        {/* ── KONTEN TAB 4: LOG AUDIT (ADMIN) ── */}
        {isAdmin && activeTab === "audit" && (
          <div className="card-v3 p-4 sm:p-6 space-y-4">
            <div>
              <h2 className="text-base sm:text-lg font-bold text-[var(--ink)]">
                Riwayat log audit akun
              </h2>
              <p className="text-xs text-[var(--ink-2)]">
                Catatan seluruh tindakan administratif (pembuatan akun, perubahan peran, aktivasi, dan reset kata sandi).
              </p>
            </div>

            {data.auditLogs.length === 0 ? (
              <p className="text-xs text-[var(--ink-2)] py-6 text-center">
                Belum ada aktivitas administratif tercatat.
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs sm:text-sm">
                  <thead>
                    <tr className="border-b border-[var(--line)] text-[var(--ink-2)] font-semibold">
                      <th className="py-2.5 px-3">Waktu</th>
                      <th className="py-2.5 px-3">Pelaku</th>
                      <th className="py-2.5 px-3">Tindakan</th>
                      <th className="py-2.5 px-3">Keterangan</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--line)]">
                    {data.auditLogs.map((log) => (
                      <tr key={log.id} className="hover:bg-[var(--bg)]/50 transition-colors">
                        <td className="py-2.5 px-3 text-xs text-[var(--ink-2)] whitespace-nowrap">
                          {formatDate(log.created_at)}
                        </td>
                        <td className="py-2.5 px-3 font-semibold text-[var(--ink)]">
                          {log.actor_name}
                        </td>
                        <td className="py-2.5 px-3">
                          <span className="font-mono text-[11px] px-1.5 py-0.5 rounded bg-[var(--sage-l)] text-[var(--teal-d)] border border-[var(--sage)]">
                            {log.action}
                          </span>
                        </td>
                        <td className="py-2.5 px-3 text-xs text-[var(--ink-2)]">
                          {log.note ?? "-"}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}
      </main>

      {/* ── MODAL RESET KATA SANDI PETUGAS (ADMIN) ── */}
      {resetTarget && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm"
        >
          <div className="card-v3 w-full max-w-md p-6 bg-white space-y-4 shadow-xl">
            <div className="flex items-start justify-between">
              <div>
                <h3 className="font-bold text-base text-[var(--ink)]">
                  Reset kata sandi petugas
                </h3>
                <p className="text-xs text-[var(--ink-2)] mt-0.5">
                  Setel kata sandi baru untuk <strong>{resetTarget.full_name}</strong> ({resetTarget.email}).
                </p>
              </div>
              <button
                type="button"
                onClick={() => setResetTarget(null)}
                className="text-[var(--ink-2)] hover:text-[var(--ink)] p-1 rounded-md min-w-[44px] min-h-[44px] flex items-center justify-center"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleAdminResetPassword} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-[var(--ink)] mb-1">
                  Kata sandi baru <span className="text-[var(--danger)]">*</span>
                </label>
                <input
                  type="password"
                  required
                  minLength={10}
                  value={resetPasswordInput}
                  onChange={(e) => setResetPasswordInput(e.target.value)}
                  placeholder="Minimal 10 karakter (huruf & angka)"
                  className="field-input w-full"
                  autoFocus
                />
                <p className="text-[11px] text-[var(--ink-2)] mt-1">
                  Status lockout petugas akan otomatis direset setelah kata sandi diubah.
                </p>
              </div>

              <div className="flex justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setResetTarget(null)}
                  className="btn-ghost"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={isPending}
                  className="btn-teal"
                >
                  {isPending ? "Menyimpan..." : "Simpan kata sandi"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ── MODAL RESET KATA SANDI PELAPOR (ADMIN) ── */}
      {resetReporterTarget && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm"
        >
          <div className="card-v3 w-full max-w-md p-6 bg-white space-y-4 shadow-xl">
            <div className="flex items-start justify-between">
              <div>
                <h3 className="font-bold text-base text-[var(--ink)]">
                  Reset kata sandi pelapor
                </h3>
                <p className="text-xs text-[var(--ink-2)] mt-0.5">
                  Setel kata sandi baru untuk <strong>{resetReporterTarget.full_name}</strong> ({resetReporterTarget.email}).
                </p>
              </div>
              <button
                type="button"
                onClick={() => setResetReporterTarget(null)}
                className="text-[var(--ink-2)] hover:text-[var(--ink)] p-1 rounded-md min-w-[44px] min-h-[44px] flex items-center justify-center"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleAdminResetReporterPassword} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-[var(--ink)] mb-1">
                  Kata sandi baru <span className="text-[var(--danger)]">*</span>
                </label>
                <input
                  type="password"
                  required
                  minLength={8}
                  value={resetReporterPasswordInput}
                  onChange={(e) => setResetReporterPasswordInput(e.target.value)}
                  placeholder="Minimal 8 karakter (huruf & angka)"
                  className="field-input w-full"
                  autoFocus
                />
                <p className="text-[11px] text-[var(--ink-2)] mt-1">
                  Minimal 8 karakter dan wajib mengandung huruf serta angka.
                </p>
              </div>

              <div className="flex justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setResetReporterTarget(null)}
                  className="btn-ghost"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={isPending}
                  className="btn-teal"
                >
                  {isPending ? "Menyimpan..." : "Simpan kata sandi"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

