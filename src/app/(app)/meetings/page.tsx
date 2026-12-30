import { desc, eq, inArray } from "drizzle-orm";
import { redirect } from "next/navigation";
import { Badge } from "@/components/ui";
import { db } from "@/db";
import {
  meetingAttendances,
  meetings,
  tasks,
  users,
} from "@/db/schema";
import { getSession } from "@/lib/auth";
import { getDivisionsForPeriod, getSchoolContext } from "@/lib/queries";
import {
  MeetingsListClient,
  type MeetingListItem,
} from "./MeetingsListClient";

export const dynamic = "force-dynamic";

export default async function MeetingsPage() {
  const [session, school] = await Promise.all([
    getSession(),
    getSchoolContext(),
  ]);

  if (!session) {
    redirect("/login?next=/meetings");
  }

  const periodId = school.activePeriod?.id;
  const periodLabel = school.activePeriod?.label ?? "2026/2027";
  const canCreate =
    session.role === "PEMBINA" ||
    session.role === "BPH" ||
    session.role === "SEKBID_LEAD";

  if (!school.dbConnected || !periodId) {
    return (
      <div className="flex flex-col gap-2">
        <h1 className="font-display text-2xl font-extrabold text-ink">
          Rapat &amp; Notulensi
        </h1>
        <p className="text-sm text-muted">
          Database belum terhubung atau belum ada periode aktif.
        </p>
      </div>
    );
  }

  const [divisionList, rawMeetings] = await Promise.all([
    getDivisionsForPeriod(periodId),
    db
      .select({
        id: meetings.id,
        title: meetings.title,
        divisionId: meetings.divisionId,
        scheduledAt: meetings.scheduledAt,
        location: meetings.location,
        attendanceClosedAt: meetings.attendanceClosedAt,
        creatorName: users.fullName,
      })
      .from(meetings)
      .innerJoin(users, eq(meetings.createdBy, users.id))
      .where(eq(meetings.periodId, periodId))
      .orderBy(desc(meetings.scheduledAt)),
  ]);

  const divisionMap = new Map(divisionList.map((d) => [d.id, d]));
  const meetingIds = rawMeetings.map((m) => m.id);

  const [attendanceRows, linkedTasks] =
    meetingIds.length > 0
      ? await Promise.all([
          db
            .select({ meetingId: meetingAttendances.meetingId })
            .from(meetingAttendances)
            .where(inArray(meetingAttendances.meetingId, meetingIds)),
          db
            .select({ sourceMeetingId: tasks.sourceMeetingId })
            .from(tasks)
            .where(inArray(tasks.sourceMeetingId, meetingIds)),
        ])
      : [[], []];

  const items: MeetingListItem[] = rawMeetings.map((m) => {
    const div = m.divisionId ? divisionMap.get(m.divisionId) : null;
    return {
      id: m.id,
      title: m.title,
      divisionCode: div?.code ?? null,
      scheduledAtIso: m.scheduledAt.toISOString(),
      location: m.location,
      isClosed: Boolean(m.attendanceClosedAt),
      attendanceCount: attendanceRows.filter((a) => a.meetingId === m.id)
        .length,
      extractedTaskCount: linkedTasks.filter((t) => t.sourceMeetingId === m.id)
        .length,
      creatorName: m.creatorName,
    };
  });

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-indigo-dark">
            Absensi QR &amp; Action Item
          </p>
          <h1 className="mt-0.5 font-display text-2xl font-extrabold tracking-tight text-ink sm:text-3xl">
            Rapat &amp; Notulensi
          </h1>
          <p className="mt-1 text-sm text-muted">
            Jadwalkan rapat, jalankan absensi QR dinamis (refresh 60 detik), dan
            ubah poin notulensi menjadi tugas Kanban.
          </p>
        </div>
        <Badge variant="indigo" mono>
          Periode {periodLabel}
        </Badge>
      </div>

      <MeetingsListClient
        meetings={items}
        divisions={divisionList}
        canCreate={canCreate}
        defaultDivisionId={
          session.role === "SEKBID_LEAD" ? (session.divisionId ?? "") : ""
        }
      />
    </div>
  );
}
