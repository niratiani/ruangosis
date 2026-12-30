import Link from "next/link";
import { and, asc, desc, eq, ne } from "drizzle-orm";
import { notFound, redirect } from "next/navigation";
import { Badge, LiveDot } from "@/components/ui";
import { db } from "@/db";
import {
  divisions,
  meetingAttendances,
  meetings,
  programs,
  tasks,
  users,
} from "@/db/schema";
import { getSession } from "@/lib/auth";
import { getActiveMembersForPeriod } from "@/lib/queries";
import { formatDateTimeId, getSekbidBadgeVariant } from "@/lib/utils";
import { MeetingDetailClient } from "./MeetingDetailClient";

export const dynamic = "force-dynamic";

interface MeetingDetailPageProps {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ checkin?: string }>;
}

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export default async function MeetingDetailPage({
  params,
  searchParams,
}: MeetingDetailPageProps) {
  const [session, { id }, query] = await Promise.all([
    getSession(),
    params,
    searchParams,
  ]);

  if (!session) {
    const nextUrl = query.checkin
      ? `/meetings/${id}?checkin=${encodeURIComponent(query.checkin)}`
      : `/meetings/${id}`;
    redirect(`/login?next=${encodeURIComponent(nextUrl)}`);
  }

  if (!UUID_REGEX.test(id)) {
    notFound();
  }

  const [meeting] = await db
    .select()
    .from(meetings)
    .where(eq(meetings.id, id))
    .limit(1);

  if (!meeting) {
    notFound();
  }

  const [
    attendeeRows,
    extractedRows,
    periodDivisions,
    periodPrograms,
    memberList,
  ] = await Promise.all([
    db
      .select({
        userId: meetingAttendances.userId,
        fullName: users.fullName,
        checkedInAt: meetingAttendances.checkedInAt,
      })
      .from(meetingAttendances)
      .innerJoin(users, eq(meetingAttendances.userId, users.id))
      .where(eq(meetingAttendances.meetingId, meeting.id))
      .orderBy(asc(meetingAttendances.checkedInAt)),
    db
      .select({
        id: tasks.id,
        title: tasks.title,
        programId: tasks.programId,
        programTitle: programs.title,
      })
      .from(tasks)
      .innerJoin(programs, eq(tasks.programId, programs.id))
      .where(eq(tasks.sourceMeetingId, meeting.id)),
    db
      .select()
      .from(divisions)
      .where(eq(divisions.periodId, meeting.periodId)),
    db
      .select({
        id: programs.id,
        title: programs.title,
        divisionId: programs.divisionId,
      })
      .from(programs)
      .where(
        and(
          eq(programs.periodId, meeting.periodId),
          ne(programs.status, "CANCELLED"),
        ),
      )
      .orderBy(desc(programs.createdAt)),
    getActiveMembersForPeriod(meeting.periodId),
  ]);

  const divisionMap = new Map(periodDivisions.map((d) => [d.id, d]));
  const meetingDivision = meeting.divisionId
    ? divisionMap.get(meeting.divisionId)
    : null;

  const canManage =
    session.role === "PEMBINA" ||
    session.role === "BPH" ||
    session.role === "SEKBID_LEAD";

  const hasCheckedIn = attendeeRows.some((a) => a.userId === session.userId);

  return (
    <div className="flex flex-col gap-5">
      <div>
        <Link
          href="/meetings"
          className="inline-flex items-center gap-1 rounded-full border border-hair bg-paper px-3 py-1.5 text-xs font-semibold text-muted shadow-[var(--shadow-sm)] transition-colors hover:text-indigo-dark"
        >
          ← Daftar Rapat
        </Link>

        <div className="bento-card mt-3 p-5">
          <div className="flex flex-wrap items-center gap-1.5">
            <Badge
              variant={getSekbidBadgeVariant(meetingDivision?.code ?? "PLENO")}
            >
              {meetingDivision ? meetingDivision.code : "PLENO"}
            </Badge>
            {meeting.attendanceClosedAt ? (
              <Badge variant="default">Absensi Ditutup</Badge>
            ) : (
              <Badge variant="amber">
                <LiveDot tone="amber" className="h-1.5 w-1.5" />
                Live · QR Aktif
              </Badge>
            )}
          </div>
          <h1 className="mt-2.5 font-display text-2xl font-extrabold tracking-tight text-ink sm:text-3xl">
            {meeting.title}
          </h1>
          <p className="mt-1 text-xs text-muted sm:text-sm tabular-nums">
            {formatDateTimeId(meeting.scheduledAt)}
            {meeting.location ? ` · ${meeting.location}` : ""} ·{" "}
            <strong className="text-ink-2">
              {attendeeRows.length} pengurus hadir
            </strong>
          </p>
        </div>
      </div>

      <MeetingDetailClient
        meetingId={meeting.id}
        initialMinutes={meeting.minutesMd ?? ""}
        initialIsClosed={Boolean(meeting.attendanceClosedAt)}
        hasCheckedIn={hasCheckedIn}
        prefillCheckinToken={query.checkin ?? ""}
        attendees={attendeeRows.map((a) => ({
          userId: a.userId,
          fullName: a.fullName,
          checkedInAtIso: a.checkedInAt.toISOString(),
        }))}
        extractedTasks={extractedRows}
        programOptions={periodPrograms.map((p) => ({
          id: p.id,
          title: p.title,
          divisionCode: divisionMap.get(p.divisionId)?.code ?? "OSIS",
        }))}
        members={memberList}
        canManage={canManage}
      />
    </div>
  );
}
