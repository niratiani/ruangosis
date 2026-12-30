"use server";

import { eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "@/db";
import { auditLogs, financeLedger, programs } from "@/db/schema";
import { AuthorizationError, getSession, requireRole } from "@/lib/auth";
import { savePrivateReceiptWebp } from "@/lib/storage";

export interface FinanceActionState {
  ok: boolean;
  message?: string;
  error?: string;
  fieldErrors?: Record<string, string>;
}

const MAX_RECEIPT_BYTES = 1024 * 1024; // 1 MB hard cap di server (klien kompresi ke ~150-250 KB)

const createLedgerSchema = z.object({
  programId: z.string().uuid("ID proker tidak valid."),
  type: z.enum(["IN", "OUT"]),
  amount: z.coerce
    .number()
    .int("Nominal harus berupa angka bulat.")
    .positive("Nominal harus lebih dari Rp0."),
  note: z
    .string()
    .trim()
    .min(3, "Keterangan transaksi minimal 3 karakter.")
    .max(255, "Keterangan transaksi maksimal 255 karakter."),
});

export async function createLedgerEntryAction(
  _prevState: FinanceActionState,
  formData: FormData,
): Promise<FinanceActionState> {
  try {
    const session = await getSession();
    requireRole(session, ["PEMBINA", "BPH", "SEKBID_LEAD", "MEMBER"]);

    const parsed = createLedgerSchema.safeParse({
      programId: formData.get("programId"),
      type: formData.get("type"),
      amount: formData.get("amount"),
      note: formData.get("note"),
    });

    if (!parsed.success) {
      const fieldErrors: Record<string, string> = {};
      for (const issue of parsed.error.issues) {
        const key = String(issue.path[0] ?? "form");
        if (!fieldErrors[key]) fieldErrors[key] = issue.message;
      }
      return {
        ok: false,
        error: "Periksa kembali data transaksi kas.",
        fieldErrors,
      };
    }

    const [program] = await db
      .select({ id: programs.id, title: programs.title, divisionId: programs.divisionId })
      .from(programs)
      .where(eq(programs.id, parsed.data.programId))
      .limit(1);

    if (!program) {
      return { ok: false, error: "Program kerja tidak ditemukan." };
    }

    const receiptEntry = formData.get("receipt");
    const hasFile =
      receiptEntry instanceof File && receiptEntry.size > 0;

    if (parsed.data.type === "OUT" && !hasFile) {
      return {
        ok: false,
        error:
          "Transaksi pengeluaran (OUT) wajib melampirkan foto struk/kuitansi.",
        fieldErrors: { receipt: "Foto struk wajib diunggah untuk pengeluaran." },
      };
    }

    let receiptKey: string | null = null;
    if (hasFile && receiptEntry instanceof File) {
      if (receiptEntry.type !== "image/webp") {
        return {
          ok: false,
          error:
            "Foto struk harus berupa WebP hasil kompresi otomatis. Pilih ulang gambar Anda.",
          fieldErrors: { receipt: "Format harus WebP." },
        };
      }
      if (receiptEntry.size > MAX_RECEIPT_BYTES) {
        return {
          ok: false,
          error: "Ukuran berkas struk terlalu besar (maksimal 1 MB).",
          fieldErrors: { receipt: "Ukuran berkas melebihi batas." },
        };
      }
      const buffer = Buffer.from(await receiptEntry.arrayBuffer());
      receiptKey = await savePrivateReceiptWebp(buffer);
    }

    const [created] = await db
      .insert(financeLedger)
      .values({
        programId: program.id,
        type: parsed.data.type,
        amount: parsed.data.amount,
        note: parsed.data.note,
        receiptKey,
        createdBy: session.userId,
        verifiedBy:
          session.role === "BPH" || session.role === "PEMBINA"
            ? session.userId
            : null,
      })
      .returning();

    await db.insert(auditLogs).values({
      actorId: session.userId,
      entityType: "finance_ledger",
      entityId: created.id,
      action: "CREATE_LEDGER_ENTRY",
      payloadDiff: {
        programId: program.id,
        type: created.type,
        amount: created.amount,
        hasReceipt: Boolean(receiptKey),
      },
    });

    revalidatePath(`/programs/${program.id}/finance`);
    revalidatePath(`/programs/${program.id}`);
    revalidatePath("/finance");
    return {
      ok: true,
      message:
        created.type === "IN"
          ? "Pemasukan berhasil dicatat ke buku kas."
          : "Pengeluaran beserta struk WebP berhasil dicatat.",
    };
  } catch (err) {
    if (err instanceof AuthorizationError) {
      return { ok: false, error: err.message };
    }
    console.error("Create ledger error:", err);
    return { ok: false, error: "Gagal menyimpan transaksi buku kas." };
  }
}

export async function verifyLedgerEntryAction(
  formData: FormData,
): Promise<FinanceActionState> {
  try {
    const session = await getSession();
    requireRole(session, ["PEMBINA", "BPH"]);

    const entryId = String(formData.get("entryId") ?? "").trim();
    const [entry] = await db
      .update(financeLedger)
      .set({ verifiedBy: session.userId })
      .where(eq(financeLedger.id, entryId))
      .returning();

    if (!entry) {
      return { ok: false, error: "Transaksi tidak ditemukan." };
    }

    await db.insert(auditLogs).values({
      actorId: session.userId,
      entityType: "finance_ledger",
      entityId: entry.id,
      action: "VERIFY_LEDGER_ENTRY",
      payloadDiff: { programId: entry.programId, amount: entry.amount },
    });

    revalidatePath(`/programs/${entry.programId}/finance`);
    revalidatePath("/finance");
    return { ok: true, message: "Transaksi berhasil diverifikasi." };
  } catch (err) {
    if (err instanceof AuthorizationError) {
      return { ok: false, error: err.message };
    }
    console.error("Verify ledger error:", err);
    return { ok: false, error: "Gagal memverifikasi transaksi." };
  }
}
