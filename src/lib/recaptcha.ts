import "server-only";

export type RecaptchaVerifyResult =
  | { success: true }
  | { success: false; error: string };

/**
 * Memvalidasi token Google reCAPTCHA di server.
 *
 * Jika RECAPTCHA_SECRET_KEY tidak dikonfigurasi di environment (.env.local),
 * verifikasi dilewati (success: true) agar tidak memblokir pengembangan lokal.
 * Namun jika sudah dikonfigurasi, token wajib ada dan valid.
 */
export async function verifyRecaptcha(
  token: string | null | undefined
): Promise<RecaptchaVerifyResult> {
  const secretKey = process.env.RECAPTCHA_SECRET_KEY?.trim();

  // Jika kunci rahasia belum diisi, lewati verifikasi dengan aman
  if (!secretKey) {
    return { success: true };
  }

  const cleanToken = token?.trim();
  if (!cleanToken) {
    return {
      success: false,
      error: "Verifikasi reCAPTCHA wajib diselesaikan sebelum mengirim laporan.",
    };
  }

  try {
    const params = new URLSearchParams();
    params.set("secret", secretKey);
    params.set("response", cleanToken);

    const response = await fetch("https://www.google.com/recaptcha/api/siteverify", {
      method: "POST",
      headers: {
        "Content-Type": "application/x-www-form-urlencoded",
      },
      body: params.toString(),
    });

    if (!response.ok) {
      console.error(
        `[SIGAP reCAPTCHA] Server Google mengembalikan HTTP ${response.status}`
      );
      return {
        success: false,
        error: "Gagal memverifikasi reCAPTCHA ke server Google. Silakan coba lagi.",
      };
    }

    const data = (await response.json()) as {
      success: boolean;
      "error-codes"?: string[];
    };

    if (!data.success) {
      console.warn(
        `[SIGAP reCAPTCHA] Verifikasi gagal dengan kode:`,
        data["error-codes"]
      );
      return {
        success: false,
        error: "Verifikasi keamanan reCAPTCHA tidak valid atau telah kadaluarsa. Silakan centang kembali.",
      };
    }

    return { success: true };
  } catch (err) {
    console.error("[SIGAP reCAPTCHA] Network error saat verifikasi:", err);
    return {
      success: false,
      error: "Terjadi gangguan koneksi saat verifikasi reCAPTCHA. Coba beberapa saat lagi.",
    };
  }
}
