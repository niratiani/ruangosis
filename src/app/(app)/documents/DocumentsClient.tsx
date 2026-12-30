"use client";

import { useActionState, useState, useTransition } from "react";
import { motion } from "framer-motion";
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  Input,
  Select,
  SPRING_EASE,
  Textarea,
} from "@/components/ui";
import {
  cn,
  formatDateTimeId,
  formatRoleLabel,
  PROGRAM_STATUS_LABELS,
  PROGRAM_STATUS_VARIANTS,
} from "@/lib/utils";
import {
  createDocumentAction,
  processDocumentApprovalAction,
  type DocumentActionState,
} from "./actions";

export interface DocumentHistoryEntry {
  id: string;
  action: string;
  actorName: string;
  stepRole: string | null;
  comment: string | null;
  createdAtIso: string;
}

export interface DocumentItemView {
  id: string;
  title: string;
  docType: string;
  letterNo: string | null;
  fileKey: string;
  version: number;
  approvalState: string;
  programId: string | null;
  programTitle: string | null;
  creatorName: string;
  createdAtIso: string;
  currentStepIndex: number;
  history: DocumentHistoryEntry[];
}

export interface DocumentsClientProps {
  documents: DocumentItemView[];
  letterFormat: string;
  previewLetterNo: string;
  approvalSteps: string[];
  programOptions: Array<{ id: string; title: string; divisionCode: string }>;
  divisionOptions: Array<{ code: string; name: string }>;
  currentRole: string;
  canCreate: boolean;
}

const DOC_TYPE_LABELS: Record<string, string> = {
  PROPOSAL: "Proposal",
  LPJ: "LPJ",
  SURAT_MASUK: "Surat Masuk",
  SURAT_KELUAR: "Surat Keluar",
  LAINNYA: "Lainnya",
};

const initialState: DocumentActionState = { ok: true };

function DocumentCard({
  doc,
  approvalSteps,
  currentRole,
}: {
  doc: DocumentItemView;
  approvalSteps: string[];
  currentRole: string;
}) {
  const [showRevision, setShowRevision] = useState(false);
  const [comment, setComment] = useState("");
  const [feedback, setFeedback] = useState<DocumentActionState | null>(null);
  const [isPending, startTransition] = useTransition();

  const activeStepRole =
    approvalSteps[doc.currentStepIndex] ?? approvalSteps[0] ?? "PEMBINA";
  const canSubmit =
    (doc.approvalState === "DRAFT" || doc.approvalState === "REVISION") &&
    ["PEMBINA", "BPH", "SEKBID_LEAD"].includes(currentRole);
  const canReviewThisStep =
    doc.approvalState === "SUBMITTED" && currentRole === activeStepRole;

  function runDecision(decision: "SUBMIT" | "APPROVE" | "REVISION") {
    setFeedback(null);
    const fd = new FormData();
    fd.set("documentId", doc.id);
    fd.set("decision", decision);
    fd.set("comment", comment);

    startTransition(async () => {
      const res = await processDocumentApprovalAction(fd);
      setFeedback(res);
      if (res.ok) {
        setComment("");
        setShowRevision(false);
      }
    });
  }

  return (
    <Card className="p-4 sm:p-5 bento-card-hover">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-1.5">
            <Badge variant="violet">
              {DOC_TYPE_LABELS[doc.docType] ?? doc.docType}
            </Badge>
            <Badge mono>v{doc.version}</Badge>
            {doc.letterNo && (
              <Badge variant="indigo" mono>
                {doc.letterNo}
              </Badge>
            )}
          </div>
          <h3 className="mt-2 font-display text-base font-bold text-ink sm:text-lg">
            {doc.title}
          </h3>
          <p className="mt-0.5 text-xs text-muted">
            Dibuat: {doc.creatorName} · {formatDateTimeId(doc.createdAtIso)}
            {doc.programTitle ? ` · Proker: ${doc.programTitle}` : ""}
          </p>
        </div>

        <div className="flex flex-col items-end gap-1.5">
          <Badge
            variant={PROGRAM_STATUS_VARIANTS[doc.approvalState] ?? "default"}
          >
            {PROGRAM_STATUS_LABELS[doc.approvalState] ?? doc.approvalState}
          </Badge>
          {doc.fileKey !== "metadata-only" && (
            <a
              href={`/api/storage/documents/${doc.fileKey}`}
              target="_blank"
              rel="noreferrer"
              className="rounded-full bg-indigo-soft px-2.5 py-1 text-[11px] font-semibold text-indigo-dark transition-colors hover:bg-indigo hover:text-white"
            >
              Unduh PDF
            </a>
          )}
        </div>
      </div>

      <div className="mt-3 flex flex-wrap items-center gap-1.5 rounded-2xl border border-hair/70 bg-canvas p-3">
        <span className="mr-1 text-[11px] font-semibold uppercase tracking-wider text-muted">
          Alur:
        </span>
        {approvalSteps.map((step, idx) => {
          const isApprovedPast =
            doc.approvalState === "APPROVED" ||
            (doc.approvalState === "SUBMITTED" && idx < doc.currentStepIndex);
          const isCurrent =
            doc.approvalState === "SUBMITTED" && idx === doc.currentStepIndex;

          return (
            <span key={step} className="inline-flex items-center gap-1.5">
              {idx > 0 && <span className="text-xs text-muted">→</span>}
              <Badge
                variant={
                  isApprovedPast ? "mint" : isCurrent ? "amber" : "default"
                }
                className={cn(isCurrent && "font-bold")}
              >
                {formatRoleLabel(step)}
                {isApprovedPast ? " ✓" : isCurrent ? " · Aktif" : ""}
              </Badge>
            </span>
          );
        })}
      </div>

      {(canSubmit || canReviewThisStep) && (
        <div className="mt-3 flex flex-col gap-2.5 border-t border-hair/70 pt-3">
          {showRevision ? (
            <div className="flex flex-col gap-2 rounded-2xl border border-coral/30 bg-coral-soft/70 p-3.5">
              <Textarea
                label="Komentar Revisi (Wajib)"
                rows={2}
                placeholder="Jelaskan bagian yang perlu diperbaiki sebelum diajukan ulang."
                value={comment}
                onChange={(e) => setComment(e.target.value)}
                required
              />
              <div className="flex flex-wrap justify-end gap-2">
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => setShowRevision(false)}
                >
                  Batal
                </Button>
                <Button
                  size="sm"
                  variant="danger"
                  loading={isPending}
                  onClick={() => runDecision("REVISION")}
                >
                  Kembalikan ke Revisi
                </Button>
              </div>
            </div>
          ) : (
            <div className="flex flex-wrap items-center gap-2">
              {canSubmit && (
                <Button
                  size="sm"
                  variant="primary"
                  loading={isPending}
                  onClick={() => runDecision("SUBMIT")}
                >
                  {doc.approvalState === "REVISION"
                    ? "Ajukan Ulang Dokumen"
                    : `Ajukan ke ${formatRoleLabel(approvalSteps[0] ?? "BPH")}`}
                </Button>
              )}
              {canReviewThisStep && (
                <>
                  <Button
                    size="sm"
                    variant="mint"
                    loading={isPending}
                    onClick={() => runDecision("APPROVE")}
                  >
                    Setujui Tahap ({formatRoleLabel(activeStepRole)})
                  </Button>
                  <Button
                    size="sm"
                    variant="danger"
                    onClick={() => setShowRevision(true)}
                  >
                    Kembalikan untuk Revisi
                  </Button>
                </>
              )}
            </div>
          )}
        </div>
      )}

      {feedback?.error && (
        <p role="alert" className="mt-2 text-xs font-medium text-coral-dark">
          {feedback.error}
        </p>
      )}
      {feedback?.message && (
        <p role="status" className="mt-2 text-xs font-medium text-mint-dark">
          {feedback.message}
        </p>
      )}

      {doc.history.length > 0 && (
        <div className="mt-3 border-t border-hair/70 pt-3">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-muted">
            Riwayat Persetujuan ({doc.history.length})
          </p>
          <ul className="mt-1.5 flex flex-col gap-1.5 text-xs">
            {doc.history.slice(0, 4).map((h) => (
              <li
                key={h.id}
                className="flex flex-wrap items-baseline justify-between gap-2 text-ink-2"
              >
                <span>
                  <strong className="font-semibold text-ink">
                    {h.actorName}
                  </strong>{" "}
                  — <span className="font-mono text-[11px]">{h.action}</span>
                  {h.comment ? `: "${h.comment}"` : ""}
                </span>
                <span className="text-[11px] text-muted tabular-nums">
                  {formatDateTimeId(h.createdAtIso)}
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </Card>
  );
}

export function DocumentsClient({
  documents,
  letterFormat,
  previewLetterNo,
  approvalSteps,
  programOptions,
  divisionOptions,
  currentRole,
  canCreate,
}: DocumentsClientProps) {
  const [showForm, setShowForm] = useState(false);
  const [docType, setDocType] = useState("PROPOSAL");
  const [programId, setProgramId] = useState("");
  const [autoNumber, setAutoNumber] = useState(true);
  const [autoGenLpj, setAutoGenLpj] = useState(false);
  const [state, submitCreate, isPending] = useActionState(
    createDocumentAction,
    initialState,
  );

  return (
    <div className="flex flex-col gap-5">
      <div className="grid gap-3.5 md:grid-cols-2">
        <Card variant="accent" className="p-4">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-indigo-dark">
            Format Nomor Surat Aktif
          </p>
          <p className="mt-1 font-mono text-xs font-medium text-ink">
            {letterFormat}
          </p>
          <p className="mt-1.5 text-xs text-ink-2">
            Nomor berikutnya:{" "}
            <strong className="font-mono font-semibold text-indigo-dark">
              {previewLetterNo}
            </strong>
          </p>
        </Card>

        <Card className="p-4">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-muted">
            Urutan Persetujuan Dinamis
          </p>
          <div className="mt-2 flex flex-wrap items-center gap-1.5">
            {approvalSteps.map((step, i) => (
              <span key={step} className="inline-flex items-center gap-1.5">
                {i > 0 && <span className="text-xs text-muted">→</span>}
                <Badge variant="indigo">{formatRoleLabel(step)}</Badge>
              </span>
            ))}
          </div>
        </Card>
      </div>

      {canCreate && (
        <div className="flex justify-end">
          <Button
            variant={showForm ? "outline" : "primary"}
            onClick={() => setShowForm((v) => !v)}
          >
            {showForm ? "Tutup Form" : "+ Buat Surat / Dokumen"}
          </Button>
        </div>
      )}

      {canCreate && showForm && (
        <motion.div
          initial={{ opacity: 0, y: -8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.22, ease: SPRING_EASE }}
        >
          <Card className="border-[#c7d2fe] shadow-[var(--shadow-md)]">
            <CardHeader>
              <CardTitle>Registrasi Surat / Dokumen Baru</CardTitle>
              <CardDescription>
                Nomor surat dibuat otomatis berdasarkan pola{" "}
                <code className="font-mono">{letterFormat}</code>.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <form action={submitCreate} className="flex flex-col gap-4">
                <div className="grid gap-4 sm:grid-cols-2">
                  <Input
                    name="title"
                    label="Judul Dokumen"
                    placeholder="Contoh: Proposal Class Meeting Semester Ganjil"
                    required
                    error={state.fieldErrors?.title}
                  />
                  <Select
                    name="docType"
                    label="Jenis Dokumen"
                    value={docType}
                    onChange={(e) => setDocType(e.target.value)}
                  >
                    <option value="PROPOSAL">Proposal</option>
                    <option value="LPJ">LPJ</option>
                    <option value="SURAT_KELUAR">Surat Keluar</option>
                    <option value="SURAT_MASUK">Surat Masuk</option>
                    <option value="LAINNYA">Lainnya</option>
                  </Select>
                </div>

                <div className="grid gap-4 sm:grid-cols-2">
                  <Select
                    name="programId"
                    label="Tautkan Program Kerja (Opsional)"
                    value={programId}
                    onChange={(e) => setProgramId(e.target.value)}
                  >
                    <option value="">— Tidak terkait proker tertentu —</option>
                    {programOptions.map((p) => (
                      <option key={p.id} value={p.id}>
                        [{p.divisionCode}] {p.title}
                      </option>
                    ))}
                  </Select>

                  <Select
                    name="divisionCode"
                    label="Kode Sekbid untuk Nomor Surat"
                    defaultValue=""
                  >
                    <option value="">Otomatis dari proker / BPH</option>
                    {divisionOptions.map((d) => (
                      <option key={d.code} value={d.code}>
                        {d.code} — {d.name}
                      </option>
                    ))}
                  </Select>
                </div>

                <div className="flex flex-wrap gap-4 rounded-xl border border-hair/80 bg-canvas p-3.5 text-xs">
                  <label className="flex cursor-pointer items-center gap-2 font-medium text-ink">
                    <input
                      type="checkbox"
                      checked={autoNumber}
                      onChange={(e) => setAutoNumber(e.target.checked)}
                      className="h-4 w-4 rounded accent-indigo"
                    />
                    Gunakan penomoran otomatis ({previewLetterNo})
                  </label>
                  <input
                    type="hidden"
                    name="autoNumber"
                    value={String(autoNumber)}
                  />

                  {docType === "LPJ" && programId && (
                    <label className="flex cursor-pointer items-center gap-2 font-medium text-indigo-dark">
                      <input
                        type="checkbox"
                        name="autoGenerateLpjPdf"
                        value="true"
                        checked={autoGenLpj}
                        onChange={(e) => setAutoGenLpj(e.target.checked)}
                        className="h-4 w-4 rounded accent-indigo"
                      />
                      Generate Draf LPJ (PDF) otomatis dari database
                    </label>
                  )}
                </div>

                {!autoNumber && (
                  <Input
                    name="manualLetterNo"
                    label="Nomor Surat Manual"
                    placeholder="Contoh: 005/EXT/SMAN1SGT/XII/2026"
                    mono
                  />
                )}

                {!(docType === "LPJ" && autoGenLpj) && (
                  <div className="flex flex-col gap-1.5">
                    <label className="text-xs font-semibold text-ink">
                      Lampiran PDF (Opsional, maks. 8 MB)
                    </label>
                    <input
                      type="file"
                      name="file"
                      accept="application/pdf"
                      className="block w-full cursor-pointer rounded-xl border border-hair bg-paper p-2 text-xs text-ink file:mr-3 file:min-h-[34px] file:cursor-pointer file:rounded-lg file:border-0 file:bg-indigo-soft file:px-3 file:text-xs file:font-semibold file:text-indigo-dark"
                    />
                  </div>
                )}

                {state.error && (
                  <p role="alert" className="text-xs font-medium text-coral-dark">
                    {state.error}
                  </p>
                )}
                {state.message && (
                  <p role="status" className="text-xs font-medium text-mint-dark">
                    {state.message}
                  </p>
                )}

                <div className="flex justify-end">
                  <Button type="submit" variant="primary" loading={isPending}>
                    Simpan Dokumen
                  </Button>
                </div>
              </form>
            </CardContent>
          </Card>
        </motion.div>
      )}

      {documents.length === 0 ? (
        <Card variant="canvas" className="py-12 text-center">
          <p className="font-display text-base font-bold text-ink">
            Belum ada dokumen terdaftar
          </p>
          <p className="mt-1 text-sm text-muted">
            Buat proposal, surat masuk/keluar, atau draf LPJ otomatis untuk
            memulai alur persetujuan.
          </p>
        </Card>
      ) : (
        <div className="flex flex-col gap-4">
          {documents.map((doc) => (
            <DocumentCard
              key={doc.id}
              doc={doc}
              approvalSteps={approvalSteps}
              currentRole={currentRole}
            />
          ))}
        </div>
      )}
    </div>
  );
}
