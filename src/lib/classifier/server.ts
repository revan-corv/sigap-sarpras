import "server-only";
import { createClassifier, type ClassifierModel } from "./classifier";
import modelData from "./model.json";
import {
  MODEL_LABEL_TO_CATEGORY_NAME,
  CATEGORY_NAME_TO_MODEL_LABEL,
  type ModelLabel,
} from "./mapping";

// Inisialisasi model classifier tunggal di sisi server
const model = modelData as unknown as ClassifierModel;
export const classifier = createClassifier(model);

export interface CategorySuggestionResponse {
  suggestions: [string, string]; // Label asli dari model: e.g. ["AC", "WiFi"]
  mappedSuggestions: [string, string]; // Nama kategori di database: e.g. ["AC / pendingin", "WiFi / internet"]
  modelVersion: string;
}

/**
 * Prediksi 2 saran kategori teratas berdasarkan teks keluhan.
 * CATATAN KEAMANAN: Jangan mencatat teks keluhan ke log mana pun.
 */
export function getTop2Suggestions(text: string): CategorySuggestionResponse {
  const raw = classifier.suggestTop2(text);
  const mapped: [string, string] = [
    MODEL_LABEL_TO_CATEGORY_NAME[raw[0]] ?? raw[0],
    MODEL_LABEL_TO_CATEGORY_NAME[raw[1]] ?? raw[1],
  ];

  return {
    suggestions: raw,
    mappedSuggestions: mapped,
    modelVersion: classifier.modelVersion,
  };
}

/**
 * Hitung apakah kategori akhir yang ditetapkan petugas cocok dengan saran teratas (#1).
 * Dijalankan murni di sisi server untuk integritas data.
 */
export function isSuggestionHit(
  finalCategoryName: string | null | undefined,
  top1ModelLabelOrMapped: string | null | undefined
): boolean {
  if (!finalCategoryName || !top1ModelLabelOrMapped) return false;

  const normalizedFinal = finalCategoryName.trim().toLowerCase();
  const normalizedTop1 = top1ModelLabelOrMapped.trim().toLowerCase();

  // Cek kecocokan langsung dengan label model
  if (normalizedFinal === normalizedTop1) return true;

  // Cek kecocokan dengan pemetaan nama kategori
  const mappedName = MODEL_LABEL_TO_CATEGORY_NAME[top1ModelLabelOrMapped];
  if (mappedName && normalizedFinal === mappedName.toLowerCase()) return true;

  // Cek apakah finalCategoryName dipetakan ke top1ModelLabelOrMapped
  const mappedModel = CATEGORY_NAME_TO_MODEL_LABEL[finalCategoryName];
  if (mappedModel && mappedModel.toLowerCase() === normalizedTop1) return true;

  return false;
}

export {
  MODEL_LABEL_TO_CATEGORY_NAME,
  CATEGORY_NAME_TO_MODEL_LABEL,
  type ModelLabel,
};
