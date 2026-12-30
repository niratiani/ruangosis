import { desc, eq, inArray } from "drizzle-orm";
import { redirect } from "next/navigation";
import { Badge } from "@/components/ui";
import { db } from "@/db";
import { auditLogs, documents, programs, users } from "@/db/schema";
import { getSession } from "@/lib/auth";
import { generateLetterNumber } from "@/lib/letters";
import { getDivisionsForPeriod, getSchoolContext } from "@/lib/queries";
import {
  DocumentsClient,
  type DocumentItemView,
} from "./DocumentsClient";

export const dynamic = "force-dynamic";

export default async function DocumentsPage() {
  const [session, school] = await Promise.all([
    getSession(),
    getSchoolContext(),
  ]);

  if (!session) {
    redirect("/login?next=/documents");
  }

  const periodId = school.activePeriod?.id;
  const periodLabel = school.activePeriod?.label ?? "2026/2027";
  const letterFormat = school.settings.letterFormat;
  const approvalSteps =
    Array.isArray(school.settings.approvalStepsJson) &&
    school.settings.approvalStepsJson.length > 0
      ? school.settings.approvalStepsJson
      : ["BPH", "MPK", "PEMBINA"];

  const canCreate =
    session.role === "PEMBINA" ||
    session.role === "BPH" ||
    session.role === "SEKBID_LEAD";

  if (!school.dbConnected || !periodId) {
    return (
      <div className="flex flex-col gap-2">
        <h1 className="font-display text-2xl font-extrabold text-ink">
          Surat, Proposal &amp; LPJ
        </h1>
        <p className="text-sm text-muted">
          Database belum terhubung atau belum ada periode aktif.
        </p>
      </div>
    );
  }

  const [divisionList, periodPrograms, rawDocs, allUsers] = await Promise.all([
    getDivisionsForPeriod(periodId),
    db
      .select({
        id: programs.id,
        title: programs.title,
        divisionId: programs.divisionId,
      })
      .from(programs)
      .where(eq(programs.periodId, periodId))
      .orderBy(desc(programs.createdAt)),
    db
      .select()
      .from(documents)
      .where(eq(documents.periodId, periodId))
      .orderBy(desc(documents.createdAt)),
    db.select({ id: users.id, fullName: users.fullName }).from(users),
  ]);

  const docIds = rawDocs.map((d) => d.id);
  const docAuditRows =
    docIds.length > 0
      ? await db
          .select()
          .from(auditLogs)
          .where(inArray(auditLogs.entityId, docIds))
          .orderBy(desc(auditLogs.createdAt))
      : [];

  const divisionMap = new Map(divisionList.map((d) => [d.id, d]));
  const programMap = new Map(periodPrograms.map((p) => [p.id, p]));
  const userNameMap = new Map(allUsers.map((u) => [u.id, u.fullName]));

  const docItems: DocumentItemView[] = rawDocs.map((doc) => {
    const logs = docAuditRows.filter(
      (l) => l.entityType === "document" && l.entityId === doc.id,
    );

    let currentStepIndex = 0;
    for (const log of logs) {
      const diff = log.payloadDiff as Record<string, unknown> | null;
      if (diff && typeof diff.nextStepIndex === "number") {
        currentStepIndex = diff.nextStepIndex;
        break;
      }
      if (
        log.action === "SUBMIT_DOCUMENT" ||
        log.action === "REQUEST_REVISION"
      ) {
        currentStepIndex = 0;
        break;
      }
    }

    return {
      id: doc.id,
      title: doc.title,
      docType: doc.docType,
      letterNo: doc.letterNo,
      fileKey: doc.fileKey,
      version: doc.version,
      approvalState: doc.approvalState,
      programId: doc.programId,
      programTitle: doc.programId
        ? (programMap.get(doc.programId)?.title ?? null)
        : null,
      creatorName: userNameMap.get(doc.createdBy) ?? "Pengurus",
      createdAtIso: doc.createdAt.toISOString(),
      currentStepIndex,
      history: logs.map((l) => {
        const diff = l.payloadDiff as Record<string, unknown> | null;
        return {
          id: l.id,
          action: l.action,
          actorName: l.actorId
            ? (userNameMap.get(l.actorId) ?? "Pengurus")
            : "Sistem",
          stepRole: typeof diff?.stepRole === "string" ? diff.stepRole : null,
          comment: typeof diff?.comment === "string" ? diff.comment : null,
          createdAtIso: l.createdAt.toISOString(),
        };
      }),
    };
  });

  const previewLetterNo = generateLetterNumber({
    format: letterFormat,
    sequenceNo: rawDocs.length + 1,
    divisionCode: "BPH",
  });

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-indigo-dark">
            Persuratan &amp; Approval Dinamis
          </p>
          <h1 className="mt-0.5 font-display text-2xl font-extrabold tracking-tight text-ink sm:text-3xl">
            Surat, Proposal &amp; LPJ
          </h1>
          <p className="mt-1 text-sm text-muted">
            Penomoran otomatis dan persetujuan berjenjang sesuai konfigurasi
            dinamis sekolah.
          </p>
        </div>
        <Badge variant="indigo" mono>
          Periode {periodLabel}
        </Badge>
      </div>

      <DocumentsClient
        documents={docItems}
        letterFormat={letterFormat}
        previewLetterNo={previewLetterNo}
        approvalSteps={approvalSteps}
        programOptions={periodPrograms.map((p) => ({
          id: p.id,
          title: p.title,
          divisionCode: divisionMap.get(p.divisionId)?.code ?? "OSIS",
        }))}
        divisionOptions={divisionList
          .filter((d) => d.isActive)
          .map((d) => ({ code: d.code, name: d.name }))}
        currentRole={session.role}
        canCreate={canCreate}
      />
    </div>
  );
}
