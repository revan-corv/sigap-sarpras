"use client";

import React, { useState, useEffect, useTransition, useRef, useCallback } from "react";
import Link from "next/link";
import Script from "next/script";
import {
  getFormOptions,
  submitComplaint,
  trackTicket,
  getMyTickets,
} from "./actions";
import type {
  FormOptions,
  PublicTicketView,
  SubmitResult,
  TrackResult,
} from "./actions";
import {
  logoutStaff,
  changeAuthenticatedUserPassword,
  type AuthenticatedUser,
} from "@/lib/auth";
import type { SarprasType } from "@/lib/supabase";
import {
  LibraryLogo,
  BookshelfIllustration,
  WavyUnderline,
  BookshelfFooterStrip,
} from "@/components/library-assets";
import { ReportStepper, StepperStatus } from "@/components/report-stepper";
import { LocationRadioChips } from "@/components/location-chips";

type TicketStatus = "baru" | "diproses" | "selesai" | "ditolak";

export default function HomeClient({
  nonce,
  currentUser,
}: {
  nonce?: string;
  currentUser: AuthenticatedUser;
}) {
  const [activeTab, setActiveTab] = useState<"lapor" | "lacak">("lapor");

  // Opsi form dari database
  const [formOptions, setFormOptions] = useState<FormOptions>({ locations: [], categories: [] });
  const [optionsLoading, setOptionsLoading] = useState(true);

  // Pilihan Sarana vs Prasarana (wajib dipilih oleh user setelah login)
  const [sarprasType, setSarprasType] = useState<SarprasType | null>(null);

  // Form State - Pre-fill dari akun user yang login
  const [locationId, setLocationId] = useState<number>(0);
  const [reporterArea, setReporterArea] = useState(currentUser.area || "Kecamatan Bangkalan");
  const [reporterName, setReporterName] = useState(currentUser.fullName || "");
  const [reporterContact, setReporterContact] = useState(currentUser.phone || "");
  const [reporterEmail, setReporterEmail] = useState(currentUser.email || "");
  const [description, setDescription] = useState("");
  const [myTickets, setMyTickets] = useState<PublicTicketView[]>([]);

  // Multi-media state (maks 5 file: foto / video)
  const [selectedMedia, setSelectedMedia] = useState<File[]>([]);
  const [mediaPreviews, setMediaPreviews] = useState<{ url: string; kind: "image" | "video" }[]>([]);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const honeypotRef = useRef<HTMLInputElement>(null);
  const mediaUrlsRef = useRef<string[]>([]);

  const MAX_MEDIA = 5;

  useEffect(() => {
    mediaUrlsRef.current = mediaPreviews.map((p) => p.url).filter(Boolean);
  }, [mediaPreviews]);

  useEffect(() => {
    return () => {
      mediaUrlsRef.current.forEach((url) => URL.revokeObjectURL(url));
    };
  }, []);

  // Sinkronkan hash URL (#lacak / #lapor) dari tautan email notifikasi
  useEffect(() => {
    const syncHashTab = () => {
      const hash = window.location.hash.toLowerCase();
      if (hash === "#lacak") {
        setActiveTab("lacak");
        document.getElementById("formulir-section")?.scrollIntoView({ behavior: "smooth" });
      } else if (hash === "#lapor") {
        setActiveTab("lapor");
        document.getElementById("formulir-section")?.scrollIntoView({ behavior: "smooth" });
      }
    };
    syncHashTab();
    window.addEventListener("hashchange", syncHashTab);
    return () => window.removeEventListener("hashchange", syncHashTab);
  }, []);

  // Helper: tentukan kind dari MIME type (client-side, hanya untuk preview)
  const getClientKind = (file: File): "image" | "video" => {
    if (file.type.startsWith("video/")) return "video";
    return "image";
  };

  useEffect(() => {
    getFormOptions()
      .then((opts) => {
        setFormOptions(opts);
        setOptionsLoading(false);
      })
      .catch(() => setOptionsLoading(false));

    getMyTickets()
      .then((list) => setMyTickets(list))
      .catch(() => undefined);
  }, []);

  // Submit State
  const [isSubmitting, startSubmit] = useTransition();
  const [submittedTicket, setSubmittedTicket] = useState<string | null>(null);
  const [submittedSarprasType, setSubmittedSarprasType] = useState<SarprasType>("sarana");
  const [submittedLocationName, setSubmittedLocationName] = useState<string>("");
  const [submitMediaWarning, setSubmitMediaWarning] = useState<string | null>(null);
  const [submitError, setSubmitError] = useState<string | null>(null);

  // Tracking State
  const [trackingCode, setTrackingCode] = useState("");
  const [searchedTicket, setSearchedTicket] = useState<PublicTicketView | null>(null);
  const [hasSearched, setHasSearched] = useState(false);
  const [isTracking, startTracking] = useTransition();
  const [copiedCode, setCopiedCode] = useState(false);

  // Modal Ganti Kata Sandi Pelapor
  const [isPasswordModalOpen, setIsPasswordModalOpen] = useState(false);
  const [currPass, setCurrPass] = useState("");
  const [newPass, setNewPass] = useState("");
  const [confPass, setConfPass] = useState("");
  const [passError, setPassError] = useState<string | null>(null);
  const [passSuccess, setPassSuccess] = useState<string | null>(null);
  const [isChangingPass, startChangingPass] = useTransition();

  const handleChangePasswordSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setPassError(null);
    setPassSuccess(null);

    if (newPass !== confPass) {
      setPassError("Konfirmasi kata sandi baru tidak cocok.");
      return;
    }

    startChangingPass(async () => {
      const fd = new FormData();
      fd.set("currentPassword", currPass);
      fd.set("newPassword", newPass);
      fd.set("confirmPassword", confPass);

      const res = await changeAuthenticatedUserPassword(fd);
      if (res.success) {
        setPassSuccess(res.message);
        setCurrPass("");
        setNewPass("");
        setConfPass("");
      } else {
        setPassError(res.error);
      }
    });
  };

  // useCallback untuk menghindari re-render tidak perlu
  const handleMediaChange = useCallback(
    (e: React.ChangeEvent<HTMLInputElement>) => {
      // Konstanta batas ukuran didefinisikan di dalam callback agar stabil
      const SIZE_LIMITS: Record<"image" | "video", number> = {
        image: 3 * 1024 * 1024,
        video: 30 * 1024 * 1024,
      };
      const SIZE_LABELS: Record<"image" | "video", string> = {
        image: "3 MB", video: "30 MB",
      };

      const files = Array.from(e.target.files || []);
      if (!files.length) return;

      const remaining = MAX_MEDIA - selectedMedia.length;
      if (remaining <= 0) {
        alert(`Maksimal ${MAX_MEDIA} media yang dapat diunggah.`);
        if (fileInputRef.current) fileInputRef.current.value = "";
        return;
      }

      const toAdd = files.slice(0, remaining);
      const errors: string[] = [];
      const valid: File[] = [];
      const previews: { url: string; kind: "image" | "video" }[] = [];

      for (const file of toAdd) {
        const kind = getClientKind(file);
        const limit = SIZE_LIMITS[kind];
        if (file.size > limit) {
          errors.push(`"${file.name}" terlalu besar. Maksimal ${SIZE_LABELS[kind]} untuk ${kind === "image" ? "gambar" : "video"}.`);
          continue;
        }
        valid.push(file);
        previews.push({
          url: kind === "image" ? URL.createObjectURL(file) : "",
          kind,
        });
      }

      if (errors.length) {
        alert(errors.join("\n"));
      }

      if (valid.length) {
        setSelectedMedia((prev) => [...prev, ...valid]);
        setMediaPreviews((prev) => [...prev, ...previews]);
      }

      if (fileInputRef.current) fileInputRef.current.value = "";
    },
    [selectedMedia]
  );

  const handleRemoveMedia = useCallback((index: number) => {
    setSelectedMedia((prev) => prev.filter((_, i) => i !== index));
    setMediaPreviews((prev) => {
      const item = prev[index];
      if (item && item.url) URL.revokeObjectURL(item.url);
      return prev.filter((_, i) => i !== index);
    });
  }, []);

  const recaptchaSiteKey = process.env.NEXT_PUBLIC_RECAPTCHA_SITE_KEY;

  const handleSubmitReport = (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitError(null);
    if (!sarprasType) {
      setSubmitError("Pilih jenis pengaduan terlebih dahulu: Sarana atau Prasarana.");
      return;
    }
    if (!locationId) {
      setSubmitError("Pilih lokasi fasilitas terlebih dahulu.");
      return;
    }

    const recaptchaToken =
      (window as unknown as { grecaptcha?: { getResponse?: () => string } })
        ?.grecaptcha?.getResponse?.() || "";

    if (recaptchaSiteKey && !recaptchaToken) {
      setSubmitError("Mohon selesaikan verifikasi reCAPTCHA terlebih dahulu.");
      return;
    }

    const matchedLocation = formOptions.locations.find((l) => l.id === locationId);
    const locName = matchedLocation
      ? `${matchedLocation.name}${matchedLocation.floor ? ` (${matchedLocation.floor})` : ""}`
      : "Fasilitas Perpustakaan";

    startSubmit(async () => {
      const fd = new FormData();
      fd.append("sarprasType", sarprasType);
      fd.append("reporterName", reporterName.trim());
      fd.append("reporterArea", reporterArea);
      fd.append("reporterContact", reporterContact.trim());
      fd.append("reporterEmail", reporterEmail.trim());
      fd.append("locationId", String(locationId));
      fd.append("description", description.trim());
      // Honeypot: nilai harus kosong; bot biasanya mengisi field ini
      fd.append("_hp", honeypotRef.current?.value || "");
      // reCAPTCHA token jika ada
      if (recaptchaToken) {
        fd.append("recaptchaToken", recaptchaToken);
      }
      // Tambahkan setiap media file
      selectedMedia.forEach((f) => fd.append("media", f));
      const result: SubmitResult = await submitComplaint(fd);
      if (result.success) {
        setSubmittedTicket(result.ticketCode);
        setSubmittedSarprasType(sarprasType);
        setSubmittedLocationName(locName);
        setSubmitMediaWarning(result.mediaWarning ?? null);
        getMyTickets().then((list) => setMyTickets(list)).catch(() => undefined);
        (window as unknown as { grecaptcha?: { reset?: () => void } })?.grecaptcha?.reset?.();
      } else {
        setSubmitError(result.error);
        (window as unknown as { grecaptcha?: { reset?: () => void } })?.grecaptcha?.reset?.();
      }
    });
  };

  const handleSearchTicket = (codeOverride?: string) => {
    const code = (codeOverride || trackingCode).trim().toUpperCase();
    if (!code) return;
    setHasSearched(true);
    startTracking(async () => {
      const result: TrackResult = await trackTicket(code);
      setSearchedTicket(result.found ? result.ticket : null);
    });
  };

  const copyToClipboard = (text: string) => {
    navigator.clipboard.writeText(text);
    setCopiedCode(true);
    setTimeout(() => setCopiedCode(false), 2000);
  };

  const resetForm = () => {
    setSubmittedTicket(null);
    setSubmittedLocationName("");
    setSubmitMediaWarning(null);
    setSubmitError(null);
    setSarprasType(null);
    setReporterName(currentUser.fullName || "");
    setReporterArea(currentUser.area || "Kecamatan Bangkalan");
    setReporterContact(currentUser.phone || "");
    setReporterEmail(currentUser.email || "");
    setDescription("");
    setLocationId(0);
    // Revoke semua URL preview sebelum reset
    mediaPreviews.forEach((p) => { if (p.url) URL.revokeObjectURL(p.url); });
    setSelectedMedia([]);
    setMediaPreviews([]);
    if (fileInputRef.current) fileInputRef.current.value = "";
  };

  const scrollToForm = (tab: "lapor" | "lacak") => {
    setActiveTab(tab);
    document.getElementById("formulir-section")?.scrollIntoView({ behavior: "smooth" });
  };

  return (
    <div className="flex min-h-screen flex-col bg-[var(--bg)] text-[var(--ink)] font-sans">
      {/* ── HEADER (Tinggi 76 px, tanpa pita berwarna, di atas --bg) ── */}
      <header className="h-[76px] flex items-center w-full">
        <div className="max-w-[1120px] w-full mx-auto px-4 sm:px-6 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <LibraryLogo className="w-[30px] h-[30px] shrink-0" />
            <div>
              <span className="block font-bold text-sm sm:text-base text-[var(--ink)] leading-tight">
                <span className="hidden sm:inline">Perpustakaan Daerah Bangkalan</span>
                <span className="sm:hidden">Perpustakaan Bangkalan</span>
              </span>
              <span className="block text-[11px] sm:text-xs text-[var(--ink-2)]">
                Pengaduan sarana dan prasarana
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2 sm:gap-3">
            <div className="hidden md:flex flex-col items-end text-right">
              <span className="text-xs font-bold text-[var(--ink)]">{currentUser.fullName}</span>
              <span className="text-[11px] text-[var(--ink-2)]">{currentUser.email}</span>
            </div>

            {(currentUser.accountType === "admin" || currentUser.accountType === "petugas") && (
              <Link
                href="/dashboard"
                className="btn-ghost text-xs sm:text-sm py-2 px-3"
              >
                Dashboard
              </Link>
            )}

            <button
              type="button"
              onClick={() => {
                setPassError(null);
                setPassSuccess(null);
                setIsPasswordModalOpen(true);
              }}
              className="btn-ghost text-xs sm:text-sm py-2 px-3 cursor-pointer"
            >
              Ganti sandi
            </button>

            <form action={logoutStaff}>
              <button
                type="submit"
                className="btn-ghost text-xs sm:text-sm py-2 px-3 text-[var(--danger)] cursor-pointer"
              >
                Keluar
              </button>
            </form>
          </div>
        </div>
      </header>

      {/* ── KONTEN UTAMA (Maks 1120 px) ── */}
      <main className="flex-1 max-w-[1120px] w-full mx-auto px-4 sm:px-6 py-6 sm:py-10 space-y-12 sm:space-y-16">
        {/* ── HERO SECTION (2 Kolom: 1.1fr / .9fr, gap 48, rata tengah vertikal) ── */}
        <section className="grid grid-cols-1 lg:grid-cols-[1.1fr_.9fr] gap-8 lg:gap-12 items-center">
          {/* Kolom Kiri */}
          <div className="space-y-5">
            <div className="text-xs sm:text-sm font-bold text-[var(--apricot-d)] tracking-wide">
              Layanan pengaduan sarana dan prasarana
            </div>

            <h1 className="text-4xl sm:text-[54px] font-extrabold leading-[1.08] tracking-[-0.02em] text-[var(--ink)]">
              Ada yang{" "}
              <span className="relative inline-block">
                rusak
                <WavyUnderline />
              </span>{" "}
              di perpustakaan?
            </h1>

            <p className="text-base sm:text-[18px] text-[var(--ink-2)] max-w-[480px] leading-relaxed">
              Kursi goyang, AC mati, atau toilet bermasalah? Ceritakan lewat formulir di bawah. Petugas akan memeriksanya dan kabarnya kami kirim ke email Anda.
            </p>

            <div className="flex flex-wrap items-center gap-4 pt-1">
              <button
                type="button"
                onClick={() => scrollToForm("lapor")}
                className="btn-teal w-full sm:w-auto"
              >
                Tulis laporan
              </button>
              <button
                type="button"
                onClick={() => scrollToForm("lacak")}
                className="text-sm font-bold text-[var(--teal)] hover:underline cursor-pointer py-2 px-1"
              >
                Lacak laporan
              </button>
            </div>

            {/* Lembar Perjalanan Laporan di Hero */}
            <div className="pt-2">
              <ReportStepper status="hero-example" />
            </div>
          </div>

          {/* Kolom Kanan: Ilustrasi rak buku */}
          <div className="flex justify-center lg:justify-end">
            <div className="max-w-[280px] sm:max-w-[360px] lg:max-w-[440px] w-full">
              <BookshelfIllustration />
            </div>
          </div>
        </section>

        {/* ── FORMULIR SECTION (Kartu lebar penuh kontainer, padding 28x32) ── */}
        <section id="formulir-section" className="w-full">
          <div className="card-v3 p-4 sm:p-[28px_32px]">
            {/* Tab segmented */}
            <div className="tab-segmented-container mb-6 sm:mb-8 max-w-full sm:max-w-[340px]">
              <button
                type="button"
                onClick={() => setActiveTab("lapor")}
                className={`tab-segmented-btn ${activeTab === "lapor" ? "active" : ""}`}
              >
                Tulis laporan
              </button>
              <button
                type="button"
                onClick={() => setActiveTab("lacak")}
                className={`tab-segmented-btn ${activeTab === "lacak" ? "active" : ""}`}
              >
                Lacak tiket
              </button>
            </div>

            {/* Tab Tulis Laporan */}
            {activeTab === "lapor" && (
              <div>
                {submittedTicket ? (
                  /* Layar Sukses (Laporan Diterima) */
                  <div className="space-y-6">
                    <div className="border-b border-[var(--line)] pb-4">
                      <h2 className="text-2xl font-bold text-[var(--ink)]">
                        Laporan diterima
                      </h2>
                      <p className="text-sm text-[var(--ink-2)] mt-1">
                        Terima kasih telah membantu merawat sarana dan prasarana perpustakaan daerah.
                      </p>
                    </div>

                    {submitMediaWarning && (
                      <div className="max-w-md mx-auto p-3.5 rounded-[10px] border border-[var(--apricot)] bg-[var(--st-baru-bg)] text-[var(--st-baru-fg)] text-xs font-medium">
                        {submitMediaWarning}
                      </div>
                    )}

                    {/* Kotak Kode Tiket Bertepi Putus-putus --teal, tidak dimiringkan */}
                    <div className="border-2 border-dashed border-[var(--teal)] bg-white rounded-[12px] p-6 text-center max-w-md mx-auto">
                      <span className="text-xs uppercase font-mono tracking-wider text-[var(--ink-2)] block mb-1">
                        Kode tiket
                      </span>
                      <span className="font-mono text-3xl font-bold tracking-wider text-[var(--teal-d)] block select-all">
                        {submittedTicket}
                      </span>
                      <button
                        type="button"
                        onClick={() => copyToClipboard(submittedTicket)}
                        className="mt-2 text-xs font-bold text-[var(--teal)] hover:underline inline-block cursor-pointer"
                      >
                        {copiedCode ? "Kode tersalin" : "Salin kode tiket"}
                      </button>
                    </div>

                    {/* Ringkasan Laporan */}
                    <div className="max-w-md mx-auto border border-[var(--line)] rounded-[10px] bg-white p-4 space-y-2 text-xs sm:text-sm">
                      <div className="flex justify-between items-center">
                        <span className="text-[var(--ink-2)]">Jenis pengaduan:</span>
                        <span className="font-bold text-[var(--teal-d)] uppercase text-xs px-2 py-0.5 rounded bg-[var(--teal-l)] border border-[var(--teal)]/20">
                          {submittedSarprasType === "prasarana" ? "Prasarana" : "Sarana"}
                        </span>
                      </div>
                      <div className="flex justify-between items-center">
                        <span className="text-[var(--ink-2)]">Lokasi:</span>
                        <span className="font-semibold text-[var(--ink)] text-right">
                          {submittedLocationName}
                        </span>
                      </div>
                      <div className="flex justify-between items-center">
                        <span className="text-[var(--ink-2)]">Waktu dilaporkan:</span>
                        <span className="font-semibold text-[var(--ink)]">
                          {new Date().toLocaleDateString("id-ID", {
                            day: "numeric",
                            month: "long",
                            year: "numeric",
                            timeZone: "Asia/Jakarta",
                          })} WIB
                        </span>
                      </div>
                      <div className="flex justify-between items-center">
                        <span className="text-[var(--ink-2)]">Status awal:</span>
                        <span className="status-badge status-badge-baru">
                          Baru
                        </span>
                      </div>
                    </div>

                    {/* Lembar perjalanan pada tahap "Diterima" */}
                    <div className="max-w-md mx-auto">
                      <ReportStepper
                        status="baru"
                        caption="Laporan Anda sudah tercatat pada sistem. Petugas akan memverifikasi dan memperbarui status. Kami akan memberitahu Anda lewat email saat laporan selesai atau ditolak."
                      />
                    </div>

                    <div className="flex justify-center pt-2">
                      <button
                        type="button"
                        onClick={resetForm}
                        className="btn-ghost w-full sm:w-auto"
                      >
                        Buat laporan baru
                      </button>
                    </div>
                  </div>
                ) : (
                  /* Form Input 2 Kolom (gap 40) */
                  <form onSubmit={handleSubmitReport} className="space-y-6">
                    {/* Honeypot: tersembunyi dari pengguna; bot sering mengisi field ini */}
                    <input
                      ref={honeypotRef}
                      type="text"
                      name="_hp"
                      tabIndex={-1}
                      aria-hidden="true"
                      autoComplete="off"
                      style={{ position: "absolute", opacity: 0, height: 0, width: 0, pointerEvents: "none" }}
                    />
                    {submitError && (
                      <div
                        aria-live="polite"
                        className="p-3.5 rounded-[10px] border border-[var(--danger)] bg-[var(--st-tolak-bg)] text-[var(--st-tolak-fg)] text-sm font-medium"
                      >
                        {submitError}
                      </div>
                    )}

                    {/* ── PILIHAN SARANA vs PRASARANA ── */}
                    <div className="space-y-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <label className="field-label m-0">
                          1. Pilih Jenis Pengaduan <span className="text-[var(--danger)]">*</span>
                        </label>
                        {sarprasType && (
                          <button
                            type="button"
                            onClick={() => setSarprasType(null)}
                            className="text-xs font-semibold text-[var(--teal)] hover:underline cursor-pointer"
                          >
                            Ubah pilihan
                          </button>
                        )}
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                        <button
                          type="button"
                          onClick={() => {
                            setSarprasType("sarana");
                            setLocationId(0);
                          }}
                          className={`text-left p-4 rounded-[12px] border-2 transition-all cursor-pointer ${
                            sarprasType === "sarana"
                              ? "border-[var(--teal)] bg-[var(--teal-l)]/70 shadow-sm"
                              : "border-[var(--line)] bg-white hover:border-[var(--teal)]/50"
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2 mb-1">
                            <span className="font-bold text-sm sm:text-base text-[var(--ink)]">
                              Sarana
                            </span>
                            <span
                              className={`text-[10px] font-bold uppercase px-2 py-0.5 rounded-full ${
                                sarprasType === "sarana"
                                  ? "bg-[var(--teal)] text-white"
                                  : "bg-[var(--sage-l)] text-[var(--ink-2)]"
                              }`}
                            >
                              {sarprasType === "sarana" ? "Dipilih" : "Pilih"}
                            </span>
                          </div>
                          <p className="text-xs text-[var(--ink-2)] leading-relaxed">
                            Peralatan, perabot &amp; perangkat penunjang layanan perpustakaan (AC/pendingin, meja &amp; kursi, rak &amp; koleksi buku, komputer/OPAC &amp; ruang digital, WiFi, lampu/penerangan, proyektor &amp; audio ruang serba guna, stopkontak, loker).
                          </p>
                        </button>

                        <button
                          type="button"
                          onClick={() => {
                            setSarprasType("prasarana");
                            setLocationId(0);
                          }}
                          className={`text-left p-4 rounded-[12px] border-2 transition-all cursor-pointer ${
                            sarprasType === "prasarana"
                              ? "border-[var(--teal)] bg-[var(--teal-l)]/70 shadow-sm"
                              : "border-[var(--line)] bg-white hover:border-[var(--teal)]/50"
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2 mb-1">
                            <span className="font-bold text-sm sm:text-base text-[var(--ink)]">
                              Prasarana
                            </span>
                            <span
                              className={`text-[10px] font-bold uppercase px-2 py-0.5 rounded-full ${
                                sarprasType === "prasarana"
                                  ? "bg-[var(--teal)] text-white"
                                  : "bg-[var(--sage-l)] text-[var(--ink-2)]"
                              }`}
                            >
                              {sarprasType === "prasarana" ? "Dipilih" : "Pilih"}
                            </span>
                          </div>
                          <p className="text-xs text-[var(--ink-2)] leading-relaxed">
                            Fasilitas fisik, struktur ruangan &amp; gedung 3 lantai (Lobi Pendaftaran Lt. 1, Ruang Serba Guna &amp; Pojok Baca Lt. 2, Ruang Referensi/Digital/Baca Lt. 3, toilet &amp; sanitasi, atap/plafon bocor, dinding, lantai, pintu, tangga, parkir).
                          </p>
                        </button>
                      </div>

                      {sarprasType && (
                        <div className="text-xs text-[var(--ink-2)] bg-[var(--sage-l)]/40 border border-[var(--line)] rounded-[8px] px-3.5 py-2.5 space-y-1">
                          <div>
                            <span className="font-bold text-[var(--teal-d)]">
                              Fokus {sarprasType === "sarana" ? "Sarana" : "Prasarana"}:
                            </span>{" "}
                            <span>
                              {sarprasType === "sarana"
                                ? "Meliputi kerusakan peralatan dan perlengkapan bergerak/elektronik di seluruh lantai (Lt. 1 Lobi Pendaftaran, Lt. 2 Ruang Serba Guna & Pojok Baca, Lt. 3 Ruang Referensi, Digital & Ruang Baca)."
                                : "Meliputi kerusakan fisik bangunan, ruangan, dan fasilitas penunjang gedung 3 lantai (Lantai 1–3, tangga antar-lantai, toilet, musholla, serta area parkir/luar gedung)."}
                            </span>
                          </div>
                          <div className="text-[11px]">
                            <span className="font-semibold text-[var(--ink)]">Kategori terkait:</span>{" "}
                            {formOptions.categories
                              .filter(
                                (c) =>
                                  !c.sarpras_type ||
                                  c.sarpras_type === "both" ||
                                  c.sarpras_type === sarprasType
                              )
                              .map((c) => c.name)
                              .join(", ") || "Semua kategori terkait"}
                          </div>
                        </div>
                      )}
                    </div>

                    {sarprasType ? (
                    <div className="grid grid-cols-1 lg:grid-cols-2 gap-8 lg:gap-10 pt-2 border-t border-[var(--line)]">
                      {/* Kolom Kiri: Lokasi & Deskripsi Kerusakan */}
                      <div className="space-y-6">
                        {optionsLoading ? (
                          <div className="space-y-2">
                            <div className="h-5 w-36 bg-[var(--sage-l)] rounded" />
                            <div className="h-12 w-full bg-[var(--sage-l)] rounded-[10px]" />
                          </div>
                        ) : (
                          <LocationRadioChips
                            locations={formOptions.locations.filter(
                              (loc) =>
                                !loc.sarpras_type ||
                                loc.sarpras_type === "both" ||
                                loc.sarpras_type === sarprasType
                            )}
                            value={locationId}
                            onChange={(id) => setLocationId(id)}
                            required
                          />
                        )}

                        <div>
                          <label htmlFor="form-description" className="field-label">
                            Apa yang rusak? <span className="text-[var(--danger)]">*</span>
                          </label>
                          <textarea
                            id="form-description"
                            required
                            rows={6}
                            value={description}
                            onChange={(e) => setDescription(e.target.value)}
                            placeholder={
                              sarprasType === "prasarana"
                                ? "Jelaskan kondisi prasarana/bangunan yang rusak (mis. toilet bocor, atap rembes, lantai retak)..."
                                : "Jelaskan kondisi sarana/peralatan yang rusak (mis. AC mati, kursi goyang, komputer/WiFi error)..."
                            }
                            className="field-input resize-y"
                          />
                          <p className="text-xs text-[var(--ink-2)] mt-1.5">
                            Minimal 10 karakter.
                          </p>
                        </div>
                      </div>

                      {/* Kolom Kanan: Foto, Data Pelapor, Submit Button */}
                      <div className="space-y-6">
                        <div>
                          <label className="field-label">
                            Media bukti <span className="text-[var(--ink-2)] font-normal">(opsional, maks {MAX_MEDIA} file)</span>
                          </label>

                          {/* Grid Preview Media */}
                          {mediaPreviews.length > 0 && (
                            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 mb-3">
                              {mediaPreviews.map((prev, i) => (
                                <div key={i} className="relative group border border-[var(--field)] rounded-[8px] overflow-hidden bg-white">
                                  {prev.kind === "image" && prev.url ? (
                                    // eslint-disable-next-line @next/next/no-img-element
                                    <img
                                      src={prev.url}
                                      alt={`Pratinjau media ${i + 1}`}
                                      className="w-full h-24 object-cover"
                                    />
                                  ) : (
                                    <div className="w-full h-24 flex flex-col items-center justify-center bg-[var(--sage-l)] gap-1">
                                      <svg className="w-7 h-7 text-[var(--teal-d)]" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M15 10l4.553-2.069A1 1 0 0121 8.882v6.236a1 1 0 01-1.447.894L15 14M3 8a2 2 0 012-2h8a2 2 0 012 2v8a2 2 0 01-2 2H5a2 2 0 01-2-2V8z" />
                                      </svg>
                                      <span className="text-[10px] font-semibold text-[var(--teal-d)]">Video</span>
                                    </div>
                                  )}
                                  {/* Nama file */}
                                  <div className="px-1.5 py-1 text-[10px] text-[var(--ink-2)] truncate leading-tight">
                                    {selectedMedia[i]?.name ?? ""}
                                  </div>
                                  {/* Tombol hapus */}
                                  <button
                                    type="button"
                                    onClick={() => handleRemoveMedia(i)}
                                    aria-label={`Hapus media ${i + 1}`}
                                    className="absolute top-1 right-1 w-6 h-6 rounded-full bg-black/60 text-white flex items-center justify-center opacity-0 group-hover:opacity-100 focus:opacity-100 transition-opacity cursor-pointer"
                                  >
                                    <svg className="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M6 18L18 6M6 6l12 12" />
                                    </svg>
                                  </button>
                                </div>
                              ))}
                            </div>
                          )}

                          {/* Tombol Tambah Media */}
                          {selectedMedia.length < MAX_MEDIA && (
                            <label className="border-[1.5px] border-dashed border-[var(--field)] hover:border-[var(--teal)] rounded-[10px] p-4 flex flex-col items-center justify-center text-center cursor-pointer bg-white transition-colors">
                              <svg
                                className="w-6 h-6 text-[var(--ink-2)] mb-1"
                                viewBox="0 0 24 24"
                                fill="none"
                                stroke="currentColor"
                                strokeWidth={1.5}
                                aria-hidden="true"
                              >
                                <path strokeLinecap="round" strokeLinejoin="round" d="M3 16.5v2.25A2.25 2.25 0 005.25 21h13.5A2.25 2.25 0 0021 18.75V16.5m-13.5-9L12 3m0 0l4.5 4.5M12 3v13.5" />
                              </svg>
                              <span className="text-xs text-[var(--ink)] font-bold">
                                {selectedMedia.length === 0 ? "Pilih media dari perangkat" : `Tambah media lagi (${selectedMedia.length}/${MAX_MEDIA})`}
                              </span>
                              <span className="text-[11px] text-[var(--ink-2)] mt-0.5">
                                Foto (JPG/PNG/WEBP ≤3 MB), Video (MP4/MOV ≤30 MB)
                              </span>
                              <input
                                ref={fileInputRef}
                                type="file"
                                accept="image/jpeg,image/png,image/webp,video/mp4,video/quicktime"
                                multiple
                                onChange={handleMediaChange}
                                className="hidden"
                              />
                            </label>
                          )}

                          {selectedMedia.length >= MAX_MEDIA && (
                            <p className="text-[11px] text-[var(--ink-2)] mt-1.5 text-center">
                              Batas {MAX_MEDIA} media tercapai.{" "}
                              <button type="button" onClick={() => handleRemoveMedia(selectedMedia.length - 1)} className="text-[var(--danger)] font-bold hover:underline cursor-pointer">
                                Hapus salah satu
                              </button>{" "}untuk menambah lagi.
                            </p>
                          )}
                        </div>

                        {/* Data Anda (Grid 2x2: nama, kecamatan, nomor HP, email) */}
                        <div className="pt-2">
                          <h3 className="field-label mb-3">Data Anda</h3>
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                            <div>
                              <label htmlFor="user-name" className="block text-xs font-semibold text-[var(--ink-2)] mb-1">
                                Nama lengkap <span className="text-[var(--danger)]">*</span>
                              </label>
                              <input
                                id="user-name"
                                type="text"
                                required
                                value={reporterName}
                                onChange={(e) => setReporterName(e.target.value)}
                                placeholder="Nama Anda"
                                className="field-input"
                              />
                            </div>

                            <div>
                              <label htmlFor="user-area" className="block text-xs font-semibold text-[var(--ink-2)] mb-1">
                                Asal wilayah (kecamatan) <span className="text-[var(--danger)]">*</span>
                              </label>
                              <select
                                id="user-area"
                                value={reporterArea}
                                onChange={(e) => setReporterArea(e.target.value)}
                                className="field-input cursor-pointer"
                              >
                                {[
                                  "Kecamatan Bangkalan",
                                  "Kecamatan Socah",
                                  "Kecamatan Burneh",
                                  "Kecamatan Kamal",
                                  "Kecamatan Arosbaya",
                                  "Kecamatan Klampis",
                                  "Kecamatan Sepulu",
                                  "Kecamatan Tanjungbumi",
                                  "Kecamatan Kokop",
                                  "Kecamatan Kwanyar",
                                  "Kecamatan Labang",
                                  "Kecamatan Tragah",
                                  "Kecamatan Blega",
                                  "Kecamatan Modung",
                                  "Kecamatan Konang",
                                  "Kecamatan Galis",
                                  "Kecamatan Tanah Merah",
                                  "Kecamatan Geger",
                                  "Luar Kabupaten Bangkalan",
                                ].map((k) => (
                                  <option key={k} value={k}>
                                    {k}
                                  </option>
                                ))}
                              </select>
                            </div>

                            <div>
                              <label htmlFor="user-contact" className="block text-xs font-semibold text-[var(--ink-2)] mb-1">
                                Nomor HP / WhatsApp <span className="text-[var(--danger)]">*</span>
                              </label>
                              <input
                                id="user-contact"
                                type="tel"
                                required
                                value={reporterContact}
                                onChange={(e) => setReporterContact(e.target.value)}
                                placeholder="08xxxxxxxxxx"
                                className="field-input"
                              />
                            </div>

                            <div>
                              <label htmlFor="user-email" className="block text-xs font-semibold text-[var(--ink-2)] mb-1">
                                Alamat email <span className="text-[var(--danger)]">*</span>
                              </label>
                              <input
                                id="user-email"
                                type="email"
                                required
                                value={reporterEmail}
                                onChange={(e) => setReporterEmail(e.target.value)}
                                placeholder="email@example.com"
                                className="field-input"
                              />
                            </div>
                          </div>
                        </div>

                        {/* reCAPTCHA Widget */}
                        {recaptchaSiteKey && (
                          <div className="pt-2 flex flex-col items-center sm:items-start">
                            <Script
                              src="https://www.google.com/recaptcha/api.js"
                              strategy="lazyOnload"
                              nonce={nonce}
                            />
                            <div
                              className="g-recaptcha"
                              data-sitekey={recaptchaSiteKey}
                            />
                          </div>
                        )}

                        {/* Tombol Kirim & Catatan Privasi */}
                        <div className="pt-2">
                          <button
                            type="submit"
                            disabled={isSubmitting || optionsLoading}
                            className="btn-teal w-full min-h-[44px]"
                          >
                            {isSubmitting ? "Mengirim laporan..." : "Kirim laporan"}
                          </button>
                          <p className="text-[13px] text-[var(--ink-2)] mt-2.5 text-center sm:text-left">
                            Data Anda hanya terlihat petugas perpustakaan.
                          </p>
                        </div>
                      </div>
                    </div>
                    ) : (
                      <div className="p-6 rounded-[10px] border border-dashed border-[var(--line)] bg-[var(--sage-l)]/20 text-center text-xs sm:text-sm text-[var(--ink-2)]">
                        Silakan pilih <strong className="text-[var(--ink)]">Sarana</strong> atau{" "}
                        <strong className="text-[var(--ink)]">Prasarana</strong> di atas untuk mengisi formulir pengaduan.
                      </div>
                    )}
                  </form>
                )}
              </div>
            )}

            {/* Tab Lacak Tiket */}
            {activeTab === "lacak" && (
              <div className="space-y-6 max-w-xl mx-auto">
                <div>
                  <h2 className="text-xl sm:text-2xl font-bold text-[var(--ink)]">
                    Lacak laporan
                  </h2>
                  <p className="text-xs sm:text-sm text-[var(--ink-2)] mt-1">
                    Masukkan kode tiket resmi untuk memeriksa progres tindak lanjut fasilitas. Contoh kode: <span className="font-mono font-bold text-[var(--teal-d)] whitespace-nowrap">PGD-20261026-A1B2C3</span>.
                  </p>
                </div>

                <div className="flex flex-col sm:flex-row gap-2.5 w-full">
                  <input
                    type="text"
                    value={trackingCode}
                    onChange={(e) => setTrackingCode(e.target.value)}
                    onKeyDown={(e) => e.key === "Enter" && handleSearchTicket()}
                    placeholder="Masukkan kode tiket..."
                    className="field-input font-mono uppercase placeholder:normal-case placeholder:font-sans"
                  />
                  <button
                    type="button"
                    onClick={() => handleSearchTicket()}
                    disabled={isTracking}
                    className="btn-teal sm:w-36 shrink-0 min-h-[44px]"
                  >
                    {isTracking ? "Mencari..." : "Cari tiket"}
                  </button>
                </div>

                {hasSearched && (
                  <div className="pt-6 border-t border-[var(--line)]">
                    {isTracking ? (
                      <p className="text-center py-8 text-xs text-[var(--ink-2)] font-medium">
                        Mengambil data tiket...
                      </p>
                    ) : searchedTicket ? (
                      /* Hasil Lacak Publik: HANYA kode tiket, label status, lokasi, tanggal, alasan tolak, dan stepper */
                      <div className="space-y-6 w-full">
                        <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-[var(--line)]">
                          <div>
                            <span className="text-[11px] uppercase tracking-wider text-[var(--ink-2)] font-mono block">
                              Kode Tiket
                            </span>
                            <span className="font-mono text-xl sm:text-2xl font-bold text-[var(--teal-d)] break-anywhere">
                              {searchedTicket.ticketCode}
                            </span>
                          </div>
                          <div>
                            {(() => {
                              const st = searchedTicket.status as TicketStatus;
                              const badgeClass =
                                st === "baru"
                                  ? "status-badge-baru"
                                  : st === "diproses"
                                  ? "status-badge-diproses"
                                  : st === "selesai"
                                  ? "status-badge-selesai"
                                  : "status-badge-ditolak";
                              const badgeLabel =
                                st === "baru"
                                  ? "Baru"
                                  : st === "diproses"
                                  ? "Diproses"
                                  : st === "selesai"
                                  ? "Selesai"
                                  : "Ditolak";
                              return (
                                <span className={`status-badge ${badgeClass}`}>
                                  {badgeLabel}
                                </span>
                              );
                            })()}
                          </div>
                        </div>

                        {/* Lembar Perjalanan Laporan sesuai status tiket */}
                        <div className="w-full flex justify-center">
                          <ReportStepper
                            status={searchedTicket.status as StepperStatus}
                            className="w-full max-w-full"
                          />
                        </div>

                        {/* Detail Ringkas */}
                        <div className="border border-[var(--line)] rounded-[10px] bg-white p-4 space-y-2 text-xs sm:text-sm">
                          {searchedTicket.sarprasType && (
                            <div className="flex justify-between items-center py-1 border-b border-[var(--line)]/60">
                              <span className="text-[var(--ink-2)]">Jenis pengaduan:</span>
                              <span className="font-bold text-[var(--teal-d)] uppercase text-xs px-2 py-0.5 rounded bg-[var(--teal-l)]">
                                {searchedTicket.sarprasType === "prasarana" ? "Prasarana" : "Sarana"}
                              </span>
                            </div>
                          )}

                          <div className="flex justify-between items-center py-1 border-b border-[var(--line)]/60">
                            <span className="text-[var(--ink-2)]">Lokasi fasilitas:</span>
                            <span className="font-semibold text-[var(--ink)] text-right">
                              {searchedTicket.location}
                            </span>
                          </div>

                          {searchedTicket.handlerName && (
                            <div className="flex justify-between items-center py-1 border-b border-[var(--line)]/60">
                              <span className="text-[var(--ink-2)]">Petugas penangan:</span>
                              <span className="font-semibold text-[var(--ink)] text-right">
                                {searchedTicket.handlerName}
                              </span>
                            </div>
                          )}

                          <div className="flex justify-between items-center py-1 border-b border-[var(--line)]/60">
                            <span className="text-[var(--ink-2)]">Waktu dilaporkan:</span>
                            <span className="font-semibold text-[var(--ink)]">
                              {searchedTicket.createdAt}
                            </span>
                          </div>

                          <div className="flex justify-between items-center py-1">
                            <span className="text-[var(--ink-2)]">Pembaruan terakhir:</span>
                            <span className="font-semibold text-[var(--ink)]">
                              {searchedTicket.updatedAt}
                            </span>
                          </div>

                          {searchedTicket.status === "ditolak" && searchedTicket.rejectionReason && (
                            <div className="mt-3 p-3 rounded-[8px] border border-[var(--danger)] bg-[var(--st-tolak-bg)] text-[var(--st-tolak-fg)] text-xs">
                              <span className="font-bold block mb-1">Alasan penolakan:</span>
                              <p>{searchedTicket.rejectionReason}</p>
                            </div>
                          )}
                        </div>
                      </div>
                    ) : (
                      <div className="text-center py-8">
                        <p className="text-sm font-bold text-[var(--ink)]">
                          Tiket tidak ditemukan
                        </p>
                        <p className="text-xs text-[var(--ink-2)] mt-1 max-w-sm mx-auto">
                          Pastikan kode tiket yang Anda masukkan sudah sesuai.
                        </p>
                      </div>
                    )}
                  </div>
                )}

                {/* Riwayat Laporan Milik User yang Login */}
                {myTickets.length > 0 && (
                  <div className="pt-6 border-t border-[var(--line)] space-y-3">
                    <h3 className="text-xs font-bold uppercase tracking-wider text-[var(--ink-2)]">
                      Laporan Saya ({myTickets.length})
                    </h3>
                    <div className="space-y-2">
                      {myTickets.map((t) => (
                        <button
                          key={t.ticketCode}
                          type="button"
                          onClick={() => {
                            setTrackingCode(t.ticketCode);
                            handleSearchTicket(t.ticketCode);
                          }}
                          className="w-full text-left p-3 rounded-[10px] border border-[var(--line)] bg-white hover:border-[var(--teal)] transition-colors flex flex-wrap items-center justify-between gap-2 cursor-pointer"
                        >
                          <div className="space-y-0.5">
                            <div className="flex items-center gap-2">
                              <span className="font-mono text-xs font-bold text-[var(--teal-d)]">
                                {t.ticketCode}
                              </span>
                              <span className="text-[10px] font-bold uppercase px-1.5 py-0.5 rounded bg-[var(--sage-l)] text-[var(--ink-2)]">
                                {t.sarprasType === "prasarana" ? "Prasarana" : "Sarana"}
                              </span>
                            </div>
                            <p className="text-xs text-[var(--ink-2)]">{t.location}</p>
                          </div>
                          <span className="text-[11px] font-bold uppercase text-[var(--ink)]">
                            {t.status}
                          </span>
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        </section>
      </main>

      {/* ── FOOTER: Strip Punggung Buku (Aset E) lalu Satu Baris Jam Layanan ── */}
      <footer className="mt-auto w-full pt-8 pb-10">
        <div className="max-w-[1120px] w-full mx-auto px-4 sm:px-6 space-y-4">
          {/* Strip punggung buku (Aset E) */}
          <div className="w-full overflow-hidden">
            <BookshelfFooterStrip className="w-full h-14" />
          </div>

          {/* Satu baris jam layanan 13 px --ink-2 */}
          <div className="pt-2 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 text-[13px] text-[var(--ink-2)]">
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
              <span>Senin–Kamis 08.00–15.30 WIB</span>
              <span className="hidden sm:inline">•</span>
              <span>Jumat 08.00–15.00 WIB</span>
              <span className="hidden sm:inline">•</span>
              <span>Sabtu–Minggu libur</span>
            </div>
            <div className="text-[12px] text-[var(--ink-2)]">
              Perpustakaan Daerah Bangkalan
            </div>
          </div>
        </div>
      </footer>

      {/* ── MODAL GANTI KATA SANDI MANDIRI ── */}
      {isPasswordModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-xs"
        >
          <div className="card-v3 w-full max-w-md p-6 bg-white space-y-4 shadow-xl">
            <div className="flex items-start justify-between gap-2">
              <div>
                <h3 className="font-bold text-base text-[var(--ink)]">
                  Ganti kata sandi akun
                </h3>
                <p className="text-xs text-[var(--ink-2)] mt-0.5">
                  {currentUser.fullName} ({currentUser.email})
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIsPasswordModalOpen(false)}
                className="text-[var(--ink-2)] hover:text-[var(--ink)] p-1 rounded-md min-w-[40px] min-h-[40px] flex items-center justify-center cursor-pointer"
                aria-label="Tutup"
              >
                ✕
              </button>
            </div>

            {passError && (
              <div className="p-3 rounded-[8px] border border-[var(--danger)] bg-[var(--st-tolak-bg)] text-[var(--st-tolak-fg)] text-xs font-medium">
                {passError}
              </div>
            )}
            {passSuccess && (
              <div className="p-3 rounded-[8px] border border-[var(--teal)] bg-[var(--teal-l)] text-[var(--teal-d)] text-xs font-medium">
                {passSuccess}
              </div>
            )}

            <form onSubmit={handleChangePasswordSubmit} className="space-y-3.5">
              <div>
                <label className="field-label text-xs">
                  Kata sandi saat ini <span className="text-[var(--danger)]">*</span>
                </label>
                <input
                  type="password"
                  required
                  value={currPass}
                  onChange={(e) => setCurrPass(e.target.value)}
                  placeholder="Masukkan kata sandi saat ini"
                  className="field-input"
                />
              </div>

              <div>
                <label className="field-label text-xs">
                  Kata sandi baru <span className="text-[var(--danger)]">*</span>
                </label>
                <input
                  type="password"
                  required
                  minLength={8}
                  value={newPass}
                  onChange={(e) => setNewPass(e.target.value)}
                  placeholder="Min. 8 karakter (huruf & angka)"
                  className="field-input"
                />
              </div>

              <div>
                <label className="field-label text-xs">
                  Konfirmasi kata sandi baru <span className="text-[var(--danger)]">*</span>
                </label>
                <input
                  type="password"
                  required
                  minLength={8}
                  value={confPass}
                  onChange={(e) => setConfPass(e.target.value)}
                  placeholder="Ulangi kata sandi baru"
                  className="field-input"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setIsPasswordModalOpen(false)}
                  className="btn-ghost text-xs py-2 px-4"
                >
                  Tutup
                </button>
                <button
                  type="submit"
                  disabled={isChangingPass}
                  className="btn-teal text-xs py-2 px-4"
                >
                  {isChangingPass ? "Menyimpan..." : "Simpan sandi"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
