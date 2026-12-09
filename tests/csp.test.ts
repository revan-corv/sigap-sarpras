import { describe, it, expect } from "vitest";
import { generateCsp } from "../src/proxy";

describe("Content-Security-Policy (CSP) dengan Nonce", () => {
  it("menghasilkan CSP yang memuat nonce dinamis", () => {
    const nonce = "dGVzdC1ub25jZQ==";
    const csp = generateCsp(nonce, false);

    expect(csp).toContain(`'nonce-${nonce}'`);
    expect(csp).toContain("default-src 'self'");
    expect(csp).toContain("script-src 'self'");
    expect(csp).toContain("'strict-dynamic'");
  });

  it("mengizinkan skrip dan frame resmi Google reCAPTCHA", () => {
    const csp = generateCsp("nonce123", false);

    expect(csp).toContain("https://www.google.com/recaptcha/");
    expect(csp).toContain("https://www.gstatic.com/recaptcha/");
    expect(csp).toContain("frame-src 'self' https://www.google.com/recaptcha/");
  });

  it("mengizinkan media dan koneksi Supabase serta Brevo", () => {
    const csp = generateCsp("nonce123", false);

    expect(csp).toContain("img-src 'self' blob: data: https://*.supabase.co");
    expect(csp).toContain("media-src 'self' blob: https://*.supabase.co");
    expect(csp).toContain("https://*.supabase.co");
    expect(csp).toContain("https://api.brevo.com");
  });

  it("mencegah clickjacking dengan frame-ancestors 'none'", () => {
    const csp = generateCsp("nonce123", false);
    expect(csp).toContain("frame-ancestors 'none'");
    expect(csp).toContain("object-src 'none'");
  });
});
