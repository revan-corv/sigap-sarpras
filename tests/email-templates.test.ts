/**
 * email-templates.test.ts — Unit tests untuk template email SIGAP
 *
 * Menguji:
 * - Output buildEmailSelesai, buildEmailDiproses, buildEmailDitolak
 * - HTML escaping (XSS prevention): karakter berbahaya di-escape
 * - Tidak mengandung data hardcoded sensitif
 * - Struktur dasar: ada subject yang sesuai, ada kode tiket, ada nama pelapor
 */

import { describe, it, expect } from "vitest";
import {
  buildEmailSelesai,
  buildEmailDiproses,
  buildEmailDitolak,
} from "../src/lib/email-templates";

const baseParams = {
  ticketCode: "PGD-20261028-A1B2C3",
  reporterName: "Siti Rahayu",
  locationLabel: "Gedung Utama — Lantai 2",
  siteUrl: "https://sigap.bangkalan.go.id",
};

// ─────────────────────────────────────────
// buildEmailSelesai
// ─────────────────────────────────────────
describe("buildEmailSelesai", () => {
  it("menghasilkan string HTML (bukan kosong)", () => {
    const html = buildEmailSelesai(baseParams);
    expect(typeof html).toBe("string");
    expect(html.length).toBeGreaterThan(100);
  });

  it("mengandung kode tiket", () => {
    const html = buildEmailSelesai(baseParams);
    expect(html).toContain("PGD-20261028-A1B2C3");
  });

  it("mengandung nama pelapor (di-escape)", () => {
    const html = buildEmailSelesai(baseParams);
    expect(html).toContain("Siti Rahayu");
  });

  it("mengandung nama lokasi (di-escape)", () => {
    const html = buildEmailSelesai(baseParams);
    expect(html).toContain("Gedung Utama");
  });

  it("mengandung link lacak tiket", () => {
    const html = buildEmailSelesai(baseParams);
    expect(html).toContain("sigap.bangkalan.go.id");
  });

  it("mengandung kata kunci status selesai", () => {
    const html = buildEmailSelesai(baseParams);
    expect(html.toLowerCase()).toContain("selesai");
  });

  it("meng-escape karakter HTML berbahaya di nama pelapor (XSS)", () => {
    const html = buildEmailSelesai({
      ...baseParams,
      reporterName: '<script>alert("xss")</script>',
    });
    expect(html).not.toContain("<script>");
    expect(html).toContain("&lt;script&gt;");
  });

  it("meng-escape karakter HTML berbahaya di lokasi (XSS)", () => {
    const html = buildEmailSelesai({
      ...baseParams,
      locationLabel: '<img src=x onerror="alert(1)">',
    });
    expect(html).not.toContain("<img");
    expect(html).toContain("&lt;img");
  });

  it("menghasilkan HTML valid (tag <!DOCTYPE html> dan </html>)", () => {
    const html = buildEmailSelesai(baseParams);
    expect(html).toContain("<!DOCTYPE html>");
    expect(html).toContain("</html>");
  });

  it("tidak menampilkan gambar foto perbaikan jika photoUrl tidak disediakan", () => {
    const html = buildEmailSelesai(baseParams);
    expect(html).not.toContain("Foto Bukti Hasil Perbaikan");
  });

  it("menampilkan gambar foto perbaikan jika photoUrl valid diberikan", () => {
    const photoUrl = "https://example.com/storage/bukti/selesai-123.jpg";
    const html = buildEmailSelesai({
      ...baseParams,
      photoUrl,
    });
    expect(html).toContain("Foto Bukti Hasil Perbaikan");
    expect(html).toContain(photoUrl);
    expect(html).toContain('<img src="https://example.com/storage/bukti/selesai-123.jpg"');
  });

  it("meng-escape karakter HTML pada photoUrl (XSS prevention)", () => {
    const maliciousUrl = 'https://example.com/photo.jpg" onmouseover="alert(1)';
    const html = buildEmailSelesai({
      ...baseParams,
      photoUrl: maliciousUrl,
    });
    expect(html).not.toContain('onmouseover="alert(1)"');
    expect(html).toContain('&quot;');
  });

  it("tidak mengandung string JavaScript inline (no event handlers)", () => {
    const html = buildEmailSelesai(baseParams);
    // Email tidak boleh punya event handlers inline
    expect(html).not.toMatch(/\bonerror\b/);
    expect(html).not.toMatch(/\bonclick\b/);
    expect(html).not.toMatch(/<script/i);
  });
});

// ─────────────────────────────────────────
// buildEmailDiproses
// ─────────────────────────────────────────
describe("buildEmailDiproses", () => {
  it("menghasilkan string HTML non-kosong", () => {
    const html = buildEmailDiproses(baseParams);
    expect(html.length).toBeGreaterThan(100);
  });

  it("mengandung kode tiket dan nama pelapor", () => {
    const html = buildEmailDiproses(baseParams);
    expect(html).toContain("PGD-20261028-A1B2C3");
    expect(html).toContain("Siti Rahayu");
  });

  it("mengandung kata kunci status diproses", () => {
    const html = buildEmailDiproses(baseParams);
    expect(html.toLowerCase()).toContain("diproses");
  });

  it("meng-escape karakter HTML berbahaya di nama pelapor", () => {
    const html = buildEmailDiproses({
      ...baseParams,
      reporterName: '"><svg onload=alert(1)>',
    });
    expect(html).not.toContain("<svg");
    expect(html).toContain("&lt;svg");
  });

  it("tidak mengandung inline JavaScript", () => {
    const html = buildEmailDiproses(baseParams);
    expect(html).not.toMatch(/<script/i);
    expect(html).not.toMatch(/\bonload\b/);
  });
});

// ─────────────────────────────────────────
// buildEmailDitolak
// ─────────────────────────────────────────
describe("buildEmailDitolak", () => {
  const ditolakParams = {
    ...baseParams,
    rejectionReason: "Kerusakan di luar wilayah tanggung jawab perpustakaan.",
  };

  it("menghasilkan string HTML non-kosong", () => {
    const html = buildEmailDitolak(ditolakParams);
    expect(html.length).toBeGreaterThan(100);
  });

  it("mengandung kode tiket dan nama pelapor", () => {
    const html = buildEmailDitolak(ditolakParams);
    expect(html).toContain("PGD-20261028-A1B2C3");
    expect(html).toContain("Siti Rahayu");
  });

  it("mengandung kata kunci status ditolak", () => {
    const html = buildEmailDitolak(ditolakParams);
    expect(html.toLowerCase()).toContain("ditolak");
  });

  it("mengandung alasan penolakan", () => {
    const html = buildEmailDitolak(ditolakParams);
    expect(html).toContain("di luar wilayah tanggung jawab");
  });

  it("meng-escape HTML berbahaya di alasan penolakan (XSS)", () => {
    const html = buildEmailDitolak({
      ...ditolakParams,
      rejectionReason: '<a href="javascript:void(0)">click here</a>',
    });
    expect(html).not.toContain("<a href=\"javascript");
    expect(html).toContain("&lt;a href=");
  });

  it("tidak mengandung inline JavaScript", () => {
    const html = buildEmailDitolak(ditolakParams);
    expect(html).not.toMatch(/<script/i);
  });

  it("link CTA mengarah ke halaman laporan baru (#lapor)", () => {
    const html = buildEmailDitolak(ditolakParams);
    expect(html).toContain("#lapor");
  });
});

// ─────────────────────────────────────────
// Tidak ada data sensitif hardcoded
// ─────────────────────────────────────────
describe("Template email — tidak ada data sensitif hardcoded", () => {
  it("buildEmailSelesai tidak mengandung API key pattern (eyJ / sk_)", () => {
    const html = buildEmailSelesai(baseParams);
    expect(html).not.toMatch(/eyJ[A-Za-z0-9]/);
    expect(html).not.toMatch(/sk_[a-zA-Z0-9]/);
  });

  it("buildEmailDiproses tidak mengandung API key pattern", () => {
    const html = buildEmailDiproses(baseParams);
    expect(html).not.toMatch(/eyJ[A-Za-z0-9]/);
  });
});

