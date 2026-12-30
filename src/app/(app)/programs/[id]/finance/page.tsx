import Link from "next/link";
import { desc, eq } from "drizzle-orm";
import { notFound, redirect } from "next/navigation";
import { Badge } from "@/components/ui";
import { db } from "@/db";
import { divisions, financeLedger, programs, users } from "@/db/schema";
import { getSession } from "@/lib/auth";
import { getSekbidBadgeVariant } from "@/lib/utils";
import {
  ProgramFinanceClient,
  type LedgerEntryView,
} from "./ProgramFinanceClient";

export const dynamic = "force-dynamic";

interface ProgramFinancePageProps {
  params: Promise<{ id: string }>;
}

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export default async function ProgramFinancePage({
  params,
}: ProgramFinancePageProps) {
  const [session, { id }] = await Promise.all([getSession(), params]);

  if (!session) {
    redirect(`/login?next=/programs/${id}/finance`);
  }

  if (!UUID_REGEX.test(id)) {
    notFound();
  }

  const [programRow] = await db
    .select({
      id: programs.id,
      title: programs.title,
      divisionId: programs.divisionId,
      rabAmount: programs.rabAmount,
      status: programs.status,
    })
    .from(programs)
    .where(eq(programs.id, id))
    .limit(1);

  if (!programRow) {
    notFound();
  }

  const [divisionRows, ledgerRows, allUsers] = await Promise.all([
    db
      .select({ code: divisions.code, name: divisions.name })
      .from(divisions)
      .where(eq(divisions.id, programRow.divisionId))
      .limit(1),
    db
      .select()
      .from(financeLedger)
      .where(eq(financeLedger.programId, programRow.id))
      .orderBy(desc(financeLedger.createdAt)),
    db.select({ id: users.id, fullName: users.fullName }).from(users),
  ]);

  const userNameMap = new Map(allUsers.map((u) => [u.id, u.fullName]));
  const division = divisionRows[0];

  const entries: LedgerEntryView[] = ledgerRows.map((row) => ({
    id: row.id,
    type: row.type,
    amount: row.amount,
    note: row.note,
    receiptKey: row.receiptKey,
    createdAtIso: row.createdAt.toISOString(),
    creatorName: userNameMap.get(row.createdBy) ?? "Pengurus",
    verifierName: row.verifiedBy
      ? (userNameMap.get(row.verifiedBy) ?? "Bendahara")
      : null,
  }));

  const canRecord = session.role !== "MPK";
  const canVerify = session.role === "BPH" || session.role === "PEMBINA";

  return (
    <div className="flex flex-col gap-5">
      <div>
        <div className="flex flex-wrap items-center gap-2 text-xs font-semibold text-muted">
          <Link
            href="/finance"
            className="inline-flex items-center rounded-full border border-hair bg-paper px-3 py-1.5 shadow-[var(--shadow-sm)] transition-colors hover:text-indigo-dark"
          >
            ← Ringkasan Kas
          </Link>
          <Link
            href={`/programs/${programRow.id}`}
            className="inline-flex items-center rounded-full border border-hair bg-paper px-3 py-1.5 shadow-[var(--shadow-sm)] transition-colors hover:text-indigo-dark"
          >
            Papan Kanban
          </Link>
        </div>

        <div className="bento-card mt-3 flex flex-wrap items-center justify-between gap-3 p-5">
          <div>
            <div className="flex items-center gap-2">
              <Badge variant={getSekbidBadgeVariant(division?.code)}>
                {division?.code ?? "OSIS"}
              </Badge>
              <Badge>Buku Kas Digital</Badge>
            </div>
            <h1 className="mt-2 font-display text-2xl font-extrabold tracking-tight text-ink sm:text-3xl">
              {programRow.title}
            </h1>
          </div>
          <a
            href={`/api/programs/${programRow.id}/export-lpj`}
            className="tactile-press inline-flex min-h-[44px] items-center justify-center rounded-[14px] bg-indigo px-4 text-sm font-semibold text-white shadow-[var(--shadow-indigo)] hover:bg-indigo-dark"
          >
            Generate Draf LPJ (PDF)
          </a>
        </div>
      </div>

      <ProgramFinanceClient
        programId={programRow.id}
        rabAmount={programRow.rabAmount}
        entries={entries}
        canRecord={canRecord}
        canVerify={canVerify}
      />
    </div>
  );
}
