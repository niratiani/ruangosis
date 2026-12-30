import { desc, eq, inArray } from "drizzle-orm";
import { redirect } from "next/navigation";
import { Badge } from "@/components/ui";
import { db } from "@/db";
import { programs, tasks, users } from "@/db/schema";
import { getSession } from "@/lib/auth";
import {
  getActiveMembersForPeriod,
  getDivisionsForPeriod,
  getFormTemplateFields,
  getSchoolContext,
} from "@/lib/queries";
import { ProgramsClient, type ProgramListItem } from "./ProgramsClient";

export const dynamic = "force-dynamic";

interface ProgramsPageProps {
  searchParams: Promise<{
    divisionId?: string;
    status?: string;
  }>;
}

export default async function ProgramsPage({ searchParams }: ProgramsPageProps) {
  const [session, school, params] = await Promise.all([
    getSession(),
    getSchoolContext(),
    searchParams,
  ]);

  if (!session) {
    redirect("/login?next=/programs");
  }

  const periodId = school.activePeriod?.id;
  const periodLabel = school.activePeriod?.label ?? "2026/2027";
  const missions = Array.isArray(school.activePeriod?.missionsJson)
    ? school.activePeriod.missionsJson
    : [];

  const canCreate =
    session.role === "PEMBINA" ||
    session.role === "BPH" ||
    session.role === "SEKBID_LEAD";
  const canOverrideConflict =
    session.role === "PEMBINA" || session.role === "BPH";

  if (!school.dbConnected || !periodId) {
    return (
      <div className="flex flex-col gap-2">
        <h1 className="font-display text-2xl font-extrabold text-ink">
          Program Kerja
        </h1>
        <p className="text-sm text-muted">
          Database belum terhubung atau belum ada periode aktif.
        </p>
      </div>
    );
  }

  const [divisionList, memberList, proposalTemplate, rawPrograms] =
    await Promise.all([
      getDivisionsForPeriod(periodId),
      getActiveMembersForPeriod(periodId),
      getFormTemplateFields("PROGRAM_PROPOSAL"),
      db
        .select({
          id: programs.id,
          title: programs.title,
          divisionId: programs.divisionId,
          leadUserId: programs.leadUserId,
          leadName: users.fullName,
          missionIdx: programs.missionIdx,
          locationRoom: programs.locationRoom,
          rabAmount: programs.rabAmount,
          status: programs.status,
          startDate: programs.startDate,
          endDate: programs.endDate,
        })
        .from(programs)
        .innerJoin(users, eq(programs.leadUserId, users.id))
        .where(eq(programs.periodId, periodId))
        .orderBy(desc(programs.createdAt)),
    ]);

  const divisionMap = new Map(divisionList.map((d) => [d.id, d]));

  const programIds = rawPrograms.map((p) => p.id);
  const allTasks =
    programIds.length > 0
      ? await db
          .select({
            id: tasks.id,
            programId: tasks.programId,
            status: tasks.status,
          })
          .from(tasks)
          .where(inArray(tasks.programId, programIds))
      : [];

  const programItems: ProgramListItem[] = rawPrograms.map((p) => {
    const div = divisionMap.get(p.divisionId);
    const pTasks = allTasks.filter((t) => t.programId === p.id);
    const doneTasks = pTasks.filter((t) => t.status === "DONE").length;

    return {
      id: p.id,
      title: p.title,
      divisionId: p.divisionId,
      divisionCode: div?.code ?? "OSIS",
      divisionName: div?.name ?? "Seksi Bidang",
      leadName: p.leadName,
      missionIdx: p.missionIdx,
      locationRoom: p.locationRoom,
      rabAmount: p.rabAmount,
      status: p.status,
      startDate: p.startDate,
      endDate: p.endDate,
      doneTasks,
      totalTasks: pTasks.length,
    };
  });

  const defaultDivisionId =
    session.divisionId ??
    divisionList.find((d) => d.isActive)?.id ??
    "";

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-indigo-dark">
            Lintas Seksi Bidang
          </p>
          <h1 className="mt-0.5 font-display text-2xl font-extrabold tracking-tight text-ink sm:text-3xl">
            Program Kerja
          </h1>
          <p className="mt-1 text-sm text-muted">
            Kelola rencana, proposal dinamis, deteksi bentrok ruang, dan papan
            Kanban setiap proker.
          </p>
        </div>
        <Badge variant="indigo" mono>
          Periode {periodLabel}
        </Badge>
      </div>

      <ProgramsClient
        programs={programItems}
        allSchedulesForConflict={rawPrograms.map((p) => ({
          id: p.id,
          title: p.title,
          locationRoom: p.locationRoom,
          startDate: p.startDate,
          endDate: p.endDate,
          status: p.status,
        }))}
        divisions={divisionList}
        missions={missions}
        members={memberList}
        proposalTemplateTitle={proposalTemplate.title}
        proposalFields={proposalTemplate.fields}
        canCreate={canCreate}
        canOverrideConflict={canOverrideConflict}
        defaultDivisionId={defaultDivisionId}
        defaultUserId={session.userId}
        initialDivisionFilter={params.divisionId ?? "ALL"}
        initialStatusFilter={params.status ?? "ALL"}
      />
    </div>
  );
}
