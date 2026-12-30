"use server";

import { and, eq } from "drizzle-orm";
import { redirect } from "next/navigation";
import { z } from "zod";
import { db } from "@/db";
import { auditLogs, divisions, memberships, periods, users } from "@/db/schema";
import { createSessionCookie } from "@/lib/auth";
import { verifyDivisionInviteCode } from "@/lib/invite";
import { hashPassword, verifyPassword } from "@/lib/password";

export interface AuthFormState {
  ok: boolean;
  error?: string;
  fieldErrors?: Record<string, string>;
}

const loginSchema = z.object({
  email: z.string().trim().email("Masukkan alamat email yang valid."),
  password: z.string().min(1, "Kata sandi wajib diisi."),
  next: z.string().optional(),
});

const joinInviteSchema = z.object({
  inviteCode: z.string().trim().min(5, "Kode undangan divisi wajib diisi."),
  fullName: z
    .string()
    .trim()
    .min(3, "Nama lengkap minimal 3 karakter.")
    .max(120, "Nama lengkap maksimal 120 karakter."),
  email: z.string().trim().email("Masukkan alamat email yang valid."),
  phoneWa: z
    .string()
    .trim()
    .max(24, "Nomor WhatsApp maksimal 24 karakter.")
    .optional(),
  password: z
    .string()
    .min(8, "Kata sandi minimal 8 karakter.")
    .max(128, "Kata sandi terlalu panjang."),
});

function sanitizeNextPath(nextPath: string | undefined): string {
  if (!nextPath) return "/dashboard";
  if (nextPath.startsWith("/") && !nextPath.startsWith("//")) {
    return nextPath;
  }
  return "/dashboard";
}

function zodFieldErrors(error: z.ZodError): Record<string, string> {
  const result: Record<string, string> = {};
  for (const issue of error.issues) {
    const key = String(issue.path[0] ?? "form");
    if (!result[key]) {
      result[key] = issue.message;
    }
  }
  return result;
}

export async function loginAction(
  _prevState: AuthFormState,
  formData: FormData,
): Promise<AuthFormState> {
  const parsed = loginSchema.safeParse({
    email: formData.get("email"),
    password: formData.get("password"),
    next: formData.get("next") ?? undefined,
  });

  if (!parsed.success) {
    return {
      ok: false,
      error: "Periksa kembali email dan kata sandi Anda.",
      fieldErrors: zodFieldErrors(parsed.error),
    };
  }

  let redirectTo = "/dashboard";

  try {
    const normalizedEmail = parsed.data.email.toLowerCase();
    const [user] = await db
      .select()
      .from(users)
      .where(eq(users.email, normalizedEmail))
      .limit(1);

    if (!user || !user.passwordHash) {
      return {
        ok: false,
        error: "Email atau kata sandi tidak cocok.",
      };
    }

    const passwordMatches = verifyPassword(
      parsed.data.password,
      user.passwordHash,
    );
    if (!passwordMatches) {
      return {
        ok: false,
        error: "Email atau kata sandi tidak cocok.",
      };
    }

    // Ambil periode aktif dan keanggotaan aktif pengguna
    const [activePeriod] = await db
      .select()
      .from(periods)
      .where(eq(periods.status, "ACTIVE"))
      .limit(1);

    if (!activePeriod) {
      return {
        ok: false,
        error:
          "Belum ada periode kepengurusan aktif. Hubungi Pembina OSIS untuk mengaktifkan periode.",
      };
    }

    const [membership] = await db
      .select()
      .from(memberships)
      .where(
        and(
          eq(memberships.periodId, activePeriod.id),
          eq(memberships.userId, user.id),
          eq(memberships.isActive, true),
        ),
      )
      .limit(1);

    if (!membership) {
      return {
        ok: false,
        error:
          "Akun Anda belum aktif pada periode berjalan. Silakan gabung menggunakan kode undangan divisi dari Pembina/BPH.",
      };
    }

    await createSessionCookie({
      userId: user.id,
      periodId: activePeriod.id,
      role: membership.role,
      divisionId: membership.divisionId,
      email: user.email,
      fullName: user.fullName,
    });

    const requestedNext = sanitizeNextPath(parsed.data.next);
    redirectTo =
      requestedNext === "/dashboard" &&
      (membership.role === "PEMBINA" || membership.role === "BPH")
        ? "/dashboard"
        : requestedNext;
  } catch (err) {
    console.error("Login error:", err);
    return {
      ok: false,
      error:
        "Gagal terhubung ke server database. Pastikan PostgreSQL berjalan dan seed sudah dijalankan.",
    };
  }

  redirect(redirectTo);
}

export async function joinWithInviteAction(
  _prevState: AuthFormState,
  formData: FormData,
): Promise<AuthFormState> {
  const parsed = joinInviteSchema.safeParse({
    inviteCode: formData.get("inviteCode"),
    fullName: formData.get("fullName"),
    email: formData.get("email"),
    phoneWa: formData.get("phoneWa") ?? "",
    password: formData.get("password"),
  });

  if (!parsed.success) {
    return {
      ok: false,
      error: "Lengkapi seluruh kolom pendaftaran dengan benar.",
      fieldErrors: zodFieldErrors(parsed.error),
    };
  }

  const inviteCheck = verifyDivisionInviteCode(parsed.data.inviteCode);
  if (!inviteCheck.ok) {
    return {
      ok: false,
      error: inviteCheck.error,
      fieldErrors: { inviteCode: inviteCheck.error },
    };
  }

  const invite = inviteCheck.payload;

  try {
    const [period] = await db
      .select()
      .from(periods)
      .where(eq(periods.id, invite.p))
      .limit(1);

    if (!period || period.status === "ARCHIVED") {
      return {
        ok: false,
        error: "Periode pada kode undangan sudah tidak aktif atau diarsipkan.",
      };
    }

    let divisionName: string | null = null;
    if (invite.d) {
      const [division] = await db
        .select()
        .from(divisions)
        .where(
          and(
            eq(divisions.id, invite.d),
            eq(divisions.periodId, period.id),
            eq(divisions.isActive, true),
          ),
        )
        .limit(1);

      if (!division) {
        return {
          ok: false,
          error:
            "Divisi pada kode undangan sudah dinonaktifkan. Minta kode baru dari Pembina/BPH.",
        };
      }
      divisionName = division.name;
    }

    const normalizedEmail = parsed.data.email.toLowerCase();
    const [existingUser] = await db
      .select()
      .from(users)
      .where(eq(users.email, normalizedEmail))
      .limit(1);

    if (existingUser) {
      return {
        ok: false,
        error:
          "Email ini sudah terdaftar. Silakan pindah ke tab Masuk menggunakan email dan kata sandi Anda.",
        fieldErrors: { email: "Email sudah terdaftar." },
      };
    }

    const passwordHash = hashPassword(parsed.data.password);

    const [createdUser] = await db
      .insert(users)
      .values({
        fullName: parsed.data.fullName,
        email: normalizedEmail,
        phoneWa: parsed.data.phoneWa || null,
        passwordHash,
      })
      .returning();

    const positionTitle = divisionName
      ? `${invite.r === "SEKBID_LEAD" ? "Ketua" : "Anggota"} ${divisionName}`.slice(
          0,
          80,
        )
      : invite.r;

    await db.insert(memberships).values({
      periodId: period.id,
      userId: createdUser.id,
      divisionId: invite.d,
      role: invite.r,
      positionTitle,
      isActive: true,
    });

    await db.insert(auditLogs).values({
      actorId: createdUser.id,
      entityType: "membership",
      entityId: createdUser.id,
      action: "JOIN_VIA_INVITE",
      payloadDiff: {
        role: invite.r,
        divisionId: invite.d,
        periodLabel: period.label,
      },
    });

    await createSessionCookie({
      userId: createdUser.id,
      periodId: period.id,
      role: invite.r,
      divisionId: invite.d,
      email: createdUser.email,
      fullName: createdUser.fullName,
    });
  } catch (err) {
    console.error("Join invite error:", err);
    return {
      ok: false,
      error:
        "Gagal memproses pendaftaran kode undangan. Pastikan database PostgreSQL aktif.",
    };
  }

  redirect("/dashboard");
}
