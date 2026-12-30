import { createHmac, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";
import type { OrgRole } from "@/db/schema";

export const SESSION_COOKIE_NAME = "ruangosis_session";
const SESSION_TTL_SECONDS = 60 * 60 * 24 * 7; // 7 hari

/**
 * Konteks sesi pengguna terautentikasi untuk edisi Single-School Dinamis.
 */
export interface AuthSession {
  userId: string;
  periodId: string;
  role: OrgRole;
  divisionId: string | null;
  email: string;
  fullName: string;
  exp: number;
}

export class AuthorizationError extends Error {
  constructor(message = "Anda tidak memiliki hak akses untuk aksi ini.") {
    super(message);
    this.name = "AuthorizationError";
  }
}

export function getAuthSecret(): string {
  const secret = process.env.AUTH_SECRET;
  if (secret && secret.length >= 16) {
    return secret;
  }
  if (process.env.NODE_ENV === "production") {
    throw new Error(
      "AUTH_SECRET wajib diatur (minimal 16 karakter) di lingkungan produksi.",
    );
  }
  return "dev-only-ruangosis-secret-change-in-production";
}

function signPayload(encodedPayload: string): string {
  return createHmac("sha256", getAuthSecret())
    .update(encodedPayload)
    .digest("base64url");
}

function safeEqual(a: string, b: string): boolean {
  const bufA = Buffer.from(a);
  const bufB = Buffer.from(b);
  if (bufA.length !== bufB.length) return false;
  return timingSafeEqual(bufA, bufB);
}

export function encodeSessionToken(
  session: Omit<AuthSession, "exp">,
  ttlSeconds = SESSION_TTL_SECONDS,
): string {
  const payload: AuthSession = {
    ...session,
    exp: Math.floor(Date.now() / 1000) + ttlSeconds,
  };
  const encoded = Buffer.from(JSON.stringify(payload), "utf8").toString(
    "base64url",
  );
  const signature = signPayload(encoded);
  return `${encoded}.${signature}`;
}

export function decodeSessionToken(token: string): AuthSession | null {
  const parts = token.split(".");
  if (parts.length !== 2) return null;
  const [encoded, signature] = parts;
  if (!encoded || !signature) return null;

  const expected = signPayload(encoded);
  if (!safeEqual(signature, expected)) return null;

  try {
    const parsed = JSON.parse(
      Buffer.from(encoded, "base64url").toString("utf8"),
    ) as AuthSession;
    if (
      !parsed.userId ||
      !parsed.periodId ||
      !parsed.role ||
      typeof parsed.exp !== "number"
    ) {
      return null;
    }
    if (parsed.exp < Math.floor(Date.now() / 1000)) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export async function createSessionCookie(
  session: Omit<AuthSession, "exp">,
): Promise<void> {
  const token = encodeSessionToken(session);
  const cookieStore = await cookies();
  cookieStore.set(SESSION_COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: SESSION_TTL_SECONDS,
  });
}

export async function clearSessionCookie(): Promise<void> {
  const cookieStore = await cookies();
  cookieStore.delete(SESSION_COOKIE_NAME);
}

export async function getSession(): Promise<AuthSession | null> {
  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIE_NAME)?.value;
  if (!token) return null;
  return decodeSessionToken(token);
}

/**
 * Memastikan sesi memiliki salah satu peran yang diizinkan sesuai matriks RBAC PRD v2.0 Bagian 3.
 */
export function requireRole(
  session: AuthSession | null,
  allowedRoles: readonly OrgRole[],
): asserts session is AuthSession {
  if (!session) {
    throw new AuthorizationError("Silakan masuk terlebih dahulu.");
  }
  if (!allowedRoles.includes(session.role)) {
    throw new AuthorizationError();
  }
}
