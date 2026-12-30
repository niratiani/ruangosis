import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";

export const QR_WINDOW_SECONDS = 60;

export function generateMeetingQrSecret(): string {
  return randomBytes(16).toString("hex");
}

export function getCurrentQrSlot(nowMs = Date.now()): number {
  return Math.floor(nowMs / (QR_WINDOW_SECONDS * 1000));
}

export function getQrSecondsRemaining(nowMs = Date.now()): number {
  const elapsed = Math.floor(nowMs / 1000) % QR_WINDOW_SECONDS;
  return QR_WINDOW_SECONDS - elapsed;
}

function computeSlotSignature(
  meetingId: string,
  qrSecret: string,
  slot: number,
): string {
  return createHmac("sha256", qrSecret)
    .update(`${meetingId}:${slot}`)
    .digest("hex");
}

export function computeMeetingQrToken(
  meetingId: string,
  qrSecret: string,
  slot = getCurrentQrSlot(),
): {
  shortCode: string;
  token: string;
  slot: number;
  secondsRemaining: number;
} {
  const sig = computeSlotSignature(meetingId, qrSecret, slot);
  const shortCode = sig.slice(0, 6).toUpperCase();
  const token = `${slot}.${sig.slice(0, 16)}`;
  return {
    shortCode,
    token,
    slot,
    secondsRemaining: getQrSecondsRemaining(),
  };
}

function safeEqual(a: string, b: string): boolean {
  const bufA = Buffer.from(a);
  const bufB = Buffer.from(b);
  if (bufA.length !== bufB.length) return false;
  return timingSafeEqual(bufA, bufB);
}

/**
 * Memvalidasi token QR penuh (`<slot>.<sig16>`) atau kode pendek 6 karakter.
 * Memberikan toleransi 1 slot sebelumnya (60 detik) untuk menghindari gagal scan tepat saat pergantian detik.
 */
export function verifyMeetingQrInput(
  meetingId: string,
  qrSecret: string,
  rawInput: string,
): boolean {
  const trimmed = rawInput.trim();
  if (!trimmed || !qrSecret) return false;

  const currentSlot = getCurrentQrSlot();
  const allowedSlots = [currentSlot, currentSlot - 1];

  // Format token penuh dari hasil scan URL QR: "<slot>.<sig16>"
  if (trimmed.includes(".")) {
    const [slotStr, providedSig] = trimmed.split(".");
    const slotNum = Number(slotStr);
    if (!Number.isInteger(slotNum) || !providedSig) return false;
    if (!allowedSlots.includes(slotNum)) return false;

    const expectedSig = computeSlotSignature(meetingId, qrSecret, slotNum).slice(
      0,
      16,
    );
    return safeEqual(providedSig.toLowerCase(), expectedSig.toLowerCase());
  }

  // Format kode pendek 6 karakter yang diketik manual
  const normalizedCode = trimmed.replaceAll("-", "").replaceAll(" ", "").toUpperCase();
  if (normalizedCode.length !== 6) return false;

  return allowedSlots.some((slot) => {
    const expectedCode = computeSlotSignature(meetingId, qrSecret, slot)
      .slice(0, 6)
      .toUpperCase();
    return safeEqual(normalizedCode, expectedCode);
  });
}
