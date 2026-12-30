import { and, asc, eq, inArray, isNotNull, ne } from "drizzle-orm";
import { redirect } from "next/navigation";
import { Badge } from "@/components/ui";
import { db } from "@/db";
import { meetings, programs, tasks, users } from "@/db/schema";
import { getSession } from "@/lib/auth";
import { getDivisionsForPeriod, getSchoolContext } from "@/lib/queries";
import { hasDateOverlap, normalizeRoomName } from "@/lib/utils";
import {
  CalendarClient,
  type CalendarConflictItem,
  type CalendarEventItem,
} from "./CalendarClient";

export const dynamic = "force-dynamic";

function toLocalDateKey(date: Date): string {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Jakarta",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(date);
  const year = parts.find((p) => p.type === "year")?.value ?? "2026";
  const month = parts.find((p) => p.type === "month")?.value ?? "01";
  const day = parts.find((p) => p.type === "day")?.value ?? "01";
  return `${year}-${month}-${day}`;
}

function toLocalTimeLabel(date: Date): string {
  return new Intl.DateTimeFormat("id-ID", {
    timeZone: "Asia/Jakarta",
    hour: "2-digit",
    minute: "2-digit",
  }).format(date);
}

export default async function CalendarPage() {
  const [session, school] = await Promise.all([
    getSession(),
    getSchoolContext(),
  ]);

  if (!session) {
    redirect("/login?next=/calendar");
  }

  const periodId = school.activePeriod?.id;
  const periodLabel = school.activePeriod?.label ?? "2026/2027";
  const todayKey = toLocalDateKey(new Date());

  if (!school.dbConnected || !periodId) {
    return (
      <div className="flex flex-col gap-2">
        <h1 className="font-display text-2xl font-extrabold text-ink">
          Kalender Sekolah
        </h1>
        <p className="text-sm text-muted">
          Database belum terhubung atau belum ada periode aktif.
        </p>
      </div>
    );
  }

  const [divisionList, periodPrograms, periodMeetings] = await Promise.all([
    getDivisionsForPeriod(periodId),
    db
      .select({
        id: programs.id,
        title: programs.title,
        divisionId: programs.divisionId,
        leadName: users.fullName,
        locationRoom: programs.locationRoom,
        status: programs.status,
        startDate: programs.startDate,
        endDate: programs.endDate,
      })
      .from(programs)
      .innerJoin(users, eq(programs.leadUserId, users.id))
      .where(
        and(eq(programs.periodId, periodId), ne(programs.status, "CANCELLED")),
      )
      .orderBy(asc(programs.startDate)),
    db
      .select({
        id: meetings.id,
        title: meetings.title,
        divisionId: meetings.divisionId,
        scheduledAt: meetings.scheduledAt,
        location: meetings.location,
        attendanceClosedAt: meetings.attendanceClosedAt,
      })
      .from(meetings)
      .where(eq(meetings.periodId, periodId))
      .orderBy(asc(meetings.scheduledAt)),
  ]);

  const divisionMap = new Map(divisionList.map((d) => [d.id, d]));
  const programMap = new Map(periodPrograms.map((p) => [p.id, p]));
  const programIds = periodPrograms.map((p) => p.id);

  const periodTasks =
    programIds.length > 0
      ? await db
          .select({
            id: tasks.id,
            programId: tasks.programId,
            title: tasks.title,
            status: tasks.status,
            priority: tasks.priority,
            dueDate: tasks.dueDate,
          })
          .from(tasks)
          .where(
            and(
              inArray(tasks.programId, programIds),
              isNotNull(tasks.dueDate),
              ne(tasks.status, "DONE"),
            ),
          )
          .orderBy(asc(tasks.dueDate))
      : [];

  // Deteksi bentrok jadwal & ruangan antar Program Kerja (FR-03)
  const conflicts: CalendarConflictItem[] = [];
  const conflictingProgramIds = new Set<string>();

  for (let i = 0; i < periodPrograms.length; i += 1) {
    const a = periodPrograms[i];
    const roomA = normalizeRoomName(a.locationRoom);
    if (!roomA) continue;
    for (let j = i + 1; j < periodPrograms.length; j += 1) {
      const b = periodPrograms[j];
      if (normalizeRoomName(b.locationRoom) !== roomA) continue;
      if (hasDateOverlap(a.startDate, a.endDate, b.startDate, b.endDate)) {
        conflictingProgramIds.add(a.id);
        conflictingProgramIds.add(b.id);
        conflicts.push({
          id: `${a.id}-${b.id}`,
          room: a.locationRoom ?? b.locationRoom ?? "Ruangan",
          programA: {
            id: a.id,
            title: a.title,
            startDate: a.startDate,
            endDate: a.endDate,
          },
          programB: {
            id: b.id,
            title: b.title,
            startDate: b.startDate,
            endDate: b.endDate,
          },
        });
      }
    }
  }

  const events: CalendarEventItem[] = [
    ...periodPrograms.map((p) => {
      const div = divisionMap.get(p.divisionId);
      return {
        id: `program-${p.id}`,
        kind: "PROGRAM" as const,
        title: p.title,
        startDate: p.startDate,
        endDate: p.endDate,
        timeLabel: null,
        location: p.locationRoom,
        divisionId: p.divisionId,
        divisionCode: div?.code ?? "OSIS",
        status: p.status,
        href: `/programs/${p.id}`,
        subtitle: `PIC: ${p.leadName}`,
        hasConflict: conflictingProgramIds.has(p.id),
      };
    }),
    ...periodMeetings.map((m) => {
      const div = m.divisionId ? divisionMap.get(m.divisionId) : null;
      const dateKey = toLocalDateKey(m.scheduledAt);
      return {
        id: `meeting-${m.id}`,
        kind: "MEETING" as const,
        title: m.title,
        startDate: dateKey,
        endDate: dateKey,
        timeLabel: toLocalTimeLabel(m.scheduledAt),
        location: m.location,
        divisionId: m.divisionId,
        divisionCode: div?.code ?? "PLENO",
        status: m.attendanceClosedAt ? "CLOSED" : "LIVE",
        href: `/meetings/${m.id}`,
        subtitle: m.attendanceClosedAt ? "Absensi ditutup" : "QR Absensi aktif",
        hasConflict: false,
      };
    }),
    ...periodTasks
      .filter((t): t is typeof t & { dueDate: string } => Boolean(t.dueDate))
      .map((t) => {
        const prog = programMap.get(t.programId);
        const div = prog ? divisionMap.get(prog.divisionId) : undefined;
        return {
          id: `task-${t.id}`,
          kind: "TASK" as const,
          title: t.title,
          startDate: t.dueDate,
          endDate: t.dueDate,
          timeLabel: null,
          location: null,
          divisionId: prog?.divisionId ?? null,
          divisionCode: div?.code ?? "OSIS",
          status: t.priority,
          href: `/programs/${t.programId}`,
          subtitle: `Tenggat · ${prog?.title ?? "Program Kerja"}`,
          hasConflict: false,
        };
      }),
  ];

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-indigo-dark">
            Jadwal &amp; Deteksi Bentrok
          </p>
          <h1 className="mt-0.5 font-display text-2xl font-extrabold tracking-tight text-ink sm:text-3xl">
            Kalender Sekolah
          </h1>
          <p className="mt-1 text-sm text-muted">
            Pantau jadwal program kerja lintas Sekbid, rapat live, tenggat
            tugas, serta potensi bentrok ruangan.
          </p>
        </div>
        <Badge variant="indigo" mono>
          Periode {periodLabel}
        </Badge>
      </div>

      <CalendarClient
        events={events}
        conflicts={conflicts}
        divisions={divisionList.map((d) => ({
          id: d.id,
          code: d.code,
          name: d.name,
        }))}
        todayKey={todayKey}
      />
    </div>
  );
}
