"use server";

/**
 * actions.ts - Server Actions publik SIGAP SARPRAS
 *
 * 1. getFormOptions   - lokasi & kategori dari database
 * 2. submitComplaint  - simpan laporan baru + upload foto
 * 3. trackTicket      - lacak tiket berdasarkan kode (publik, tanpa data pribadi)
 */

import { createHash, randomBytes, randomUUID } from "crypto";
import { createServiceClient } from "../lib/supabase";
import { headers } from "next/headers";
import { verifyRecaptcha } from "../lib/recaptcha";
import { getAuthenticatedUser } from "../lib/auth";
import {
  submitComplaintSchema,
  sarprasTypeSchema,
  detectImageType,
  IMAGE_EXT,
  detectMediaType,
  MEDIA_SIZE_LIMITS,
  MEDIA_SIZE_LABELS,
  isValidTicketCodeFormat,
} from "../lib/validation";
import type {
  Database_Location,
  Database_Category,
  Database_Complaint,
  SarprasType,
} from "../lib/supabase";

// ─────────────────────────────────────────
// Helper: Hash IP untuk rate limiting
// Gagal dengan error jelas jika IP_HASH_SALT tidak diatur.
// ─────────────────────────────────────────
function requireIpHashSalt(): string {
  const salt = process.env.IP_HASH_SALT;
  if (!salt || salt.trim() === "") {
    throw new Error(
      "[SIGAP] IP_HASH_SALT environment variable tidak diatur. " +
        "Set nilai acak panjang di .env.local dan variabel hosting. " +
        "Jalankan: node -e \"console.log(require('crypto').randomBytes(32).toString('hex'))\" untuk menghasilkan nilai."
    );
  }
  return salt;
}

async function getIpHash(): Promise<string | null> {
  try {
    const salt = requireIpHashSalt();
    const hdrs = await headers();
    const ip =
      hdrs.get("x-forwarded-for")?.split(",")[0]?.trim() ||
      hdrs.get("x-real-ip") ||
      (process.env.NODE_ENV === "development" ? "127.0.0.1" : null);
    if (!ip) return null;
    return createHash("sha256")
      .update(ip + salt)
      .digest("hex")
      .slice(0, 32);
  } catch (err) {
    // Lempar ulang error IP_HASH_SALT agar terlihat jelas di log
    if (err instanceof Error && err.message.includes("IP_HASH_SALT")) {
      console.error(err.message);
      throw err;
    }
    return null;
  }
}

// ─────────────────────────────────────────
// Helper: Buat kode tiket unik PGD-YYYYMMDD-XXXXXX
// Format baru: 6 hex dari crypto.randomBytes (≈16 juta kemungkinan/hari).
// Maks 3 percobaan ulang jika bentrok, lalu fallback timestamp.
// Tiket lama SGP-YYYYMM-XXXX tetap valid untuk lacak.
// ─────────────────────────────────────────
async function generateUniqueTicketCode(
  supabase: ReturnType<typeof createServiceClient>
): Promise<string> {
  // Tanggal dalam WIB (UTC+7)
  const now = new Date();
  const wibFormatter = new Intl.DateTimeFormat("id-ID", {
    timeZone: "Asia/Jakarta",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  });
  // Format: "26/10/2026" → ubah ke "20261026"
  const parts = wibFormatter.formatToParts(now);
  const y = parts.find((p) => p.type === "year")?.value ?? String(now.getFullYear());
  const m = parts.find((p) => p.type === "month")?.value ?? String(now.getMonth() + 1).padStart(2, "0");
  const d = parts.find((p) => p.type === "day")?.value ?? String(now.getDate()).padStart(2, "0");
  const dateStr = `${y}${m}${d}`;
  const prefix = `PGD-${dateStr}-`;

  for (let attempt = 0; attempt < 3; attempt++) {
    const hex = randomBytes(3).toString("hex").toUpperCase();
    const code = prefix + hex;
    const { data } = await supabase
      .from("complaints")
      .select("ticket_code")
      .eq("ticket_code", code)
      .maybeSingle();
    if (!data) return code;
  }
  // Fallback: gunakan timestamp hex (sangat kecil kemungkinan bentrok)
  return `${prefix}${Date.now().toString(16).toUpperCase().slice(-6)}`;
}

// ─────────────────────────────────────────
// 1. Ambil opsi form (lokasi & kategori aktif)
// ─────────────────────────────────────────
export type FormOptions = {
  locations: Database_Location[];
  categories: Database_Category[];
};

export async function getFormOptions(): Promise<FormOptions> {
  const supabase = createServiceClient();

  const locQuery = supabase
    .from("locations")
    .select("id,name,floor,is_active,sarpras_type")
    .eq("is_active", true)
    .order("sort_order", { ascending: true })
    .order("id", { ascending: true });

  const catQuery = supabase
    .from("categories")
    .select("id,name,is_active,sarpras_type")
    .eq("is_active", true)
    .order("sort_order", { ascending: true })
    .order("id", { ascending: true });

  const [locRes, catRes] = await Promise.all([locQuery, catQuery]);

  let locations: Database_Location[] | null = locRes.data as Database_Location[] | null;
  if (locRes.error && locRes.error.code === "42703") {
    // Fallback jika belum migrasi 004 / 007
    const fb = await supabase.from("locations").select("id,name,floor,is_active").eq("is_active", true).order("id");
    locations = fb.data as Database_Location[] | null;
  }

  let categories: Database_Category[] | null = catRes.data as Database_Category[] | null;
  if (catRes.error && catRes.error.code === "42703") {
    // Fallback jika belum migrasi 004 / 006
    const fb = await supabase.from("categories").select("id,name,is_active").eq("is_active", true).order("id");
    categories = fb.data as Database_Category[] | null;
  }

  return {
    locations: (locations ?? []) as Database_Location[],
    categories: (categories ?? []) as Database_Category[],
  };
}

// ─────────────────────────────────────────
// 2. Submit laporan baru
// ─────────────────────────────────────────
export type SubmitResult =
  | { success: true; ticketCode: string; mediaWarning?: string }
  | { success: false; error: string };

export async function submitComplaint(formData: FormData): Promise<SubmitResult> {
  const authUser = await getAuthenticatedUser();
  if (!authUser) {
    return {
      success: false,
      error: "Anda harus login terlebih dahulu sebelum mengirim laporan.",
    };
  }

  // ── Honeypot: jika field _hp terisi, tolak diam-diam ──
  const honeypot = String(formData.get("_hp") || "");
  if (honeypot.length > 0) {
    // Kembalikan pesan umum agar bot tidak tahu terdeteksi
    return { success: false, error: "Mohon lengkapi semua bidang yang wajib diisi." };
  }

  // ── Verifikasi Google reCAPTCHA ──
  const recaptchaToken = String(formData.get("recaptchaToken") || formData.get("g-recaptcha-response") || "");
  const recaptchaResult = await verifyRecaptcha(recaptchaToken);
  if (!recaptchaResult.success) {
    return { success: false, error: recaptchaResult.error };
  }

  // ── Validasi jenis Sarana / Prasarana ──
  const rawSarprasType = String(formData.get("sarprasType") || "").trim().toLowerCase();
  const parsedType = sarprasTypeSchema.safeParse(rawSarprasType);
  if (!parsedType.success) {
    return {
      success: false,
      error: "Silakan pilih jenis pengaduan terlebih dahulu: Sarana atau Prasarana.",
    };
  }

  // ── Validasi input dengan Zod ──
  const raw = {
    sarprasType: parsedType.data,
    reporterName: String(formData.get("reporterName") || "").trim(),
    reporterArea: String(formData.get("reporterArea") || "").trim(),
    reporterContact: String(formData.get("reporterContact") || "").trim(),
    reporterEmail: String(formData.get("reporterEmail") || "").trim(),
    locationId: Number(formData.get("locationId")),
    description: String(formData.get("description") || "").trim(),
  };

  const parsed = submitComplaintSchema.safeParse(raw);
  if (!parsed.success) {
    const firstError = parsed.error.issues[0];
    return { success: false, error: firstError?.message ?? "Input tidak valid." };
  }

  const { sarprasType, reporterName, reporterArea, reporterContact, reporterEmail, locationId, description } =
    parsed.data;

  const supabase = createServiceClient();

  // ── Validasi locationId terhadap database ──
  const { data: loc } = await supabase
    .from("locations")
    .select("id")
    .eq("id", locationId)
    .eq("is_active", true)
    .maybeSingle();
  if (!loc) {
    return { success: false, error: "Lokasi yang dipilih tidak valid." };
  }

  // ── Rate limiting: 5 laporan per jam per IP hash ──
  let ipHash: string | null = null;
  try {
    ipHash = await getIpHash();
  } catch {
    // IP_HASH_SALT tidak diatur — blokir submission
    return {
      success: false,
      error: "Sistem sedang dalam pemeliharaan. Silakan coba lagi nanti.",
    };
  }

  if (ipHash) {
    const oneHourAgo = new Date(Date.now() - 60 * 60 * 1000).toISOString();
    const { count } = await supabase
      .from("complaints")
      .select("*", { count: "exact", head: true })
      .eq("submitter_ip_hash", ipHash)
      .gte("created_at", oneHourAgo);
    if ((count ?? 0) >= 5) {
      return {
        success: false,
        error: "Batas pengiriman laporan (5 laporan per jam) telah tercapai. Silakan coba lagi nanti.",
      };
    }
  } else {
    // IP tidak bisa ditentukan — tolak untuk mencegah penyalahgunaan dari proxy anonim
    return {
      success: false,
      error: "Asal permintaan tidak dapat diverifikasi. Silakan nonaktifkan VPN/proxy dan coba lagi.",
    };
  }

  // ── Media: validasi dan upload hingga 5 file (foto/video) ──
  const MAX_MEDIA = 5;
  const mediaFiles = (formData.getAll("media") as File[]).filter(
    (f) => f && f.size > 0
  );

  if (mediaFiles.length > MAX_MEDIA) {
    return {
      success: false,
      error: `Maksimal ${MAX_MEDIA} media yang dapat diunggah sekaligus.`,
    };
  }

  // Validasi setiap file sebelum insert ke database
  const validatedMedia: Array<{
    buffer: Buffer;
    ext: string;
    contentType: string;
    photoType: string;
  }> = [];

  for (const file of mediaFiles) {
    // Tolak file yang melampaui batas maksimum (30 MB) sebelum membaca buffer ke memori
    if (file.size > MEDIA_SIZE_LIMITS.video) {
      return {
        success: false,
        error: `Ukuran file terlalu besar. Maksimal ${MEDIA_SIZE_LABELS.video} untuk video dan ${MEDIA_SIZE_LABELS.image} untuk gambar.`,
      };
    }

    const arrayBuffer = await file.arrayBuffer();
    const buffer = Buffer.from(arrayBuffer);
    const detected = detectMediaType(buffer);

    if (!detected) {
      return {
        success: false,
        error:
          "Format file tidak didukung. Unggah file JPEG, PNG, WEBP, MP4, atau MOV yang valid.",
      };
    }

    const sizeLimit = MEDIA_SIZE_LIMITS[detected.kind];
    if (file.size > sizeLimit) {
      return {
        success: false,
        error: `Ukuran ${detected.kind === "image" ? "gambar" : "video"} terlalu besar. Maksimal ${MEDIA_SIZE_LABELS[detected.kind]}.`,
      };
    }

    // Semua media dari pelapor dikelompokkan sebagai 'bukti_awal'
    // untuk kompatibilitas constraint database ('bukti_awal' | 'bukti_selesai').
    // Jenis media (foto, video) dibedakan secara otomatis lewat ekstensi file.
    const photoType = "bukti_awal";

    validatedMedia.push({
      buffer,
      ext: detected.ext,
      contentType: detected.contentType,
      photoType,
    });
  }

  // Fallback: jika tidak ada media baru, cek field "photo" lama untuk kompatibilitas
  if (validatedMedia.length === 0) {
    const photoFile = formData.get("photo") as File | null;
    if (photoFile && photoFile.size > 0) {
      const MAX_BYTES = MEDIA_SIZE_LIMITS["image"];
      if (photoFile.size > MAX_BYTES) {
        return { success: false, error: "Ukuran foto terlalu besar. Maksimal 3 MB." };
      }
      const arrayBuffer = await photoFile.arrayBuffer();
      const buffer = Buffer.from(arrayBuffer);
      const imageType = detectImageType(buffer);
      if (!imageType) {
        return {
          success: false,
          error: "Format file tidak didukung. Unggah file JPEG, PNG, atau WEBP yang valid.",
        };
      }
      validatedMedia.push({
        buffer,
        ext: IMAGE_EXT[imageType],
        contentType: `image/${imageType === "jpeg" ? "jpeg" : imageType}`,
        photoType: "bukti_awal",
      });
    }
  }

  // ── Buat kode tiket dan simpan laporan (retry bila terjadi bentrok unik 23505) ──
  let ticketCode = await generateUniqueTicketCode(supabase);
  let complaint: { id: number } | null = null;
  let insertError: { message: string; code?: string } | null = null;

  for (let attempt = 0; attempt < 3; attempt++) {
    let res = await supabase
      .from("complaints")
      .insert({
        ticket_code: ticketCode,
        reporter_name: reporterName,
        reporter_area: reporterArea,
        reporter_contact: reporterContact,
        reporter_email: reporterEmail,
        location_id: locationId,
        description,
        status: "baru",
        submitter_ip_hash: ipHash,
        sarpras_type: sarprasType,
        user_id: authUser.id,
      })
      .select("id")
      .single();

    if (res.error && res.error.code === "42703") {
      // Fallback jika kolom migrasi 006 belum dijalankan
      res = await supabase
        .from("complaints")
        .insert({
          ticket_code: ticketCode,
          reporter_name: reporterName,
          reporter_area: reporterArea,
          reporter_contact: reporterContact,
          reporter_email: reporterEmail,
          location_id: locationId,
          description,
          status: "baru",
          submitter_ip_hash: ipHash,
        })
        .select("id")
        .single();
    }

    complaint = res.data;
    insertError = res.error;
    if (!insertError || insertError.code !== "23505") {
      break;
    }
    ticketCode = await generateUniqueTicketCode(supabase);
  }

  if (insertError || !complaint) {
    console.error("[SIGAP] Error insert complaint:", insertError?.message);
    return { success: false, error: "Gagal menyimpan laporan. Silakan coba lagi." };
  }

  // ── Upload media (foto/video) ──
  let failedMediaCount = 0;
  for (const media of validatedMedia) {
    const fileName = `${complaint.id}/${randomUUID()}.${media.ext}`;
    const { error: uploadError } = await supabase.storage
      .from("bukti")
      .upload(fileName, media.buffer, {
        contentType: media.contentType,
        upsert: false,
      });

    if (!uploadError) {
      const { error: photoDbErr } = await supabase.from("complaint_photos").insert({
        complaint_id: complaint.id,
        photo_path: fileName,
        photo_type: media.photoType as "bukti_awal" | "bukti_selesai",
      });
      if (photoDbErr) {
        failedMediaCount++;
        console.warn("[SIGAP] Gagal menyimpan metadata media:", photoDbErr.message);
      }
    } else {
      failedMediaCount++;
      console.warn("[SIGAP] Gagal upload media, laporan tetap tersimpan:", uploadError.message);
    }
  }

  // ── Log status awal ──
  const { error: logErr } = await supabase.from("complaint_status_logs").insert({
    complaint_id: complaint.id,
    status_before: null,
    status_after: "baru",
    note: "Laporan baru diterima sistem dan menunggu jadwal petugas sarpras.",
    changed_by: null,
  });
  if (logErr) {
    console.warn("[SIGAP] Gagal mencatat log status awal:", logErr.message);
  }

  return {
    success: true,
    ticketCode,
    ...(failedMediaCount > 0
      ? {
          mediaWarning: `Laporan tersimpan, tetapi ${failedMediaCount} file media gagal diunggah. Anda dapat menghubungi petugas dengan menyertakan kode tiket.`,
        }
      : {}),
  };
}

// ─────────────────────────────────────────
// 3. Lacak tiket (publik) — TANPA data pribadi
//
// Hanya mengembalikan: kode tiket, status, lokasi, tanggal dibuat,
// tanggal pembaruan, dan alasan penolakan (jika ditolak).
// Menerima format lama SGP-YYYYMM-XXXX dan format baru PGD-YYYYMMDD-XXXXXX.
// ─────────────────────────────────────────
export type TrackResult = { found: true; ticket: PublicTicketView } | { found: false };

/**
 * Data tiket yang boleh ditampilkan ke publik.
 * TIDAK mengandung: nama pelapor, wilayah, kontak, email, deskripsi, catatan internal.
 */
export type PublicTicketView = {
  ticketCode: string;
  status: Database_Complaint["status"];
  sarprasType?: SarprasType;
  handlerName?: string | null;
  location: string;
  createdAt: string;
  updatedAt: string;
  rejectionReason: string | null;
};

function formatWibDateTime(iso: string): string {
  try {
    return (
      new Intl.DateTimeFormat("id-ID", {
        day: "numeric",
        month: "long",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit",
        timeZone: "Asia/Jakarta",
      }).format(new Date(iso)) + " WIB"
    );
  } catch {
    return iso;
  }
}

export async function trackTicket(ticketCode: string): Promise<TrackResult> {
  const authUser = await getAuthenticatedUser();
  if (!authUser) {
    return { found: false };
  }

  const code = (ticketCode || "").trim().toUpperCase();

  // Kembalikan respons identik untuk format salah dan tidak ditemukan
  // agar tidak membantu enumerasi
  if (!isValidTicketCodeFormat(code)) {
    return { found: false };
  }

  // ── Rate limiting: 30 percobaan per jam per IP ──
  // (Dilakukan secara best-effort; jika tabel belum ada, lanjut tanpa limit)
  try {
    const salt = process.env.IP_HASH_SALT;
    if (salt) {
      const hdrs = await headers();
      const ip =
        hdrs.get("x-forwarded-for")?.split(",")[0]?.trim() ||
        hdrs.get("x-real-ip") ||
        null;
      if (ip) {
        const ipHash = createHash("sha256")
          .update(ip + salt)
          .digest("hex")
          .slice(0, 32);
        const supabaseCheck = createServiceClient();
        const oneHourAgo = new Date(Date.now() - 60 * 60 * 1000).toISOString();

        const { count } = await supabaseCheck
          .from("ticket_track_logs")
          .select("*", { count: "exact", head: true })
          .eq("ip_hash", ipHash)
          .gte("attempted_at", oneHourAgo);

        if ((count ?? 0) >= 30) {
          return { found: false }; // Sama dengan tidak ditemukan
        }

        // Catat percobaan ini (best-effort, tetap di-await agar tidak terputus di serverless)
        await supabaseCheck.from("ticket_track_logs").insert({ ip_hash: ipHash });
      }
    }
  } catch {
    // Graceful degradation jika tabel belum ada
  }

  const supabase = createServiceClient();
  let rowData: Record<string, unknown> | null = null;

  const res = await supabase
    .from("complaints")
    .select(
      `ticket_code, status, sarpras_type, handler_name, rejection_reason, created_at, updated_at,
       locations ( name, floor )`
    )
    .eq("ticket_code", code)
    .maybeSingle();

  if (res.error && res.error.code === "42703") {
    const fb = await supabase
      .from("complaints")
      .select(
        `ticket_code, status, rejection_reason, created_at, updated_at,
         locations ( name, floor )`
      )
      .eq("ticket_code", code)
      .maybeSingle();
    rowData = fb.data as Record<string, unknown> | null;
  } else if (!res.error) {
    rowData = res.data as Record<string, unknown> | null;
  }

  // Kembalikan respons identik untuk "tidak ada" agar tidak membantu enumerasi
  if (!rowData) return { found: false };

  const loc = (rowData.locations as unknown) as { name: string; floor: string | null } | null;
  const locationLabel = loc
    ? loc.floor
      ? `${loc.name} (${loc.floor})`
      : loc.name
    : "Tidak diketahui";

  return {
    found: true,
    ticket: {
      ticketCode: String(rowData.ticket_code),
      status: rowData.status as Database_Complaint["status"],
      sarprasType:
        rowData.sarpras_type === "prasarana" ? "prasarana" : "sarana",
      handlerName:
        typeof rowData.handler_name === "string" ? rowData.handler_name : null,
      location: locationLabel,
      createdAt: formatWibDateTime(String(rowData.created_at)),
      updatedAt: formatWibDateTime(String(rowData.updated_at)),
      rejectionReason:
        typeof rowData.rejection_reason === "string" ? rowData.rejection_reason : null,
    },
  };
}

export async function getMyTickets(): Promise<PublicTicketView[]> {
  const authUser = await getAuthenticatedUser();
  if (!authUser) return [];

  const supabase = createServiceClient();
  const res = await supabase
    .from("complaints")
    .select(
      `ticket_code, status, sarpras_type, handler_name, rejection_reason, created_at, updated_at,
       locations ( name, floor )`
    )
    .eq("user_id", authUser.id)
    .order("created_at", { ascending: false })
    .limit(20);

  if (res.error || !res.data) {
    return [];
  }

  return res.data.map((row) => {
    const loc = (row.locations as unknown) as { name: string; floor: string | null } | null;
    const locationLabel = loc
      ? loc.floor
        ? `${loc.name} (${loc.floor})`
        : loc.name
      : "Tidak diketahui";

    return {
      ticketCode: row.ticket_code,
      status: row.status as Database_Complaint["status"],
      sarprasType: row.sarpras_type === "prasarana" ? "prasarana" : "sarana",
      handlerName: row.handler_name ?? null,
      location: locationLabel,
      createdAt: formatWibDateTime(row.created_at),
      updatedAt: formatWibDateTime(row.updated_at),
      rejectionReason: row.rejection_reason ?? null,
    };
  });
}
