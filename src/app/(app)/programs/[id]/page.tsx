import Link from "next/link";
import { and, asc, eq, inArray, ne } from "drizzle-orm";
import { notFound, redirect } from "next/navigation";
import {
  Badge,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui";
import { db } from "@/db";
import {
  divisions,
  meetings,
  programs,
  tasks,
  users,
} from "@/db/schema";
import { getSession } from "@/lib/auth";
import {
  getActiveMembersForPeriod,
  getFormTemplateFields,
} from "@/lib/queries";
import {
  formatDateId,
  formatRupiah,
  getSekbidBadgeVariant,
  hasDateOverlap,
  normalizeRoomName,
  PROGRAM_STATUS_LABELS,
  PROGRAM_STATUS_VARIANTS,
} from "@/lib/utils";
import {
  ProgramKanbanClient,
  type DependencyOption,
  type KanbanTaskItem,
} from "./ProgramKanbanClient";

export const dynamic = "force-dynamic";

interface ProgramDetailPageProps {
  params: Promise<{ id: string }>;
}

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export default async function ProgramDetailPage({
  params,
}: ProgramDetailPageProps) {
  const [session, { id }] = await Promise.all([getSession(), params]);

  if (!session) {
    redirect(`/login?next=/programs/${id}`);
  }

  if (!UUID_REGEX.test(id)) {
    notFound();
  }

  const [programRow] = await db
    .select({
      id: programs.id,
      periodId: programs.periodId,
      divisionId: programs.divisionId,
      leadUserId: programs.leadUserId,
      leadName: users.fullName,
      missionIdx: programs.missionIdx,
      title: programs.title,
      summary: programs.summary,
      locationRoom: programs.locationRoom,
      rabAmount: programs.rabAmount,
      customFieldsJson: programs.customFieldsJson,
      status: programs.status,
      startDate: programs.startDate,
      endDate: programs.endDate,
    })
    .from(programs)
    .innerJoin(users, eq(programs.leadUserId, users.id))
    .where(eq(programs.id, id))
    .limit(1);

  if (!programRow) {
    notFound();
  }

  const [
    periodDivisions,
    periodPrograms,
    memberList,
    proposalTemplate,
    periodMeetings,
  ] = await Promise.all([
    db
      .select()
      .from(divisions)
      .where(eq(divisions.periodId, programRow.periodId)),
    db
      .select({
        id: programs.id,
        title: programs.title,
        divisionId: programs.divisionId,
        locationRoom: programs.locationRoom,
        startDate: programs.startDate,
        endDate: programs.endDate,
        status: programs.status,
      })
      .from(programs)
      .where(
        and(
          eq(programs.periodId, programRow.periodId),
          ne(programs.status, "CANCELLED"),
        ),
      ),
    getActiveMembersForPeriod(programRow.periodId),
    getFormTemplateFields("PROGRAM_PROPOSAL"),
    db
      .select({ id: meetings.id, title: meetings.title })
      .from(meetings)
      .where(eq(meetings.periodId, programRow.periodId)),
  ]);

  const divisionMap = new Map(periodDivisions.map((d) => [d.id, d]));
  const programMap = new Map(periodPrograms.map((p) => [p.id, p]));
  const userMap = new Map(memberList.map((m) => [m.userId, m.fullName]));
  const meetingMap = new Map(periodMeetings.map((m) => [m.id, m.title]));

  const currentDivision = divisionMap.get(programRow.divisionId);
  const periodProgramIds = periodPrograms.map((p) => p.id);

  const allPeriodTasks =
    periodProgramIds.length > 0
      ? await db
          .select()
          .from(tasks)
          .where(inArray(tasks.programId, periodProgramIds))
          .orderBy(asc(tasks.dueDate), asc(tasks.createdAt))
      : [];

  const taskById = new Map(allPeriodTasks.map((t) => [t.id, t]));

  const programTasks: KanbanTaskItem[] = allPeriodTasks
    .filter((t) => t.programId === programRow.id)
    .map((t) => {
      const prereq = t.dependsOnTaskId
        ? taskById.get(t.dependsOnTaskId)
        : undefined;
      const prereqProg = prereq ? programMap.get(prereq.programId) : undefined;
      const prereqDiv = prereqProg
        ? divisionMap.get(prereqProg.divisionId)
        : undefined;

      return {
        id: t.id,
        title: t.title,
        description: t.description,
        status: t.status,
        priority: t.priority,
        dueDate: t.dueDate,
        assigneeId: t.assigneeId,
        assigneeName: t.assigneeId
          ? (userMap.get(t.assigneeId) ?? "Pengurus")
          : null,
        dependsOnTaskId: t.dependsOnTaskId,
        dependsOnTitle: prereq?.title ?? null,
        dependsOnDivisionCode: prereqDiv?.code ?? null,
        dependsOnStatus: prereq?.status ?? null,
        sourceMeetingId: t.sourceMeetingId,
        sourceMeetingTitle: t.sourceMeetingId
          ? (meetingMap.get(t.sourceMeetingId) ?? null)
          : null,
      };
    });

  const dependencyOptions: DependencyOption[] = allPeriodTasks.map((t) => {
    const prog = programMap.get(t.programId);
    const div = prog ? divisionMap.get(prog.divisionId) : undefined;
    return {
      id: t.id,
      title: t.title,
      programTitle: prog?.title ?? "Proker",
      divisionCode: div?.code ?? "OSIS",
      status: t.status,
    };
  });

  const normRoom = normalizeRoomName(programRow.locationRoom);
  const roomConflicts = normRoom
    ? periodPrograms.filter(
        (other) =>
          other.id !== programRow.id &&
          normalizeRoomName(other.locationRoom) === normRoom &&
          hasDateOverlap(
            programRow.startDate,
            programRow.endDate,
            other.startDate,
            other.endDate,
          ),
      )
    : [];

  const isAdmin = session.role === "PEMBINA" || session.role === "BPH";
  const isOwnerLead =
    session.role === "SEKBID_LEAD" &&
    session.divisionId === programRow.divisionId;
  const canManageProgram = isAdmin || isOwnerLead;

  const customFieldsObj =
    programRow.customFieldsJson &&
    typeof programRow.customFieldsJson === "object"
      ? (programRow.customFieldsJson as Record<string, unknown>)
      : {};

  const customEntries = proposalTemplate.fields
    .map((field) => ({
      key: field.key,
      label: field.label,
      value: customFieldsObj[field.key],
    }))
    .filter(
      (entry) =>
        entry.value !== undefined && entry.value !== null && entry.value !== "",
    );

  return (
    <div className="flex flex-col gap-5">
      <div>
        <Link
          href="/programs"
          className="inline-flex items-center gap-1 rounded-full bg-paper px-3 py-1.5 text-xs font-semibold text-muted shadow-[var(--shadow-sm)] border border-hair transition-colors hover:text-indigo-dark"
        >
          ← Daftar Program Kerja
        </Link>

        <div className="bento-card mt-3 flex flex-wrap items-start justify-between gap-4 p-5">
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-1.5">
              <Badge variant={getSekbidBadgeVariant(currentDivision?.code)}>
                {currentDivision?.code ?? "OSIS"}
              </Badge>
              <Badge>Misi #{programRow.missionIdx}</Badge>
              <Badge
                variant={
                  PROGRAM_STATUS_VARIANTS[programRow.status] ?? "default"
                }
              >
                {PROGRAM_STATUS_LABELS[programRow.status] ?? programRow.status}
              </Badge>
            </div>
            <h1 className="mt-2.5 font-display text-2xl font-extrabold tracking-tight text-ink sm:text-3xl">
              {programRow.title}
            </h1>
            <p className="mt-1 text-xs text-muted sm:text-sm">
              {currentDivision?.name ?? "Seksi Bidang"} · PIC:{" "}
              <strong className="text-ink-2">{programRow.leadName}</strong> ·{" "}
              {formatDateId(programRow.startDate)} –{" "}
              {formatDateId(programRow.endDate)}
              {programRow.locationRoom ? ` · ${programRow.locationRoom}` : ""}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <div className="rounded-2xl border border-hair bg-canvas px-4 py-2.5 text-right">
              <p className="text-[11px] font-semibold text-muted">
                Estimasi RAB
              </p>
              <p className="font-display text-lg font-extrabold text-ink tabular-nums">
                {formatRupiah(programRow.rabAmount)}
              </p>
            </div>
            <Link
              href={`/programs/${programRow.id}/finance`}
              className="tactile-press inline-flex min-h-[44px] items-center justify-center rounded-[14px] border border-hair bg-paper px-4 text-xs font-semibold text-ink shadow-[var(--shadow-sm)] hover:border-indigo/40 hover:bg-indigo-soft/60 hover:text-indigo-dark"
            >
              Buku Kas &amp; Struk
            </Link>
            <a
              href={`/api/programs/${programRow.id}/export-lpj`}
              className="tactile-press inline-flex min-h-[44px] items-center justify-center rounded-[14px] bg-indigo px-4 text-xs font-semibold text-white shadow-[var(--shadow-indigo)] hover:bg-indigo-dark"
            >
              Generate Draf LPJ
            </a>
          </div>
        </div>
      </div>

      {roomConflicts.length > 0 && (
        <div
          role="alert"
          className="rounded-2xl border border-coral/35 bg-coral-soft px-4 py-3 text-xs text-coral-dark"
        >
          <strong>Perhatian Bentrok Ruangan:</strong> Jadwal di{" "}
          <strong>{programRow.locationRoom}</strong> beririsan dengan{" "}
          {roomConflicts
            .map(
              (c) =>
                `"${c.title}" (${formatDateId(c.startDate)} – ${formatDateId(c.endDate)})`,
            )
            .join(", ")}
          .
        </div>
      )}

      {(programRow.summary || customEntries.length > 0) && (
        <Card>
          <CardHeader>
            <CardTitle>Ringkasan &amp; Detail Proposal</CardTitle>
          </CardHeader>
          <CardContent className="flex flex-col gap-3 text-sm">
            {programRow.summary && (
              <p className="leading-relaxed text-ink-2">{programRow.summary}</p>
            )}
            {customEntries.length > 0 && (
              <dl className="grid gap-3 border-t border-hair/70 pt-3 sm:grid-cols-2">
                {customEntries.map((entry) => (
                  <div
                    key={entry.key}
                    className="rounded-xl border border-hair/80 bg-canvas p-3.5"
                  >
                    <dt className="text-xs font-semibold text-muted">
                      {entry.label}
                    </dt>
                    <dd className="mt-1 whitespace-pre-line text-sm text-ink">
                      {typeof entry.value === "boolean"
                        ? entry.value
                          ? "Ya"
                          : "Tidak"
                        : String(entry.value)}
                    </dd>
                  </div>
                ))}
              </dl>
            )}
          </CardContent>
        </Card>
      )}

      <ProgramKanbanClient
        programId={programRow.id}
        programStatus={programRow.status}
        tasks={programTasks}
        dependencyOptions={dependencyOptions}
        members={memberList}
        currentUserId={session.userId}
        currentRole={session.role}
        canManageProgram={canManageProgram}
        canApproveProgram={isAdmin}
        canCreateTasks={canManageProgram}
      />
    </div>
  );
}
