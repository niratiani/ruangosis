import { randomBytes, scryptSync, timingSafeEqual } from "node:crypto";

const KEY_LENGTH = 64;

/**
 * Hash kata sandi menggunakan scrypt + salt acak 16 byte (bawaan Node.js crypto).
 * Format: `scrypt:<saltHex>:<hashHex>`
 */
export function hashPassword(password: string): string {
  const salt = randomBytes(16).toString("hex");
  const derived = scryptSync(password, salt, KEY_LENGTH).toString("hex");
  return `scrypt:${salt}:${derived}`;
}

/**
 * Verifikasi kata sandi secara constant-time terhadap hash `scrypt:<saltHex>:<hashHex>`.
 */
export function verifyPassword(password: string, storedHash: string): boolean {
  const parts = storedHash.split(":");
  if (parts.length !== 3 || parts[0] !== "scrypt") {
    return false;
  }

  const [, salt, originalHex] = parts;
  if (!salt || !originalHex) {
    return false;
  }

  try {
    const derived = scryptSync(password, salt, KEY_LENGTH);
    const original = Buffer.from(originalHex, "hex");
    if (derived.length !== original.length) {
      return false;
    }
    return timingSafeEqual(derived, original);
  } catch {
    return false;
  }
}
