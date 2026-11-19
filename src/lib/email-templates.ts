/**
 * email-templates.ts — Template HTML email untuk SIGAP SARPRAS
 *
 * Tiga fungsi builder (murni, dapat diuji tanpa network):
 *   buildEmailSelesai   — notifikasi laporan selesai ditangani
 *   buildEmailDiproses  — notifikasi laporan sedang diproses
 *   buildEmailDitolak   — notifikasi laporan ditolak
 *
 * Desain:
 * - Inline CSS (kompatibel email client lama seperti Outlook, Gmail)
 * - Tidak mengandung JavaScript
 * - Teks pengguna di-escape HTML sebelum disisipkan
 * - Responsif: lebar maks 600px, font-size ≥14px untuk mobile
 */

// ─────────────────────────────────────────
// Helper: escape karakter HTML
// ─────────────────────────────────────────
function esc(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#x27;");
}

// ─────────────────────────────────────────
// Wrapper HTML email (shared layout)
// ─────────────────────────────────────────
function wrapEmail(params: {
  title: string;
  accentColor: string;
  badgeText: string;
  bodyHtml: string;
  ctaHref: string;
  ctaText: string;
  ticketCode: string;
  reporterName: string;
}): string {
  const { title, accentColor, badgeText, bodyHtml, ctaHref, ctaText, ticketCode, reporterName } =
    params;

  return `<!DOCTYPE html>
<html lang="id">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${esc(title)}</title>
</head>
<body style="margin:0;padding:0;background-color:#f0f4f8;font-family:'Segoe UI',Arial,sans-serif;">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"
    style="background-color:#f0f4f8;padding:32px 16px;">
    <tr>
      <td align="center">
        <!-- Container -->
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"
          style="max-width:600px;background-color:#ffffff;border-radius:12px;overflow:hidden;
                 box-shadow:0 2px 8px rgba(0,0,0,0.08);">

          <!-- Header -->
          <tr>
            <td style="background-color:${accentColor};padding:28px 32px;">
              <p style="margin:0;font-size:13px;color:rgba(255,255,255,0.8);letter-spacing:0.5px;
                        text-transform:uppercase;">Perpustakaan Daerah Kabupaten Bangkalan</p>
              <h1 style="margin:6px 0 0;font-size:22px;font-weight:700;color:#ffffff;
                         line-height:1.3;">${esc(title)}</h1>
            </td>
          </tr>

          <!-- Ticket Badge -->
          <tr>
            <td style="background-color:#f8fafc;padding:16px 32px;border-bottom:1px solid #e2e8f0;">
              <table role="presentation" cellpadding="0" cellspacing="0" border="0">
                <tr>
                  <td style="background-color:${accentColor}1a;border:1.5px solid ${accentColor}4d;
                             border-radius:6px;padding:6px 14px;">
                    <span style="font-size:13px;font-weight:600;color:${accentColor};
                                 letter-spacing:0.5px;font-family:monospace;">${esc(ticketCode)}</span>
                  </td>
                  <td style="padding-left:12px;">
                    <span style="font-size:13px;color:#64748b;">${esc(badgeText)}</span>
                  </td>
                </tr>
              </table>
            </td>
          </tr>

          <!-- Body -->
          <tr>
            <td style="padding:28px 32px;">
              <p style="margin:0 0 16px;font-size:15px;color:#1e293b;line-height:1.6;">
                Yth. Bapak/Ibu <strong>${esc(reporterName)}</strong>,
              </p>
              ${bodyHtml}
            </td>
          </tr>

          <!-- CTA Button -->
          <tr>
            <td style="padding:0 32px 28px;text-align:center;">
              <a href="${esc(ctaHref)}"
                style="display:inline-block;background-color:${accentColor};color:#ffffff;
                       text-decoration:none;font-size:15px;font-weight:600;
                       padding:12px 28px;border-radius:8px;letter-spacing:0.3px;">
                ${esc(ctaText)}
              </a>
              <p style="margin:12px 0 0;font-size:12px;color:#94a3b8;">
                Atau salin tautan ini ke browser:<br/>
                <span style="color:#64748b;word-break:break-all;">${esc(ctaHref)}</span>
              </p>
            </td>
          </tr>

          <!-- Divider -->
          <tr>
            <td style="padding:0 32px;">
              <hr style="border:none;border-top:1px solid #e2e8f0;margin:0;" />
            </td>
          </tr>

          <!-- Footer -->
          <tr>
            <td style="padding:20px 32px 28px;">
              <p style="margin:0;font-size:12px;color:#94a3b8;line-height:1.6;">
                Email ini dikirim secara otomatis oleh sistem <strong>SIGAP SARPRAS</strong>
                Perpustakaan Daerah Kabupaten Bangkalan. Mohon tidak membalas email ini langsung.<br/><br/>
                Jika Anda tidak merasa mengajukan laporan ini, abaikan email ini.
              </p>
            </td>
          </tr>

        </table>
        <!-- End Container -->
      </td>
    </tr>
  </table>
</body>
</html>`;
}

// ─────────────────────────────────────────
// 1. Email: Laporan Selesai
// ─────────────────────────────────────────
export function buildEmailSelesai(params: {
  ticketCode: string;
  reporterName: string;
  locationLabel: string;
  siteUrl: string;
  photoUrl?: string | null;
}): string {
  const { ticketCode, reporterName, locationLabel, siteUrl, photoUrl } = params;

  const photoSection = photoUrl
    ? `
    <div style="margin:20px 0;background-color:#ffffff;border:1px solid #e2e8f0;border-radius:10px;padding:12px;text-align:center;">
      <p style="margin:0 0 10px;font-size:13px;font-weight:700;color:#15803d;text-align:left;letter-spacing:0.3px;">
        Foto Bukti Hasil Perbaikan:
      </p>
      <img src="${esc(photoUrl)}" alt="Foto Bukti Hasil Perbaikan"
        style="max-width:100%;height:auto;border-radius:8px;display:block;margin:0 auto;box-shadow:0 1px 4px rgba(0,0,0,0.06);" />
    </div>`
    : "";

  const body = `
    <p style="margin:0 0 16px;font-size:15px;color:#1e293b;line-height:1.6;">
      Kami dengan senang hati menginformasikan bahwa laporan pengaduan kerusakan
      sarana prasarana yang Anda ajukan telah <strong>selesai ditangani</strong>
      oleh petugas kami.
    </p>
    <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%"
      style="background-color:#f0fdf4;border-left:4px solid #16a34a;border-radius:4px;
             padding:14px 18px;margin-bottom:20px;">
      <tr>
        <td>
          <p style="margin:0 0 6px;font-size:13px;color:#15803d;font-weight:600;
                    text-transform:uppercase;letter-spacing:0.5px;">Lokasi</p>
          <p style="margin:0;font-size:15px;color:#1e293b;">${esc(locationLabel)}</p>
        </td>
      </tr>
    </table>${photoSection}
    <p style="margin:0 0 16px;font-size:15px;color:#475569;line-height:1.6;">
      Terima kasih atas laporan Anda. Partisipasi aktif Anda membantu kami
      menjaga kenyamanan fasilitas perpustakaan untuk seluruh pengguna.
    </p>
    <p style="margin:0 0 20px;font-size:15px;color:#475569;line-height:1.6;">
      Jika masih ada kerusakan atau laporan lain, Anda dapat mengajukan kembali
      melalui sistem kami.
    </p>`;

  return wrapEmail({
    title: "Laporan Selesai Ditangani",
    accentColor: "#16a34a",
    badgeText: "Status: Selesai",
    bodyHtml: body,
    ctaHref: `${siteUrl}/#lacak`,
    ctaText: "Lacak tiket Anda",
    ticketCode,
    reporterName,
  });
}

// ─────────────────────────────────────────
// 2. Email: Laporan Sedang Diproses
// ─────────────────────────────────────────
export function buildEmailDiproses(params: {
  ticketCode: string;
  reporterName: string;
  locationLabel: string;
  siteUrl: string;
}): string {
  const { ticketCode, reporterName, locationLabel, siteUrl } = params;

  const body = `
    <p style="margin:0 0 16px;font-size:15px;color:#1e293b;line-height:1.6;">
      Laporan pengaduan yang Anda ajukan telah kami terima dan kini
      <strong>sedang dalam proses penanganan</strong> oleh petugas sarpras kami.
    </p>
    <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%"
      style="background-color:#eff6ff;border-left:4px solid #2563eb;border-radius:4px;
             padding:14px 18px;margin-bottom:20px;">
      <tr>
        <td>
          <p style="margin:0 0 6px;font-size:13px;color:#1d4ed8;font-weight:600;
                    text-transform:uppercase;letter-spacing:0.5px;">Lokasi</p>
          <p style="margin:0;font-size:15px;color:#1e293b;">${esc(locationLabel)}</p>
        </td>
      </tr>
    </table>
    <p style="margin:0 0 16px;font-size:15px;color:#475569;line-height:1.6;">
      Anda dapat memantau perkembangan penanganan laporan melalui fitur lacak tiket
      menggunakan kode tiket di atas.
    </p>
    <p style="margin:0 0 20px;font-size:15px;color:#475569;line-height:1.6;">
      Kami akan menginformasikan kembali melalui email saat laporan Anda selesai ditangani.
    </p>`;

  return wrapEmail({
    title: "Laporan Sedang Diproses",
    accentColor: "#2563eb",
    badgeText: "Status: Diproses",
    bodyHtml: body,
    ctaHref: `${siteUrl}/#lacak`,
    ctaText: "Pantau status laporan",
    ticketCode,
    reporterName,
  });
}

// ─────────────────────────────────────────
// 3. Email: Laporan Ditolak
// ─────────────────────────────────────────
export function buildEmailDitolak(params: {
  ticketCode: string;
  reporterName: string;
  locationLabel: string;
  rejectionReason: string;
  siteUrl: string;
}): string {
  const { ticketCode, reporterName, locationLabel, rejectionReason, siteUrl } = params;

  const body = `
    <p style="margin:0 0 16px;font-size:15px;color:#1e293b;line-height:1.6;">
      Setelah ditinjau oleh petugas kami, laporan pengaduan yang Anda ajukan
      <strong>tidak dapat diproses</strong> pada saat ini.
    </p>
    <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%"
      style="background-color:#fff7ed;border-left:4px solid #d97706;border-radius:4px;
             padding:14px 18px;margin-bottom:16px;">
      <tr>
        <td>
          <p style="margin:0 0 6px;font-size:13px;color:#b45309;font-weight:600;
                    text-transform:uppercase;letter-spacing:0.5px;">Lokasi</p>
          <p style="margin:0;font-size:15px;color:#1e293b;">${esc(locationLabel)}</p>
        </td>
      </tr>
    </table>
    <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%"
      style="background-color:#fef2f2;border-left:4px solid #dc2626;border-radius:4px;
             padding:14px 18px;margin-bottom:20px;">
      <tr>
        <td>
          <p style="margin:0 0 6px;font-size:13px;color:#b91c1c;font-weight:600;
                    text-transform:uppercase;letter-spacing:0.5px;">Alasan penolakan</p>
          <p style="margin:0;font-size:15px;color:#1e293b;line-height:1.6;">${esc(rejectionReason)}</p>
        </td>
      </tr>
    </table>
    <p style="margin:0 0 20px;font-size:15px;color:#475569;line-height:1.6;">
      Jika Anda memiliki informasi tambahan atau ingin mengajukan laporan baru,
      silakan hubungi kami melalui sistem pengaduan dengan melampirkan detail yang lebih lengkap.
    </p>`;

  return wrapEmail({
    title: "Laporan Tidak Dapat Diproses",
    accentColor: "#dc2626",
    badgeText: "Status: Ditolak",
    bodyHtml: body,
    ctaHref: `${siteUrl}/#lapor`,
    ctaText: "Ajukan laporan baru",
    ticketCode,
    reporterName,
  });
}

