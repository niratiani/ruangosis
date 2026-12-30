import Link from "next/link";
import { desc, eq, inArray } from "drizzle-orm";
import { redirect } from "next/navigation";
import {
  Badge,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui";
import { db } from "@/db";
import {
  divisions,
  documents,
  meetings,
  periods,
  programs,
} from "@/db/schema";
import { getSession } from "@/lib/auth";
import { formatRoleLabel } from "@/lib/utils";
import { RegenerateClient } from "./RegenerateClient";

export const dynamic = "force-dynamic";

function suggestNextPeriodLabel(label: string): string {
  const match = label.match(/^(\d{4})\/(\d{4})$/);
  if (!match) return "2027/2028";
  return `${Number(match[1]) + 1}/${Number(match[2]) + 1}`;
}

export default async function RegeneratePeriodPage() {
  const session = await getSession();
  if (!session) {
    redirect("/login?next=/settings/periods/regenerate");
  }

  if (session.role !== "PEMBINA") {
    return (
      <Card className="max-w-xl p-6">
        <CardHeader>
          <div className="flex items-center justify-between gap-2">
            <CardTitle>Akses Terbatas</CardTitle>
            <Badge variant="coral">Khusus PEMBINA</Badge>
          </div>
          <CardDescription>
            Penguncian arsip periode (Read-Only Vault) dan regenerasi kabinet
            hanya dapat dijalankan oleh peran{" "}
            <strong className="text-ink">Pembina OSIS</strong>.
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          <p className="text-sm text-ink-2">
            Akun Anda saat ini masuk sebagai{" "}
            <Badge variant="indigo">{formatRoleLabel(session.role)}</Badge>.
          </p>
          <div>
            <Link
              href="/settings"
              className="tactile-press inline-flex min-h-[44px] items-center justify-center rounded-[14px] border border-hair bg-paper px-4 text-sm font-semibold text-ink shadow-[var(--shadow-sm)] hover:bg-indigo-soft hover:text-indigo-dark"
            >
              Kembali ke Pengaturan
            </Link>
          </div>
        </CardContent>
      </Card>
    );
  }

  const allPeriods = await db
    .select()
    .from(periods)
    .orderBy(desc(periods.createdAt));

  const activePeriod = allPeriods.find((p) => p.status === "ACTIVE");
  if (!activePeriod) {
    return (
      <div className="flex flex-col gap-2">
        <h1 className="font-display text-2xl font-extrabold text-ink">
          Arsip &amp; Regenerasi Periode
        </h1>
        <p className="text-sm text-muted">
          Tidak ditemukan periode aktif saat ini.
        </p>
      </div>
    );
  }

  const archivedPeriods = allPeriods.filter((p) => p.status === "ARCHIVED");
  const archivedIds = archivedPeriods.map((p) => p.id);

  const [
    periodPrograms,
    periodMeetings,
    periodDocuments,
    periodDivisions,
    archivedPrograms,
  ] = await Promise.all([
    db
      .select()
      .from(programs)
      .where(eq(programs.periodId, activePeriod.id))
      .orderBy(desc(programs.createdAt)),
    db
      .select({ id: meetings.id })
      .from(meetings)
      .where(eq(meetings.periodId, activePeriod.id)),
    db
      .select({ id: documents.id })
      .from(documents)
      .where(eq(documents.periodId, activePeriod.id)),
    db
      .select()
      .from(divisions)
      .where(eq(divisions.periodId, activePeriod.id)),
    archivedIds.length > 0
      ? db
          .select({ periodId: programs.periodId })
          .from(programs)
          .where(inArray(programs.periodId, archivedIds))
      : Promise.resolve([]),
  ]);

  const divisionMap = new Map(periodDivisions.map((d) => [d.id, d]));
  const nonCancelledPrograms = periodPrograms.filter(
    (p) => p.status !== "CANCELLED",
  );
  const doneCount = nonCancelledPrograms.filter(
    (p) => p.status === "DONE",
  ).length;

  return (
    <div className="flex flex-col gap-5">
      <div>
        <Link
          href="/settings"
          className="inline-flex items-center gap-1 rounded-full border border-hair bg-paper px-3 py-1.5 text-xs font-semibold text-muted shadow-[var(--shadow-sm)] transition-colors hover:text-indigo-dark"
        >
          ← Pengaturan Sekolah
        </Link>

        <div className="mt-3 flex flex-wrap items-end justify-between gap-3">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-indigo-dark">
              FR-08 · Khusus Pembina OSIS
            </p>
            <h1 className="mt-0.5 font-display text-2xl font-extrabold tracking-tight text-ink sm:text-3xl">
              Arsip &amp; Regenerasi Periode
            </h1>
            <p className="mt-1 text-sm text-muted">
              Kunci periode aktif menjadi arsip baca-saja dan kloning program
              kerja pilihan untuk kabinet baru.
            </p>
          </div>
          <Badge variant="mint">Pembina OSIS</Badge>
        </div>
      </div>

      <RegenerateClient
        activePeriod={{
          id: activePeriod.id,
          label: activePeriod.label,
          programCount: nonCancelledPrograms.length,
          doneProgramCount: doneCount,
          meetingCount: periodMeetings.length,
          documentCount: periodDocuments.length,
        }}
        programsToClone={nonCancelledPrograms.map((p) => ({
          id: p.id,
          title: p.title,
          divisionCode: divisionMap.get(p.divisionId)?.code ?? "OSIS",
          status: p.status,
          missionIdx: p.missionIdx,
        }))}
        archivedPeriods={archivedPeriods.map((arch) => ({
          id: arch.id,
          label: arch.label,
          startDate: arch.startDate,
          endDate: arch.endDate,
          programCount: archivedPrograms.filter((ap) => ap.periodId === arch.id)
            .length,
        }))}
        suggestedNewLabel={suggestNextPeriodLabel(activePeriod.label)}
      />
    </div>
  );
}
