"use client";

import { useActionState, useState } from "react";
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  Input,
} from "@/components/ui";
import { formatDateId, getSekbidBadgeVariant } from "@/lib/utils";
import {
  archiveAndRegenerateAction,
  type RegenerateActionState,
} from "./actions";

export interface RegenerateClientProps {
  activePeriod: {
    id: string;
    label: string;
    programCount: number;
    doneProgramCount: number;
    meetingCount: number;
    documentCount: number;
  };
  programsToClone: Array<{
    id: string;
    title: string;
    divisionCode: string;
    status: string;
    missionIdx: number;
  }>;
  archivedPeriods: Array<{
    id: string;
    label: string;
    startDate: string | null;
    endDate: string | null;
    programCount: number;
  }>;
  suggestedNewLabel: string;
}

const initialState: RegenerateActionState = { ok: true };

export function RegenerateClient({
  activePeriod,
  programsToClone,
  archivedPeriods,
  suggestedNewLabel,
}: RegenerateClientProps) {
  const [selectedIds, setSelectedIds] = useState<string[]>(
    programsToClone.map((p) => p.id),
  );
  const [state, submitRegenerate, isPending] = useActionState(
    archiveAndRegenerateAction,
    initialState,
  );

  function toggleId(id: string) {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id],
    );
  }

  return (
    <div className="flex flex-col gap-5">
      <div className="rounded-[22px] bento-hero-gradient p-5 text-white">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="font-display text-lg font-extrabold text-white">
              Periode Aktif: {activePeriod.label}
            </p>
            <p className="mt-1 text-xs text-indigo-100 tabular-nums sm:text-sm">
              {activePeriod.programCount} proker ({activePeriod.doneProgramCount}{" "}
              selesai) · {activePeriod.meetingCount} rapat terarsip ·{" "}
              {activePeriod.documentCount} dokumen
            </p>
          </div>
          <Badge variant="onDark">Akan Diarsipkan</Badge>
        </div>
      </div>

      <Card className="shadow-[var(--shadow-md)]">
        <CardHeader>
          <CardTitle>Kunci Arsip &amp; Buka Periode Baru</CardTitle>
          <CardDescription>
            Proker terpilih akan dikloning sebagai draf bersih tanpa menyalin
            status tugas selesai, nominal kas lama, maupun daftar anggota lama.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form action={submitRegenerate} className="flex flex-col gap-5">
            <div className="grid gap-4 sm:grid-cols-3">
              <Input
                name="newPeriodLabel"
                label="Label Periode Baru"
                defaultValue={suggestedNewLabel}
                placeholder="2027/2028"
                mono
                required
                error={state.fieldErrors?.newPeriodLabel}
              />
              <Input
                name="startDate"
                type="date"
                label="Tanggal Mulai (Opsional)"
              />
              <Input
                name="endDate"
                type="date"
                label="Tanggal Selesai (Opsional)"
              />
            </div>

            <div className="flex flex-col gap-2.5 rounded-2xl border border-hair bg-canvas p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="font-display text-sm font-bold text-ink tabular-nums">
                  Pilih Proker untuk Dikloning ({selectedIds.length}/
                  {programsToClone.length})
                </p>
                <div className="flex gap-2">
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() =>
                      setSelectedIds(programsToClone.map((p) => p.id))
                    }
                  >
                    Pilih Semua
                  </Button>
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() => setSelectedIds([])}
                  >
                    Kosongkan
                  </Button>
                </div>
              </div>

              {programsToClone.length === 0 ? (
                <p className="text-xs text-muted">
                  Tidak ada program kerja pada periode aktif untuk dikloning.
                </p>
              ) : (
                <div className="flex flex-col gap-2">
                  {programsToClone.map((prog) => (
                    <label
                      key={prog.id}
                      className="flex min-h-[44px] cursor-pointer items-center gap-3 rounded-xl border border-hair bg-paper px-3.5 py-2 text-sm shadow-[0_1px_2px_rgba(15,23,42,0.02)] transition-colors hover:border-[#c7d2fe]"
                    >
                      <input
                        type="checkbox"
                        name="programIds"
                        value={prog.id}
                        checked={selectedIds.includes(prog.id)}
                        onChange={() => toggleId(prog.id)}
                        className="h-4 w-4 rounded accent-indigo"
                      />
                      <span className="flex-1 font-medium text-ink">
                        {prog.title}
                      </span>
                      <Badge variant={getSekbidBadgeVariant(prog.divisionCode)}>
                        {prog.divisionCode}
                      </Badge>
                      <Badge>Misi #{prog.missionIdx}</Badge>
                    </label>
                  ))}
                </div>
              )}
            </div>

            <div className="flex flex-col gap-2.5 rounded-2xl border border-hair bg-paper p-4 text-xs">
              <label className="flex min-h-[36px] cursor-pointer items-center gap-2 text-ink">
                <input
                  type="checkbox"
                  name="copyMissions"
                  defaultChecked
                  className="h-4 w-4 rounded accent-indigo"
                />
                Salin Visi &amp; Misi sebagai titik awal periode baru (dapat
                diubah nanti).
              </label>

              <label className="flex min-h-[36px] cursor-pointer items-start gap-2 font-semibold text-coral-dark">
                <input
                  type="checkbox"
                  name="confirmArchive"
                  required
                  className="mt-0.5 h-4 w-4 rounded accent-coral"
                />
                <span>
                  Saya memahami bahwa periode{" "}
                  <strong>{activePeriod.label}</strong> akan berubah menjadi{" "}
                  <em>Read-Only Vault (ARCHIVED)</em> dan tidak dapat diedit
                  lagi.
                </span>
              </label>
              {state.fieldErrors?.confirmArchive && (
                <p className="text-xs font-medium text-coral-dark">
                  {state.fieldErrors.confirmArchive}
                </p>
              )}
            </div>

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
                className="rounded-xl border border-mint/30 bg-mint-soft px-3.5 py-2.5 text-xs font-medium text-mint-dark"
              >
                {state.message}
              </div>
            )}

            <div className="flex justify-end">
              <Button type="submit" variant="ink" loading={isPending}>
                Kunci Arsip &amp; Buka Periode Baru
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Arsip Periode (Read-Only Vault)</CardTitle>
          <CardDescription>
            Riwayat periode kepengurusan sebelumnya yang telah dikunci oleh
            Pembina OSIS.
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-2">
          {archivedPeriods.length === 0 ? (
            <p className="text-xs text-muted">
              Belum ada periode yang diarsipkan.
            </p>
          ) : (
            archivedPeriods.map((arch) => (
              <div
                key={arch.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-hair/70 bg-canvas px-4 py-3 text-sm"
              >
                <div>
                  <span className="font-display font-bold text-ink">
                    Periode {arch.label}
                  </span>
                  <span className="ml-2 text-xs text-muted">
                    ({formatDateId(arch.startDate)} –{" "}
                    {formatDateId(arch.endDate)})
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <span className="text-xs font-medium text-muted tabular-nums">
                    {arch.programCount} proker
                  </span>
                  <Badge>ARCHIVED</Badge>
                </div>
              </div>
            ))
          )}
        </CardContent>
      </Card>
    </div>
  );
}
