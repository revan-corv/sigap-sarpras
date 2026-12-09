import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { verifyRecaptcha } from "../src/lib/recaptcha";

describe("verifyRecaptcha", () => {
  const originalEnv = process.env;

  beforeEach(() => {
    vi.resetModules();
    process.env = { ...originalEnv };
  });

  afterEach(() => {
    process.env = originalEnv;
    vi.restoreAllMocks();
  });

  it("lolos (success: true) jika RECAPTCHA_SECRET_KEY tidak disetel di env (opsional)", async () => {
    delete process.env.RECAPTCHA_SECRET_KEY;
    const result = await verifyRecaptcha(null);
    expect(result.success).toBe(true);
  });

  it("gagal jika RECAPTCHA_SECRET_KEY disetel tapi token kosong", async () => {
    process.env.RECAPTCHA_SECRET_KEY = "test-secret-key";
    const result = await verifyRecaptcha("");
    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.error).toContain("reCAPTCHA wajib diselesaikan");
    }
  });

  it("berhasil jika Google siteverify mengembalikan success: true", async () => {
    process.env.RECAPTCHA_SECRET_KEY = "test-secret-key";

    global.fetch = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ success: true }),
    } as unknown as Response);

    const result = await verifyRecaptcha("valid-google-token");
    expect(result.success).toBe(true);
  });

  it("gagal jika Google siteverify mengembalikan success: false", async () => {
    process.env.RECAPTCHA_SECRET_KEY = "test-secret-key";

    global.fetch = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ success: false, "error-codes": ["invalid-input-response"] }),
    } as unknown as Response);

    const result = await verifyRecaptcha("invalid-token");
    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.error).toContain("tidak valid atau telah kadaluarsa");
    }
  });
});
