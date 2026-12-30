"use client";

import { useActionState, useState } from "react";
import Link from "next/link";
import { motion } from "framer-motion";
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
  SPRING_EASE,
  Textarea,
} from "@/components/ui";
import type { Division } from "@/db/schema";
import {
  cn,
  formatDateTimeId,
  getSekbidBadgeVariant,
} from "@/lib/utils";
import { createMeetingAction, type MeetingActionState } from "./actions";

export interface MeetingListItem {
  id: string;
  title: string;
  divisionCode: string | null;
  scheduledAtIso: string;
  location: string | null;
  isClosed: boolean;
  attendanceCount: number;
  extractedTaskCount: number;
  creatorName: string;
}

export interface MeetingsListClientProps {
  meetings: MeetingListItem[];
  divisions: Division[];
  canCreate: boolean;
  defaultDivisionId: string;
}

const initialState: MeetingActionState = { ok: true };

export function MeetingsListClient({
  meetings,
  divisions,
  canCreate,
  defaultDivisionId,
}: MeetingsListClientProps) {
  const [showForm, setShowForm] = useState(false);
  const [state, submitCreate, isPending] = useActionState(
    createMeetingAction,
    initialState,
  );

  const activeDivisions = divisions.filter((d) => d.isActive);

  return (
    <div className="flex flex-col gap-5">
      {canCreate && (
        <div className="flex justify-end">
          <Button
            variant={showForm ? "outline" : "primary"}
            onClick={() => setShowForm((v) => !v)}
          >
            {showForm ? "Tutup Form" : "+ Jadwalkan Rapat"}
          </Button>
        </div>
      )}

      {canCreate && showForm && (
        <motion.div
          initial={{ opacity: 0, y: -8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.22, ease: SPRING_EASE }}
        >
          <Card className="border-[#c7d2fe] shadow-[var(--shadow-md)]">
            <CardHeader>
              <CardTitle>Jadwal Rapat Baru</CardTitle>
              <CardDescription>
                QR absensi dinamis (berubah tiap 60 detik) akan otomatis aktif
                setelah jadwal rapat dibuat.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <form action={submitCreate} className="flex flex-col gap-4">
                <div className="grid gap-4 sm:grid-cols-2">
                  <Input
                    name="title"
                    label="Judul Rapat"
                    placeholder="Contoh: Rapat Pleno #04 Persiapan Class Meeting"
                    required
                    error={state.fieldErrors?.title}
                  />
                  <Select
                    name="divisionId"
                    label="Cakupan Rapat"
                    defaultValue={defaultDivisionId}
                  >
                    <option value="">Rapat Pleno / BPH (Lintas Sekbid)</option>
                    {activeDivisions.map((div) => (
                      <option key={div.id} value={div.id}>
                        Internal {div.code} — {div.name}
                      </option>
                    ))}
                  </Select>
                </div>

                <div className="grid gap-4 sm:grid-cols-2">
                  <Input
                    name="scheduledAt"
                    type="datetime-local"
                    label="Tanggal & Jam"
                    required
                    error={state.fieldErrors?.scheduledAt}
                  />
                  <Input
                    name="location"
                    label="Lokasi / Ruangan"
                    placeholder="Contoh: Aula Sekolah / Ruang OSIS"
                    error={state.fieldErrors?.location}
                  />
                </div>

                <Textarea
                  name="minutesMd"
                  label="Kerangka Awal Notulensi (Markdown, Opsional)"
                  rows={3}
                  placeholder={`- [ ] Finalisasi proposal H-14 sebelum ujian\n- [ ] Cek stok mikrofon & HT di ruang OSIS`}
                />

                {state.error && (
                  <p role="alert" className="text-xs font-medium text-coral-dark">
                    {state.error}
                  </p>
                )}
                {state.message && (
                  <div
                    role="status"
                    className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-mint/30 bg-mint-soft px-3.5 py-2.5 text-xs font-medium text-mint-dark"
                  >
                    <span>{state.message}</span>
                    {state.createdMeetingId && (
                      <Link
                        href={`/meetings/${state.createdMeetingId}`}
                        className="font-semibold underline underline-offset-2"
                      >
                        Buka QR &amp; Notulensi →
                      </Link>
                    )}
                  </div>
                )}

                <div className="flex justify-end">
                  <Button type="submit" variant="primary" loading={isPending}>
                    Simpan Jadwal Rapat
                  </Button>
                </div>
              </form>
            </CardContent>
          </Card>
        </motion.div>
      )}

      {meetings.length === 0 ? (
        <Card variant="canvas" className="py-12 text-center">
          <p className="font-display text-base font-bold text-ink">
            Belum ada jadwal rapat
          </p>
          <p className="mt-1 text-sm text-muted">
            Jadwalkan rapat pleno atau koordinasi divisi untuk mulai mencatat
            absensi QR dan notulensi terstruktur.
          </p>
        </Card>
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {meetings.map((m, idx) => (
            <motion.div
              key={m.id}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{
                duration: 0.22,
                delay: Math.min(idx * 0.04, 0.24),
                ease: SPRING_EASE,
              }}
              whileHover={{ y: -3 }}
            >
              <Link
                href={`/meetings/${m.id}`}
                className={cn(
                  "group bento-card flex h-full flex-col justify-between p-4 sm:p-5 hover:shadow-[var(--shadow-md)] focus-visible:outline-2 focus-visible:outline-indigo",
                  m.isClosed
                    ? "hover:border-[#c7d2fe]"
                    : "border-amber-border hover:border-amber",
                )}
              >
                <div>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <Badge
                        variant={getSekbidBadgeVariant(
                          m.divisionCode ?? "PLENO",
                        )}
                      >
                        {m.divisionCode ?? "PLENO"}
                      </Badge>
                      {m.isClosed ? (
                        <Badge variant="default">Absensi Ditutup</Badge>
                      ) : (
                        <Badge variant="amber">
                          <LiveDot tone="amber" className="h-1.5 w-1.5" />
                          Live · QR Aktif
                        </Badge>
                      )}
                    </div>
                    <span className="rounded-full bg-canvas px-2.5 py-0.5 text-xs font-semibold text-ink-2 tabular-nums">
                      {m.attendanceCount} hadir
                    </span>
                  </div>

                  <h2 className="mt-3 font-display text-lg font-bold leading-snug text-ink transition-colors group-hover:text-indigo">
                    {m.title}
                  </h2>
                  <p className="mt-1 text-xs text-muted">
                    {formatDateTimeId(m.scheduledAtIso)}
                    {m.location ? ` · ${m.location}` : ""}
                  </p>
                </div>

                <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-hair/70 pt-3">
                  <div className="text-xs text-muted">
                    <span>Dibuat: {m.creatorName}</span>
                    <span className="mx-1.5">·</span>
                    <span className="font-semibold text-indigo-dark tabular-nums">
                      {m.extractedTaskCount} tugas
                    </span>
                  </div>
                  <span
                    className={cn(
                      "rounded-xl px-3 py-1.5 text-xs font-semibold transition-colors",
                      m.isClosed
                        ? "bg-wire text-ink-2 group-hover:bg-indigo-soft group-hover:text-indigo-dark"
                        : "bg-ink text-white group-hover:bg-indigo",
                    )}
                  >
                    {m.isClosed ? "Notulensi" : "Absen QR"}
                  </span>
                </div>
              </Link>
            </motion.div>
          ))}
        </div>
      )}
    </div>
  );
}
