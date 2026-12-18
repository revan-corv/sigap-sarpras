"use client";

import React, { useState, useTransition } from "react";
import { loginPortalAccount, registerPublicUser } from "@/lib/auth";

const BANGKALAN_AREAS = [
  "Kecamatan Bangkalan",
  "Kecamatan Socah",
  "Kecamatan Burneh",
  "Kecamatan Kamal",
  "Kecamatan Arosbaya",
  "Kecamatan Klampis",
  "Kecamatan Sepulu",
  "Kecamatan Tanjungbumi",
  "Kecamatan Kokop",
  "Kecamatan Kwanyar",
  "Kecamatan Labang",
  "Kecamatan Tragah",
  "Kecamatan Blega",
  "Kecamatan Modung",
  "Kecamatan Konang",
  "Kecamatan Galis",
  "Kecamatan Tanah Merah",
  "Kecamatan Geger",
  "Luar Kabupaten Bangkalan",
];

export default function LoginForm() {
  const [mode, setMode] = useState<"login" | "register">("login");

  // State Login
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);

  // State Register
  const [regName, setRegName] = useState("");
  const [regEmail, setRegEmail] = useState("");
  const [regPhone, setRegPhone] = useState("");
  const [regArea, setRegArea] = useState("Kecamatan Bangkalan");
  const [regPassword, setRegPassword] = useState("");
  const [regConfirmPassword, setRegConfirmPassword] = useState("");
  const [showRegPassword, setShowRegPassword] = useState(false);

  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  const handleSwitchMode = (nextMode: "login" | "register") => {
    setMode(nextMode);
    setErrorMessage(null);
    if (nextMode === "register") {
      setSuccessMessage(null);
    }
  };

  const handleLoginSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);
    setSuccessMessage(null);

    if (!email || !password) {
      setErrorMessage("Silakan masukkan email dan kata sandi.");
      return;
    }

    startTransition(async () => {
      const formData = new FormData();
      formData.set("email", email);
      formData.set("password", password);

      const res = await loginPortalAccount(formData);

      if (!res.success) {
        setErrorMessage(res.error);
      } else {
        window.location.href = res.redirect;
      }
    });
  };

  const handleRegisterSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);
    setSuccessMessage(null);

    if (regPassword !== regConfirmPassword) {
      setErrorMessage("Konfirmasi kata sandi tidak cocok.");
      return;
    }

    startTransition(async () => {
      const formData = new FormData();
      formData.set("fullName", regName);
      formData.set("email", regEmail);
      formData.set("phone", regPhone);
      formData.set("area", regArea);
      formData.set("password", regPassword);
      formData.set("confirmPassword", regConfirmPassword);

      const res = await registerPublicUser(formData);

      if (!res.success) {
        setErrorMessage(res.error);
      } else {
        setEmail(res.email);
        setPassword("");
        setRegName("");
        setRegEmail("");
        setRegPhone("");
        setRegPassword("");
        setRegConfirmPassword("");
        setSuccessMessage(res.message);
        setMode("login");
      }
    });
  };

  return (
    <div className="space-y-5">
      {/* Tab Masuk / Daftar Akun */}
      <div className="tab-segmented-container w-full">
        <button
          type="button"
          onClick={() => handleSwitchMode("login")}
          className={`tab-segmented-btn flex-1 ${mode === "login" ? "active" : ""}`}
        >
          Masuk
        </button>
        <button
          type="button"
          onClick={() => handleSwitchMode("register")}
          className={`tab-segmented-btn flex-1 ${mode === "register" ? "active" : ""}`}
        >
          Daftar Akun
        </button>
      </div>

      {successMessage && (
        <div
          aria-live="polite"
          className="p-3.5 rounded-[10px] border border-[var(--teal)] bg-[var(--teal-l)] text-[var(--teal-d)] text-xs sm:text-sm font-medium"
        >
          {successMessage}
        </div>
      )}

      {errorMessage && (
        <div
          aria-live="polite"
          className="p-3.5 rounded-[10px] border border-[var(--danger)] bg-[var(--st-tolak-bg)] text-[var(--st-tolak-fg)] text-xs sm:text-sm font-medium flex items-start gap-2.5"
        >
          <svg
            className="w-4 h-4 text-[var(--danger)] shrink-0 mt-0.5"
            fill="none"
            stroke="currentColor"
            viewBox="0 0 24 24"
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeWidth={2}
              d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z"
            />
          </svg>
          <span>{errorMessage}</span>
        </div>
      )}

      {mode === "login" ? (
        <form onSubmit={handleLoginSubmit} className="space-y-4">
          <div>
            <label htmlFor="login-email" className="field-label">
              Email
            </label>
            <input
              id="login-email"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="nama@email.com"
              required
              autoComplete="email"
              disabled={isPending}
              className="field-input"
            />
          </div>

          <div>
            <label htmlFor="login-password" className="field-label">
              Kata sandi
            </label>
            <div className="relative">
              <input
                id="login-password"
                type={showPassword ? "text" : "password"}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••••••"
                required
                autoComplete="current-password"
                disabled={isPending}
                className="field-input pr-12"
              />
              <button
                type="button"
                onClick={() => setShowPassword(!showPassword)}
                tabIndex={-1}
                aria-label={showPassword ? "Sembunyikan kata sandi" : "Tampilkan kata sandi"}
                className="absolute inset-y-0 right-0 pr-3 pl-2 flex items-center justify-center min-w-[44px] min-h-[44px] text-[var(--ink-2)] hover:text-[var(--ink)] focus:outline-none cursor-pointer"
              >
                {showPassword ? (
                  <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeWidth={1.8}
                      d="M13.875 18.825A10.05 10.05 0 0112 19c-4.478 0-8.268-2.943-9.543-7a9.97 9.97 0 011.563-3.029m5.858.908a3 3 0 114.243 4.243M9.878 9.878l4.242 4.242M9.88 9.88l-3.29-3.29m7.532 7.532l3.29 3.29M3 3l18 18"
                    />
                  </svg>
                ) : (
                  <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeWidth={1.8}
                      d="M15 12a3 3 0 11-6 0 3 3 0 016 0z"
                    />
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeWidth={1.8}
                      d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z"
                    />
                  </svg>
                )}
              </button>
            </div>
          </div>

          <div className="pt-2">
            <button
              type="submit"
              disabled={isPending}
              className="btn-teal w-full min-h-[44px]"
            >
              {isPending ? "Memverifikasi akun..." : "Masuk"}
            </button>
          </div>
        </form>
      ) : (
        <form onSubmit={handleRegisterSubmit} className="space-y-3.5">
          <div>
            <label htmlFor="reg-name" className="field-label">
              Nama lengkap <span className="text-[var(--danger)]">*</span>
            </label>
            <input
              id="reg-name"
              type="text"
              value={regName}
              onChange={(e) => setRegName(e.target.value)}
              placeholder="Nama sesuai identitas"
              required
              disabled={isPending}
              className="field-input"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label htmlFor="reg-email" className="field-label">
                Email <span className="text-[var(--danger)]">*</span>
              </label>
              <input
                id="reg-email"
                type="email"
                value={regEmail}
                onChange={(e) => setRegEmail(e.target.value)}
                placeholder="email@contoh.com"
                required
                autoComplete="email"
                disabled={isPending}
                className="field-input"
              />
            </div>

            <div>
              <label htmlFor="reg-phone" className="field-label">
                Nomor HP / WA <span className="text-[var(--danger)]">*</span>
              </label>
              <input
                id="reg-phone"
                type="tel"
                value={regPhone}
                onChange={(e) => setRegPhone(e.target.value)}
                placeholder="08xxxxxxxxxx"
                required
                disabled={isPending}
                className="field-input"
              />
            </div>
          </div>

          <div>
            <label htmlFor="reg-area" className="field-label">
              Asal wilayah (kecamatan) <span className="text-[var(--danger)]">*</span>
            </label>
            <select
              id="reg-area"
              value={regArea}
              onChange={(e) => setRegArea(e.target.value)}
              disabled={isPending}
              className="field-input cursor-pointer"
            >
              {BANGKALAN_AREAS.map((area) => (
                <option key={area} value={area}>
                  {area}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="reg-password" className="field-label">
              Kata sandi <span className="text-[var(--danger)]">*</span>
            </label>
            <div className="relative">
              <input
                id="reg-password"
                type={showRegPassword ? "text" : "password"}
                value={regPassword}
                onChange={(e) => setRegPassword(e.target.value)}
                placeholder="Min. 8 karakter (huruf & angka)"
                required
                minLength={8}
                autoComplete="new-password"
                disabled={isPending}
                className="field-input pr-12"
              />
              <button
                type="button"
                onClick={() => setShowRegPassword(!showRegPassword)}
                tabIndex={-1}
                aria-label={showRegPassword ? "Sembunyikan kata sandi" : "Tampilkan kata sandi"}
                className="absolute inset-y-0 right-0 pr-3 pl-2 flex items-center justify-center min-w-[44px] min-h-[44px] text-[var(--ink-2)] hover:text-[var(--ink)] focus:outline-none cursor-pointer"
              >
                <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth={1.8}
                    d="M15 12a3 3 0 11-6 0 3 3 0 016 0z"
                  />
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth={1.8}
                    d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z"
                  />
                </svg>
              </button>
            </div>
          </div>

          <div>
            <label htmlFor="reg-confirm-password" className="field-label">
              Konfirmasi kata sandi <span className="text-[var(--danger)]">*</span>
            </label>
            <input
              id="reg-confirm-password"
              type={showRegPassword ? "text" : "password"}
              value={regConfirmPassword}
              onChange={(e) => setRegConfirmPassword(e.target.value)}
              placeholder="Ulangi kata sandi"
              required
              minLength={8}
              autoComplete="new-password"
              disabled={isPending}
              className="field-input"
            />
          </div>

          <div className="pt-2">
            <button
              type="submit"
              disabled={isPending}
              className="btn-teal w-full min-h-[44px]"
            >
              {isPending ? "Mendaftarkan akun..." : "Daftar Akun"}
            </button>
          </div>
        </form>
      )}
    </div>
  );
}
