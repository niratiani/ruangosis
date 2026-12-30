"use server";

import { and, eq, inArray } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "@/db";
import {
  auditLogs,
  divisions,
  memberships,
  periods,
  programs,
} from "@/db/schema";
import {
  AuthorizationError,
  createSessionCookie,
  getSession,
  requireRole,
} from "@/lib/auth";

export interface RegenerateActionState {
  ok: boolean;
  message?: string;
  error?: string;
  fieldErrors?: Record<string, string>;
  newPeriodLabel?: string;
  clonedCount?: number;
}

const regenerateSchema = z.object({
  newPeriodLabel: z
    .string()
    .trim()
    .regex(
      /^\d{4}\/\d{4}$/,
      "Format label periode harus YYYY/YYYY (contoh: 2027/2028).",
    ),
  startDate: z.string().trim().optional(),
  endDate: z.string().trim().optional(),
  copyMissions: z.boolean().default(true),
  confirmArchive: z.boolean().refine((v) => v === true, {
    message:
      "Centang konfirmasi penguncian periode lama menjadi Read-Only Vault.",
  }),
});

export async function archiveAndRegenerateAction(
  _prevState: RegenerateActionState,
  formData: FormData,
): Promise<RegenerateActionState> {
  try {
    const session = await getSession();
    // Ketat khusus role PEMBINA sesuai FR-08 dan Layar 05 wireframe
    requireRole(session, ["PEMBINA"]);

    const parsed = regenerateSchema.safeParse({
      newPeriodLabel: formData.get("newPeriodLabel"),
      startDate: formData.get("startDate") ?? "",
      endDate: formData.get("endDate") ?? "",
      copyMissions: formData.get("copyMissions") === "on",
      confirmArchive: formData.get("confirmArchive") === "on",
    });

    if (!parsed.success) {
      const fieldErrors: Record<string, string> = {};
      for (const issue of parsed.error.issues) {
        const key = String(issue.path[0] ?? "form");
        if (!fieldErrors[key]) fieldErrors[key] = issue.message;
      }
      return {
        ok: false,
        error: "Periksa kembali parameter regenerasi periode.",
        fieldErrors,
      };
    }

    const selectedProgramIds = formData
      .getAll("programIds")
      .map((v) => String(v).trim())
      .filter(Boolean);

    const [activePeriod] = await db
      .select()
      .from(periods)
      .where(eq(periods.status, "ACTIVE"))
      .limit(1);

    if (!activePeriod) {
      return {
        ok: false,
        error: "Tidak ditemukan periode aktif untuk diarsipkan.",
      };
    }

    const [duplicateLabel] = await db
      .select({ id: periods.id })
      .from(periods)
      .where(eq(periods.label, parsed.data.newPeriodLabel))
      .limit(1);

    if (duplicateLabel) {
      return {
        ok: false,
        error: `Periode ${parsed.data.newPeriodLabel} sudah ada di database.`,
        fieldErrors: { newPeriodLabel: "Label periode sudah digunakan." },
      };
    }

    const result = await db.transaction(async (tx) => {
      // 1. Kunci periode lama menjadi ARCHIVED (Read-Only Vault)
      await tx
        .update(periods)
        .set({ status: "ARCHIVED" })
        .where(eq(periods.id, activePeriod.id));

      // 2. Buat periode baru ACTIVE
      const [newPeriod] = await tx
        .insert(periods)
        .values({
          label: parsed.data.newPeriodLabel,
          vision: parsed.data.copyMissions ? activePeriod.vision : null,
          missionsJson: parsed.data.copyMissions
            ? activePeriod.missionsJson
            : [],
          status: "ACTIVE",
          startDate: parsed.data.startDate || null,
          endDate: parsed.data.endDate || null,
        })
        .returning();

      // 3. Kloning struktur Seksi Bidang aktif ke periode baru
      const oldDivisions = await tx
        .select()
        .from(divisions)
        .where(
          and(
            eq(divisions.periodId, activePeriod.id),
            eq(divisions.isActive, true),
          ),
        );

      const divisionMap = new Map<string, string>();
      for (const div of oldDivisions) {
        const [newDiv] = await tx
          .insert(divisions)
          .values({
            periodId: newPeriod.id,
            code: div.code,
            name: div.name,
            description: div.description,
            sortOrder: div.sortOrder,
            isActive: true,
          })
          .returning({ id: divisions.id });
        divisionMap.set(div.id, newDiv.id);
      }

      // 4. Daftarkan hanya PEMBINA saat ini ke periode baru (tanpa menyalin anggota lama)
      await tx.insert(memberships).values({
        periodId: newPeriod.id,
        userId: session.userId,
        divisionId: null,
        role: "PEMBINA",
        positionTitle: "Pembina OSIS",
        isActive: true,
      });

      // 5. Kloning proker terpilih TANPA menyalin tugas selesai, nominal kas, atau anggota lama
      let clonedCount = 0;
      if (selectedProgramIds.length > 0 && divisionMap.size > 0) {
        const sourcePrograms = await tx
          .select()
          .from(programs)
          .where(
            and(
              eq(programs.periodId, activePeriod.id),
              inArray(programs.id, selectedProgramIds),
            ),
          );

        const defaultNewDivisionId = Array.from(divisionMap.values())[0];
        const fallbackStart = parsed.data.startDate || new Date().toISOString().slice(0, 10);
        const fallbackEnd = parsed.data.endDate || fallbackStart;

        for (const oldProg of sourcePrograms) {
          const mappedDivisionId =
            divisionMap.get(oldProg.divisionId) ?? defaultNewDivisionId;
          if (!mappedDivisionId) continue;

          await tx.insert(programs).values({
            periodId: newPeriod.id,
            divisionId: mappedDivisionId,
            leadUserId: session.userId, // PIC sementara Pembina; anggota lama tidak disalin
            missionIdx: oldProg.missionIdx,
            title: oldProg.title,
            summary: oldProg.summary,
            locationRoom: oldProg.locationRoom,
            rabAmount: 0, // Nominal kas/RAB lama tidak disalin
            customFieldsJson: oldProg.customFieldsJson,
            status: "DRAFT",
            startDate: fallbackStart,
            endDate: fallbackEnd,
            clonedFromId: oldProg.id,
          });
          clonedCount += 1;
        }
      }

      await tx.insert(auditLogs).values({
        actorId: session.userId,
        entityType: "period",
        entityId: newPeriod.id,
        action: "ARCHIVE_AND_REGENERATE",
        payloadDiff: {
          archivedPeriodLabel: activePeriod.label,
          newPeriodLabel: newPeriod.label,
          clonedProgramCount: clonedCount,
          clonedDivisionCount: divisionMap.size,
        },
      });

      return { newPeriod, clonedCount };
    });

    // Perbarui cookie sesi PEMBINA agar langsung berada di periode baru
    await createSessionCookie({
      userId: session.userId,
      periodId: result.newPeriod.id,
      role: session.role,
      divisionId: null,
      email: session.email,
      fullName: session.fullName,
    });

    revalidatePath("/");
    revalidatePath("/dashboard");
    revalidatePath("/programs");
    revalidatePath("/meetings");
    revalidatePath("/finance");
    revalidatePath("/documents");
    revalidatePath("/settings");
    revalidatePath("/settings/periods/regenerate");

    return {
      ok: true,
      newPeriodLabel: result.newPeriod.label,
      clonedCount: result.clonedCount,
      message: `Periode ${activePeriod.label} telah dikunci (ARCHIVED). Periode baru ${result.newPeriod.label} aktif dengan ${result.clonedCount} proker hasil kloning.`,
    };
  } catch (err) {
    if (err instanceof AuthorizationError) {
      return { ok: false, error: err.message };
    }
    console.error("Regenerate period error:", err);
    return {
      ok: false,
      error: "Gagal mengarsipkan periode dan membuka periode baru.",
    };
  }
}
