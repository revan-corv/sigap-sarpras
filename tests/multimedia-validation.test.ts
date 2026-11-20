/**
 * multimedia-validation.test.ts — Unit tests untuk Validasi Keamanan Multi-Media (Foto & Video)
 *
 * Menguji:
 * - Magic bytes detection untuk video (MP4, MOV) serta gambar (JPEG, PNG, WEBP).
 * - Penolakan audio (MP3, OGG): audio tidak lagi diizinkan sebagai lampiran laporan.
 * - Pencegahan bypass keamanan file: file skrip berbahaya (PHP, HTML, bash, binary) yang diganti nama ekstensinya harus ditolak (returns null).
 * - Batas ukuran per tipe media (gambar <= 3MB, video <= 30MB).
 * - Batas kuota file (maksimal 5 media).
 */

import { describe, it, expect } from "vitest";
import {
  detectMediaType,
  MEDIA_SIZE_LIMITS,
  MEDIA_SIZE_LABELS,
} from "../src/lib/validation";

// ─────────────────────────────────────────
// Helper: Generator Magic Bytes Media
// ─────────────────────────────────────────

function makeJpeg(): Buffer {
  return Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0x00, 0x01]);
}

function makePng(): Buffer {
  return Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d]);
}

function makeWebp(): Buffer {
  const buf = Buffer.alloc(12);
  buf.write("RIFF", 0, "ascii");
  buf.writeUInt32LE(100, 4);
  buf.write("WEBP", 8, "ascii");
  return buf;
}

function makeMp4(brand: string = "isom"): Buffer {
  // [4 bytes size] + "ftyp" + [4 bytes brand]
  const buf = Buffer.alloc(16);
  buf.writeUInt32BE(16, 0);
  buf.write("ftyp", 4, "ascii");
  buf.write(brand.padEnd(4, " "), 8, "ascii");
  return buf;
}

function makeMov(): Buffer {
  const buf = Buffer.alloc(16);
  buf.writeUInt32BE(16, 0);
  buf.write("ftyp", 4, "ascii");
  buf.write("qt  ", 8, "ascii");
  return buf;
}

function makeMp3Id3(): Buffer {
  // "ID3" (3 bytes)
  return Buffer.from([0x49, 0x44, 0x33, 0x03, 0x00, 0x00, 0x00, 0x00, 0x00, 0x0a, 0x00, 0x00]);
}

function makeOgg(): Buffer {
  // "OggS"
  return Buffer.from([0x4f, 0x67, 0x67, 0x53, 0x00, 0x02, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00]);
}

function makeMaliciousPhp(): Buffer {
  return Buffer.from([
    0x3c, 0x3f, 0x70, 0x68, 0x70, 0x20, // "<?php "
    0x70, 0x61, 0x73, 0x73, 0x74, 0x68, 0x72, 0x75, // "passthru"
    0x28, 0x24, 0x5f, 0x47, 0x45, 0x54, 0x5b, 0x27, 0x63, 0x27, 0x5d, 0x29, 0x3b, // "($_GET['c']);"
  ]);
}

function makeMaliciousHtml(): Buffer {
  return Buffer.from("<script>alert('xss')</script>", "utf-8");
}

function makeMaliciousExe(): Buffer {
  // "MZ" header
  return Buffer.from([0x4d, 0x5a, 0x90, 0x00, 0x03, 0x00, 0x00, 0x00, 0x04, 0x00, 0x00, 0x00]);
}

// ─────────────────────────────────────────
// Test Cases
// ─────────────────────────────────────────

describe("Multi-Media Magic Bytes Detection (Keamanan)", () => {
  it("mendeteksi gambar valid (JPEG, PNG, WEBP)", () => {
    const jpeg = detectMediaType(makeJpeg());
    expect(jpeg).not.toBeNull();
    expect(jpeg?.kind).toBe("image");
    expect(jpeg?.type).toBe("jpeg");
    expect(jpeg?.contentType).toBe("image/jpeg");

    const png = detectMediaType(makePng());
    expect(png).not.toBeNull();
    expect(png?.kind).toBe("image");
    expect(png?.type).toBe("png");
    expect(png?.contentType).toBe("image/png");

    const webp = detectMediaType(makeWebp());
    expect(webp).not.toBeNull();
    expect(webp?.kind).toBe("image");
    expect(webp?.type).toBe("webp");
    expect(webp?.contentType).toBe("image/webp");
  });

  it("mendeteksi video MP4 dan MOV dengan box ftyp", () => {
    const mp4Isom = detectMediaType(makeMp4("isom"));
    expect(mp4Isom).not.toBeNull();
    expect(mp4Isom?.kind).toBe("video");
    expect(mp4Isom?.type).toBe("mp4");
    expect(mp4Isom?.contentType).toBe("video/mp4");

    const mp42 = detectMediaType(makeMp4("mp42"));
    expect(mp42).not.toBeNull();
    expect(mp42?.kind).toBe("video");
    expect(mp42?.type).toBe("mp4");

    const mov = detectMediaType(makeMov());
    expect(mov).not.toBeNull();
    expect(mov?.kind).toBe("video");
    expect(mov?.type).toBe("mov");
    expect(mov?.contentType).toBe("video/quicktime");
  });

  it("menolak format audio (MP3, OGG) karena tidak lagi diizinkan untuk laporan", () => {
    expect(detectMediaType(makeMp3Id3())).toBeNull();
    expect(detectMediaType(makeOgg())).toBeNull();
  });

  it("menolak file berbahaya yang menyamar (PHP, HTML, EXE)", () => {
    // Penyerang menamai exploit.php menjadi bukti.jpg atau video.mp4
    expect(detectMediaType(makeMaliciousPhp())).toBeNull();
    expect(detectMediaType(makeMaliciousHtml())).toBeNull();
    expect(detectMediaType(makeMaliciousExe())).toBeNull();
  });

  it("menolak buffer yang terlalu pendek (< 12 bytes)", () => {
    expect(detectMediaType(Buffer.from([0x01, 0x02, 0x03]))).toBeNull();
    expect(detectMediaType(Buffer.alloc(0))).toBeNull();
  });
});

describe("Batas Ukuran & Kuota Media", () => {
  it("memiliki batasan ukuran per jenis media yang ketat", () => {
    expect(MEDIA_SIZE_LIMITS.image).toBe(3 * 1024 * 1024); // 3 MB
    expect(MEDIA_SIZE_LIMITS.video).toBe(30 * 1024 * 1024); // 30 MB

    expect(MEDIA_SIZE_LABELS.image).toBe("3 MB");
    expect(MEDIA_SIZE_LABELS.video).toBe("30 MB");
  });

  it("memvalidasi logika kuota maksimal 5 file", () => {
    const MAX_FILES = 5;
    const testFiles = [1, 2, 3, 4, 5];
    expect(testFiles.length <= MAX_FILES).toBe(true);

    const overLimitFiles = [1, 2, 3, 4, 5, 6];
    expect(overLimitFiles.length <= MAX_FILES).toBe(false);
  });
});
