"use server";

import { and, eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "@/db";
import {
  auditLogs,
  divisions,
  periods,
  schoolSettings,
  type OrgRole,
} from "@/db/schema";
import { AuthorizationError, getSession, requireRole } from "@/lib/auth";
import { createDivisionInviteCode } from "@/lib/invite";

export interface ActionState {
  ok: boolean;
  message?: string;
  error?: string;
  fieldErrors?: Record<string, string>;
}

const ALLOWED_APPROVAL_STEPS = [
  "SEKBID_LEAD",
  "BPH",
  "MPK",
  "PEMBINA",
] as const;

const schoolProfileSchema = z.object({
  schoolName: z
    .string()
    .trim()
    .min(3, "Nama sekolah minimal 3 karakter.")
    .max(160, "Nama sekolah maksimal 160 karakter."),
  schoolType: z.enum(["SMA", "SMK", "MA"]),
  npsn: z
    .string()
    .trim()
    .refine(
      (val) => val === "" || /^\d{8}$/.test(val),
      "NPSN opsional, namun jika diisi wajib 8 digit angka.",
    ),
  logoUrl: z
    .string()
    .trim()
    .refine((val) => {
      if (val === "") return true;
      try {
        const parsed = new URL(val);
        return parsed.protocol === "https:" || parsed.protocol === "http:";
      } catch {
        return false;
      }
    }, "URL logo harus diawali http:// atau https://."),
});

const divisionSchema = z.object({
  code: z
    .string()
    .trim()
    .min(2, "Kode Sekbid minimal 2 karakter.")
    .max(20, "Kode Sekbid maksimal 20 karakter.")
    .transform((val) => val.toUpperCase()),
  name: z
    .string()
    .trim()
    .min(3, "Nama Sekbid minimal 3 karakter.")
    .max(120, "Nama Sekbid maksimal 120 karakter."),
  description: z
    .string()
    .trim()
    .max(500, "Deskripsi maksimal 500 karakter.")
    .optional(),
  sortOrder: z.coerce
    .number()
    .int("Urutan harus berupa bilangan bulat.")
    .min(0, "Urutan minimal 0.")
    .max(999, "Urutan maksimal 999."),
});

const workflowSchema = z.object({
  letterFormat: z
    .string()
    .trim()
    .min(5, "Format nomor surat minimal 5 karakter.")
    .max(120, "Format nomor surat maksimal 120 karakter.")
    .refine(
      (val) => val.includes("{no}") || val.includes("{no_urut}"),
      "Format nomor surat wajib menyertakan placeholder {no}.",
    ),
  approvalStepsJson: z.string().min(2, "Minimal 1 tahap persetujuan wajib ada."),
});

const generateInviteSchema = z.object({
  divisionId: z.string().trim().optional(),
  role: z.enum(["BPH", "SEKBID_LEAD", "MEMBER", "MPK"]),
  expiresInDays: z.coerce.number().int().min(1).max(30).default(7),
});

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

function revalidateSchoolPaths() {
  revalidatePath("/");
  revalidatePath("/login");
  revalidatePath("/dashboard");
  revalidatePath("/settings");
}

async function ensureSettingsAccess() {
  const session = await getSession();
  requireRole(session, ["PEMBINA", "BPH"]);
  return session;
}

function handleActionError(err: unknown): ActionState {
  if (err instanceof AuthorizationError) {
    return { ok: false, error: err.message };
  }
  console.error("Settings action error:", err);
  return {
    ok: false,
    error: "Terjadi kendala saat menyimpan perubahan ke database.",
  };
}

export async function updateSchoolProfileAction(
  _prevState: ActionState,
  formData: FormData,
): Promise<ActionState> {
  try {
    const session = await ensureSettingsAccess();
    const parsed = schoolProfileSchema.safeParse({
      schoolName: formData.get("schoolName"),
      schoolType: formData.get("schoolType"),
      npsn: formData.get("npsn") ?? "",
      logoUrl: formData.get("logoUrl") ?? "",
    });

    if (!parsed.success) {
      return {
        ok: false,
        error: "Periksa kembali data profil sekolah.",
        fieldErrors: zodFieldErrors(parsed.error),
      };
    }

    const [existing] = await db.select().from(schoolSettings).limit(1);
    const values = {
      schoolName: parsed.data.schoolName,
      schoolType: parsed.data.schoolType,
      npsn: parsed.data.npsn || null,
      logoUrl: parsed.data.logoUrl || null,
      updatedAt: new Date(),
    };

    let targetId: string;
    if (existing) {
      await db
        .update(schoolSettings)
        .set(values)
        .where(eq(schoolSettings.id, existing.id));
      targetId = existing.id;
    } else {
      const [created] = await db
        .insert(schoolSettings)
        .values(values)
        .returning({ id: schoolSettings.id });
      targetId = created.id;
    }

    await db.insert(auditLogs).values({
      actorId: session.userId,
      entityType: "school_settings",
      entityId: targetId,
      action: "UPDATE_PROFILE",
      payloadDiff: values,
    });

    revalidateSchoolPaths();
    return { ok: true, message: "Profil sekolah berhasil diperbarui." };
  } catch (err) {
    return handleActionError(err);
  }
}

export async function createDivisionAction(
  _prevState: ActionState,
  formData: FormData,
): Promise<ActionState> {
  try {
    const session = await ensureSettingsAccess();
    const parsed = divisionSchema.safeParse({
      code: formData.get("code"),
      name: formData.get("name"),
      description: formData.get("description") ?? "",
      sortOrder: formData.get("sortOrder") ?? 0,
    });

    if (!parsed.success) {
      return {
        ok: false,
        error: "Periksa kembali data Seksi Bidang baru.",
        fieldErrors: zodFieldErrors(parsed.error),
      };
    }

    const [activePeriod] = await db
      .select()
      .from(periods)
      .where(eq(periods.status, "ACTIVE"))
      .limit(1);

    if (!activePeriod) {
      return { ok: false, error: "Belum ada periode kepengurusan aktif." };
    }

    const [duplicate] = await db
      .select({ id: divisions.id })
      .from(divisions)
      .where(
        and(
          eq(divisions.periodId, activePeriod.id),
          eq(divisions.code, parsed.data.code),
        ),
      )
      .limit(1);

    if (duplicate) {
      return {
        ok: false,
        error: `Kode ${parsed.data.code} sudah digunakan pada periode ini.`,
        fieldErrors: { code: "Kode Sekbid sudah ada." },
      };
    }

    const [created] = await db
      .insert(divisions)
      .values({
        periodId: activePeriod.id,
        code: parsed.data.code,
        name: parsed.data.name,
        description: parsed.data.description || null,
        sortOrder: parsed.data.sortOrder,
        isActive: true,
      })
      .returning();

    await db.insert(auditLogs).values({
      actorId: session.userId,
      entityType: "division",
      entityId: created.id,
      action: "CREATE_DIVISION",
      payloadDiff: { code: created.code, name: created.name },
    });

    revalidateSchoolPaths();
    return {
      ok: true,
      message: `Sekbid ${created.code} — ${created.name} berhasil ditambahkan.`,
    };
  } catch (err) {
    return handleActionError(err);
  }
}

export async function updateDivisionAction(
  _prevState: ActionState,
  formData: FormData,
): Promise<ActionState> {
  try {
    const session = await ensureSettingsAccess();
    const id = String(formData.get("id") ?? "").trim();
    if (!id) {
      return { ok: false, error: "ID Sekbid tidak ditemukan." };
    }

    const parsed = divisionSchema.safeParse({
      code: formData.get("code"),
      name: formData.get("name"),
      description: formData.get("description") ?? "",
      sortOrder: formData.get("sortOrder") ?? 0,
    });

    if (!parsed.success) {
      return {
        ok: false,
        error: "Periksa kembali data Seksi Bidang.",
        fieldErrors: zodFieldErrors(parsed.error),
      };
    }

    const [updated] = await db
      .update(divisions)
      .set({
        code: parsed.data.code,
        name: parsed.data.name,
        description: parsed.data.description || null,
        sortOrder: parsed.data.sortOrder,
      })
      .where(eq(divisions.id, id))
      .returning();

    if (!updated) {
      return { ok: false, error: "Data Sekbid tidak ditemukan." };
    }

    await db.insert(auditLogs).values({
      actorId: session.userId,
      entityType: "division",
      entityId: updated.id,
      action: "UPDATE_DIVISION",
      payloadDiff: {
        code: updated.code,
        name: updated.name,
        sortOrder: updated.sortOrder,
      },
    });

    revalidateSchoolPaths();
    return { ok: true, message: `Sekbid ${updated.code} berhasil diperbarui.` };
  } catch (err) {
    return handleActionError(err);
  }
}

export async function toggleDivisionStatusAction(
  formData: FormData,
): Promise<ActionState> {
  try {
    const session = await ensureSettingsAccess();
    const id = String(formData.get("id") ?? "").trim();
    const nextActive = formData.get("nextActive") === "true";

    if (!id) {
      return { ok: false, error: "ID Sekbid tidak valid." };
    }

    const [updated] = await db
      .update(divisions)
      .set({ isActive: nextActive })
      .where(eq(divisions.id, id))
      .returning();

    if (!updated) {
      return { ok: false, error: "Data Sekbid tidak ditemukan." };
    }

    await db.insert(auditLogs).values({
      actorId: session.userId,
      entityType: "division",
      entityId: updated.id,
      action: nextActive ? "ACTIVATE_DIVISION" : "DEACTIVATE_DIVISION",
      payloadDiff: { code: updated.code, isActive: nextActive },
    });

    revalidateSchoolPaths();
    return {
      ok: true,
      message: nextActive
        ? `Sekbid ${updated.code} diaktifkan kembali.`
        : `Sekbid ${updated.code} dinonaktifkan (riwayat tetap aman).`,
    };
  } catch (err) {
    return handleActionError(err);
  }
}

export async function updateWorkflowSettingsAction(
  _prevState: ActionState,
  formData: FormData,
): Promise<ActionState> {
  try {
    const session = await ensureSettingsAccess();
    const parsed = workflowSchema.safeParse({
      letterFormat: formData.get("letterFormat"),
      approvalStepsJson: formData.get("approvalStepsJson"),
    });

    if (!parsed.success) {
      return {
        ok: false,
        error: "Periksa kembali format surat dan urutan persetujuan.",
        fieldErrors: zodFieldErrors(parsed.error),
      };
    }

    let steps: string[];
    try {
      const decoded = JSON.parse(parsed.data.approvalStepsJson) as unknown;
      if (!Array.isArray(decoded)) {
        return { ok: false, error: "Urutan persetujuan harus berupa daftar." };
      }
      steps = decoded.map((s) => String(s));
    } catch {
      return { ok: false, error: "Format JSON urutan persetujuan tidak valid." };
    }

    if (steps.length === 0) {
      return {
        ok: false,
        error: "Minimal 1 tahap persetujuan wajib dipilih.",
      };
    }

    const uniqueSteps = new Set(steps);
    if (uniqueSteps.size !== steps.length) {
      return {
        ok: false,
        error: "Setiap peran hanya boleh muncul satu kali dalam alur persetujuan.",
      };
    }

    const allValid = steps.every((step) =>
      (ALLOWED_APPROVAL_STEPS as readonly string[]).includes(step),
    );
    if (!allValid) {
      return {
        ok: false,
        error: "Terdapat tahap persetujuan yang tidak dikenali.",
      };
    }

    const [existing] = await db.select().from(schoolSettings).limit(1);
    const values = {
      letterFormat: parsed.data.letterFormat,
      approvalStepsJson: steps,
      updatedAt: new Date(),
    };

    let targetId: string;
    if (existing) {
      await db
        .update(schoolSettings)
        .set(values)
        .where(eq(schoolSettings.id, existing.id));
      targetId = existing.id;
    } else {
      const [created] = await db
        .insert(schoolSettings)
        .values(values)
        .returning({ id: schoolSettings.id });
      targetId = created.id;
    }

    await db.insert(auditLogs).values({
      actorId: session.userId,
      entityType: "school_settings",
      entityId: targetId,
      action: "UPDATE_WORKFLOW_SETTINGS",
      payloadDiff: values,
    });

    revalidateSchoolPaths();
    return {
      ok: true,
      message: "Format surat dan alur persetujuan berhasil disimpan.",
    };
  } catch (err) {
    return handleActionError(err);
  }
}

export interface InviteCodeResultState extends ActionState {
  code?: string;
  expiresAtLabel?: string;
  roleLabel?: string;
  divisionLabel?: string;
}

export async function generateInviteCodeAction(
  _prevState: InviteCodeResultState,
  formData: FormData,
): Promise<InviteCodeResultState> {
  try {
    const session = await ensureSettingsAccess();
    const parsed = generateInviteSchema.safeParse({
      divisionId: formData.get("divisionId") ?? "",
      role: formData.get("role"),
      expiresInDays: formData.get("expiresInDays") ?? 7,
    });

    if (!parsed.success) {
      return {
        ok: false,
        error: "Parameter kode undangan tidak valid.",
      };
    }

    const [activePeriod] = await db
      .select()
      .from(periods)
      .where(eq(periods.status, "ACTIVE"))
      .limit(1);

    if (!activePeriod) {
      return { ok: false, error: "Belum ada periode kepengurusan aktif." };
    }

    const divisionId = parsed.data.divisionId || null;
    let divisionLabel = "Lintas Divisi";
    if (divisionId) {
      const [div] = await db
        .select()
        .from(divisions)
        .where(
          and(
            eq(divisions.id, divisionId),
            eq(divisions.periodId, activePeriod.id),
            eq(divisions.isActive, true),
          ),
        )
        .limit(1);

      if (!div) {
        return {
          ok: false,
          error: "Pilih Seksi Bidang yang aktif.",
        };
      }
      divisionLabel = `${div.code} — ${div.name}`;
    }

    const { code, expiresAt } = createDivisionInviteCode({
      periodId: activePeriod.id,
      divisionId,
      role: parsed.data.role as OrgRole,
      expiresInDays: parsed.data.expiresInDays,
    });

    await db.insert(auditLogs).values({
      actorId: session.userId,
      entityType: "invite_code",
      entityId: activePeriod.id,
      action: "GENERATE_INVITE_CODE",
      payloadDiff: {
        role: parsed.data.role,
        divisionId,
        expiresAt: expiresAt.toISOString(),
      },
    });

    const expiresAtLabel = new Intl.DateTimeFormat("id-ID", {
      dateStyle: "medium",
      timeStyle: "short",
    }).format(expiresAt);

    return {
      ok: true,
      code,
      expiresAtLabel,
      roleLabel: parsed.data.role,
      divisionLabel,
      message: "Kode undangan divisi berhasil dibuat.",
    };
  } catch (err) {
    return handleActionError(err);
  }
}
