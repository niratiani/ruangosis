"use server";

import { and, eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "@/db";
import {
  auditLogs,
  meetingAttendances,
  meetings,
  programs,
  tasks,
} from "@/db/schema";
import { AuthorizationError, getSession, requireRole } from "@/lib/auth";
import { generateMeetingQrSecret, verifyMeetingQrInput } from "@/lib/qr";

export interface MeetingActionState {
  ok: boolean;
  message?: string;
  error?: string;
  fieldErrors?: Record<string, string>;
  createdMeetingId?: string;
  extractedTitle?: string;
}

const createMeetingSchema = z.object({
  title: z
    .string()
    .trim()
    .min(3, "Judul rapat minimal 3 karakter.")
    .max(160, "Judul rapat maksimal 160 karakter."),
  divisionId: z.string().trim().optional(),
  scheduledAt: z.string().min(10, "Waktu rapat wajib diisi."),
  location: z
    .string()
    .trim()
    .max(100, "Lokasi maksimal 100 karakter.")
    .optional(),
  minutesMd: z.string().max(10000).optional(),
});

const checkinSchema = z.object({
  meetingId: z.string().uuid("ID rapat tidak valid."),
  code: z.string().trim().min(4, "Masukkan kode absensi atau hasil scan QR."),
});

const updateMinutesSchema = z.object({
  meetingId: z.string().uuid("ID rapat tidak valid."),
  minutesMd: z.string().max(20000, "Notulensi terlalu panjang."),
});

const extractTaskSchema = z.object({
  meetingId: z.string().uuid("ID rapat tidak valid."),
  programId: z.string().uuid("Pilih Program Kerja tujuan tugas."),
  title: z
    .string()
    .trim()
    .min(3, "Judul tugas minimal 3 karakter.")
    .max(180, "Judul tugas maksimal 180 karakter."),
  assigneeId: z.string().trim().optional(),
  priority: z.enum(["LOW", "MEDIUM", "HIGH", "URGENT"]).default("MEDIUM"),
  dueDate: z.string().trim().optional(),
});

function zodFieldErrors(error: z.ZodError): Record<string, string> {
  const result: Record<string, string> = {};
  for (const issue of error.issues) {
    const key = String(issue.path[0] ?? "form");
    if (!result[key]) result[key] = issue.message;
  }
  return result;
}

export async function createMeetingAction(
  _prevState: MeetingActionState,
  formData: FormData,
): Promise<MeetingActionState> {
  try {
    const session = await getSession();
    requireRole(session, ["PEMBINA", "BPH", "SEKBID_LEAD"]);

    const parsed = createMeetingSchema.safeParse({
      title: formData.get("title"),
      divisionId: formData.get("divisionId") ?? "",
      scheduledAt: formData.get("scheduledAt"),
      location: formData.get("location") ?? "",
      minutesMd: formData.get("minutesMd") ?? "",
    });

    if (!parsed.success) {
      return {
        ok: false,
        error: "Periksa kembali jadwal rapat.",
        fieldErrors: zodFieldErrors(parsed.error),
      };
    }

    const scheduledDate = new Date(parsed.data.scheduledAt);
    if (Number.isNaN(scheduledDate.getTime())) {
      return {
        ok: false,
        error: "Format tanggal dan jam rapat tidak valid.",
        fieldErrors: { scheduledAt: "Waktu rapat tidak valid." },
      };
    }

    const divisionId =
      parsed.data.divisionId ||
      (session.role === "SEKBID_LEAD" ? session.divisionId : null);

    const [created] = await db
      .insert(meetings)
      .values({
        periodId: session.periodId,
        divisionId: divisionId || null,
        title: parsed.data.title,
        scheduledAt: scheduledDate,
        location: parsed.data.location || null,
        minutesMd:
          parsed.data.minutesMd ||
          "- [ ] Tulis hasil keputusan rapat sebagai checklist agar dapat dijadikan tugas 1-klik.",
        qrSecret: generateMeetingQrSecret(),
        createdBy: session.userId,
      })
      .returning();

    await db.insert(auditLogs).values({
      actorId: session.userId,
      entityType: "meeting",
      entityId: created.id,
      action: "CREATE_MEETING",
      payloadDiff: {
        title: created.title,
        location: created.location,
        scheduledAt: created.scheduledAt.toISOString(),
      },
    });

    revalidatePath("/meetings");
    return {
      ok: true,
      message: `Jadwal rapat "${created.title}" berhasil dibuat.`,
      createdMeetingId: created.id,
    };
  } catch (err) {
    if (err instanceof AuthorizationError) {
      return { ok: false, error: err.message };
    }
    console.error("Create meeting error:", err);
    return { ok: false, error: "Gagal menyimpan jadwal rapat." };
  }
}

export async function checkinMeetingAction(
  _prevState: MeetingActionState,
  formData: FormData,
): Promise<MeetingActionState> {
  const session = await getSession();
  if (!session) {
    return { ok: false, error: "Silakan masuk terlebih dahulu untuk absen." };
  }

  const parsed = checkinSchema.safeParse({
    meetingId: formData.get("meetingId"),
    code: formData.get("code"),
  });

  if (!parsed.success) {
    return {
      ok: false,
      error: "Masukkan kode absensi 6 karakter yang tampil di layar QR.",
      fieldErrors: zodFieldErrors(parsed.error),
    };
  }

  try {
    const [meeting] = await db
      .select()
      .from(meetings)
      .where(eq(meetings.id, parsed.data.meetingId))
      .limit(1);

    if (!meeting) {
      return { ok: false, error: "Rapat tidak ditemukan." };
    }

    if (meeting.attendanceClosedAt) {
      return { ok: false, error: "Sesi absensi rapat sudah ditutup." };
    }

    if (!meeting.qrSecret) {
      return {
        ok: false,
        error: "QR absensi belum aktif. Minta penyelenggara membuka layar QR.",
      };
    }

    const valid = verifyMeetingQrInput(
      meeting.id,
      meeting.qrSecret,
      parsed.data.code,
    );

    if (!valid) {
      return {
        ok: false,
        error:
          "Kode absensi tidak valid atau sudah kedaluwarsa. Periksa kode terbaru pada QR rapat.",
      };
    }

    await db
      .insert(meetingAttendances)
      .values({
        meetingId: meeting.id,
        userId: session.userId,
        checkedInAt: new Date(),
      })
      .onConflictDoNothing({
        target: [meetingAttendances.meetingId, meetingAttendances.userId],
      });

    revalidatePath(`/meetings/${meeting.id}`);
    revalidatePath("/meetings");
    return { ok: true, message: "Absensi Anda berhasil tercatat. Terima kasih!" };
  } catch (err) {
    console.error("Check-in error:", err);
    return { ok: false, error: "Gagal mencatat kehadiran rapat." };
  }
}

export async function toggleMeetingAttendanceAction(
  formData: FormData,
): Promise<MeetingActionState> {
  try {
    const session = await getSession();
    requireRole(session, ["PEMBINA", "BPH", "SEKBID_LEAD"]);

    const meetingId = String(formData.get("meetingId") ?? "").trim();
    const shouldClose = formData.get("close") === "true";

    const [meeting] = await db
      .select()
      .from(meetings)
      .where(eq(meetings.id, meetingId))
      .limit(1);

    if (!meeting) {
      return { ok: false, error: "Rapat tidak ditemukan." };
    }

    await db
      .update(meetings)
      .set({
        attendanceClosedAt: shouldClose ? new Date() : null,
      })
      .where(eq(meetings.id, meeting.id));

    await db.insert(auditLogs).values({
      actorId: session.userId,
      entityType: "meeting",
      entityId: meeting.id,
      action: shouldClose ? "CLOSE_ATTENDANCE" : "REOPEN_ATTENDANCE",
      payloadDiff: { closed: shouldClose },
    });

    revalidatePath(`/meetings/${meeting.id}`);
    revalidatePath("/meetings");
    return {
      ok: true,
      message: shouldClose
        ? "Sesi absensi rapat ditutup."
        : "Sesi absensi rapat dibuka kembali.",
    };
  } catch (err) {
    if (err instanceof AuthorizationError) {
      return { ok: false, error: err.message };
    }
    console.error("Toggle attendance error:", err);
    return { ok: false, error: "Gagal memperbarui status absensi." };
  }
}

export async function updateMinutesAction(
  _prevState: MeetingActionState,
  formData: FormData,
): Promise<MeetingActionState> {
  try {
    const session = await getSession();
    requireRole(session, ["PEMBINA", "BPH", "SEKBID_LEAD"]);

    const parsed = updateMinutesSchema.safeParse({
      meetingId: formData.get("meetingId"),
      minutesMd: formData.get("minutesMd") ?? "",
    });

    if (!parsed.success) {
      return {
        ok: false,
        error: "Periksa kembali isi notulensi.",
        fieldErrors: zodFieldErrors(parsed.error),
      };
    }

    const [meeting] = await db
      .update(meetings)
      .set({ minutesMd: parsed.data.minutesMd })
      .where(eq(meetings.id, parsed.data.meetingId))
      .returning();

    if (!meeting) {
      return { ok: false, error: "Rapat tidak ditemukan." };
    }

    await db.insert(auditLogs).values({
      actorId: session.userId,
      entityType: "meeting",
      entityId: meeting.id,
      action: "UPDATE_MINUTES",
      payloadDiff: { length: parsed.data.minutesMd.length },
    });

    revalidatePath(`/meetings/${meeting.id}`);
    return { ok: true, message: "Notulensi rapat berhasil disimpan." };
  } catch (err) {
    if (err instanceof AuthorizationError) {
      return { ok: false, error: err.message };
    }
    console.error("Update minutes error:", err);
    return { ok: false, error: "Gagal menyimpan notulensi rapat." };
  }
}

export async function extractTaskFromMinuteAction(
  _prevState: MeetingActionState,
  formData: FormData,
): Promise<MeetingActionState> {
  try {
    const session = await getSession();
    requireRole(session, ["PEMBINA", "BPH", "SEKBID_LEAD"]);

    const parsed = extractTaskSchema.safeParse({
      meetingId: formData.get("meetingId"),
      programId: formData.get("programId"),
      title: formData.get("title"),
      assigneeId: formData.get("assigneeId") ?? "",
      priority: formData.get("priority") || "MEDIUM",
      dueDate: formData.get("dueDate") ?? "",
    });

    if (!parsed.success) {
      return {
        ok: false,
        error: "Pilih Program Kerja tujuan dan pastikan judul tugas valid.",
        fieldErrors: zodFieldErrors(parsed.error),
      };
    }

    if (
      (parsed.data.priority === "HIGH" || parsed.data.priority === "URGENT") &&
      !parsed.data.assigneeId
    ) {
      return {
        ok: false,
        error: "Tugas prioritas Tinggi/Mendesak wajib memiliki PIC.",
      };
    }

    const [meeting] = await db
      .select({ id: meetings.id, title: meetings.title })
      .from(meetings)
      .where(eq(meetings.id, parsed.data.meetingId))
      .limit(1);

    if (!meeting) {
      return { ok: false, error: "Rapat sumber tidak ditemukan." };
    }

    const [program] = await db
      .select({ id: programs.id, title: programs.title })
      .from(programs)
      .where(
        and(
          eq(programs.id, parsed.data.programId),
          eq(programs.periodId, session.periodId),
        ),
      )
      .limit(1);

    if (!program) {
      return { ok: false, error: "Program Kerja tujuan tidak ditemukan." };
    }

    const [created] = await db
      .insert(tasks)
      .values({
        programId: program.id,
        sourceMeetingId: meeting.id,
        assigneeId: parsed.data.assigneeId || null,
        title: parsed.data.title,
        description: `Diekstrak dari notulensi rapat: ${meeting.title}`,
        priority: parsed.data.priority,
        dueDate: parsed.data.dueDate || null,
        status: "TODO",
      })
      .returning();

    await db.insert(auditLogs).values({
      actorId: session.userId,
      entityType: "task",
      entityId: created.id,
      action: "EXTRACT_TASK_FROM_MEETING",
      payloadDiff: {
        meetingId: meeting.id,
        programId: program.id,
        title: created.title,
      },
    });

    revalidatePath(`/meetings/${meeting.id}`);
    revalidatePath(`/programs/${program.id}`);
    revalidatePath("/dashboard");
    return {
      ok: true,
      message: `Tugas "${created.title}" berhasil dibuat di proker ${program.title}.`,
      extractedTitle: created.title,
    };
  } catch (err) {
    if (err instanceof AuthorizationError) {
      return { ok: false, error: err.message };
    }
    console.error("Extract task error:", err);
    return { ok: false, error: "Gagal mengubah poin notulensi menjadi tugas." };
  }
}
