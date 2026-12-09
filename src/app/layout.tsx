import type { Metadata } from "next";
import { headers } from "next/headers";
import { Plus_Jakarta_Sans, Courier_Prime } from "next/font/google";
import "./globals.css";

/**
 * Font utama dan monospasi dimuat via next/font agar konsisten dengan
 * token CSS di globals.css: --font-plus-jakarta dan --font-courier-prime.
 * Variable font dimuat sekali di layout root dan dapat diakses di seluruh halaman.
 */
const plusJakarta = Plus_Jakarta_Sans({
  variable: "--font-plus-jakarta",
  subsets: ["latin"],
  weight: ["400", "500", "600", "700", "800"],
  display: "swap",
});

const courierPrime = Courier_Prime({
  variable: "--font-courier-prime",
  subsets: ["latin"],
  weight: ["400", "700"],
  display: "swap",
});

export const metadata: Metadata = {
  title: "SIGAP SARPRAS - Perpustakaan Daerah Kabupaten Bangkalan",
  description:
    "Sistem Informasi Pengaduan Sarana dan Prasarana Perpustakaan Daerah Kabupaten Bangkalan. Laporkan kerusakan fasilitas secara cepat dan pantau tindak lanjut perbaikan secara transparan.",
  keywords: [
    "SIGAP SARPRAS",
    "Perpustakaan Daerah Bangkalan",
    "Pengaduan Sarana Prasarana",
    "Layanan Publik Bangkalan",
  ],
};

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  // Baca header x-nonce agar halaman dirender dinamis dan Next.js menyisipkan
  // CSP nonce per-request pada skrip framework/inline.
  void (await headers()).get("x-nonce");

  return (
    <html
      lang="id"
      className={`${plusJakarta.variable} ${courierPrime.variable} h-full antialiased scroll-smooth`}
    >
      <body className="min-h-full flex flex-col bg-[var(--bg)] text-[var(--ink)] selection:bg-[var(--teal)] selection:text-white">
        {children}
      </body>
    </html>
  );
}
