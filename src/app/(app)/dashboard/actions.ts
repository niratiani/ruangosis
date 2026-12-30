"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "@/db";
import { announcementReads, announcements, auditLogs } from "@/db/schema";
import { AuthorizationError, getSession, requireRole } from "@/lib/auth";

export interface DashboardActionState {
  ok: boolean;
  message?: string;
  error?: string;
  fieldErrors?: Record<string, string>;
}

const acknowledgeSchema = z.object({
  announcementId: z.string().uuid("ID pengumuman tidak valid."),
});

const createAnnouncementSchema = z.object({
  title: z
    .string()
    .trim()
    .min(3, "Judul pengumuman minimal 3 karakter.")
    .max(160, "Judul pengumuman maksimal 160 karakter."),
  body: z
    .string()
    .trim()
    .min(5, "Isi pengumuman minimal 5 karakter.")
    .max(2000, "Isi pengumuman maksimal 2000 karakter."),
  targetDivisionId: z.string().trim().optional(),
});

export async function acknowledgeAnnouncementAction(
  announcementId: string,
): Promise<DashboardActionState> {
  const session = await getSession();
  if (!session) {
    return { ok: false, error: "Silakan masuk terlebih dahulu." };
  }

  const parsed = acknowledgeSchema.safeParse({ announcementId });
  if (!parsed.success) {
    return { ok: false, error: "ID pengumuman tidak valid." };
  }

  try {
    await db
      .insert(announcementReads)
      .values({
        announcementId: parsed.data.announcementId,
        userId: session.userId,
        readAt: new Date(),
      })
      .onConflictDoNothing({
        target: [announcementReads.announcementId, announcementReads.userId],
      });

    revalidatePath("/dashboard");
    return { ok: true, message: "Konfirmasi baca tersimpan." };
  } catch (err) {
    console.error("Acknowledge announcement error:", err);
    return { ok: false, error: "Gagal menyimpan konfirmasi baca." };
  }
}

export async function createAnnouncementAction(
  _prevState: DashboardActionState,
  formData: FormData,
): Promise<DashboardActionState> {
  try {
    const session = await getSession();
    requireRole(session, ["PEMBINA", "BPH"]);

    const parsed = createAnnouncementSchema.safeParse({
      title: formData.get("title"),
      body: formData.get("body"),
      targetDivisionId: formData.get("targetDivisionId") ?? "",
    });

    if (!parsed.success) {
      const fieldErrors: Record<string, string> = {};
      for (const issue of parsed.error.issues) {
        const key = String(issue.path[0] ?? "form");
        if (!fieldErrors[key]) fieldErrors[key] = issue.message;
      }
      return {
        ok: false,
        error: "Periksa kembali isi pengumuman.",
        fieldErrors,
      };
    }

    const targetDivisionId = parsed.data.targetDivisionId || null;

    const [created] = await db
      .insert(announcements)
      .values({
        periodId: session.periodId,
        title: parsed.data.title,
        body: parsed.data.body,
        targetDivisionId,
        createdBy: session.userId,
      })
      .returning();

    await db.insert(auditLogs).values({
      actorId: session.userId,
      entityType: "announcement",
      entityId: created.id,
      action: "CREATE_ANNOUNCEMENT",
      payloadDiff: { title: created.title, targetDivisionId },
    });

    revalidatePath("/dashboard");
    return { ok: true, message: "Pengumuman berhasil diterbitkan." };
  } catch (err) {
    if (err instanceof AuthorizationError) {
      return { ok: false, error: err.message };
    }
    console.error("Create announcement error:", err);
    return { ok: false, error: "Gagal menerbitkan pengumuman." };
  }
}
