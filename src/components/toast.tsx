"use client";

/**
 * Toast - Notifikasi pop-up dengan auto-close dan animasi slide.
 *
 * Props:
 *   message  : teks notifikasi
 *   type     : "success" | "error"
 *   onClose  : dipanggil saat toast ditutup (manual atau otomatis)
 *   duration : lama tampil dalam ms (default 4000)
 */

import React, { useEffect, useRef } from "react";

interface ToastProps {
  message: string;
  type: "success" | "error";
  onClose: () => void;
  duration?: number;
}

export function Toast({ message, type, onClose, duration = 4000 }: ToastProps) {
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    timerRef.current = setTimeout(onClose, duration);
    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, [onClose, duration]);

  const isSuccess = type === "success";

  return (
    <div
      role="alert"
      aria-live="assertive"
      className={`fixed bottom-5 right-5 z-[9999] flex items-start gap-3 max-w-sm w-full px-4 py-3.5 rounded-[12px] shadow-xl border animate-slide-in-right ${
        isSuccess
          ? "bg-[var(--st-selesai-bg)] border-[var(--teal)] text-[var(--st-selesai-fg)]"
          : "bg-[var(--st-tolak-bg)] border-[var(--danger)] text-[var(--st-tolak-fg)]"
      }`}
    >
      {/* Icon */}
      <div className="flex-shrink-0 mt-0.5">
        {isSuccess ? (
          <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
          </svg>
        ) : (
          <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
          </svg>
        )}
      </div>

      {/* Pesan */}
      <p className="flex-1 text-xs sm:text-sm font-medium leading-snug">{message}</p>

      {/* Tombol tutup manual */}
      <button
        type="button"
        onClick={onClose}
        aria-label="Tutup notifikasi"
        className="flex-shrink-0 p-1 rounded hover:opacity-70 transition-opacity cursor-pointer"
      >
        <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M6 18L18 6M6 6l12 12" />
        </svg>
      </button>

      {/* Progress bar timer */}
      <span
        className={`absolute bottom-0 left-0 h-[3px] rounded-b-[12px] ${isSuccess ? "bg-[var(--teal)]" : "bg-[var(--danger)]"}`}
        style={{ animation: `toast-shrink ${duration}ms linear forwards` }}
      />
    </div>
  );
}

/**
 * ToastContainer - Wrapper yang mengelola antrian toast.
 * Gunakan hook useToast() untuk menampilkan toast dari komponen mana pun.
 */
export interface ToastItem {
  id: string;
  message: string;
  type: "success" | "error";
}
