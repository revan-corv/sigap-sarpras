/**
 * suggest-category.test.ts — Unit tests Fitur Saran Kategori Otomatis
 *
 * Menguji:
 * 1. Classifier server:
 *    - "ac nya mati kak panas banget" -> AC
 *    - "wiffi lemot" -> WiFi
 *    - "kursi patah" -> Meja-Kursi
 * 2. Pemetaan label model ke kategori database
 * 3. Logika server-side suggestion hit (isSuggestionHit)
 * 4. Endpoint POST /api/suggest-category:
 *    - 401 jika belum login (tanpa sesi staff)
 *    - 400 jika input tidak valid (kosong, null, melebihi 1000 karakter)
 *    - 200 jika input valid dan user terautentikasi
 */

import { describe, it, expect, vi, beforeEach } from "vitest";
import { POST } from "../src/app/api/suggest-category/route";
import {
  getTop2Suggestions,
  isSuggestionHit,
} from "../src/lib/classifier/server";
import {
  MODEL_LABEL_TO_CATEGORY_NAME,
  CATEGORY_NAME_TO_MODEL_LABEL,
} from "../src/lib/classifier/mapping";
import * as authModule from "../src/lib/auth";
import { NextRequest } from "next/server";

describe("Classifier Model & Suggestions", () => {
  it("menyarankan AC untuk keluhan 'ac nya mati kak panas banget'", () => {
    const result = getTop2Suggestions("ac nya mati kak panas banget");
    expect(result.suggestions[0]).toBe("AC");
    expect(result.mappedSuggestions[0]).toBe("AC / pendingin");
    expect(result.modelVersion).toBe("tfidf-lr-v1");
  });

  it("menyarankan WiFi untuk keluhan 'wiffi lemot'", () => {
    const result = getTop2Suggestions("wiffi lemot");
    expect(result.suggestions[0]).toBe("WiFi");
    expect(result.mappedSuggestions[0]).toBe("WiFi / internet");
  });

  it("menyarankan Meja-Kursi untuk keluhan 'kursi patah'", () => {
    const result = getTop2Suggestions("kursi patah");
    expect(result.suggestions[0]).toBe("Meja-Kursi");
    expect(result.mappedSuggestions[0]).toBe("Meja & kursi");
  });

  it("selalu mengembalikan tepat 2 saran teratas", () => {
    const result = getTop2Suggestions("buku perpustakaan");
    expect(result.suggestions).toHaveLength(2);
    expect(result.mappedSuggestions).toHaveLength(2);
  });
});

describe("Category Mapping", () => {
  it("memetakan seluruh 6 label model ke nama kategori database dengan benar", () => {
    expect(MODEL_LABEL_TO_CATEGORY_NAME["AC"]).toBe("AC / pendingin");
    expect(MODEL_LABEL_TO_CATEGORY_NAME["Toilet"]).toBe("Toilet & kebersihan");
    expect(MODEL_LABEL_TO_CATEGORY_NAME["WiFi"]).toBe("WiFi / internet");
    expect(MODEL_LABEL_TO_CATEGORY_NAME["Meja-Kursi"]).toBe("Meja & kursi");
    expect(MODEL_LABEL_TO_CATEGORY_NAME["Penerangan"]).toBe("Penerangan");
    expect(MODEL_LABEL_TO_CATEGORY_NAME["Lainnya"]).toBe("Lainnya");
  });

  it("pemetaan balik kategori database ke label model konsisten", () => {
    for (const [label, catName] of Object.entries(MODEL_LABEL_TO_CATEGORY_NAME)) {
      expect(CATEGORY_NAME_TO_MODEL_LABEL[catName]).toBe(label);
    }
  });
});

describe("isSuggestionHit (Server-side Hit Calculation)", () => {
  it("menghasilkan true jika kategori akhir cocok dengan saran #1 (nama kategori atau label)", () => {
    // Model menyarankan AC (AC / pendingin), petugas memilih "AC / pendingin"
    expect(isSuggestionHit("AC / pendingin", "AC")).toBe(true);
    expect(isSuggestionHit("WiFi / internet", "WiFi")).toBe(true);
    expect(isSuggestionHit("Meja & kursi", "Meja-Kursi")).toBe(true);
    expect(isSuggestionHit("Toilet & kebersihan", "Toilet")).toBe(true);
    expect(isSuggestionHit("Penerangan", "Penerangan")).toBe(true);
    expect(isSuggestionHit("Lainnya", "Lainnya")).toBe(true);
  });

  it("toleran terhadap perbedaan huruf besar/kecil dan spasi ekstra", () => {
    expect(isSuggestionHit("  ac / pendingin  ", "AC")).toBe(true);
    expect(isSuggestionHit("ac", "AC")).toBe(true);
  });

  it("menghasilkan false jika kategori akhir berbeda dari saran #1", () => {
    // Model menyarankan AC, tapi petugas memilih Toilet & kebersihan
    expect(isSuggestionHit("Toilet & kebersihan", "AC")).toBe(false);
    expect(isSuggestionHit("Meja & kursi", "WiFi")).toBe(false);
  });

  it("menghasilkan false jika kategori atau saran kosong/null", () => {
    expect(isSuggestionHit(null, "AC")).toBe(false);
    expect(isSuggestionHit("AC / pendingin", null)).toBe(false);
    expect(isSuggestionHit("", "")).toBe(false);
  });
});

describe("POST /api/suggest-category Endpoint", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  function createRequest(body: unknown): NextRequest {
    return new NextRequest("http://localhost:3000/api/suggest-category", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
  }

  it("menolak permintaan (401) jika belum login sebagai petugas", async () => {
    vi.spyOn(authModule, "getStaffSession").mockResolvedValue(null);

    const req = createRequest({ text: "ac bocor dan menetes air" });
    const res = await POST(req);

    expect(res.status).toBe(401);
    const data = await res.json();
    expect(data.error).toContain("Akses ditolak");
  });

  it("menolak permintaan (400) jika teks kosong", async () => {
    vi.spyOn(authModule, "getStaffSession").mockResolvedValue({
      id: "staff-uuid-1",
      email: "petugas@perpus.bangkalan.go.id",
      fullName: "Petugas Uji",
      role: "petugas",
    });

    const req = createRequest({ text: "   " });
    const res = await POST(req);

    expect(res.status).toBe(400);
    const data = await res.json();
    expect(data.error).toBeDefined();
  });

  it("menolak permintaan (400) jika field text tidak ada", async () => {
    vi.spyOn(authModule, "getStaffSession").mockResolvedValue({
      id: "staff-uuid-1",
      email: "petugas@perpus.bangkalan.go.id",
      fullName: "Petugas Uji",
      role: "petugas",
    });

    const req = createRequest({});
    const res = await POST(req);

    expect(res.status).toBe(400);
    const data = await res.json();
    expect(data.error).toBeDefined();
  });

  it("menolak permintaan (400) jika teks melebihi 1000 karakter", async () => {
    vi.spyOn(authModule, "getStaffSession").mockResolvedValue({
      id: "staff-uuid-1",
      email: "petugas@perpus.bangkalan.go.id",
      fullName: "Petugas Uji",
      role: "petugas",
    });

    const longText = "a".repeat(1001);
    const req = createRequest({ text: longText });
    const res = await POST(req);

    expect(res.status).toBe(400);
    const data = await res.json();
    expect(data.error).toContain("1000");
  });

  it("mengembalikan status 200 dan 2 saran jika input valid dan pengguna login", async () => {
    vi.spyOn(authModule, "getStaffSession").mockResolvedValue({
      id: "staff-uuid-1",
      email: "petugas@perpus.bangkalan.go.id",
      fullName: "Petugas Uji",
      role: "petugas",
    });

    const req = createRequest({ text: "ac nya mati kak panas banget" });
    const res = await POST(req);

    expect(res.status).toBe(200);
    const data = await res.json();
    expect(data.suggestions).toBeDefined();
    expect(data.suggestions).toHaveLength(2);
    expect(data.suggestions[0]).toBe("AC");
    expect(data.mappedSuggestions[0]).toBe("AC / pendingin");
    expect(data.modelVersion).toBe("tfidf-lr-v1");
  });
});
