import Link from "next/link";
import { and, asc, desc, eq, inArray, isNull, ne, or } from "drizzle-orm";
import { redirect } from "next/navigation";
import {
  Badge,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  LiveDot,
  ShimmerProgress,
} from "@/components/ui";
import { db } from "@/db";
import {
  announcementReads,
  announcements,
  divisions,
  financeLedger,
  meetingAttendances,
  meetings,
  memberships,
  programs,
  tasks,
  users,
} from "@/db/schema";
import { getSession } from "@/lib/auth";
import { getSchoolContext } from "@/lib/queries";
import {
  formatDateTimeId,
  formatDueCountdown,
  formatRoleLabel,
  formatRupiah,
  getAvatarGradient,
  getSekbidBadgeVariant,
  getUserInitials,
  hasDateOverlap,
  normalizeRoomName,
  TASK_PRIORITY_LABELS,
  TASK_PRIORITY_VARIANTS,
  TASK_STATUS_LABELS,
} from "@/lib/utils";
import {
  AnnouncementsSection,
  type AnnouncementItem,
} from "./DashboardClient";

export const dynamic = "force-dynamic";

export default async function DashboardPage() {
  const [session, school] = await Promise.all([
    getSession(),
    getSchoolContext(),
  ]);

  if (!session) {
    redirect("/login?next=/dashboard");
  }

  const activePeriod = school.activePeriod;
  const periodLabel = activePeriod?.label ?? "2026/2027";
  const canManageAnnouncements =
    session.role === "PEMBINA" || session.role === "BPH";
  const canSeeAllDivisionsAnnouncements =
    session.role === "PEMBINA" ||
    session.role === "BPH" ||
    session.role === "MPK";

  const missions = Array.isArray(activePeriod?.missionsJson)
    ? activePeriod.missionsJson
    : [];

  let missionStats: Array<{
    idx: number;
    text: string;
    programCount: number;
    doneTasks: number;
    totalTasks: number;
    percent: number;
  }> = missions.map((text, i) => ({
    idx: i + 1,
    text,
    programCount: 0,
    doneTasks: 0,
    totalTasks: 0,
    percent: 0,
  }));

  let overallPercent = 0;
  let totalActiveTasks = 0;
  let totalDoneTasks = 0;
  let activeProgramCount = 0;
  let submittedProgramCount = 0;
  let conflictPairCount = 0;
  let totalRab = 0;
  let totalSpent = 0;
  let totalMembers = 0;
  let liveMeeting: {
    id: string;
    title: string;
    location: string | null;
    scheduledAtIso: string;
    attendeeCount: number;
  } | null = null;
  let announcementItems: AnnouncementItem[] = [];
  let activeDivisionOptions: Array<{ id: string; code: string; name: string }> =
    [];
  let myTasks: Array<{
    id: string;
    title: string;
    programId: string;
    programTitle: string;
    divisionCode: string;
    priority: string;
    status: string;
    dueDate: string | null;
    blockedByTitle: string | null;
  }> = [];
  let currentDivisionLabel = "Lintas Sekbid";

  if (school.dbConnected && activePeriod?.id) {
    // 1. Divisi periode aktif
    const periodDivisions = await db
      .select()
      .from(divisions)
      .where(eq(divisions.periodId, activePeriod.id))
      .orderBy(asc(divisions.sortOrder));

    const divisionMap = new Map(periodDivisions.map((d) => [d.id, d]));
    activeDivisionOptions = periodDivisions
      .filter((d) => d.isActive)
      .map((d) => ({ id: d.id, code: d.code, name: d.name }));

    if (session.divisionId) {
      const myDiv = divisionMap.get(session.divisionId);
      if (myDiv) {
        currentDivisionLabel = `${myDiv.code} · ${myDiv.name}`;
      }
    }

    // 2. Program kerja, tugas, rapat live & ringkasan kas
    const [periodPrograms, liveMeetingRows, totalMembersRows] =
      await Promise.all([
        db
          .select({
            id: programs.id,
            missionIdx: programs.missionIdx,
            title: programs.title,
            divisionId: programs.divisionId,
            status: programs.status,
            locationRoom: programs.locationRoom,
            startDate: programs.startDate,
            endDate: programs.endDate,
            rabAmount: programs.rabAmount,
          })
          .from(programs)
          .where(
            and(
              eq(programs.periodId, activePeriod.id),
              ne(programs.status, "CANCELLED"),
            ),
          ),
        db
          .select({
            id: meetings.id,
            title: meetings.title,
            location: meetings.location,
            scheduledAt: meetings.scheduledAt,
          })
          .from(meetings)
          .where(
            and(
              eq(meetings.periodId, activePeriod.id),
              isNull(meetings.attendanceClosedAt),
            ),
          )
          .orderBy(desc(meetings.scheduledAt))
          .limit(1),
        db
          .select({ id: memberships.id })
          .from(memberships)
          .where(
            and(
              eq(memberships.periodId, activePeriod.id),
              eq(memberships.isActive, true),
            ),
          ),
      ]);

    totalMembers = totalMembersRows.length;
    activeProgramCount = periodPrograms.filter((p) =>
      ["ACTIVE", "APPROVED"].includes(p.status),
    ).length;
    submittedProgramCount = periodPrograms.filter(
      (p) => p.status === "SUBMITTED",
    ).length;
    totalRab = periodPrograms.reduce((sum, p) => sum + p.rabAmount, 0);

    // Deteksi jumlah bentrok ruangan antar proker aktif
    for (let i = 0; i < periodPrograms.length; i += 1) {
      const a = periodPrograms[i];
      const roomA = normalizeRoomName(a.locationRoom);
      if (!roomA) continue;
      for (let j = i + 1; j < periodPrograms.length; j += 1) {
        const b = periodPrograms[j];
        if (normalizeRoomName(b.locationRoom) !== roomA) continue;
        if (hasDateOverlap(a.startDate, a.endDate, b.startDate, b.endDate)) {
          conflictPairCount += 1;
        }
      }
    }

    const programIds = periodPrograms.map((p) => p.id);
    const programMap = new Map(periodPrograms.map((p) => [p.id, p]));

    const [allPeriodTasks, ledgerOutRows] =
      programIds.length > 0
        ? await Promise.all([
            db
              .select({
                id: tasks.id,
                programId: tasks.programId,
                title: tasks.title,
                status: tasks.status,
                priority: tasks.priority,
                assigneeId: tasks.assigneeId,
                dependsOnTaskId: tasks.dependsOnTaskId,
                dueDate: tasks.dueDate,
              })
              .from(tasks)
              .where(inArray(tasks.programId, programIds)),
            db
              .select({ amount: financeLedger.amount })
              .from(financeLedger)
              .where(
                and(
                  inArray(financeLedger.programId, programIds),
                  eq(financeLedger.type, "OUT"),
                ),
              ),
          ])
        : [[], []];

    totalSpent = ledgerOutRows.reduce((sum, r) => sum + r.amount, 0);

    // Rapat live + jumlah hadir
    if (liveMeetingRows[0]) {
      const lm = liveMeetingRows[0];
      const lmAttendees = await db
        .select({ id: meetingAttendances.userId })
        .from(meetingAttendances)
        .where(eq(meetingAttendances.meetingId, lm.id));
      liveMeeting = {
        id: lm.id,
        title: lm.title,
        location: lm.location,
        scheduledAtIso: lm.scheduledAt.toISOString(),
        attendeeCount: lmAttendees.length,
      };
    }

    const taskById = new Map(allPeriodTasks.map((t) => [t.id, t]));

    missionStats = missions.map((text, i) => {
      const missionIdx = i + 1;
      const linkedPrograms = periodPrograms.filter(
        (p) => p.missionIdx === missionIdx,
      );
      const linkedProgramIds = new Set(linkedPrograms.map((p) => p.id));
      const linkedTasks = allPeriodTasks.filter((t) =>
        linkedProgramIds.has(t.programId),
      );
      const doneTasks = linkedTasks.filter((t) => t.status === "DONE").length;
      const totalTasks = linkedTasks.length;
      const percent =
        totalTasks > 0 ? Math.round((doneTasks / totalTasks) * 100) : 0;

      return {
        idx: missionIdx,
        text,
        programCount: linkedPrograms.length,
        doneTasks,
        totalTasks,
        percent,
      };
    });

    totalActiveTasks = allPeriodTasks.length;
    totalDoneTasks = allPeriodTasks.filter((t) => t.status === "DONE").length;
    overallPercent =
      totalActiveTasks > 0
        ? Math.round((totalDoneTasks / totalActiveTasks) * 100)
        : 0;

    // 3. Pengumuman Penting + Read Receipts
    const announcementFilter = canSeeAllDivisionsAnnouncements
      ? eq(announcements.periodId, activePeriod.id)
      : session.divisionId
        ? and(
            eq(announcements.periodId, activePeriod.id),
            or(
              isNull(announcements.targetDivisionId),
              eq(announcements.targetDivisionId, session.divisionId),
            ),
          )
        : and(
            eq(announcements.periodId, activePeriod.id),
            isNull(announcements.targetDivisionId),
          );

    const rawAnnouncements = await db
      .select({
        id: announcements.id,
        title: announcements.title,
        body: announcements.body,
        targetDivisionId: announcements.targetDivisionId,
        createdAt: announcements.createdAt,
        authorName: users.fullName,
      })
      .from(announcements)
      .innerJoin(users, eq(announcements.createdBy, users.id))
      .where(announcementFilter)
      .orderBy(desc(announcements.createdAt))
      .limit(10);

    const announcementIds = rawAnnouncements.map((a) => a.id);
    const readRows =
      announcementIds.length > 0
        ? await db
            .select()
            .from(announcementReads)
            .where(inArray(announcementReads.announcementId, announcementIds))
        : [];

    announcementItems = rawAnnouncements.map((ann) => {
      const readsForAnn = readRows.filter((r) => r.announcementId === ann.id);
      const myRead = readsForAnn.find((r) => r.userId === session.userId);
      const targetDiv = ann.targetDivisionId
        ? divisionMap.get(ann.targetDivisionId)
        : null;

      return {
        id: ann.id,
        title: ann.title,
        body: ann.body,
        targetDivisionLabel: targetDiv ? `Khusus ${targetDiv.code}` : null,
        authorName: ann.authorName,
        createdAtIso: ann.createdAt.toISOString(),
        readAtIso: myRead ? myRead.readAt.toISOString() : null,
        readCount: readsForAnn.length,
        totalMembers,
      };
    });

    // 4. Daftar "Tugas Saya" diurutkan dari tenggat terdekat
    const priorityRank: Record<string, number> = {
      URGENT: 0,
      HIGH: 1,
      MEDIUM: 2,
      LOW: 3,
    };

    myTasks = allPeriodTasks
      .filter((t) => t.assigneeId === session.userId && t.status !== "DONE")
      .sort((a, b) => {
        if (a.dueDate && b.dueDate) {
          const cmp = a.dueDate.localeCompare(b.dueDate);
          if (cmp !== 0) return cmp;
        } else if (a.dueDate && !b.dueDate) {
          return -1;
        } else if (!a.dueDate && b.dueDate) {
          return 1;
        }
        return (priorityRank[a.priority] ?? 9) - (priorityRank[b.priority] ?? 9);
      })
      .map((t) => {
        const prog = programMap.get(t.programId);
        const div = prog ? divisionMap.get(prog.divisionId) : undefined;
        const prereq = t.dependsOnTaskId
          ? taskById.get(t.dependsOnTaskId)
          : undefined;
        const blockedByTitle =
          prereq && prereq.status !== "DONE" ? prereq.title : null;

        return {
          id: t.id,
          title: t.title,
          programId: t.programId,
          programTitle: prog?.title ?? "Program Kerja",
          divisionCode: div?.code ?? "OSIS",
          priority: t.priority,
          status: t.status,
          dueDate: t.dueDate,
          blockedByTitle,
        };
      });
  }

  const financePct =
    totalRab > 0 ? Math.min(999, Math.round((totalSpent / totalRab) * 100)) : 0;

  return (
    <div className="flex flex-col gap-5">
      {/* Header Beranda bergaya Soft Bento */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex min-w-0 items-center gap-3">
          <div
            aria-hidden="true"
            className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl font-display text-base font-extrabold text-white shadow-[var(--shadow-indigo)]"
            style={{ background: getAvatarGradient(session.fullName) }}
          >
            {getUserInitials(session.fullName)}
          </div>
          <div className="min-w-0">
            <h1 className="truncate font-display text-2xl font-extrabold tracking-tight text-ink sm:text-[28px]">
              Halo, {session.fullName.split(" ")[0]}
            </h1>
            <p className="truncate text-xs font-medium text-muted sm:text-sm">
              {currentDivisionLabel} · {school.settings.schoolName}
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center rounded-full border border-hair bg-paper px-3 py-1 font-mono text-xs font-semibold tabular-nums text-indigo-dark shadow-[var(--shadow-sm)]">
            {periodLabel}
          </span>
          <Badge variant={canManageAnnouncements ? "mint" : "indigo"}>
            {formatRoleLabel(session.role)}
          </Badge>
        </div>
      </div>

      {/* Mission Hero Card (Kompas Visi & Misi) */}
      <section
        aria-label="Kompas Visi dan Misi Periode"
        className="overflow-hidden rounded-[22px] bento-hero-gradient p-5 text-white transition-transform duration-[240ms] ease-[cubic-bezier(0.22,1,0.36,1)] sm:p-6"
      >
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-white/20 px-3 py-1 text-xs font-semibold text-white backdrop-blur-xs">
                <LiveDot tone="mint" />
                Kompas Visi &amp; Misi
              </span>
              <span className="text-xs font-medium text-indigo-100 tabular-nums">
                {totalDoneTasks}/{totalActiveTasks} tugas selesai
              </span>
            </div>
            <p className="mt-2.5 max-w-2xl text-sm leading-relaxed text-indigo-100 sm:text-[15px]">
              {activePeriod?.vision ||
                "Visi periode aktif belum ditetapkan oleh Pembina/BPH."}
            </p>
          </div>
          <div className="flex flex-col items-end">
            <span className="font-display text-4xl font-extrabold leading-none tracking-tight text-white tabular-nums sm:text-[42px]">
              {overallPercent}%
            </span>
            <span className="mt-1 text-xs font-medium text-indigo-100">
              Capaian periode
            </span>
          </div>
        </div>

        <div className="mt-4">
          <ShimmerProgress
            value={overallPercent}
            variant="onDark"
            size="lg"
            label="Progres keseluruhan misi periode"
          />
        </div>

        {missionStats.length > 0 && (
          <div className="mt-4 grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
            {missionStats.map((m) => (
              <div
                key={m.idx}
                className="rounded-2xl border border-white/15 bg-white/10 p-3.5 backdrop-blur-xs transition-colors hover:bg-white/15"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="rounded-full bg-white/20 px-2.5 py-0.5 text-[11px] font-semibold text-white">
                    Misi #{m.idx}
                  </span>
                  <span className="font-display text-base font-extrabold text-white tabular-nums">
                    {m.percent}%
                  </span>
                </div>
                <p className="mt-2 line-clamp-2 text-xs leading-relaxed text-indigo-50">
                  {m.text}
                </p>
                <div className="mt-2.5">
                  <ShimmerProgress
                    value={m.percent}
                    variant="onDark"
                    size="sm"
                    label={`Progres Misi ${m.idx}`}
                  />
                </div>
                <p className="mt-1.5 text-[11px] font-medium text-indigo-100/90 tabular-nums">
                  {m.programCount} proker · {m.doneTasks}/{m.totalTasks} tugas
                </p>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Alert Rapat Live (Pulsing Dot Amber) */}
      {liveMeeting && (
        <div className="bento-card flex flex-wrap items-center justify-between gap-3 border-amber-border bg-paper px-4 py-3.5 sm:px-5">
          <div className="flex min-w-0 flex-1 items-start gap-3">
            <div className="mt-1 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-amber-soft">
              <LiveDot tone="amber" />
            </div>
            <div className="min-w-0">
              <p className="flex flex-wrap items-center gap-2 font-display text-sm font-bold text-ink sm:text-[15px]">
                <span>{liveMeeting.title}</span>
                <Badge variant="amber">Live</Badge>
              </p>
              <p className="mt-0.5 text-xs text-muted tabular-nums">
                {liveMeeting.location ?? "Ruang OSIS"} ·{" "}
                {liveMeeting.attendeeCount}
                {totalMembers > 0 ? `/${totalMembers}` : ""} hadir ·{" "}
                {formatDateTimeId(liveMeeting.scheduledAtIso)}
              </p>
            </div>
          </div>
          <Link
            href={`/meetings/${liveMeeting.id}`}
            className="tactile-press inline-flex min-h-[40px] shrink-0 items-center justify-center rounded-xl bg-ink px-4 text-xs font-semibold text-white hover:bg-indigo"
          >
            Absen QR
          </Link>
        </div>
      )}

      {/* Bento KPI Row (3 kartu ringkas) */}
      <div className="grid gap-3.5 sm:grid-cols-3">
        <Link
          href="/programs"
          className="bento-card bento-card-hover block p-4 sm:p-5"
        >
          <p className="text-xs font-semibold text-muted">Proker Berjalan</p>
          <div className="mt-1.5 flex items-baseline gap-1.5">
            <span className="font-display text-3xl font-extrabold leading-none text-ink tabular-nums">
              {activeProgramCount}
            </span>
            <span className="text-sm font-semibold text-mint-dark">aktif</span>
          </div>
          <div className="mt-2.5">
            <Badge variant={conflictPairCount > 0 ? "coral" : "mint"}>
              {conflictPairCount > 0
                ? `${conflictPairCount} bentrok jadwal`
                : "0 bentrok jadwal"}
            </Badge>
          </div>
        </Link>

        <Link
          href="/programs?status=SUBMITTED"
          className="bento-card bento-card-hover block p-4 sm:p-5"
        >
          <p className="text-xs font-semibold text-muted">Antre Approval</p>
          <div className="mt-1.5 flex items-baseline gap-1.5">
            <span className="font-display text-3xl font-extrabold leading-none text-ink tabular-nums">
              {submittedProgramCount}
            </span>
            <span className="text-sm font-semibold text-amber-dark">proker</span>
          </div>
          <div className="mt-2.5">
            <Badge variant={submittedProgramCount > 0 ? "amber" : "default"}>
              {submittedProgramCount > 0
                ? "Menunggu review"
                : "Semua terproses"}
            </Badge>
          </div>
        </Link>

        <Link
          href="/finance"
          className="bento-card bento-card-hover block p-4 sm:p-5"
        >
          <p className="text-xs font-semibold text-muted">Serapan Kas</p>
          <div className="mt-1.5 flex items-baseline gap-1.5">
            <span className="font-display text-3xl font-extrabold leading-none text-ink tabular-nums">
              {financePct}%
            </span>
          </div>
          <div className="mt-2.5">
            <Badge variant="sky" mono>
              {formatRupiah(totalSpent)} / {formatRupiah(totalRab)}
            </Badge>
          </div>
        </Link>
      </div>

      {/* Grid 2 kolom di desktop: Tugas Saya & Pengumuman Penting */}
      <div className="grid gap-5 lg:grid-cols-2">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between gap-2">
            <div>
              <CardTitle>Tugas Saya ({myTasks.length})</CardTitle>
              <CardDescription>
                Diurutkan dari tenggat waktu terdekat.
              </CardDescription>
            </div>
            <Link
              href="/programs"
              className="shrink-0 rounded-full bg-indigo-soft px-3 py-1.5 text-xs font-semibold text-indigo-dark transition-colors hover:bg-[#e0e7ff]"
            >
              Lihat semua
            </Link>
          </CardHeader>
          <CardContent className="flex flex-col gap-3">
            {myTasks.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-wire-line bg-canvas px-4 py-8 text-center">
                <p className="font-display text-sm font-bold text-ink">
                  Belum ada tugas tertunda
                </p>
                <p className="mt-1 text-xs text-muted">
                  Tugas yang ditugaskan kepada Anda pada papan Kanban akan
                  muncul otomatis di sini.
                </p>
              </div>
            ) : (
              myTasks.map((task) => {
                const due = formatDueCountdown(task.dueDate);
                return (
                  <Link
                    key={task.id}
                    href={`/programs/${task.programId}`}
                    className="bento-card bento-card-hover block p-3.5 sm:p-4 focus-visible:outline-2 focus-visible:outline-indigo"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <p className="font-display text-sm font-bold leading-snug text-ink">
                        {task.title}
                      </p>
                      <Badge variant={due.variant}>{due.label}</Badge>
                    </div>
                    <p className="mt-1 text-xs text-muted">
                      Proker:{" "}
                      <span className="font-medium text-ink-2">
                        {task.programTitle}
                      </span>
                    </p>
                    <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
                      <Badge variant={getSekbidBadgeVariant(task.divisionCode)}>
                        {task.divisionCode}
                      </Badge>
                      <Badge variant="indigo">
                        {TASK_STATUS_LABELS[task.status] ?? task.status}
                      </Badge>
                      <Badge
                        variant={
                          TASK_PRIORITY_VARIANTS[task.priority] ?? "default"
                        }
                      >
                        {TASK_PRIORITY_LABELS[task.priority] ?? task.priority}
                      </Badge>
                      {task.blockedByTitle && (
                        <Badge variant="amber">
                          Menunggu: {task.blockedByTitle}
                        </Badge>
                      )}
                    </div>
                  </Link>
                );
              })
            )}
          </CardContent>
        </Card>

        <AnnouncementsSection
          items={announcementItems}
          canCreate={canManageAnnouncements}
          divisions={activeDivisionOptions}
        />
      </div>
    </div>
  );
}
