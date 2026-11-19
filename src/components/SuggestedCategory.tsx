"use client";

import { useEffect, useState } from "react";
import { MODEL_LABEL_TO_CATEGORY_NAME } from "@/lib/classifier/mapping";

export interface CategoryOption {
  id: number;
  name: string;
}

export interface SuggestedCategoryProps {
  description: string;
  categories: CategoryOption[];
  selectedCategoryId: number | null;
  onSelectCategory: (categoryId: number) => void;
}

interface SuggestionItem {
  rank: number;
  label: string;
  categoryName: string;
  categoryId: number | null;
}

export function SuggestedCategory({
  description,
  categories,
  selectedCategoryId,
  onSelectCategory,
}: SuggestedCategoryProps) {
  const [loading, setLoading] = useState<boolean>(false);
  const [suggestions, setSuggestions] = useState<SuggestionItem[]>([]);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let isCancelled = false;

    const cleanText = description?.trim();
    if (!cleanText) {
      return;
    }

    async function fetchSuggestions() {
      setLoading(true);
      setError(null);

      try {
        const res = await fetch("/api/suggest-category", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ text: description }),
        });

        if (!res.ok) {
          throw new Error("Gagal mengambil saran kategori.");
        }

        const data: {
          suggestions: string[];
          mappedSuggestions?: string[];
          modelVersion: string;
        } = await res.json();

        if (isCancelled) return;

        const rawList = data.suggestions || [];
        const items: SuggestionItem[] = rawList.map((rawLabel, index) => {
          // Petakan label model (mis. 'AC') ke nama kategori database (mis. 'AC / pendingin')
          const mappedName =
            MODEL_LABEL_TO_CATEGORY_NAME[rawLabel] || rawLabel;

          // Cari ID kategori dari database yang sesuai
          const matchedCategory = categories.find(
            (c) =>
              c.name.trim().toLowerCase() === mappedName.trim().toLowerCase() ||
              c.name.trim().toLowerCase() === rawLabel.trim().toLowerCase()
          );

          return {
            rank: index + 1,
            label: rawLabel,
            categoryName: mappedName,
            categoryId: matchedCategory ? matchedCategory.id : null,
          };
        });

        setSuggestions(items);
      } catch (err) {
        if (!isCancelled) {
          setError(
            err instanceof Error ? err.message : "Gagal memuat saran kategori."
          );
        }
      } finally {
        if (!isCancelled) {
          setLoading(false);
        }
      }
    }

    fetchSuggestions();

    return () => {
      isCancelled = true;
    };
  }, [description, categories]);

  if (loading) {
    return (
      <div className="p-3 rounded-[8px] bg-[var(--cream)] border border-[var(--sand)] text-xs text-[var(--ink-2)] flex items-center gap-2 animate-pulse">
        <svg
          className="w-4 h-4 text-[var(--teal)] animate-spin"
          viewBox="0 0 24 24"
          fill="none"
        >
          <circle
            className="opacity-25"
            cx="12"
            cy="12"
            r="10"
            stroke="currentColor"
            strokeWidth="4"
          />
          <path
            className="opacity-75"
            fill="currentColor"
            d="M4 12a8 8 0 018-8v4a4 4 0 00-4 4H4z"
          />
        </svg>
        <span>Menganalisis teks keluhan untuk saran kategori...</span>
      </div>
    );
  }

  if (error || suggestions.length === 0) {
    return null;
  }

  return (
    <div className="p-3 rounded-[8px] bg-[var(--cream)] border border-[var(--sand)] flex flex-col gap-2">
      <div className="flex items-center justify-between">
        <span className="text-[11px] font-semibold text-[var(--ink)] flex items-center gap-1.5">
          <svg
            className="w-3.5 h-3.5 text-[var(--teal)]"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <path d="M12 2v4M12 18v4M4.93 4.93l2.83 2.83M16.24 16.24l2.83 2.83M2 12h4M18 12h4M4.93 19.07l2.83-2.83M16.24 7.76l2.83-2.83" />
          </svg>
          Saran kategori otomatis
        </span>
        <span className="text-[10px] text-[var(--ink-2)] italic">
          Berdasarkan teks keluhan
        </span>
      </div>

      <div className="flex flex-wrap gap-1.5">
        {suggestions.map((item) => {
          const isSelected =
            item.categoryId !== null && selectedCategoryId === item.categoryId;

          return (
            <button
              key={item.label}
              type="button"
              disabled={item.categoryId === null}
              onClick={() => {
                if (item.categoryId !== null) {
                  onSelectCategory(item.categoryId);
                }
              }}
              title={
                item.categoryId === null
                  ? "Kategori ini tidak ditemukan di daftar kategori aktif"
                  : `Pilih saran #${item.rank}: ${item.categoryName}`
              }
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-[6px] text-xs font-medium border transition-colors cursor-pointer ${
                isSelected
                  ? "bg-[var(--teal)] text-white border-[var(--teal)] shadow-sm"
                  : "bg-white text-[var(--ink)] border-[var(--sand)] hover:bg-[var(--cream-2)] hover:border-[var(--teal)]"
              } ${item.categoryId === null ? "opacity-50 cursor-not-allowed" : ""}`}
            >
              <span
                className={`w-4 h-4 rounded-full text-[10px] font-bold flex items-center justify-center ${
                  isSelected
                    ? "bg-white text-[var(--teal)]"
                    : "bg-[var(--sand)] text-[var(--ink)]"
                }`}
              >
                #{item.rank}
              </span>
              <span>{item.categoryName}</span>
              {isSelected && (
                <svg
                  className="w-3.5 h-3.5 text-white"
                  viewBox="0 0 20 20"
                  fill="currentColor"
                >
                  <path
                    fillRule="evenodd"
                    d="M16.707 5.293a1 1 0 010 1.414l-8 8a1 1 0 01-1.414 0l-4-4a1 1 0 011.414-1.414L8 12.586l7.293-7.293a1 1 0 011.414 0z"
                    clipRule="evenodd"
                  />
                </svg>
              )}
            </button>
          );
        })}
      </div>

      <p className="text-[10px] text-[var(--ink-2)]">
        *Klik salah satu saran di atas untuk memilih kategori. Perubahan hanya tersimpan setelah Anda menekan tombol simpan di bawah.
      </p>
    </div>
  );
}
