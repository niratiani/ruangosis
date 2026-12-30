"use client";

import { useActionState, useState, useTransition } from "react";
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
import { cn, formatDateTimeId } from "@/lib/utils";
import {
  acknowledgeAnnouncementAction,
  createAnnouncementAction,
  type DashboardActionState,
} from "./actions";

export interface AnnouncementItem {
  id: string;
  title: string;
  body: string;
  targetDivisionLabel: string | null;
  authorName: string;
  createdAtIso: string;
  readAtIso: string | null;
  readCount: number;
  totalMembers: number;
}

export interface AnnouncementsSectionProps {
  items: AnnouncementItem[];
  canCreate: boolean;
  divisions: Array<{ id: string; code: string; name: string }>;
}

const initialState: DashboardActionState = { ok: true };

function AnnouncementCard({
  item,
  showReadCounter,
}: {
  item: AnnouncementItem;
  showReadCounter: boolean;
}) {
  const [isPending, startTransition] = useTransition();
  const [localError, setLocalError] = useState<string | null>(null);
  const [acknowledgedAt, setAcknowledgedAt] = useState<string | null>(
    item.readAtIso,
  );

  const isRead = Boolean(acknowledgedAt);

  function handleAcknowledge() {
    setLocalError(null);
    startTransition(async () => {
      const res = await acknowledgeAnnouncementAction(item.id);
      if (res.ok) {
        setAcknowledgedAt(new Date().toISOString());
      } else {
        setLocalError(res.error ?? "Gagal mencatat konfirmasi baca.");
      }
    });
  }

  return (
    <motion.div
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.22, ease: SPRING_EASE }}
      className={cn(
        "rounded-2xl border bg-paper p-4 shadow-[var(--shadow-sm)] transition-all duration-[200ms]",
        isRead ? "border-hair" : "border-[#c7d2fe] bg-indigo-soft/25",
      )}
    >
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="font-display text-sm font-bold text-ink sm:text-base">
              {item.title}
            </h3>
            {item.targetDivisionLabel && (
              <Badge variant="violet">{item.targetDivisionLabel}</Badge>
            )}
          </div>
          <p className="mt-0.5 text-[11px] font-medium text-muted">
            {item.authorName} · {formatDateTimeId(item.createdAtIso)}
          </p>
        </div>

        <Badge variant={isRead ? "mint" : "amber"}>
          {isRead ? "Sudah dibaca" : "Belum dibaca"}
        </Badge>
      </div>

      <p className="mt-2.5 whitespace-pre-line text-sm leading-relaxed text-ink-2">
        {item.body}
      </p>

      {localError && (
        <p role="alert" className="mt-2 text-xs font-medium text-coral-dark">
          {localError}
        </p>
      )}

      <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-hair/70 pt-3">
        <div className="text-xs text-muted">
          {showReadCounter ? (
            <span className="font-medium tabular-nums">
              Dibaca {item.readCount}/{item.totalMembers} pengurus
            </span>
          ) : isRead && acknowledgedAt ? (
            <span>Dikonfirmasi pada {formatDateTimeId(acknowledgedAt)}</span>
          ) : (
            <span>Konfirmasi agar pengurus mengetahui Anda sudah membaca.</span>
          )}
        </div>

        {!isRead && (
          <Button
            variant="ink"
            size="sm"
            loading={isPending}
            onClick={handleAcknowledge}
          >
            Saya Mengerti
          </Button>
        )}
      </div>
    </motion.div>
  );
}

export function AnnouncementsSection({
  items,
  canCreate,
  divisions,
}: AnnouncementsSectionProps) {
  const [showForm, setShowForm] = useState(false);
  const [state, submitCreate, isPending] = useActionState(
    createAnnouncementAction,
    initialState,
  );

  const unreadCount = items.filter((i) => !i.readAtIso).length;

  return (
    <Card>
      <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <CardTitle>Pengumuman Penting</CardTitle>
          {unreadCount > 0 && (
            <Badge variant="coral">{unreadCount} baru</Badge>
          )}
        </div>
        {canCreate && (
          <Button
            size="sm"
            variant={showForm ? "outline" : "primary"}
            onClick={() => setShowForm((v) => !v)}
          >
            {showForm ? "Tutup Form" : "+ Pengumuman"}
          </Button>
        )}
      </CardHeader>

      <CardContent className="flex flex-col gap-3">
        {canCreate && showForm && (
          <motion.form
            initial={{ opacity: 0, y: -6 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.2, ease: SPRING_EASE }}
            action={submitCreate}
            className="mb-1 flex flex-col gap-3 rounded-2xl border border-[#c7d2fe] bg-indigo-soft/55 p-4"
          >
            <Input
              name="title"
              label="Judul Pengumuman"
              placeholder="Contoh: Jadwal Rapat Pleno Class Meeting"
              required
              error={state.fieldErrors?.title}
            />
            <Textarea
              name="body"
              label="Isi Pengumuman"
              rows={3}
              placeholder="Tulis informasi resmi yang ringkas dan jelas."
              required
              error={state.fieldErrors?.body}
            />
            <Select name="targetDivisionId" label="Target Penerima" defaultValue="">
              <option value="">Seluruh Pengurus OSIS &amp; MPK</option>
              {divisions.map((div) => (
                <option key={div.id} value={div.id}>
                  Khusus {div.code} — {div.name}
                </option>
              ))}
            </Select>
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
              <Button type="submit" variant="primary" size="sm" loading={isPending}>
                Terbitkan Pengumuman
              </Button>
            </div>
          </motion.form>
        )}

        {items.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-wire-line bg-canvas px-4 py-8 text-center">
            <p className="text-sm font-medium text-muted">
              Belum ada pengumuman resmi pada periode ini.
            </p>
          </div>
        ) : (
          items.map((item) => (
            <AnnouncementCard
              key={item.id}
              item={item}
              showReadCounter={canCreate}
            />
          ))
        )}
      </CardContent>
    </Card>
  );
}
