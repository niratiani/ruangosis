import { createHmac, timingSafeEqual } from "node:crypto";
import type { OrgRole } from "@/db/schema";
import { getAuthSecret } from "./auth";

export interface DivisionInvitePayload {
  /** Period UUID */
  p: string;
  /** Division UUID (nullable untuk BPH / MPK / lintas divisi) */
  d: string | null;
  /** Org role yang diberikan saat bergabung */
  r: OrgRole;
  /** Unix expiry timestamp (detik) */
  e: number;
}

const INVITE_PREFIX = "ROS";

function signBody(body: string): string {
  return createHmac("sha256", getAuthSecret())
    .update(`invite:${body}`)
    .digest("base64url")
    .slice(0, 16);
}

function safeEqual(a: string, b: string): boolean {
  const bufA = Buffer.from(a);
  const bufB = Buffer.from(b);
  if (bufA.length !== bufB.length) return false;
  return timingSafeEqual(bufA, bufB);
}

/**
 * Membuat kode undangan divisi bertanda tangan HMAC-SHA256 & berbatas waktu.
 * Tidak membutuhkan tabel tambahan sehingga menjaga skema DB tetap sinkron 100% dengan PRD v2.0.
 */
export function createDivisionInviteCode(params: {
  periodId: string;
  divisionId: string | null;
  role: OrgRole;
  expiresInDays?: number;
}): { code: string; expiresAt: Date } {
  const expiresInDays = params.expiresInDays ?? 7;
  const exp = Math.floor(Date.now() / 1000) + expiresInDays * 24 * 60 * 60;
  const payload: DivisionInvitePayload = {
    p: params.periodId,
    d: params.divisionId,
    r: params.role,
    e: exp,
  };
  const encoded = Buffer.from(JSON.stringify(payload), "utf8").toString(
    "base64url",
  );
  const sig = signBody(encoded);
  return {
    code: `${INVITE_PREFIX}.${encoded}.${sig}`,
    expiresAt: new Date(exp * 1000),
  };
}

export type VerifyInviteResult =
  | { ok: true; payload: DivisionInvitePayload }
  | { ok: false; error: string };

export function verifyDivisionInviteCode(rawCode: string): VerifyInviteResult {
  const trimmed = rawCode.trim();
  const parts = trimmed.split(".");
  if (parts.length !== 3 || parts[0] !== INVITE_PREFIX) {
    return {
      ok: false,
      error: "Format kode undangan tidak dikenali. Periksa kembali kode dari Pembina/BPH.",
    };
  }

  const [, encoded, sig] = parts;
  if (!encoded || !sig) {
    return { ok: false, error: "Kode undangan tidak lengkap." };
  }

  const expected = signBody(encoded);
  if (!safeEqual(sig, expected)) {
    return {
      ok: false,
      error: "Kode undangan tidak valid atau telah diubah.",
    };
  }

  try {
    const payload = JSON.parse(
      Buffer.from(encoded, "base64url").toString("utf8"),
    ) as DivisionInvitePayload;

    if (!payload.p || !payload.r || typeof payload.e !== "number") {
      return { ok: false, error: "Isi kode undangan tidak valid." };
    }

    if (payload.e < Math.floor(Date.now() / 1000)) {
      return {
        ok: false,
        error: "Kode undangan sudah kedaluwarsa. Minta kode baru dari Pembina/BPH.",
      };
    }

    return { ok: true, payload };
  } catch {
    return { ok: false, error: "Kode undangan gagal dibaca." };
  }
}
