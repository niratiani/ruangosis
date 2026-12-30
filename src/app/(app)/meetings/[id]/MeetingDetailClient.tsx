"use client";

import {
  useActionState,
  useEffect,
  useMemo,
  useState,
  useTransition,
} from "react";
import Link from "next/link";
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  Input,
  LiveDot,
  Select,
  Textarea,
} from "@/components/ui";
import type { ActiveMemberOption } from "@/lib/queries";
import {
  extractActionLinesFromMarkdown,
  formatDateTimeId,
  getAvatarGradient,
  getUserInitials,
} from "@/lib/utils";
import {
  checkinMeetingAction,
  extractTaskFromMinuteAction,
  toggleMeetingAttendanceAction,
  updateMinutesAction,
  type MeetingActionState,
} from "../actions";

export interface MeetingDetailClientProps {
  meetingId: string;
  initialMinutes: string;
  initialIsClosed: boolean;
  hasCheckedIn: boolean;
  prefillCheckinToken: string;
  attendees: Array<{
    userId: string;
    fullName: string;
    checkedInAtIso: string;
  }>;
  extractedTasks: Array<{
    id: string;
    title: string;
    programId: string;
    programTitle: string;
  }>;
  programOptions: Array<{ id: string; title: string; divisionCode: string }>;
  members: ActiveMemberOption[];
  canManage: boolean;
}

interface QrResponse {
  closed: boolean;
  shortCode?: string;
  secondsRemaining?: number;
  qrDataUrl?: string;
  message?: string;
}

const initialState: MeetingActionState = { ok: true };

function ActionItemRow({
  meetingId,
  lineText,
  alreadyCreated,
  programOptions,
  members,
  canManage,
}: {
  meetingId: string;
  lineText: string;
  alreadyCreated: { id: string; programId: string; programTitle: string } | null;
  programOptions: Array<{ id: string; title: string; divisionCode: string }>;
  members: ActiveMemberOption[];
  canManage: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [priority, setPriority] = useState("MEDIUM");
  const [state, submitExtract, isPending] = useActionState(
    extractTaskFromMinuteAction,
    initialState,
  );

  const isDone = Boolean(alreadyCreated) || Boolean(state.extractedTitle);

  return (
    <div className="rounded-2xl border border-hair bg-paper p-3.5 shadow-[var(--shadow-sm)]">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <p className="min-w-0 flex-1 text-sm leading-snug text-ink">
          {lineText}
        </p>

        {isDone ? (
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant="mint">Tugas dibuat</Badge>
            {alreadyCreated && (
              <Link
                href={`/programs/${alreadyCreated.programId}`}
                className="text-xs font-semibold text-indigo-dark underline underline-offset-2"
              >
                {alreadyCreated.programTitle}
              </Link>
            )}
          </div>
        ) : canManage ? (
          <Button
            size="sm"
            variant={open ? "outline" : "primary"}
            onClick={() => setOpen((v) => !v)}
          >
            {open ? "Tutup" : "+ Jadikan Tugas"}
          </Button>
        ) : null}
      </div>

      {open && !isDone && canManage && (
        <form
          action={submitExtract}
          className="mt-3 flex flex-col gap-3 border-t border-hair/70 pt-3"
        >
          <input type="hidden" name="meetingId" value={meetingId} />
          <input type="hidden" name="title" value={lineText.slice(0, 180)} />

          <div className="grid gap-3 sm:grid-cols-2">
            <Select
              name="programId"
              label="Program Kerja Tujuan"
              required
              defaultValue={programOptions[0]?.id ?? ""}
            >
              <option value="" disabled>
                — Pilih Program Kerja —
              </option>
              {programOptions.map((p) => (
                <option key={p.id} value={p.id}>
                  [{p.divisionCode}] {p.title}
                </option>
              ))}
            </Select>

            <Select
              name="assigneeId"
              label={
                priority === "HIGH" || priority === "URGENT"
                  ? "PIC (Wajib)"
                  : "PIC (Opsional)"
              }
              defaultValue=""
              required={priority === "HIGH" || priority === "URGENT"}
            >
              <option value="">— Belum ditentukan —</option>
              {members.map((m) => (
                <option key={m.userId} value={m.userId}>
                  {m.fullName} ({m.role})
                </option>
              ))}
            </Select>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <Select
              name="priority"
              label="Prioritas"
              value={priority}
              onChange={(e) => setPriority(e.target.value)}
            >
              <option value="LOW">Rendah</option>
              <option value="MEDIUM">Sedang</option>
              <option value="HIGH">Tinggi</option>
              <option value="URGENT">Mendesak</option>
            </Select>
            <Input name="dueDate" type="date" label="Tenggat Waktu" />
          </div>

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
            <Button
              type="submit"
              variant="mint"
              size="sm"
              loading={isPending}
              disabled={programOptions.length === 0}
            >
              Buat Kartu Tugas di Proker
            </Button>
          </div>
        </form>
      )}
    </div>
  );
}

export function MeetingDetailClient({
  meetingId,
  initialMinutes,
  initialIsClosed,
  hasCheckedIn,
  prefillCheckinToken,
  attendees,
  extractedTasks,
  programOptions,
  members,
  canManage,
}: MeetingDetailClientProps) {
  const [isClosed, setIsClosed] = useState(initialIsClosed);
  const [qrState, setQrState] = useState<QrResponse | null>(null);
  const [countdown, setCountdown] = useState(60);
  const [qrRefreshKey, setQrRefreshKey] = useState(0);
  const [minutesMd, setMinutesMd] = useState(initialMinutes);
  const [toggleState, setToggleState] = useState<MeetingActionState | null>(
    null,
  );
  const [isToggling, startToggle] = useTransition();

  const [checkinState, submitCheckin, isCheckingIn] = useActionState(
    checkinMeetingAction,
    initialState,
  );
  const [minutesState, submitMinutes, isSavingMinutes] = useActionState(
    updateMinutesAction,
    initialState,
  );

  useEffect(() => {
    if (isClosed) return;
    let cancelled = false;

    async function loadQr() {
      try {
        const res = await fetch(`/api/meetings/${meetingId}/qr`, {
          cache: "no-store",
        });
        if (!res.ok || cancelled) return;
        const data = (await res.json()) as QrResponse;
        if (cancelled) return;
        setQrState(data);
        if (data.closed) {
          setIsClosed(true);
        } else if (typeof data.secondsRemaining === "number") {
          setCountdown(data.secondsRemaining);
        }
      } catch {
        // Abaikan error sementara saat offline; siklus berikutnya akan mencoba ulang
      }
    }

    void loadQr();

    return () => {
      cancelled = true;
    };
  }, [meetingId, isClosed, qrRefreshKey]);

  useEffect(() => {
    if (isClosed) return;
    let lastSlot = Math.floor(Date.now() / 60000);
    const timer = window.setInterval(() => {
      const nowMs = Date.now();
      const slot = Math.floor(nowMs / 60000);
      const remaining = 60 - (Math.floor(nowMs / 1000) % 60);
      setCountdown(remaining);
      if (slot !== lastSlot) {
        lastSlot = slot;
        setQrRefreshKey((k) => k + 1);
      }
    }, 1000);
    return () => window.clearInterval(timer);
  }, [isClosed]);

  function handleToggleClosed() {
    const nextClosed = !isClosed;
    const fd = new FormData();
    fd.set("meetingId", meetingId);
    fd.set("close", String(nextClosed));
    startToggle(async () => {
      const res = await toggleMeetingAttendanceAction(fd);
      setToggleState(res);
      if (res.ok) {
        setIsClosed(nextClosed);
        if (!nextClosed) setQrRefreshKey((k) => k + 1);
      }
    });
  }

  const actionLines = useMemo(
    () => extractActionLinesFromMarkdown(minutesMd),
    [minutesMd],
  );

  const extractedMap = useMemo(() => {
    const map = new Map<
      string,
      { id: string; programId: string; programTitle: string }
    >();
    for (const t of extractedTasks) {
      map.set(t.title.trim().toLowerCase(), {
        id: t.id,
        programId: t.programId,
        programTitle: t.programTitle,
      });
    }
    return map;
  }, [extractedTasks]);

  const checkedInNow =
    hasCheckedIn || (checkinState.ok && Boolean(checkinState.message));

  return (
    <div className="grid gap-5 lg:grid-cols-12">
      {/* Kolom Kiri: QR Dinamis & Check-In */}
      <div className="flex flex-col gap-5 lg:col-span-5">
        <Card className={!isClosed ? "border-amber-border" : undefined}>
          <CardHeader>
            <div className="flex items-center justify-between gap-2">
              <CardTitle>QR Absensi Dinamis</CardTitle>
              {isClosed ? (
                <Badge variant="default">Ditutup</Badge>
              ) : (
                <Badge variant="amber" mono>
                  <LiveDot tone="amber" className="h-1.5 w-1.5" />
                  {countdown} dtk
                </Badge>
              )}
            </div>
            <CardDescription>
              QR kode dan kode 6 karakter berubah otomatis tiap 60 detik untuk
              mencegah titip absen.
            </CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col items-center gap-4">
            {isClosed ? (
              <div className="w-full rounded-2xl border border-dashed border-wire-line bg-canvas px-4 py-8 text-center text-sm text-muted">
                Sesi absensi rapat sudah ditutup.
              </div>
            ) : (
              <>
                <div className="flex h-[240px] w-[240px] items-center justify-center rounded-3xl border border-hair bg-paper p-3 shadow-[var(--shadow-md)]">
                  {qrState?.qrDataUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={qrState.qrDataUrl}
                      alt="QR Absensi Rapat Dinamis"
                      className="h-full w-full rounded-xl object-contain"
                    />
                  ) : (
                    <span className="text-xs font-medium text-muted">
                      Memuat QR…
                    </span>
                  )}
                </div>

                <div className="rounded-2xl border border-hair bg-canvas px-6 py-3 text-center">
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-muted">
                    Kode Manual
                  </p>
                  <p className="mt-0.5 font-mono text-2xl font-bold tracking-[0.22em] text-ink tabular-nums">
                    {qrState?.shortCode ?? "------"}
                  </p>
                </div>
              </>
            )}

            <div className="w-full border-t border-hair/70 pt-4">
              {checkedInNow ? (
                <div
                  role="status"
                  className="rounded-2xl border border-mint/30 bg-mint-soft px-4 py-3 text-center text-xs font-semibold text-mint-dark"
                >
                  Kehadiran Anda pada rapat ini sudah tercatat.
                </div>
              ) : isClosed ? null : (
                <form action={submitCheckin} className="flex flex-col gap-3">
                  <input type="hidden" name="meetingId" value={meetingId} />
                  <Input
                    name="code"
                    label="Check-In Mandiri (Kode / Hasil Scan)"
                    placeholder="Masukkan 6 karakter kode QR"
                    defaultValue={prefillCheckinToken}
                    mono
                    required
                  />
                  {checkinState.error && (
                    <p role="alert" className="text-xs font-medium text-coral-dark">
                      {checkinState.error}
                    </p>
                  )}
                  <Button
                    type="submit"
                    variant="mint"
                    fullWidth
                    loading={isCheckingIn}
                  >
                    Catat Kehadiran Saya
                  </Button>
                </form>
              )}
            </div>

            {canManage && (
              <div className="w-full border-t border-hair/70 pt-3">
                {toggleState?.error && (
                  <p role="alert" className="mb-2 text-xs text-coral-dark">
                    {toggleState.error}
                  </p>
                )}
                <Button
                  variant={isClosed ? "outline" : "danger"}
                  size="sm"
                  fullWidth
                  loading={isToggling}
                  onClick={handleToggleClosed}
                >
                  {isClosed
                    ? "Buka Kembali Sesi Absensi"
                    : "Tutup Sesi Absensi"}
                </Button>
              </div>
            )}
          </CardContent>
        </Card>

        {/* Daftar Hadir */}
        <Card>
          <CardHeader>
            <CardTitle>Daftar Hadir ({attendees.length})</CardTitle>
          </CardHeader>
          <CardContent className="flex flex-col gap-2">
            {attendees.length === 0 ? (
              <p className="py-4 text-center text-xs text-muted">
                Belum ada pengurus yang melakukan check-in.
              </p>
            ) : (
              attendees.map((att) => (
                <div
                  key={att.userId}
                  className="flex items-center justify-between gap-2 rounded-xl border border-hair/70 bg-canvas px-3 py-2.5 text-xs"
                >
                  <div className="flex min-w-0 items-center gap-2.5">
                    <span
                      aria-hidden="true"
                      className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-[10px] font-bold text-white"
                      style={{ background: getAvatarGradient(att.fullName) }}
                    >
                      {getUserInitials(att.fullName)}
                    </span>
                    <span className="truncate font-semibold text-ink">
                      {att.fullName}
                    </span>
                  </div>
                  <span className="shrink-0 text-[11px] text-muted tabular-nums">
                    {formatDateTimeId(att.checkedInAtIso)}
                  </span>
                </div>
              ))
            )}
          </CardContent>
        </Card>
      </div>

      {/* Kolom Kanan: Editor Notulensi Markdown & Konversi 1-klik ke Tugas */}
      <div className="flex flex-col gap-5 lg:col-span-7">
        <Card>
          <CardHeader>
            <CardTitle>Notulensi Rapat (Markdown)</CardTitle>
            <CardDescription>
              Gunakan format <code className="font-mono">- [ ] Tugas</code> atau
              daftar bernomor <code className="font-mono">1. Tugas</code> agar
              otomatis muncul sebagai kartu Action Item di bawah.
            </CardDescription>
          </CardHeader>
          <CardContent>
            {canManage ? (
              <form action={submitMinutes} className="flex flex-col gap-3">
                <input type="hidden" name="meetingId" value={meetingId} />
                <Textarea
                  name="minutesMd"
                  label="Catatan Rapat"
                  rows={8}
                  value={minutesMd}
                  onChange={(e) => setMinutesMd(e.target.value)}
                  placeholder={`# Pembahasan Utama\n- [ ] Proposal wajib masuk H-14 sebelum ujian\n- [ ] Cek stok HT & mikrofon di ruang OSIS`}
                  className="font-mono text-[13px]"
                />
                {minutesState.error && (
                  <p role="alert" className="text-xs font-medium text-coral-dark">
                    {minutesState.error}
                  </p>
                )}
                {minutesState.message && (
                  <p role="status" className="text-xs font-medium text-mint-dark">
                    {minutesState.message}
                  </p>
                )}
                <div className="flex justify-end">
                  <Button
                    type="submit"
                    variant="primary"
                    loading={isSavingMinutes}
                  >
                    Simpan Notulensi
                  </Button>
                </div>
              </form>
            ) : (
              <pre className="whitespace-pre-wrap rounded-2xl border border-hair bg-canvas p-4 font-mono text-xs leading-relaxed text-ink">
                {minutesMd || "Notulensi rapat belum tersedia."}
              </pre>
            )}
          </CardContent>
        </Card>

        <Card variant="accent">
          <CardHeader className="border-indigo/15">
            <CardTitle className="text-indigo-dark">
              Action Item &amp; Konversi 1-Klik ({actionLines.length})
            </CardTitle>
            <CardDescription className="text-ink-2">
              Tugas hasil konversi menyimpan referensi{" "}
              <code className="font-mono">source_meeting_id</code> agar konteks
              rapat selalu bisa dibuka kembali.
            </CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col gap-2.5">
            {actionLines.length === 0 ? (
              <p className="text-xs text-ink-2">
                Belum ada baris checklist (<code className="font-mono">- [ ]</code>
                ) atau daftar bernomor pada notulensi di atas.
              </p>
            ) : (
              actionLines.map((line, idx) => {
                const key = line.slice(0, 180).trim().toLowerCase();
                const already = extractedMap.get(key) ?? null;
                return (
                  <ActionItemRow
                    key={`${idx}-${key}`}
                    meetingId={meetingId}
                    lineText={line}
                    alreadyCreated={already}
                    programOptions={programOptions}
                    members={members}
                    canManage={canManage}
                  />
                );
              })
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
