"use server";

import { and, eq, ne } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "@/db";
import {
  auditLogs,
  divisions,
  formTemplates,
  programs,
  tasks,
  type DynamicFormField,
} from "@/db/schema";
import { AuthorizationError, getSession, requireRole } from "@/lib/auth";
import { hasDateOverlap, normalizeRoomName } from "@/lib/utils";

export interface ProgramActionState {
  ok: boolean;
  message?: string;
  error?: string;
  fieldErrors?: Record<string, string>;
  conflictWarning?: string;
  createdProgramId?: string;
}

const createProgramSchema = z
  .object({
    title: z
      .string()
      .trim()
      .min(3, "Judul program kerja minimal 3 karakter.")
      .max(160, "Judul program kerja maksimal 160 karakter."),
    divisionId: z.string().uuid("Pilih Seksi Bidang pemilik proker."),
    leadUserId: z.string().uuid("Pilih PIC utama program kerja."),
    missionIdx: z.coerce
      .number()
      .int("Pilih poin misi yang valid.")
      .min(1, "Program kerja wajib ditautkan minimal ke 1 misi."),
    summary: z
      .string()
      .trim()
      .max(1500, "Ringkasan maksimal 1500 karakter.")
      .optional(),
    locationRoom: z
      .string()
      .trim()
      .max(100, "Lokasi/ruangan maksimal 100 karakter.")
      .optional(),
    rabAmount: z.coerce
      .number()
      .int("RAB harus berupa angka bulat.")
      .min(0, "RAB tidak boleh negatif.")
      .default(0),
    startDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Tanggal mulai wajib diisi."),
    endDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Tanggal selesai wajib diisi."),
    confirmConflictOverride: z.boolean().default(false),
  })
  .refine((data) => data.endDate >= data.startDate, {
    message: "Tanggal selesai tidak boleh sebelum tanggal mulai.",
    path: ["endDate"],
  });

const updateProgramStatusSchema = z.object({
  programId: z.string().uuid("ID proker tidak valid."),
  nextStatus: z.enum([
    "DRAFT",
    "SUBMITTED",
    "REVISION",
    "APPROVED",
    "ACTIVE",
    "DONE",
    "CANCELLED",
  ]),
  note: z.string().trim().max(500).optional(),
});

const createTaskSchema = z.object({
  programId: z.string().uuid("ID proker tidak valid."),
  title: z
    .string()
    .trim()
    .min(3, "Judul tugas minimal 3 karakter.")
    .max(180, "Judul tugas maksimal 180 karakter."),
  description: z.string().trim().max(1500).optional(),
  assigneeId: z.string().trim().optional(),
  dependsOnTaskId: z.string().trim().optional(),
  priority: z.enum(["LOW", "MEDIUM", "HIGH", "URGENT"]).default("MEDIUM"),
  dueDate: z.string().trim().optional(),
});

const updateTaskStatusSchema = z.object({
  taskId: z.string().uuid("ID tugas tidak valid."),
  nextStatus: z.enum(["TODO", "IN_PROGRESS", "REVIEW", "DONE"]),
  overrideDependency: z.boolean().default(false),
});

function zodFieldErrors(error: z.ZodError): Record<string, string> {
  const result: Record<string, string> = {};
  for (const issue of error.issues) {
    const key = String(issue.path[0] ?? "form");
    if (!result[key]) result[key] = issue.message;
  }
  return result;
}

export async function createProgramAction(
  _prevState: ProgramActionState,
  formData: FormData,
): Promise<ProgramActionState> {
  try {
    const session = await getSession();
    requireRole(session, ["PEMBINA", "BPH", "SEKBID_LEAD"]);

    const parsed = createProgramSchema.safeParse({
      title: formData.get("title"),
      divisionId: formData.get("divisionId"),
      leadUserId: formData.get("leadUserId"),
      missionIdx: formData.get("missionIdx"),
      summary: formData.get("summary") ?? "",
      locationRoom: formData.get("locationRoom") ?? "",
      rabAmount: formData.get("rabAmount") || 0,
      startDate: formData.get("startDate"),
      endDate: formData.get("endDate"),
      confirmConflictOverride:
        formData.get("confirmConflictOverride") === "true",
    });

    if (!parsed.success) {
      return {
        ok: false,
        error: "Periksa kembali isian formulir program kerja.",
        fieldErrors: zodFieldErrors(parsed.error),
      };
    }

    // SEKBID_LEAD hanya boleh membuat proker di divisinya sendiri
    if (
      session.role === "SEKBID_LEAD" &&
      session.divisionId &&
      parsed.data.divisionId !== session.divisionId
    ) {
      return {
        ok: false,
        error:
          "Ketua Sekbid hanya dapat mengajukan program kerja untuk Seksi Bidang sendiri.",
      };
    }

    // Validasi divisi aktif
    const [division] = await db
      .select()
      .from(divisions)
      .where(
        and(
          eq(divisions.id, parsed.data.divisionId),
          eq(divisions.periodId, session.periodId),
          eq(divisions.isActive, true),
        ),
      )
      .limit(1);

    if (!division) {
      return {
        ok: false,
        error: "Seksi Bidang yang dipilih tidak aktif atau tidak ditemukan.",
      };
    }

    // Validasi & ekstraksi field dinamis dari form_templates (PROGRAM_PROPOSAL)
    const [template] = await db
      .select()
      .from(formTemplates)
      .where(eq(formTemplates.formKey, "PROGRAM_PROPOSAL"))
      .limit(1);

    const templateFields: DynamicFormField[] = Array.isArray(
      template?.fieldsJson,
    )
      ? template.fieldsJson
      : [];

    const customFieldsJson: Record<string, unknown> = {};
    const customFieldErrors: Record<string, string> = {};

    for (const field of templateFields) {
      const formName = `custom_${field.key}`;
      if (field.type === "checkbox") {
        const checked = formData.get(formName) === "on";
        customFieldsJson[field.key] = checked;
        if (field.required && !checked) {
          customFieldErrors[formName] = `${field.label} wajib dicentang.`;
        }
      } else {
        const raw = String(formData.get(formName) ?? "").trim();
        if (field.required && !raw) {
          customFieldErrors[formName] = `${field.label} wajib diisi.`;
          continue;
        }
        if (field.type === "number" && raw) {
          const num = Number(raw);
          if (Number.isNaN(num)) {
            customFieldErrors[formName] = `${field.label} harus berupa angka.`;
            continue;
          }
          customFieldsJson[field.key] = num;
        } else if (raw) {
          customFieldsJson[field.key] = raw;
        }
      }
    }

    if (Object.keys(customFieldErrors).length > 0) {
      return {
        ok: false,
        error: "Lengkapi seluruh kolom dinamis proposal yang wajib diisi.",
        fieldErrors: customFieldErrors,
      };
    }

    // Pengecekan bentrok tanggal & ruangan terhadap jadwal proker lain
    const normalizedRoom = normalizeRoomName(parsed.data.locationRoom);
    if (normalizedRoom) {
      const existingPrograms = await db
        .select({
          id: programs.id,
          title: programs.title,
          locationRoom: programs.locationRoom,
          startDate: programs.startDate,
          endDate: programs.endDate,
          status: programs.status,
        })
        .from(programs)
        .where(
          and(
            eq(programs.periodId, session.periodId),
            ne(programs.status, "CANCELLED"),
          ),
        );

      const conflicts = existingPrograms.filter(
        (other) =>
          normalizeRoomName(other.locationRoom) === normalizedRoom &&
          hasDateOverlap(
            parsed.data.startDate,
            parsed.data.endDate,
            other.startDate,
            other.endDate,
          ),
      );

      if (conflicts.length > 0) {
        const names = conflicts
          .map((c) => `"${c.title}" (${c.startDate} s.d. ${c.endDate})`)
          .join(", ");
        const canOverride =
          session.role === "PEMBINA" || session.role === "BPH";

        if (!parsed.data.confirmConflictOverride || !canOverride) {
          return {
            ok: false,
            error: `Bentrok ruangan & tanggal di "${parsed.data.locationRoom}" dengan proker ${names}.`,
            conflictWarning: names,
            fieldErrors: {
              locationRoom: "Ruangan sudah terpakai pada rentang tanggal ini.",
            },
          };
        }
      }
    }

    const [created] = await db
      .insert(programs)
      .values({
        periodId: session.periodId,
        divisionId: parsed.data.divisionId,
        leadUserId: parsed.data.leadUserId,
        missionIdx: parsed.data.missionIdx,
        title: parsed.data.title,
        summary: parsed.data.summary || null,
        locationRoom: parsed.data.locationRoom || null,
        rabAmount: parsed.data.rabAmount,
        customFieldsJson,
        status: "DRAFT",
        startDate: parsed.data.startDate,
        endDate: parsed.data.endDate,
      })
      .returning();

    await db.insert(auditLogs).values({
      actorId: session.userId,
      entityType: "program",
      entityId: created.id,
      action: "CREATE_PROGRAM",
      payloadDiff: {
        title: created.title,
        divisionCode: division.code,
        missionIdx: created.missionIdx,
        rabAmount: created.rabAmount,
        startDate: created.startDate,
        endDate: created.endDate,
      },
    });

    revalidatePath("/programs");
    revalidatePath("/dashboard");
    return {
      ok: true,
      message: `Program kerja "${created.title}" berhasil dibuat.`,
      createdProgramId: created.id,
    };
  } catch (err) {
    if (err instanceof AuthorizationError) {
      return { ok: false, error: err.message };
    }
    console.error("Create program error:", err);
    return { ok: false, error: "Gagal menyimpan program kerja." };
  }
}

export async function updateProgramStatusAction(
  formData: FormData,
): Promise<ProgramActionState> {
  try {
    const session = await getSession();
    requireRole(session, ["PEMBINA", "BPH", "SEKBID_LEAD"]);

    const parsed = updateProgramStatusSchema.safeParse({
      programId: formData.get("programId"),
      nextStatus: formData.get("nextStatus"),
      note: formData.get("note") ?? "",
    });

    if (!parsed.success) {
      return { ok: false, error: "Parameter perubahan status tidak valid." };
    }

    const [program] = await db
      .select()
      .from(programs)
      .where(eq(programs.id, parsed.data.programId))
      .limit(1);

    if (!program) {
      return { ok: false, error: "Program kerja tidak ditemukan." };
    }

    const { nextStatus } = parsed.data;
    const isAdmin = session.role === "PEMBINA" || session.role === "BPH";
    const isOwnerLead =
      session.role === "SEKBID_LEAD" &&
      session.divisionId === program.divisionId;

    if (!isAdmin && !isOwnerLead) {
      return {
        ok: false,
        error: "Anda tidak memiliki izin mengubah status proker Sekbid lain.",
      };
    }

    if (
      !isAdmin &&
      ["APPROVED", "REVISION", "ACTIVE", "DONE", "CANCELLED"].includes(
        nextStatus,
      )
    ) {
      return {
        ok: false,
        error:
          "Persetujuan, revisi, aktivasi, atau penutupan proker hanya dapat dilakukan oleh Pembina/BPH.",
      };
    }

    const previousStatus = program.status;
    await db
      .update(programs)
      .set({ status: nextStatus })
      .where(eq(programs.id, program.id));

    await db.insert(auditLogs).values({
      actorId: session.userId,
      entityType: "program",
      entityId: program.id,
      action: "UPDATE_PROGRAM_STATUS",
      payloadDiff: {
        from: previousStatus,
        to: nextStatus,
        note: parsed.data.note || null,
      },
    });

    revalidatePath(`/programs/${program.id}`);
    revalidatePath("/programs");
    revalidatePath("/dashboard");
    return {
      ok: true,
      message: `Status proker diperbarui dari ${previousStatus} menjadi ${nextStatus}.`,
    };
  } catch (err) {
    if (err instanceof AuthorizationError) {
      return { ok: false, error: err.message };
    }
    console.error("Update program status error:", err);
    return { ok: false, error: "Gagal mengubah status program kerja." };
  }
}

export async function createTaskAction(
  _prevState: ProgramActionState,
  formData: FormData,
): Promise<ProgramActionState> {
  try {
    const session = await getSession();
    requireRole(session, ["PEMBINA", "BPH", "SEKBID_LEAD"]);

    const parsed = createTaskSchema.safeParse({
      programId: formData.get("programId"),
      title: formData.get("title"),
      description: formData.get("description") ?? "",
      assigneeId: formData.get("assigneeId") ?? "",
      dependsOnTaskId: formData.get("dependsOnTaskId") ?? "",
      priority: formData.get("priority") || "MEDIUM",
      dueDate: formData.get("dueDate") ?? "",
    });

    if (!parsed.success) {
      return {
        ok: false,
        error: "Periksa kembali data tugas baru.",
        fieldErrors: zodFieldErrors(parsed.error),
      };
    }

    const [program] = await db
      .select()
      .from(programs)
      .where(eq(programs.id, parsed.data.programId))
      .limit(1);

    if (!program) {
      return { ok: false, error: "Program kerja tidak ditemukan." };
    }

    if (
      session.role === "SEKBID_LEAD" &&
      session.divisionId !== program.divisionId
    ) {
      return {
        ok: false,
        error:
          "Ketua Sekbid hanya dapat membuat tugas pada proker divisinya sendiri.",
      };
    }

    // Validasi PRD edge case: prioritas HIGH / URGENT wajib memiliki PIC
    if (
      (parsed.data.priority === "HIGH" || parsed.data.priority === "URGENT") &&
      !parsed.data.assigneeId
    ) {
      return {
        ok: false,
        error:
          "Tugas berprioritas Tinggi atau Mendesak wajib memiliki penanggung jawab (PIC).",
        fieldErrors: {
          assigneeId: "Pilih PIC untuk tugas prioritas Tinggi/Mendesak.",
        },
      };
    }

    const [created] = await db
      .insert(tasks)
      .values({
        programId: program.id,
        title: parsed.data.title,
        description: parsed.data.description || null,
        assigneeId: parsed.data.assigneeId || null,
        dependsOnTaskId: parsed.data.dependsOnTaskId || null,
        priority: parsed.data.priority,
        dueDate: parsed.data.dueDate || null,
        status: "TODO",
      })
      .returning();

    await db.insert(auditLogs).values({
      actorId: session.userId,
      entityType: "task",
      entityId: created.id,
      action: "CREATE_TASK",
      payloadDiff: {
        programId: program.id,
        title: created.title,
        priority: created.priority,
        dependsOnTaskId: created.dependsOnTaskId,
      },
    });

    revalidatePath(`/programs/${program.id}`);
    revalidatePath("/programs");
    revalidatePath("/dashboard");
    return { ok: true, message: `Tugas "${created.title}" ditambahkan.` };
  } catch (err) {
    if (err instanceof AuthorizationError) {
      return { ok: false, error: err.message };
    }
    console.error("Create task error:", err);
    return { ok: false, error: "Gagal menambahkan tugas baru." };
  }
}

export async function updateTaskStatusAction(
  formData: FormData,
): Promise<ProgramActionState> {
  try {
    const session = await getSession();
    requireRole(session, ["PEMBINA", "BPH", "SEKBID_LEAD", "MEMBER"]);

    const parsed = updateTaskStatusSchema.safeParse({
      taskId: formData.get("taskId"),
      nextStatus: formData.get("nextStatus"),
      overrideDependency: formData.get("overrideDependency") === "true",
    });

    if (!parsed.success) {
      return { ok: false, error: "Parameter perubahan status tugas tidak valid." };
    }

    const [task] = await db
      .select()
      .from(tasks)
      .where(eq(tasks.id, parsed.data.taskId))
      .limit(1);

    if (!task) {
      return { ok: false, error: "Tugas tidak ditemukan." };
    }

    const [program] = await db
      .select()
      .from(programs)
      .where(eq(programs.id, task.programId))
      .limit(1);

    if (!program) {
      return { ok: false, error: "Program kerja induk tidak ditemukan." };
    }

    const isAdmin = session.role === "PEMBINA" || session.role === "BPH";
    const isOwnerLead =
      session.role === "SEKBID_LEAD" &&
      session.divisionId === program.divisionId;
    const isAssignee =
      session.role === "MEMBER" && task.assigneeId === session.userId;

    if (!isAdmin && !isOwnerLead && !isAssignee) {
      return {
        ok: false,
        error: "Anda hanya dapat mengubah status tugas yang menjadi tanggung jawab Anda.",
      };
    }

    // Validasi dependensi lintas Sekbid sebelum pindah ke DONE
    if (parsed.data.nextStatus === "DONE" && task.dependsOnTaskId) {
      const [prereq] = await db
        .select({ id: tasks.id, title: tasks.title, status: tasks.status })
        .from(tasks)
        .where(eq(tasks.id, task.dependsOnTaskId))
        .limit(1);

      if (prereq && prereq.status !== "DONE") {
        if (!parsed.data.overrideDependency || !(isAdmin || isOwnerLead)) {
          return {
            ok: false,
            error: `Tugas ini masih menunggu "${prereq.title}" selesai.`,
            conflictWarning: prereq.title,
          };
        }
      }
    }

    const previousStatus = task.status;
    await db
      .update(tasks)
      .set({
        status: parsed.data.nextStatus,
        completedAt: parsed.data.nextStatus === "DONE" ? new Date() : null,
      })
      .where(eq(tasks.id, task.id));

    await db.insert(auditLogs).values({
      actorId: session.userId,
      entityType: "task",
      entityId: task.id,
      action: "UPDATE_TASK_STATUS",
      payloadDiff: {
        programId: program.id,
        from: previousStatus,
        to: parsed.data.nextStatus,
        overrideDependency: parsed.data.overrideDependency,
      },
    });

    revalidatePath(`/programs/${program.id}`);
    revalidatePath("/programs");
    revalidatePath("/dashboard");
    return {
      ok: true,
      message: `Status tugas diperbarui menjadi ${parsed.data.nextStatus}.`,
    };
  } catch (err) {
    if (err instanceof AuthorizationError) {
      return { ok: false, error: err.message };
    }
    console.error("Update task status error:", err);
    return { ok: false, error: "Gagal mengubah status tugas." };
  }
}
