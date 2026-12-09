/**
 * email.ts — Pengiriman email via Brevo Transactional Email REST API
 *
 * Tidak menggunakan SDK; hanya fetch ke endpoint resmi.
 * Import 'server-only' memastikan modul ini tidak pernah masuk bundle klien.
 *
 * Fungsi utama yang diekspor:
 *   sendEmailNotification(complaintId, event) — idempotent, aman dipanggil berkali-kali
 *
 * Catatan keamanan:
 * - BREVO_API_KEY hanya ada di environment server, tidak pernah dicetak ke log
 * - Jika variabel tidak diisi, email dilewati (warn) tapi perubahan status tetap berhasil
 * - Data pribadi (email pelapor) diambil dari database, TIDAK diterima sebagai argumen
 *   untuk menghindari risiko injection dari input pengguna
 */

import "server-only";
import { createServiceClient } from "./supabase";
import {
  buildEmailSelesai,
  buildEmailDiproses,
  buildEmailDitolak,
} from "./email-templates";

// ─────────────────────────────────────────
// Tipe internal
// ─────────────────────────────────────────
type EmailEvent = "selesai" | "diproses" | "ditolak";

type BrevoSendPayload = {
  sender: { name: string; email: string };
  to: { email: string }[];
  subject: string;
  htmlContent: string;
};

type NotificationRow = {
  id: number;
  recipient: string;
  send_status: string;
  message_id: string | null;
};

// ─────────────────────────────────────────
// Helper: validasi konfigurasi Brevo
// ─────────────────────────────────────────
function getBrevoConfig(): { apiKey: string; fromEmail: string; fromName: string } | null {
  const apiKey = process.env.BREVO_API_KEY?.trim();
  const fromEmail = process.env.EMAIL_FROM_ADDRESS?.trim();
  const fromName =
    process.env.EMAIL_FROM_NAME?.trim() || "SIGAP SARPRAS";

  if (!apiKey || !fromEmail) {
    // Warning — bukan error fatal. Perubahan status tetap berhasil.
    console.warn(
      "[SIGAP Email] BREVO_API_KEY atau EMAIL_FROM_ADDRESS tidak diisi. " +
        "Email notifikasi dilewati. Isi variabel di .env.local untuk mengaktifkan."
    );
    return null;
  }

  return { apiKey, fromEmail, fromName };
}

// ─────────────────────────────────────────
// Helper: kirim satu email ke Brevo API
// Mengembalikan Brevo messageId jika berhasil, null jika gagal.
// ─────────────────────────────────────────
async function sendViaBrevo(
  config: ReturnType<typeof getBrevoConfig>,
  payload: BrevoSendPayload
): Promise<string | null> {
  if (!config) return null;

  try {
    const response = await fetch("https://api.brevo.com/v3/smtp/email", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "api-key": config.apiKey,
        Accept: "application/json",
      },
      body: JSON.stringify(payload),
    });

    if (!response.ok) {
      // Baca body error tapi jangan tampilkan API key
      const errText = await response.text().catch(() => "(body tidak tersedia)");
      console.error(
        `[SIGAP Email] Brevo API error ${response.status}: ${errText.slice(0, 200)}`
      );
      return null;
    }

    const json = (await response.json()) as { messageId?: string };
    return json.messageId ?? "sent";
  } catch (err) {
    // Tangkap network error, timeout, dll
    const msg = err instanceof Error ? err.message : String(err);
    console.error(`[SIGAP Email] Gagal terhubung ke Brevo: ${msg}`);
    return null;
  }
}

// ─────────────────────────────────────────
// Fungsi utama: idempotent email notifikasi
// ─────────────────────────────────────────

/**
 * Kirim email notifikasi ke pelapor setelah perubahan status.
 *
 * - Idempotent: tidak mengirim ulang jika notifikasi sudah berstatus 'sent'
 * - Tidak memblokir alur utama: error email hanya dicatat di log
 * - Data pelapor diambil langsung dari database (tidak dari argumen luar)
 *
 * @param complaintId  ID numerik pengaduan (dari tabel complaints)
 * @param event        Event pemicu: 'selesai' | 'diproses' | 'ditolak'
 */
export async function sendEmailNotification(
  complaintId: number,
  event: EmailEvent
): Promise<void> {
  const config = getBrevoConfig();
  if (!config) return; // Fitur email belum dikonfigurasi, lewati

  const supabase = createServiceClient();

  // ── Cek tabel notifications: apakah sudah pernah dikirim? ──
  const { data: notification, error: notifErr } = await supabase
    .from("notifications")
    .select("id, recipient, send_status, message_id")
    .eq("complaint_id", complaintId)
    .eq("event", event)
    .maybeSingle();

  if (notifErr) {
    console.error(
      `[SIGAP Email] Gagal cek tabel notifications (complaint ${complaintId}):`,
      notifErr.message
    );
    return;
  }

  if (!notification) {
    // Baris notifikasi belum ada — normalnya sudah dibuat oleh updateComplaintStatus
    // tapi jika belum ada, buat dahulu
    console.warn(
      `[SIGAP Email] Baris notifications tidak ditemukan untuk complaint ${complaintId} event '${event}'. Dilewati.`
    );
    return;
  }

  const notif = notification as NotificationRow;

  // Idempotency: jangan kirim ulang jika sudah berhasil ('terkirim' atau legacy 'sent')
  if (notif.send_status === "terkirim" || notif.send_status === "sent") {
    return;
  }

  // ── Ambil data pengaduan dari database ──
  const { data: complaint, error: cErr } = await supabase
    .from("complaints")
    .select(
      `ticket_code, reporter_name, reporter_email, reporter_area,
       rejection_reason, resolved_at, created_at,
       locations ( name, floor )`
    )
    .eq("id", complaintId)
    .single();

  if (cErr || !complaint) {
    console.error(
      `[SIGAP Email] Tiket ${complaintId} tidak ditemukan di database.`
    );
    await supabase
      .from("notifications")
      .update({ send_status: "gagal", error_message: "Tiket tidak ditemukan di database." })
      .eq("id", notif.id);
    return;
  }

  const loc = complaint.locations as unknown as
    | { name: string; floor: string | null }
    | null;
  const locationLabel = loc
    ? loc.floor
      ? `${loc.name} — ${loc.floor}`
      : loc.name
    : "Tidak diketahui";

  const rawSiteUrl = process.env.NEXT_PUBLIC_SITE_URL?.trim().replace(/\/$/, "");
  if (!rawSiteUrl) {
    console.warn("[SIGAP Email] NEXT_PUBLIC_SITE_URL belum diatur; tautan email memakai URL fallback.");
  }
  const siteUrl = rawSiteUrl || "https://sigap.example.com";

  // ── Buat isi email sesuai event ──
  let subject: string;
  let htmlContent: string;

  if (event === "selesai") {
    // Ambil foto bukti penanganan selesai (jika ada) untuk ditampilkan di email
    let photoUrl: string | null = null;
    try {
      const { data: photoData } = await supabase
        .from("complaint_photos")
        .select("photo_path")
        .eq("complaint_id", complaintId)
        .eq("photo_type", "bukti_selesai")
        .order("uploaded_at", { ascending: false })
        .limit(1)
        .maybeSingle();

      if (photoData?.photo_path) {
        // Buat signed URL berlaku 30 hari (2.592.000 detik) untuk pembaca email
        const { data: signedData, error: signedErr } = await supabase.storage
          .from("bukti")
          .createSignedUrl(photoData.photo_path, 2592000);

        if (!signedErr && signedData?.signedUrl) {
          photoUrl = signedData.signedUrl;
        }
      }
    } catch (photoErr) {
      console.warn("[SIGAP Email] Gagal mengambil foto bukti selesai untuk email:", photoErr);
    }

    subject = `Laporan Anda Telah Selesai Ditangani — ${complaint.ticket_code}`;
    htmlContent = buildEmailSelesai({
      ticketCode: complaint.ticket_code,
      reporterName: complaint.reporter_name,
      locationLabel,
      siteUrl,
      photoUrl,
    });
  } else if (event === "diproses") {
    subject = `Laporan Anda Sedang Diproses — ${complaint.ticket_code}`;
    htmlContent = buildEmailDiproses({
      ticketCode: complaint.ticket_code,
      reporterName: complaint.reporter_name,
      locationLabel,
      siteUrl,
    });
  } else {
    // ditolak
    subject = `Laporan Anda Tidak Dapat Diproses — ${complaint.ticket_code}`;
    htmlContent = buildEmailDitolak({
      ticketCode: complaint.ticket_code,
      reporterName: complaint.reporter_name,
      locationLabel,
      rejectionReason: complaint.rejection_reason ?? "Tidak ada keterangan.",
      siteUrl,
    });
  }

  // ── Status awal tetap 'pending' sesuai constraint DB ('pending','terkirim','gagal') ──
  await supabase
    .from("notifications")
    .update({ send_status: "pending" })
    .eq("id", notif.id);

  // ── Kirim via Brevo ──
  const messageId = await sendViaBrevo(config, {
    sender: { name: config.fromName, email: config.fromEmail },
    to: [{ email: notif.recipient }],
    subject,
    htmlContent,
  });

  // ── Perbarui status berdasarkan hasil ──
  if (messageId) {
    await supabase
      .from("notifications")
      .update({
        send_status: "terkirim",
        message_id: messageId,
        sent_at: new Date().toISOString(),
        error_message: null,
      })
      .eq("id", notif.id);

    console.info(
      `[SIGAP Email] Email '${event}' berhasil dikirim untuk complaint ${complaintId}. messageId: ${messageId}`
    );
  } else {
    await supabase
      .from("notifications")
      .update({
        send_status: "gagal",
        error_message: "Gagal terkirim via Brevo API.",
      })
      .eq("id", notif.id);

    console.error(
      `[SIGAP Email] Gagal kirim email '${event}' untuk complaint ${complaintId}.`
    );
  }
}

