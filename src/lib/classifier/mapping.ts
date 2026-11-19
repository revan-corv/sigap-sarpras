/**
 * mapping.ts — Konstanta pemetaan label model ML ke kategori di database SIGAP SARPRAS.
 *
 * File ini aman di-import oleh server maupun client (tidak memuat model.json).
 *
 * Sesuai data seed.sql:
 * - 'AC' -> 'AC / pendingin'
 * - 'Toilet' -> 'Toilet & kebersihan'
 * - 'WiFi' -> 'WiFi / internet'
 * - 'Meja-Kursi' -> 'Meja & kursi'
 * - 'Penerangan' -> 'Penerangan'
 * - 'Lainnya' -> 'Lainnya'
 */

export const MODEL_LABELS = [
  "AC",
  "Lainnya",
  "Meja-Kursi",
  "Penerangan",
  "Toilet",
  "WiFi",
] as const;

export type ModelLabel = (typeof MODEL_LABELS)[number];

export const MODEL_LABEL_TO_CATEGORY_NAME: Record<string, string> = {
  AC: "AC / pendingin",
  Toilet: "Toilet & kebersihan",
  WiFi: "WiFi / internet",
  "Meja-Kursi": "Meja & kursi",
  Penerangan: "Penerangan",
  Lainnya: "Lainnya",
};

export const CATEGORY_NAME_TO_MODEL_LABEL: Record<string, string> = {
  "AC / pendingin": "AC",
  "Toilet & kebersihan": "Toilet",
  "WiFi / internet": "WiFi",
  "Meja & kursi": "Meja-Kursi",
  Penerangan: "Penerangan",
  Lainnya: "Lainnya",
};
