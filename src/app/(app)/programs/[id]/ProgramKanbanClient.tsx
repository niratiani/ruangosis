"use client";

import { useActionState, useState, useTransition } from "react";
import Link from "next/link";
import { motion } from "framer-motion";
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  Input,
  Select,
  SPRING_EASE,
  Textarea,
} from "@/components/ui";
import type { ActiveMemberOption } from "@/lib/queries";
import {
  cn,
  formatDueCountdown,
  getAvatarGradient,
  getSekbidBadgeVariant,
  getUserInitials,
  PROGRAM_STATUS_LABELS,
  TASK_PRIORITY_LABELS,
  TASK_PRIORITY_VARIANTS,
  TASK_STATUS_LABELS,
} from "@/lib/utils";
import {
  createTaskAction,
  updateProgramStatusAction,
  updateTaskStatusAction,
  type ProgramActionState,
} from "../actions";

export interface KanbanTaskItem {
  id: string;
  title: string;
  description: string | null;
  status: "TODO" | "IN_PROGRESS" | "REVIEW" | "DONE";
  priority: string;
  dueDate: string | null;
  assigneeId: string | null;
  assigneeName: string | null;
  dependsOnTaskId: string | null;
  dependsOnTitle: string | null;
  dependsOnDivisionCode: string | null;
  dependsOnStatus: string | null;
  sourceMeetingId: string | null;
  sourceMeetingTitle: string | null;
}

export interface DependencyOption {
  id: string;
  title: string;
  programTitle: string;
  divisionCode: string;
  status: string;
}

export interface ProgramKanbanClientProps {
  programId: string;
  programStatus: string;
  tasks: KanbanTaskItem[];
  dependencyOptions: DependencyOption[];
  members: ActiveMemberOption[];
  currentUserId: string;
  currentRole: string;
  canManageProgram: boolean;
  canApproveProgram: boolean;
  canCreateTasks: boolean;
}

const KANBAN_COLUMNS: ReadonlyArray<{
  key: "TODO" | "IN_PROGRESS" | "REVIEW" | "DONE";
  label: string;
  dotClass: string;
}> = [
  { key: "TODO", label: "Rencana", dotClass: "bg-slate-400" },
  { key: "IN_PROGRESS", label: "Dikerjakan", dotClass: "bg-indigo" },
  { key: "REVIEW", label: "Review", dotClass: "bg-amber" },
  { key: "DONE", label: "Selesai", dotClass: "bg-mint" },
];

const initialState: ProgramActionState = { ok: true };

function TaskCard({
  task,
  currentUserId,
  currentRole,
  canManageProgram,
  onMoveStatus,
  isMoving,
}: {
  task: KanbanTaskItem;
  currentUserId: string;
  currentRole: string;
  canManageProgram: boolean;
  onMoveStatus: (
    taskId: string,
    nextStatus: "TODO" | "IN_PROGRESS" | "REVIEW" | "DONE",
    overrideDependency: boolean,
  ) => void;
  isMoving: boolean;
}) {
  const [confirmOverride, setConfirmOverride] = useState(false);

  const due = formatDueCountdown(task.dueDate);
  const isBlocked =
    Boolean(task.dependsOnTaskId) && task.dependsOnStatus !== "DONE";
  const canEditThisTask =
    canManageProgram ||
    (currentRole === "MEMBER" && task.assigneeId === currentUserId);
  const canOverrideDep = canManageProgram;

  const colIdx = KANBAN_COLUMNS.findIndex((c) => c.key === task.status);
  const prevCol = colIdx > 0 ? KANBAN_COLUMNS[colIdx - 1] : null;
  const nextCol =
    colIdx < KANBAN_COLUMNS.length - 1 ? KANBAN_COLUMNS[colIdx + 1] : null;

  function handleSelectChange(next: "TODO" | "IN_PROGRESS" | "REVIEW" | "DONE") {
    if (next === "DONE" && isBlocked) {
      setConfirmOverride(true);
      return;
    }
    setConfirmOverride(false);
    onMoveStatus(task.id, next, false);
  }

  return (
    <motion.div
      layout
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.22, ease: SPRING_EASE }}
      whileHover={{ y: -2 }}
      className={cn(
        "flex flex-col gap-2.5 rounded-2xl border border-hair bg-paper p-3.5 text-xs shadow-[var(--shadow-sm)] transition-shadow hover:border-[#c7d2fe] hover:shadow-[var(--shadow-md)]",
        task.status === "IN_PROGRESS" && "border-l-[3px] border-l-indigo",
        isBlocked && task.status !== "DONE" && "border-l-[3px] border-l-amber",
        task.status === "DONE" && "border-l-[3px] border-l-mint",
      )}
    >
      <div className="flex flex-wrap items-start justify-between gap-1.5">
        <p className="font-display text-[13.5px] font-bold leading-snug text-ink">
          {task.title}
        </p>
        <Badge
          variant={TASK_PRIORITY_VARIANTS[task.priority] ?? "default"}
          className="text-[10px]"
        >
          {TASK_PRIORITY_LABELS[task.priority] ?? task.priority}
        </Badge>
      </div>

      {task.description && (
        <p className="text-xs leading-relaxed text-muted">{task.description}</p>
      )}

      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-1.5">
          {task.assigneeName ? (
            <>
              <span
                aria-hidden="true"
                className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full border-2 border-paper text-[10px] font-bold text-white shadow-[var(--shadow-sm)]"
                style={{ background: getAvatarGradient(task.assigneeName) }}
              >
                {getUserInitials(task.assigneeName)}
              </span>
              <span className="truncate text-[11px] font-medium text-ink-2">
                {task.assigneeName}
              </span>
            </>
          ) : (
            <span className="text-[11px] text-muted">Belum ada PIC</span>
          )}
        </div>
        {task.dueDate && (
          <Badge
            variant={task.status === "DONE" ? "mint" : due.variant}
            className="text-[10px]"
          >
            {task.status === "DONE" ? "Selesai" : due.label}
          </Badge>
        )}
      </div>

      {task.dependsOnTaskId && task.dependsOnTitle && (
        <div className="flex flex-wrap gap-1 pt-0.5">
          {isBlocked ? (
            <>
              {task.dependsOnDivisionCode && (
                <Badge
                  variant={getSekbidBadgeVariant(task.dependsOnDivisionCode)}
                  className="text-[10px]"
                >
                  {task.dependsOnDivisionCode}
                </Badge>
              )}
              <Badge variant="amber" className="whitespace-normal text-[10px]">
                Menunggu: {task.dependsOnTitle}
              </Badge>
            </>
          ) : (
            <Badge variant="mint" className="whitespace-normal text-[10px]">
              Prasyarat OK: {task.dependsOnTitle}
            </Badge>
          )}
        </div>
      )}

      {task.sourceMeetingId && (
        <div>
          <Link
            href={`/meetings/${task.sourceMeetingId}`}
            className="text-[11px] font-semibold text-indigo-dark underline underline-offset-2 hover:text-ink"
          >
            Dari Rapat: {task.sourceMeetingTitle ?? "Lihat notulensi"}
          </Link>
        </div>
      )}

      {confirmOverride && (
        <div
          role="alertdialog"
          aria-label="Konfirmasi override dependensi"
          className="mt-1 rounded-xl border border-[#c7d2fe] bg-indigo-soft p-3 text-[11px] text-ink"
        >
          <p className="font-semibold text-indigo-dark">
            Tugas prasyarat belum selesai
          </p>
          <p className="mt-0.5 text-ink-2">
            &ldquo;{task.dependsOnTitle}&rdquo; masih berstatus{" "}
            {TASK_STATUS_LABELS[task.dependsOnStatus ?? ""] ??
              task.dependsOnStatus}
            .
          </p>
          <div className="mt-2 flex flex-wrap gap-1.5">
            {canOverrideDep ? (
              <Button
                size="sm"
                variant="primary"
                loading={isMoving}
                onClick={() => {
                  setConfirmOverride(false);
                  onMoveStatus(task.id, "DONE", true);
                }}
              >
                Tetap Selesaikan
              </Button>
            ) : (
              <span className="text-[11px] text-coral-dark">
                Hanya Ketua Sekbid / BPH / Pembina yang dapat override.
              </span>
            )}
            <Button
              size="sm"
              variant="outline"
              onClick={() => setConfirmOverride(false)}
            >
              Batal
            </Button>
          </div>
        </div>
      )}

      {canEditThisTask && !confirmOverride && (
        <div className="mt-1 flex flex-wrap items-center justify-between gap-1.5 border-t border-hair/70 pt-2.5">
          <div className="flex items-center gap-1">
            {prevCol && (
              <button
                type="button"
                disabled={isMoving}
                onClick={() => handleSelectChange(prevCol.key)}
                className="tactile-press min-h-[34px] min-w-[34px] cursor-pointer rounded-lg border border-hair bg-canvas px-2 text-xs font-bold text-ink hover:border-indigo/40 hover:bg-indigo-soft hover:text-indigo-dark disabled:opacity-50"
                title={`Geser ke ${prevCol.label}`}
              >
                ←
              </button>
            )}
            {nextCol && (
              <button
                type="button"
                disabled={isMoving}
                onClick={() => handleSelectChange(nextCol.key)}
                className="tactile-press min-h-[34px] min-w-[34px] cursor-pointer rounded-lg border border-hair bg-canvas px-2 text-xs font-bold text-ink hover:border-indigo/40 hover:bg-indigo-soft hover:text-indigo-dark disabled:opacity-50"
                title={`Geser ke ${nextCol.label}`}
              >
                →
              </button>
            )}
          </div>

          <select
            aria-label={`Ubah status tugas ${task.title}`}
            value={task.status}
            disabled={isMoving}
            onChange={(e) =>
              handleSelectChange(
                e.target.value as "TODO" | "IN_PROGRESS" | "REVIEW" | "DONE",
              )
            }
            className="min-h-[34px] cursor-pointer rounded-lg border border-hair bg-canvas px-2.5 text-[11px] font-semibold text-ink focus-visible:border-indigo focus-visible:outline-none"
          >
            {KANBAN_COLUMNS.map((c) => (
              <option key={c.key} value={c.key}>
                {TASK_STATUS_LABELS[c.key]}
              </option>
            ))}
          </select>
        </div>
      )}
    </motion.div>
  );
}

export function ProgramKanbanClient({
  programId,
  programStatus,
  tasks,
  dependencyOptions,
  members,
  currentUserId,
  currentRole,
  canManageProgram,
  canApproveProgram,
  canCreateTasks,
}: ProgramKanbanClientProps) {
  const [showAddTask, setShowAddTask] = useState(false);
  const [priority, setPriority] = useState("MEDIUM");
  const [feedback, setFeedback] = useState<ProgramActionState | null>(null);
  const [isMoving, startMove] = useTransition();
  const [taskFormState, submitTask, isCreatingTask] = useActionState(
    createTaskAction,
    initialState,
  );

  function handleMoveTask(
    taskId: string,
    nextStatus: "TODO" | "IN_PROGRESS" | "REVIEW" | "DONE",
    overrideDependency: boolean,
  ) {
    setFeedback(null);
    const fd = new FormData();
    fd.set("taskId", taskId);
    fd.set("nextStatus", nextStatus);
    fd.set("overrideDependency", String(overrideDependency));

    startMove(async () => {
      const res = await updateTaskStatusAction(fd);
      setFeedback(res);
    });
  }

  function handleProgramStatusChange(nextStatus: string) {
    setFeedback(null);
    const fd = new FormData();
    fd.set("programId", programId);
    fd.set("nextStatus", nextStatus);

    startMove(async () => {
      const res = await updateProgramStatusAction(fd);
      setFeedback(res);
    });
  }

  const availableTransitions: Array<{
    status: string;
    label: string;
    variant: "primary" | "teal" | "outline" | "danger";
  }> = [];
  if (
    canManageProgram &&
    (programStatus === "DRAFT" || programStatus === "REVISION")
  ) {
    availableTransitions.push({
      status: "SUBMITTED",
      label: "Ajukan ke Pembina/BPH",
      variant: "primary",
    });
  }
  if (canApproveProgram && programStatus === "SUBMITTED") {
    availableTransitions.push(
      { status: "APPROVED", label: "Setujui Proker", variant: "teal" },
      { status: "REVISION", label: "Minta Revisi", variant: "danger" },
    );
  }
  if (canApproveProgram && programStatus === "APPROVED") {
    availableTransitions.push({
      status: "ACTIVE",
      label: "Mulai Pelaksanaan",
      variant: "primary",
    });
  }
  if (canApproveProgram && programStatus === "ACTIVE") {
    availableTransitions.push({
      status: "DONE",
      label: "Tandai Selesai",
      variant: "teal",
    });
  }

  return (
    <div className="flex flex-col gap-5">
      <div className="bento-card flex flex-wrap items-center justify-between gap-3 p-4">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs font-semibold text-muted">Status Proker:</span>
          <strong className="font-display text-sm font-bold text-ink">
            {PROGRAM_STATUS_LABELS[programStatus] ?? programStatus}
          </strong>
          {availableTransitions.map((tr) => (
            <Button
              key={tr.status}
              size="sm"
              variant={tr.variant}
              loading={isMoving}
              onClick={() => handleProgramStatusChange(tr.status)}
            >
              {tr.label}
            </Button>
          ))}
        </div>

        {canCreateTasks && (
          <Button
            size="sm"
            variant={showAddTask ? "outline" : "ink"}
            onClick={() => setShowAddTask((v) => !v)}
          >
            {showAddTask ? "Tutup Form Tugas" : "+ Tambah Tugas"}
          </Button>
        )}
      </div>

      {feedback?.error && (
        <div
          role="alert"
          className="rounded-xl border border-coral/30 bg-coral-soft px-4 py-2.5 text-xs font-medium text-coral-dark"
        >
          {feedback.error}
        </div>
      )}
      {feedback?.message && (
        <div
          role="status"
          className="rounded-xl border border-mint/30 bg-mint-soft px-4 py-2.5 text-xs font-medium text-mint-dark"
        >
          {feedback.message}
        </div>
      )}

      {canCreateTasks && showAddTask && (
        <motion.div
          initial={{ opacity: 0, y: -6 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.2, ease: SPRING_EASE }}
        >
          <Card className="border-[#c7d2fe] shadow-[var(--shadow-md)]">
            <CardHeader>
              <CardTitle>Tambah Kartu Tugas</CardTitle>
            </CardHeader>
            <CardContent>
              <form action={submitTask} className="flex flex-col gap-4">
                <input type="hidden" name="programId" value={programId} />

                <div className="grid gap-4 sm:grid-cols-2">
                  <Input
                    name="title"
                    label="Judul Tugas"
                    placeholder="Contoh: Desain poster publikasi"
                    required
                    error={taskFormState.fieldErrors?.title}
                  />
                  <Select
                    name="assigneeId"
                    label={
                      priority === "HIGH" || priority === "URGENT"
                        ? "PIC / Penanggung Jawab (Wajib untuk Tinggi/Mendesak)"
                        : "PIC / Penanggung Jawab"
                    }
                    defaultValue=""
                    required={priority === "HIGH" || priority === "URGENT"}
                    error={taskFormState.fieldErrors?.assigneeId}
                  >
                    <option value="">— Belum ditentukan —</option>
                    {members.map((m) => (
                      <option key={m.userId} value={m.userId}>
                        {m.fullName} ({m.role})
                      </option>
                    ))}
                  </Select>
                </div>

                <div className="grid gap-4 sm:grid-cols-3">
                  <Select
                    name="priority"
                    label="Prioritas"
                    value={priority}
                    onChange={(e) => setPriority(e.target.value)}
                  >
                    <option value="LOW">Rendah (LOW)</option>
                    <option value="MEDIUM">Sedang (MEDIUM)</option>
                    <option value="HIGH">Tinggi (HIGH)</option>
                    <option value="URGENT">Mendesak (URGENT)</option>
                  </Select>

                  <Input name="dueDate" type="date" label="Tenggat Waktu" />

                  <Select
                    name="dependsOnTaskId"
                    label="Ketergantungan Tugas (Lintas Sekbid)"
                    defaultValue=""
                  >
                    <option value="">— Tidak ada prasyarat —</option>
                    {dependencyOptions.map((opt) => (
                      <option key={opt.id} value={opt.id}>
                        [{opt.divisionCode}] {opt.title} ({opt.programTitle})
                      </option>
                    ))}
                  </Select>
                </div>

                <Textarea
                  name="description"
                  label="Catatan / Deskripsi Tugas (Opsional)"
                  rows={2}
                  placeholder="Rincian kebutuhan atau spesifikasi hasil kerja."
                />

                {taskFormState.error && (
                  <p role="alert" className="text-xs font-medium text-coral-dark">
                    {taskFormState.error}
                  </p>
                )}
                {taskFormState.message && (
                  <p role="status" className="text-xs font-medium text-mint-dark">
                    {taskFormState.message}
                  </p>
                )}

                <div className="flex justify-end">
                  <Button
                    type="submit"
                    variant="primary"
                    loading={isCreatingTask}
                  >
                    Simpan Tugas
                  </Button>
                </div>
              </form>
            </CardContent>
          </Card>
        </motion.div>
      )}

      {/* Papan Kanban 4 Kolom Soft Bento */}
      <div className="grid gap-3.5 md:grid-cols-2 xl:grid-cols-4">
        {KANBAN_COLUMNS.map((col) => {
          const colTasks = tasks.filter((t) => t.status === col.key);
          return (
            <section
              key={col.key}
              aria-label={`Kolom ${col.label}`}
              className="flex flex-col gap-2.5 rounded-[18px] bg-wire/85 p-3"
            >
              <div className="flex items-center justify-between px-1 pb-1">
                <h2 className="flex items-center gap-2 font-display text-sm font-bold text-ink">
                  <span
                    aria-hidden="true"
                    className={cn("h-2.5 w-2.5 rounded-full", col.dotClass)}
                  />
                  {col.label}
                </h2>
                <span className="rounded-full border border-hair bg-paper px-2.5 py-0.5 text-xs font-semibold text-muted tabular-nums">
                  {colTasks.length}
                </span>
              </div>

              {colTasks.length === 0 ? (
                <p className="rounded-2xl border border-dashed border-wire-line/70 py-8 text-center text-xs text-muted">
                  Belum ada kartu
                </p>
              ) : (
                colTasks.map((task) => (
                  <TaskCard
                    key={task.id}
                    task={task}
                    currentUserId={currentUserId}
                    currentRole={currentRole}
                    canManageProgram={canManageProgram}
                    onMoveStatus={handleMoveTask}
                    isMoving={isMoving}
                  />
                ))
              )}
            </section>
          );
        })}
      </div>
    </div>
  );
}
