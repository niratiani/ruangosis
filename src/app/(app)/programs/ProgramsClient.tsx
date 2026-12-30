"use client";

import { useActionState, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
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
  Select,
  ShimmerProgress,
  SPRING_EASE,
  Textarea,
} from "@/components/ui";
import type { Division, DynamicFormField } from "@/db/schema";
import type { ActiveMemberOption } from "@/lib/queries";
import {
  formatDateId,
  formatRupiah,
  getAvatarGradient,
  getSekbidBadgeVariant,
  getUserInitials,
  hasDateOverlap,
  normalizeRoomName,
  PROGRAM_STATUS_LABELS,
  PROGRAM_STATUS_VARIANTS,
} from "@/lib/utils";
import { createProgramAction, type ProgramActionState } from "./actions";

export interface ProgramListItem {
  id: string;
  title: string;
  divisionId: string;
  divisionCode: string;
  divisionName: string;
  leadName: string;
  missionIdx: number;
  locationRoom: string | null;
  rabAmount: number;
  status: string;
  startDate: string;
  endDate: string;
  doneTasks: number;
  totalTasks: number;
}

export interface ProgramsClientProps {
  programs: ProgramListItem[];
  allSchedulesForConflict: Array<{
    id: string;
    title: string;
    locationRoom: string | null;
    startDate: string;
    endDate: string;
    status: string;
  }>;
  divisions: Division[];
  missions: string[];
  members: ActiveMemberOption[];
  proposalTemplateTitle: string;
  proposalFields: DynamicFormField[];
  canCreate: boolean;
  canOverrideConflict: boolean;
  defaultDivisionId: string;
  defaultUserId: string;
  initialDivisionFilter: string;
  initialStatusFilter: string;
}

const initialState: ProgramActionState = { ok: true };

const STATUS_OPTIONS = [
  "ALL",
  "DRAFT",
  "SUBMITTED",
  "REVISION",
  "APPROVED",
  "ACTIVE",
  "DONE",
  "CANCELLED",
] as const;

export function ProgramsClient({
  programs,
  allSchedulesForConflict,
  divisions,
  missions,
  members,
  proposalTemplateTitle,
  proposalFields,
  canCreate,
  canOverrideConflict,
  defaultDivisionId,
  defaultUserId,
  initialDivisionFilter,
  initialStatusFilter,
}: ProgramsClientProps) {
  const router = useRouter();
  const [showCreateForm, setShowCreateForm] = useState(false);
  const [divisionFilter, setDivisionFilter] = useState(initialDivisionFilter);
  const [statusFilter, setStatusFilter] = useState(initialStatusFilter);

  const [missionIdx, setMissionIdx] = useState<string>("");
  const [locationRoom, setLocationRoom] = useState("");
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [overrideConflict, setOverrideConflict] = useState(false);

  const [state, submitCreate, isPending] = useActionState(
    createProgramAction,
    initialState,
  );

  const activeDivisions = divisions.filter((d) => d.isActive);

  const liveConflicts = useMemo(() => {
    const norm = normalizeRoomName(locationRoom);
    if (!norm || !startDate || !endDate || endDate < startDate) return [];
    return allSchedulesForConflict.filter(
      (other) =>
        other.status !== "CANCELLED" &&
        normalizeRoomName(other.locationRoom) === norm &&
        hasDateOverlap(startDate, endDate, other.startDate, other.endDate),
    );
  }, [allSchedulesForConflict, locationRoom, startDate, endDate]);

  const filteredPrograms = useMemo(() => {
    return programs.filter((p) => {
      if (divisionFilter !== "ALL" && p.divisionId !== divisionFilter) {
        return false;
      }
      if (statusFilter !== "ALL" && p.status !== statusFilter) {
        return false;
      }
      return true;
    });
  }, [programs, divisionFilter, statusFilter]);

  function applyFilters(nextDivision: string, nextStatus: string) {
    setDivisionFilter(nextDivision);
    setStatusFilter(nextStatus);
    const params = new URLSearchParams();
    if (nextDivision !== "ALL") params.set("divisionId", nextDivision);
    if (nextStatus !== "ALL") params.set("status", nextStatus);
    const qs = params.toString();
    router.replace(qs ? `/programs?${qs}` : "/programs", { scroll: false });
  }

  return (
    <div className="flex flex-col gap-5">
      {/* Bar Filter & Tombol Buat Proker */}
      <Card className="p-3.5 sm:p-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <div className="grid flex-1 gap-3 sm:grid-cols-2">
            <Select
              label="Filter Seksi Bidang"
              value={divisionFilter}
              onChange={(e) => applyFilters(e.target.value, statusFilter)}
            >
              <option value="ALL">Semua Seksi Bidang</option>
              {divisions.map((div) => (
                <option key={div.id} value={div.id}>
                  {div.code} — {div.name}
                </option>
              ))}
            </Select>

            <Select
              label="Filter Status"
              value={statusFilter}
              onChange={(e) => applyFilters(divisionFilter, e.target.value)}
            >
              {STATUS_OPTIONS.map((st) => (
                <option key={st} value={st}>
                  {st === "ALL"
                    ? "Semua Status"
                    : (PROGRAM_STATUS_LABELS[st] ?? st)}
                </option>
              ))}
            </Select>
          </div>

          {canCreate && (
            <Button
              variant={showCreateForm ? "outline" : "primary"}
              onClick={() => setShowCreateForm((v) => !v)}
              className="shrink-0"
            >
              {showCreateForm ? "Tutup Formulir" : "+ Buat Proker Baru"}
            </Button>
          )}
        </div>
      </Card>

      {/* Form Buat Proker Baru */}
      {canCreate && showCreateForm && (
        <motion.div
          initial={{ opacity: 0, y: -8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.22, ease: SPRING_EASE }}
        >
          <Card className="border-[#c7d2fe] shadow-[var(--shadow-md)]">
            <CardHeader>
              <CardTitle>{proposalTemplateTitle}</CardTitle>
              <CardDescription>
                Wajib menautkan minimal 1 misi periode. Field tambahan di bawah
                dirender otomatis dari tabel{" "}
                <code className="font-mono">form_templates</code>.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <form action={submitCreate} className="flex flex-col gap-4">
                <div className="grid gap-4 sm:grid-cols-2">
                  <Input
                    name="title"
                    label="Judul Program Kerja"
                    placeholder="Contoh: Class Meeting Semester Ganjil"
                    required
                    error={state.fieldErrors?.title}
                  />

                  <Select
                    name="divisionId"
                    label="Seksi Bidang Pemilik"
                    defaultValue={defaultDivisionId}
                    required
                    error={state.fieldErrors?.divisionId}
                  >
                    <option value="" disabled>
                      Pilih Seksi Bidang
                    </option>
                    {activeDivisions.map((div) => (
                      <option key={div.id} value={div.id}>
                        {div.code} — {div.name}
                      </option>
                    ))}
                  </Select>
                </div>

                <div className="grid gap-4 sm:grid-cols-2">
                  <Select
                    name="missionIdx"
                    label="Terkait Misi Periode (Wajib)"
                    value={missionIdx}
                    onChange={(e) => setMissionIdx(e.target.value)}
                    required
                    hint="Sesuai FR-02, setiap proker wajib menautkan minimal 1 misi."
                    error={state.fieldErrors?.missionIdx}
                  >
                    <option value="">— Pilih Poin Misi —</option>
                    {missions.map((m, idx) => (
                      <option key={idx + 1} value={String(idx + 1)}>
                        Misi #{idx + 1}: {m.slice(0, 72)}
                        {m.length > 72 ? "…" : ""}
                      </option>
                    ))}
                  </Select>

                  <Select
                    name="leadUserId"
                    label="PIC Utama Program Kerja"
                    defaultValue={defaultUserId}
                    required
                    error={state.fieldErrors?.leadUserId}
                  >
                    {members.map((member) => (
                      <option key={member.userId} value={member.userId}>
                        {member.fullName} ({member.role})
                      </option>
                    ))}
                  </Select>
                </div>

                <div className="grid gap-4 sm:grid-cols-4">
                  <Input
                    name="startDate"
                    type="date"
                    label="Tanggal Mulai"
                    value={startDate}
                    onChange={(e) => setStartDate(e.target.value)}
                    required
                    error={state.fieldErrors?.startDate}
                  />
                  <Input
                    name="endDate"
                    type="date"
                    label="Tanggal Selesai"
                    value={endDate}
                    onChange={(e) => setEndDate(e.target.value)}
                    required
                    error={state.fieldErrors?.endDate}
                  />
                  <Input
                    name="locationRoom"
                    label="Lokasi / Ruangan"
                    placeholder="Contoh: Aula / Lapangan Utama"
                    value={locationRoom}
                    onChange={(e) => {
                      setLocationRoom(e.target.value);
                      setOverrideConflict(false);
                    }}
                    error={state.fieldErrors?.locationRoom}
                  />
                  <Input
                    name="rabAmount"
                    type="number"
                    min={0}
                    step={1000}
                    label="Estimasi RAB (Rp)"
                    defaultValue={0}
                    mono
                    error={state.fieldErrors?.rabAmount}
                  />
                </div>

                {liveConflicts.length > 0 && (
                  <div
                    role="alert"
                    className="rounded-2xl border border-coral/35 bg-coral-soft p-4 text-xs leading-relaxed text-coral-dark"
                  >
                    <p className="font-display text-sm font-bold">
                      Peringatan Bentrok Jadwal &amp; Ruangan
                    </p>
                    <p className="mt-1">
                      Lokasi <strong>{locationRoom}</strong> sudah digunakan pada
                      rentang tanggal tersebut oleh:
                    </p>
                    <ul className="mt-1.5 list-disc pl-5">
                      {liveConflicts.map((c) => (
                        <li key={c.id}>
                          <strong>{c.title}</strong> ({formatDateId(c.startDate)}{" "}
                          s.d. {formatDateId(c.endDate)})
                        </li>
                      ))}
                    </ul>
                    {canOverrideConflict && (
                      <label className="mt-2.5 flex min-h-[36px] cursor-pointer items-center gap-2 font-semibold text-ink">
                        <input
                          type="checkbox"
                          name="confirmConflictOverride"
                          value="true"
                          checked={overrideConflict}
                          onChange={(e) => setOverrideConflict(e.target.checked)}
                          className="h-4 w-4 rounded accent-indigo"
                        />
                        Saya (Pembina/BPH) mengonfirmasi jadwal ini tetap
                        dilanjutkan.
                      </label>
                    )}
                  </div>
                )}

                <Textarea
                  name="summary"
                  label="Ringkasan Singkat Proker"
                  rows={2}
                  placeholder="Gambaran ringkas kegiatan, target capaian, atau catatan penting."
                  error={state.fieldErrors?.summary}
                />

                {proposalFields.length > 0 && (
                  <div className="flex flex-col gap-3 border-t border-hair pt-4">
                    <div className="flex items-center justify-between gap-2">
                      <h3 className="font-display text-sm font-bold text-ink">
                        Detail Proposal Dinamis
                      </h3>
                      <Badge variant="indigo" mono>
                        PROGRAM_PROPOSAL
                      </Badge>
                    </div>

                    <div className="grid gap-4 sm:grid-cols-2">
                      {proposalFields.map((field) => {
                        const name = `custom_${field.key}`;
                        const err = state.fieldErrors?.[name];

                        if (field.type === "textarea") {
                          return (
                            <div key={field.key} className="sm:col-span-2">
                              <Textarea
                                name={name}
                                label={field.label}
                                placeholder={field.placeholder}
                                required={field.required}
                                rows={2}
                                error={err}
                              />
                            </div>
                          );
                        }

                        if (field.type === "select") {
                          return (
                            <Select
                              key={field.key}
                              name={name}
                              label={field.label}
                              required={field.required}
                              defaultValue=""
                              error={err}
                            >
                              <option value="">— Pilih {field.label} —</option>
                              {(field.options ?? []).map((opt) => (
                                <option key={opt} value={opt}>
                                  {opt}
                                </option>
                              ))}
                            </Select>
                          );
                        }

                        if (field.type === "checkbox") {
                          return (
                            <label
                              key={field.key}
                              className="flex min-h-[44px] cursor-pointer items-center gap-2 rounded-xl border border-hair bg-canvas px-3.5 py-2 text-sm text-ink sm:col-span-2"
                            >
                              <input
                                type="checkbox"
                                name={name}
                                className="h-4 w-4 rounded accent-indigo"
                              />
                              <span>
                                {field.label}
                                {field.required && (
                                  <span className="ml-0.5 text-coral">*</span>
                                )}
                              </span>
                            </label>
                          );
                        }

                        return (
                          <Input
                            key={field.key}
                            name={name}
                            type={
                              field.type === "number"
                                ? "number"
                                : field.type === "date"
                                  ? "date"
                                  : "text"
                            }
                            label={field.label}
                            placeholder={field.placeholder}
                            required={field.required}
                            error={err}
                          />
                        );
                      })}
                    </div>
                  </div>
                )}

                {state.error && (
                  <div
                    role="alert"
                    className="rounded-xl border border-coral/30 bg-coral-soft px-3.5 py-2.5 text-xs font-medium text-coral-dark"
                  >
                    {state.error}
                  </div>
                )}
                {state.message && (
                  <div
                    role="status"
                    className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-mint/30 bg-mint-soft px-3.5 py-2.5 text-xs font-medium text-mint-dark"
                  >
                    <span>{state.message}</span>
                    {state.createdProgramId && (
                      <Link
                        href={`/programs/${state.createdProgramId}`}
                        className="font-semibold underline underline-offset-2"
                      >
                        Buka Papan Kanban →
                      </Link>
                    )}
                  </div>
                )}

                <div className="flex flex-wrap items-center justify-between gap-3 border-t border-hair pt-4">
                  <p className="text-xs text-muted">
                    {missionIdx
                      ? `Tertaut ke Misi #${missionIdx}.`
                      : "Pilih poin Misi Periode terlebih dahulu untuk menyimpan proker."}
                  </p>
                  <Button
                    type="submit"
                    variant="primary"
                    loading={isPending}
                    disabled={
                      !missionIdx ||
                      (liveConflicts.length > 0 &&
                        !(canOverrideConflict && overrideConflict))
                    }
                  >
                    Simpan &amp; Buat Proker
                  </Button>
                </div>
              </form>
            </CardContent>
          </Card>
        </motion.div>
      )}

      {/* Daftar Program Kerja */}
      {filteredPrograms.length === 0 ? (
        <Card variant="canvas" className="py-12 text-center">
          <p className="font-display text-base font-bold text-ink">
            Belum ada Program Kerja sesuai filter
          </p>
          <p className="mt-1 text-sm text-muted">
            Ubah filter divisi/status atau buat program kerja baru untuk periode
            ini.
          </p>
        </Card>
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {filteredPrograms.map((prog, idx) => {
            const pct =
              prog.totalTasks > 0
                ? Math.round((prog.doneTasks / prog.totalTasks) * 100)
                : 0;
            const isComplete = pct === 100 && prog.totalTasks > 0;
            return (
              <motion.div
                key={prog.id}
                layout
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
                  href={`/programs/${prog.id}`}
                  className="group bento-card flex h-full flex-col justify-between p-4 sm:p-5 hover:border-[#c7d2fe] hover:shadow-[var(--shadow-md)] focus-visible:outline-2 focus-visible:outline-indigo"
                >
                  <div>
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <Badge variant={getSekbidBadgeVariant(prog.divisionCode)}>
                          {prog.divisionCode}
                        </Badge>
                        <Badge>Misi #{prog.missionIdx}</Badge>
                      </div>
                      <Badge
                        variant={
                          PROGRAM_STATUS_VARIANTS[prog.status] ?? "default"
                        }
                      >
                        {PROGRAM_STATUS_LABELS[prog.status] ?? prog.status}
                      </Badge>
                    </div>

                    <h2 className="mt-3 font-display text-lg font-bold leading-snug text-ink transition-colors group-hover:text-indigo">
                      {prog.title}
                    </h2>
                    <p className="mt-1 text-xs text-muted">
                      {formatDateId(prog.startDate)} –{" "}
                      {formatDateId(prog.endDate)}
                      {prog.locationRoom ? ` · ${prog.locationRoom}` : ""}
                    </p>
                  </div>

                  <div className="mt-4">
                    <div className="flex items-center justify-between gap-2 border-t border-hair/70 pt-3">
                      <div className="flex min-w-0 items-center gap-2">
                        <span
                          aria-hidden="true"
                          className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[10px] font-bold text-white"
                          style={{ background: getAvatarGradient(prog.leadName) }}
                        >
                          {getUserInitials(prog.leadName)}
                        </span>
                        <span className="truncate text-xs font-medium text-ink-2">
                          {prog.leadName}
                        </span>
                      </div>
                      <span className="shrink-0 font-display text-sm font-bold text-ink tabular-nums">
                        {formatRupiah(prog.rabAmount)}
                      </span>
                    </div>

                    <div className="mt-3 flex items-center justify-between text-[11px] font-medium text-muted tabular-nums">
                      <span>Progres tugas</span>
                      <span>
                        {prog.doneTasks}/{prog.totalTasks} selesai ({pct}%)
                      </span>
                    </div>
                    <div className="mt-1.5">
                      <ShimmerProgress
                        value={pct}
                        variant={isComplete ? "mint" : "indigo"}
                        size="sm"
                        label={`Progres ${prog.title}`}
                      />
                    </div>
                  </div>
                </Link>
              </motion.div>
            );
          })}
        </div>
      )}
    </div>
  );
}
