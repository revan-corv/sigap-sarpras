import React from "react";
import { CheckIcon } from "./library-assets";

export type StepperStatus = "hero-example" | "baru" | "diproses" | "selesai" | "ditolak";

interface ReportStepperProps {
  status?: StepperStatus;
  caption?: string;
  className?: string;
}

export function ReportStepper({
  status = "hero-example",
  caption,
  className = "",
}: ReportStepperProps) {
  // Tentukan state masing-masing tahap berdasarkan aturan keadaan:
  // lewat = terisi + centang; sekarang = terisi + halo; berikutnya = lingkaran putus-putus
  const isHero = status === "hero-example";
  const isBaru = status === "baru";
  const isDiproses = isHero || status === "diproses";
  const isSelesai = status === "selesai";
  const isDitolak = status === "ditolak";

  const defaultCaption = isHero
    ? "Contoh: laporan sedang diproses. Warna berpindah di setiap tahap dan dikabari lewat email."
    : isBaru
    ? "Laporan telah diterima sistem dan menunggu verifikasi petugas."
    : isDiproses
    ? "Laporan sedang dalam penanganan teknisi sarana dan prasarana."
    : isSelesai
    ? "Fasilitas telah selesai diperbaiki dan siap digunakan kembali."
    : "Laporan tidak dapat ditindaklanjuti sesuai alasan tertera.";

  return (
    <div
      className={`bg-[var(--card)] border-[1.5px] border-dashed border-[var(--sage)] rounded-[12px] p-[14px_18px] max-w-[507px] w-full not-italic ${className}`}
    >
      <div className="font-mono text-[13px] font-bold tracking-[0.06em] text-[var(--ink-2)] uppercase mb-3">
        LEMBAR PERJALANAN LAPORAN
      </div>

      <div className="flex items-center justify-between gap-1 sm:gap-2">
        {/* Tahap 1: Diterima */}
        <div className="flex flex-col items-center gap-1 shrink-0">
          {isBaru ? (
            <div
              className="w-6 h-6 rounded-full bg-[var(--apricot)] flex items-center justify-center shrink-0"
              style={{ boxShadow: "0 0 0 5px var(--st-baru-bg)" }}
            >
              <span className="w-2 h-2 rounded-full bg-[var(--st-baru-fg)]" />
            </div>
          ) : (
            <div className="w-6 h-6 rounded-full bg-[var(--apricot)] flex items-center justify-center shrink-0">
              <CheckIcon className="w-3 h-3" />
            </div>
          )}
          <span className="text-xs font-bold text-[var(--st-baru-fg)]">Diterima</span>
        </div>

        {/* Penghubung 1 -> 2 */}
        <div className="flex-1 h-[3px] mx-1 relative flex items-center">
          {isDiproses || isSelesai || isDitolak ? (
            <div className="w-full h-full bg-[var(--apricot)] rounded-full" />
          ) : (
            <div className="w-full border-t-[3px] border-dashed border-[var(--sage)]" />
          )}
        </div>

        {/* Tahap 2: Diproses */}
        <div className="flex flex-col items-center gap-1 shrink-0">
          {isBaru ? (
            <div className="w-6 h-6 rounded-full border-[2.5px] border-dashed border-[var(--blue)] bg-transparent flex items-center justify-center shrink-0" />
          ) : isDiproses ? (
            <div
              className="w-6 h-6 rounded-full bg-[var(--blue)] flex items-center justify-center shrink-0"
              style={{ boxShadow: "0 0 0 5px var(--st-proses-bg)" }}
            >
              <span className="w-2 h-2 rounded-full bg-[var(--st-proses-fg)]" />
            </div>
          ) : (
            <div className="w-6 h-6 rounded-full bg-[var(--blue)] flex items-center justify-center shrink-0">
              <svg width="12" height="12" viewBox="0 0 12 12" aria-hidden="true">
                <path
                  d="M2.5 6.5L5 9L9.5 3.5"
                  fill="none"
                  stroke="#FFFFFF"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
            </div>
          )}
          <span
            className={`text-xs ${
              isDiproses
                ? "font-bold text-[var(--st-proses-fg)]"
                : isSelesai || isDitolak
                ? "font-bold text-[var(--st-proses-fg)]"
                : "font-semibold text-[var(--ink-2)]"
            }`}
          >
            Diproses
          </span>
        </div>

        {/* Penghubung 2 -> 3 */}
        <div className="flex-1 h-[3px] mx-1 relative flex items-center">
          {isSelesai ? (
            <div className="w-full h-full bg-[var(--blue)] rounded-full" />
          ) : isDitolak ? (
            <div className="w-full h-full bg-[var(--terra)] rounded-full" />
          ) : (
            <div className="w-full border-t-[3px] border-dashed border-[var(--sage)]" />
          )}
        </div>

        {/* Tahap 3: Selesai / Ditolak */}
        <div className="flex flex-col items-center gap-1 shrink-0">
          {isDitolak ? (
            <>
              <div
                className="w-6 h-6 rounded-full bg-[var(--terra)] flex items-center justify-center shrink-0 text-white font-bold text-xs"
                style={{ boxShadow: "0 0 0 5px var(--st-tolak-bg)" }}
              >
                ✕
              </div>
              <span className="text-xs font-bold text-[var(--st-tolak-fg)]">Ditolak</span>
            </>
          ) : isSelesai ? (
            <>
              <div
                className="w-6 h-6 rounded-full bg-[var(--teal)] flex items-center justify-center shrink-0"
                style={{ boxShadow: "0 0 0 5px var(--st-selesai-bg)" }}
              >
                <svg width="12" height="12" viewBox="0 0 12 12" aria-hidden="true">
                  <path
                    d="M2.5 6.5L5 9L9.5 3.5"
                    fill="none"
                    stroke="#FFFFFF"
                    strokeWidth="2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                </svg>
              </div>
              <span className="text-xs font-bold text-[var(--st-selesai-fg)]">Selesai</span>
            </>
          ) : (
            <>
              <div className="w-6 h-6 rounded-full border-[2.5px] border-dashed border-[var(--teal)] bg-transparent flex items-center justify-center shrink-0" />
              <span className="text-xs font-semibold text-[var(--ink-2)]">Selesai</span>
            </>
          )}
        </div>
      </div>

      <p className="text-[13px] text-[var(--ink-2)] mt-3 leading-normal">
        {caption || defaultCaption}
      </p>
    </div>
  );
}
