"use server";

import { and, desc, eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "@/db";
import {
  auditLogs,
  divisions,
  documents,
  programs,
  schoolSettings,
} from "@/db/schema";
import { AuthorizationError, getSession, requireRole } from "@/lib/auth";
import { generateLetterNumber } from "@/lib/letters";
import { generateLpjPdfDraft } from "@/lib/pdf-lpj";
import { savePrivateDocumentPdf } from "@/lib/storage";

export interface DocumentActionState {
  ok: boolean;
  message?: string;
  error?: string;
  fieldErrors?: Record<string, string>;
}

const createDocumentSchema = z.object({
  title: z
    .string()
    .trim()
    .min(3, "Judul dokumen minimal 3 karakter.")
    .max(180, "Judul dokumen maksimal 180 karakter."),
  docType: z.enum(["PROPOSAL", "LPJ", "SURAT_MASUK", "SURAT_KELUAR", "LAINNYA"]),
  programId: z.string().trim().optional(),
  divisionCode: z.string().trim().optional(),
  autoNumber: z.boolean().default(true),
  manualLetterNo: z.string().trim().max(80).optional(),
  autoGenerateLpjPdf: z.boolean().default(false),
});

const MAX_PDF_BYTES = 8 * 1024 * 1024;

export async function createDocumentAction(
  _prevState: DocumentActionState,
  formData: FormData,
): Promise<DocumentActionState> {
  try {
    const session = await getSession();
    requireRole(session, ["PEMBINA", "BPH", "SEKBID_LEAD"]);

    const parsed = createDocumentSchema.safeParse({
      title: formData.get("title"),
      docType: formData.get("docType"),
      programId: formData.get("programId") ?? "",
      divisionCode: formData.get("divisionCode") ?? "",
      autoNumber: formData.get("autoNumber") !== "false",
      manualLetterNo: formData.get("manualLetterNo") ?? "",
      autoGenerateLpjPdf: formData.get("autoGenerateLpjPdf") === "true",
    });

    if (!parsed.success) {
      const fieldErrors: Record<string, string> = {};
      for (const issue of parsed.error.issues) {
        const key = String(issue.path[0] ?? "form");
        if (!fieldErrors[key]) fieldErrors[key] = issue.message;
      }
      return {
        ok: false,
        error: "Periksa kembali metadata dokumen.",
        fieldErrors,
      };
    }

    const [settingsRow] = await db.select().from(schoolSettings).limit(1);
    const letterFormat =
      settingsRow?.letterFormat ?? "{no}/OSIS/{sekbid}/{bulan_romawi}/{tahun}";

    let divisionCode = parsed.data.divisionCode || null;
    const programId = parsed.data.programId || null;

    if (programId && !divisionCode) {
      const [prog] = await db
        .select({ divisionId: programs.divisionId })
        .from(programs)
        .where(eq(programs.id, programId))
        .limit(1);
      if (prog) {
        const [div] = await db
          .select({ code: divisions.code })
          .from(divisions)
          .where(eq(divisions.id, prog.divisionId))
          .limit(1);
        divisionCode = div?.code ?? null;
      }
    }

    // Hitung nomor urut otomatis per periode
    const existingDocs = await db
      .select({ id: documents.id })
      .from(documents)
      .where(eq(documents.periodId, session.periodId));

    const letterNo = parsed.data.autoNumber
      ? generateLetterNumber({
          format: letterFormat,
          sequenceNo: existingDocs.length + 1,
          divisionCode,
        })
      : parsed.data.manualLetterNo || null;

    // Tentukan berkas PDF: auto-generate LPJ, unggahan PDF, atau placeholder metadata key
    let fileKey = "metadata-only";
    const uploadedFile = formData.get("file");

    if (parsed.data.autoGenerateLpjPdf && parsed.data.docType === "LPJ" && programId) {
      const lpj = await generateLpjPdfDraft({ programId });
      fileKey = await savePrivateDocumentPdf(Buffer.from(lpj.bytes));
    } else if (uploadedFile instanceof File && uploadedFile.size > 0) {
      if (uploadedFile.type !== "application/pdf") {
        return {
          ok: false,
          error: "Lampiran dokumen wajib berformat PDF.",
          fieldErrors: { file: "Format berkas harus PDF." },
        };
      }
      if (uploadedFile.size > MAX_PDF_BYTES) {
        return {
          ok: false,
          error: "Ukuran berkas PDF maksimal 8 MB.",
          fieldErrors: { file: "Maksimal 8 MB." },
        };
      }
      const buffer = Buffer.from(await uploadedFile.arrayBuffer());
      fileKey = await savePrivateDocumentPdf(buffer);
    }

    const [created] = await db
      .insert(documents)
      .values({
        periodId: session.periodId,
        programId,
        docType: parsed.data.docType,
        letterNo,
        title: parsed.data.title,
        fileKey,
        version: 1,
        approvalState: "DRAFT",
        createdBy: session.userId,
      })
      .returning();

    await db.insert(auditLogs).values({
      actorId: session.userId,
      entityType: "document",
      entityId: created.id,
      action: "CREATE_DOCUMENT",
      payloadDiff: {
        docType: created.docType,
        letterNo: created.letterNo,
        title: created.title,
        stepIndex: 0,
      },
    });

    revalidatePath("/documents");
    return {
      ok: true,
      message: `Dokumen "${created.title}" dibuat${created.letterNo ? ` (${created.letterNo})` : ""}.`,
    };
  } catch (err) {
    if (err instanceof AuthorizationError) {
      return { ok: false, error: err.message };
    }
    console.error("Create document error:", err);
    return { ok: false, error: "Gagal menyimpan dokumen baru." };
  }
}

export async function processDocumentApprovalAction(
  formData: FormData,
): Promise<DocumentActionState> {
  try {
    const session = await getSession();
    if (!session) {
      return { ok: false, error: "Silakan masuk terlebih dahulu." };
    }

    const documentId = String(formData.get("documentId") ?? "").trim();
    const decision = String(formData.get("decision") ?? "").trim(); // "SUBMIT" | "APPROVE" | "REVISION"
    const comment = String(formData.get("comment") ?? "").trim();

    if (!documentId || !["SUBMIT", "APPROVE", "REVISION"].includes(decision)) {
      return { ok: false, error: "Aksi persetujuan tidak valid." };
    }

    const [doc] = await db
      .select()
      .from(documents)
      .where(eq(documents.id, documentId))
      .limit(1);

    if (!doc) {
      return { ok: false, error: "Dokumen tidak ditemukan." };
    }

    const [settingsRow] = await db.select().from(schoolSettings).limit(1);
    const approvalSteps =
      Array.isArray(settingsRow?.approvalStepsJson) &&
      settingsRow.approvalStepsJson.length > 0
        ? settingsRow.approvalStepsJson
        : ["BPH", "MPK", "PEMBINA"];

    // Cari stepIndex terakhir dari audit_logs
    const docLogs = await db
      .select()
      .from(auditLogs)
      .where(
        and(
          eq(auditLogs.entityType, "document"),
          eq(auditLogs.entityId, doc.id),
        ),
      )
      .orderBy(desc(auditLogs.createdAt));

    let currentStepIndex = 0;
    for (const log of docLogs) {
      const diff = log.payloadDiff as Record<string, unknown> | null;
      if (diff && typeof diff.nextStepIndex === "number") {
        currentStepIndex = diff.nextStepIndex;
        break;
      }
      if (log.action === "SUBMIT_DOCUMENT" || log.action === "REQUEST_REVISION") {
        currentStepIndex = 0;
        break;
      }
    }

    if (decision === "SUBMIT") {
      if (!["PEMBINA", "BPH", "SEKBID_LEAD"].includes(session.role)) {
        return {
          ok: false,
          error: "Anda tidak memiliki izin mengajukan dokumen.",
        };
      }
      if (doc.approvalState !== "DRAFT" && doc.approvalState !== "REVISION") {
        return { ok: false, error: "Dokumen sedang dalam proses atau sudah disetujui." };
      }

      await db
        .update(documents)
        .set({
          approvalState: "SUBMITTED",
          version: doc.approvalState === "REVISION" ? doc.version + 1 : doc.version,
        })
        .where(eq(documents.id, doc.id));

      await db.insert(auditLogs).values({
        actorId: session.userId,
        entityType: "document",
        entityId: doc.id,
        action: "SUBMIT_DOCUMENT",
        payloadDiff: {
          stepRole: approvalSteps[0],
          nextStepIndex: 0,
          comment: comment || "Diajukan untuk peninjauan berjenjang.",
        },
      });

      revalidatePath("/documents");
      return {
        ok: true,
        message: `Dokumen diajukan ke tahap ${approvalSteps[0]}.`,
      };
    }

    // Validasi bahwa peran saat ini berhak meninjau tahap aktif
    if (doc.approvalState !== "SUBMITTED") {
      return { ok: false, error: "Dokumen tidak berada pada tahap peninjauan." };
    }

    const activeStepRole = approvalSteps[currentStepIndex] ?? approvalSteps[0];
    if (session.role !== activeStepRole) {
      return {
        ok: false,
        error: `Tahap ini menunggu peninjauan oleh peran ${activeStepRole}.`,
      };
    }

    if (decision === "REVISION") {
      if (comment.length < 5) {
        return {
          ok: false,
          error:
            "Komentar revisi wajib diisi (minimal 5 karakter) saat mengembalikan dokumen.",
        };
      }

      await db
        .update(documents)
        .set({ approvalState: "REVISION" })
        .where(eq(documents.id, doc.id));

      await db.insert(auditLogs).values({
        actorId: session.userId,
        entityType: "document",
        entityId: doc.id,
        action: "REQUEST_REVISION",
        payloadDiff: {
          stepRole: activeStepRole,
          nextStepIndex: 0,
          comment,
        },
      });

      revalidatePath("/documents");
      return {
        ok: true,
        message: `Dokumen dikembalikan ke REVISION oleh ${activeStepRole}.`,
      };
    }

    // APPROVE
    const nextIndex = currentStepIndex + 1;
    const isFinal = nextIndex >= approvalSteps.length;

    await db
      .update(documents)
      .set({ approvalState: isFinal ? "APPROVED" : "SUBMITTED" })
      .where(eq(documents.id, doc.id));

    await db.insert(auditLogs).values({
      actorId: session.userId,
      entityType: "document",
      entityId: doc.id,
      action: isFinal ? "APPROVE_FINAL" : "APPROVE_STEP",
      payloadDiff: {
        stepRole: activeStepRole,
        nextStepIndex: isFinal ? approvalSteps.length - 1 : nextIndex,
        nextStepRole: isFinal ? null : approvalSteps[nextIndex],
        comment: comment || `Disetujui tahap ${activeStepRole}.`,
      },
    });

    revalidatePath("/documents");
    return {
      ok: true,
      message: isFinal
        ? "Dokumen telah disetujui penuh (APPROVED)."
        : `Disetujui ${activeStepRole}. Dilanjutkan ke ${approvalSteps[nextIndex]}.`,
    };
  } catch (err) {
    console.error("Approval error:", err);
    return { ok: false, error: "Gagal memproses persetujuan dokumen." };
  }
}
