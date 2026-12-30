"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { motion } from "framer-motion";
import {
  Badge,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  LiveDot,
  Select,
  SPRING_EASE,
} from "@/components/ui";
import {
  cn,
  formatDateId,
  getSekbidBadgeVariant,
  PROGRAM_STATUS_LABELS,
  TASK_PRIORITY_LABELS,
} from "@/lib/utils";

export interface CalendarEventItem {
  id: string;
  kind: "PROGRAM" | "MEETING" | "TASK";
  title: string;
  startDate: string; // YYYY-MM-DD
  endDate: string; // YYYY-MM-DD
  timeLabel: string | null;
  location: string | null;
  divisionId: string | null;
  divisionCode: string;
  status: string;
  href: string;
  subtitle: string;
  hasConflict: boolean;
}

export interface CalendarConflictItem {
  id: string;
  room: string;
  programA: { id: string; title: string; startDate: string; endDate: string };
  programB: { id: string; title: string; startDate: string; endDate: string };
}

export interface CalendarClientProps {
  events: CalendarEventItem[];
  conflicts: CalendarConflictItem[];
  divisions: Array<{ id: string; code: string; name: string }>;
  todayKey: string;
}

const WEEKDAYS = ["Sen", "Sel", "Rab", "Kam", "Jum", "Sab", "Min"] as const;

type KindFilter = "ALL" | "PROGRAM" | "MEETING" | "TASK";

function formatDateKey(year: number, monthIndex: number, day: number): string {
  return `${year}-${String(monthIndex + 1).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

function getMonthLabel(year: number, monthIndex: number): string {
  return new Intl.DateTimeFormat("id-ID", {
    month: "long",
    year: "numeric",
  }).format(new Date(year, monthIndex, 1));
}

function eventOccursOnDate(ev: CalendarEventItem, dateKey: string): boolean {
  return ev.startDate <= dateKey && dateKey <= ev.endDate;
}

function getEventPillClass(ev: CalendarEventItem): string {
  if (ev.hasConflict) {
    return "bg-coral-soft text-coral-dark border border-coral/30";
  }
  if (ev.kind === "MEETING") {
    return ev.status === "LIVE"
      ? "bg-amber-soft text-amber-dark border border-amber-border"
      : "bg-wire text-ink-2 border border-transparent";
  }
  if (ev.kind === "TASK") {
    return ev.status === "URGENT" || ev.status === "HIGH"
      ? "bg-coral-soft text-coral-dark border border-transparent"
      : "bg-sky-soft text-sky-dark border border-transparent";
  }
  return "bg-indigo-soft text-indigo-dark border border-transparent";
}

export function CalendarClient({
  events,
  conflicts,
  divisions,
  todayKey,
}: CalendarClientProps) {
  const [todayYear, todayMonth] = todayKey.split("-").map(Number);
  const [viewYear, setViewYear] = useState(todayYear || 2026);
  const [viewMonth, setViewMonth] = useState((todayMonth || 1) - 1);
  const [selectedDate, setSelectedDate] = useState<string>(todayKey);
  const [kindFilter, setKindFilter] = useState<KindFilter>("ALL");
  const [divisionFilter, setDivisionFilter] = useState<string>("ALL");

  const filteredEvents = useMemo(() => {
    return events.filter((ev) => {
      if (kindFilter !== "ALL" && ev.kind !== kindFilter) return false;
      if (divisionFilter !== "ALL" && ev.divisionId !== divisionFilter) {
        return false;
      }
      return true;
    });
  }, [events, kindFilter, divisionFilter]);

  const calendarCells = useMemo(() => {
    const firstDay = new Date(viewYear, viewMonth, 1);
    const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();
    // Convert Sunday (0) .. Saturday (6) -> Monday (0) .. Sunday (6)
    const leadingBlanks = (firstDay.getDay() + 6) % 7;

    const cells: Array<{ key: string; day: number | null; dateKey: string | null }> = [];
    for (let i = 0; i < leadingBlanks; i += 1) {
      cells.push({ key: `blank-start-${i}`, day: null, dateKey: null });
    }
    for (let day = 1; day <= daysInMonth; day += 1) {
      cells.push({
        key: formatDateKey(viewYear, viewMonth, day),
        day,
        dateKey: formatDateKey(viewYear, viewMonth, day),
      });
    }
    const trailing = (7 - (cells.length % 7)) % 7;
    for (let i = 0; i < trailing; i += 1) {
      cells.push({ key: `blank-end-${i}`, day: null, dateKey: null });
    }
    return cells;
  }, [viewYear, viewMonth]);

  const monthStartKey = formatDateKey(viewYear, viewMonth, 1);
  const monthEndKey = formatDateKey(
    viewYear,
    viewMonth,
    new Date(viewYear, viewMonth + 1, 0).getDate(),
  );

  const monthEvents = useMemo(() => {
    return filteredEvents
      .filter((ev) => ev.startDate <= monthEndKey && ev.endDate >= monthStartKey)
      .sort((a, b) => a.startDate.localeCompare(b.startDate));
  }, [filteredEvents, monthStartKey, monthEndKey]);

  const selectedDayEvents = useMemo(() => {
    return filteredEvents.filter((ev) => eventOccursOnDate(ev, selectedDate));
  }, [filteredEvents, selectedDate]);

  function prevMonth() {
    if (viewMonth === 0) {
      setViewYear((y) => y - 1);
      setViewMonth(11);
    } else {
      setViewMonth((m) => m - 1);
    }
  }

  function nextMonth() {
    if (viewMonth === 11) {
      setViewYear((y) => y + 1);
      setViewMonth(0);
    } else {
      setViewMonth((m) => m + 1);
    }
  }

  function goToday() {
    setViewYear(todayYear || 2026);
    setViewMonth((todayMonth || 1) - 1);
    setSelectedDate(todayKey);
  }

  const filterChips: ReadonlyArray<{ key: KindFilter; label: string }> = [
    { key: "ALL", label: "Semua" },
    { key: "PROGRAM", label: "Program Kerja" },
    { key: "MEETING", label: "Rapat" },
    { key: "TASK", label: "Tenggat Tugas" },
  ];

  return (
    <div className="flex flex-col gap-5">
      {/* Peringatan Bentrok Jadwal & Ruangan (FR-03) */}
      {conflicts.length > 0 && (
        <div
          role="alert"
          className="rounded-2xl border border-coral/35 bg-coral-soft p-4 text-xs text-coral-dark shadow-[var(--shadow-sm)]"
        >
          <p className="flex items-center gap-2 font-display text-sm font-bold">
            <LiveDot tone="coral" />
            Terdeteksi {conflicts.length} Potensi Bentrok Jadwal &amp; Ruangan
          </p>
          <ul className="mt-2 flex flex-col gap-1.5">
            {conflicts.map((c) => (
              <li key={c.id} className="leading-relaxed">
                <strong>{c.room}:</strong>{" "}
                <Link
                  href={`/programs/${c.programA.id}`}
                  className="font-semibold underline underline-offset-2"
                >
                  {c.programA.title}
                </Link>{" "}
                ({formatDateId(c.programA.startDate)}–
                {formatDateId(c.programA.endDate)}) beririsan dengan{" "}
                <Link
                  href={`/programs/${c.programB.id}`}
                  className="font-semibold underline underline-offset-2"
                >
                  {c.programB.title}
                </Link>{" "}
                ({formatDateId(c.programB.startDate)}–
                {formatDateId(c.programB.endDate)})
              </li>
            ))}
          </ul>
        </div>
      )}

      {/* Filter Bar */}
      <Card className="p-3.5 sm:p-4">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-end lg:justify-between">
          <div className="flex flex-wrap items-center gap-1.5">
            {filterChips.map((chip) => {
              const active = kindFilter === chip.key;
              return (
                <button
                  key={chip.key}
                  type="button"
                  onClick={() => setKindFilter(chip.key)}
                  className={cn(
                    "tactile-press min-h-[38px] cursor-pointer rounded-full px-3.5 text-xs font-semibold transition-colors",
                    active
                      ? "bg-indigo text-white shadow-[var(--shadow-indigo)]"
                      : "bg-wire text-ink-2 hover:bg-indigo-soft hover:text-indigo-dark",
                  )}
                >
                  {chip.label}
                </button>
              );
            })}
          </div>

          <div className="w-full lg:w-72">
            <Select
              label="Filter Seksi Bidang"
              value={divisionFilter}
              onChange={(e) => setDivisionFilter(e.target.value)}
            >
              <option value="ALL">Semua Seksi Bidang</option>
              {divisions.map((div) => (
                <option key={div.id} value={div.id}>
                  {div.code} — {div.name}
                </option>
              ))}
            </Select>
          </div>
        </div>
      </Card>

      {/* Grid Utama: Kalender Bulanan + Detail Hari */}
      <div className="grid gap-5 xl:grid-cols-12">
        <Card className="p-4 sm:p-5 xl:col-span-8">
          {/* Navigasi Bulan */}
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
            <h2 className="font-display text-lg font-extrabold capitalize text-ink sm:text-xl tabular-nums">
              {getMonthLabel(viewYear, viewMonth)}
            </h2>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={prevMonth}
                aria-label="Bulan sebelumnya"
                className="tactile-press inline-flex min-h-[38px] min-w-[38px] cursor-pointer items-center justify-center rounded-xl border border-hair bg-paper text-sm font-bold text-ink shadow-[var(--shadow-sm)] hover:border-indigo/40 hover:bg-indigo-soft hover:text-indigo-dark"
              >
                ←
              </button>
              <button
                type="button"
                onClick={goToday}
                className="tactile-press inline-flex min-h-[38px] cursor-pointer items-center justify-center rounded-xl border border-hair bg-paper px-3 text-xs font-semibold text-ink shadow-[var(--shadow-sm)] hover:border-indigo/40 hover:bg-indigo-soft hover:text-indigo-dark"
              >
                Hari Ini
              </button>
              <button
                type="button"
                onClick={nextMonth}
                aria-label="Bulan berikutnya"
                className="tactile-press inline-flex min-h-[38px] min-w-[38px] cursor-pointer items-center justify-center rounded-xl border border-hair bg-paper text-sm font-bold text-ink shadow-[var(--shadow-sm)] hover:border-indigo/40 hover:bg-indigo-soft hover:text-indigo-dark"
              >
                →
              </button>
            </div>
          </div>

          {/* Header Nama Hari */}
          <div className="grid grid-cols-7 gap-1 pb-2 text-center text-[11px] font-semibold uppercase tracking-wider text-muted">
            {WEEKDAYS.map((day) => (
              <div key={day} className="py-1">
                {day}
              </div>
            ))}
          </div>

          {/* Kotak Tanggal */}
          <div className="grid grid-cols-7 gap-1 sm:gap-1.5">
            {calendarCells.map((cell) => {
              if (!cell.dateKey || cell.day === null) {
                return (
                  <div
                    key={cell.key}
                    className="min-h-[60px] rounded-xl bg-canvas/50 sm:min-h-[86px]"
                  />
                );
              }

              const dayEvents = filteredEvents.filter((ev) =>
                eventOccursOnDate(ev, cell.dateKey!),
              );
              const isToday = cell.dateKey === todayKey;
              const isSelected = cell.dateKey === selectedDate;

              return (
                <button
                  key={cell.key}
                  type="button"
                  onClick={() => setSelectedDate(cell.dateKey!)}
                  aria-pressed={isSelected}
                  aria-label={`${formatDateId(cell.dateKey)} (${dayEvents.length} agenda)`}
                  className={cn(
                    "group flex min-h-[60px] cursor-pointer flex-col items-start rounded-xl border p-1.5 text-left transition-all duration-[180ms] sm:min-h-[86px] sm:p-2",
                    isSelected
                      ? "border-indigo bg-indigo-soft/55 shadow-[0_0_0_2px_rgba(79,70,229,0.18)]"
                      : "border-hair/70 bg-paper hover:border-[#c7d2fe] hover:bg-canvas/70",
                  )}
                >
                  <span
                    className={cn(
                      "inline-flex h-6 w-6 items-center justify-center rounded-full font-display text-xs font-bold tabular-nums",
                      isToday
                        ? "bg-indigo text-white shadow-[var(--shadow-sm)]"
                        : isSelected
                          ? "text-indigo-dark"
                          : "text-ink",
                    )}
                  >
                    {cell.day}
                  </span>

                  {/* Mobile: indicator dots */}
                  {dayEvents.length > 0 && (
                    <div className="mt-auto flex flex-wrap gap-1 pt-1 sm:hidden">
                      {dayEvents.slice(0, 4).map((ev) => (
                        <span
                          key={ev.id}
                          aria-hidden="true"
                          className={cn(
                            "h-1.5 w-1.5 rounded-full",
                            ev.hasConflict
                              ? "bg-coral"
                              : ev.kind === "MEETING"
                                ? "bg-amber"
                                : ev.kind === "TASK"
                                  ? "bg-sky-dark"
                                  : "bg-indigo",
                          )}
                        />
                      ))}
                    </div>
                  )}

                  {/* Desktop: compact pill labels */}
                  <div className="mt-1 hidden w-full flex-col gap-1 sm:flex">
                    {dayEvents.slice(0, 2).map((ev) => (
                      <span
                        key={ev.id}
                        className={cn(
                          "block truncate rounded-md px-1.5 py-0.5 text-[10px] font-semibold leading-tight",
                          getEventPillClass(ev),
                        )}
                      >
                        {ev.title}
                      </span>
                    ))}
                    {dayEvents.length > 2 && (
                      <span className="px-1 text-[10px] font-semibold text-muted tabular-nums">
                        +{dayEvents.length - 2} lagi
                      </span>
                    )}
                  </div>
                </button>
              );
            })}
          </div>

          {/* Legenda warna */}
          <div className="mt-4 flex flex-wrap items-center gap-3 border-t border-hair/70 pt-3 text-[11px] font-medium text-muted">
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-full bg-indigo" />
              Program Kerja
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-full bg-amber" />
              Rapat
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-full bg-sky-dark" />
              Tenggat Tugas
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-full bg-coral" />
              Bentrok / Mendesak
            </span>
          </div>
        </Card>

        {/* Panel Agenda Hari Terpilih */}
        <Card className="xl:col-span-4">
          <CardHeader>
            <CardTitle>{formatDateId(selectedDate)}</CardTitle>
            <CardDescription>
              {selectedDayEvents.length > 0
                ? `${selectedDayEvents.length} agenda pada tanggal ini.`
                : "Tidak ada agenda terjadwal pada tanggal ini."}
            </CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col gap-3">
            {selectedDayEvents.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-wire-line bg-canvas px-4 py-8 text-center">
                <p className="font-display text-sm font-bold text-ink">
                  Tanggal Kosong
                </p>
                <p className="mt-1 text-xs text-muted">
                  Pilih tanggal lain yang memiliki penanda warna untuk melihat
                  rincian kegiatan.
                </p>
              </div>
            ) : (
              selectedDayEvents.map((ev) => (
                <motion.div
                  key={ev.id}
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.2, ease: SPRING_EASE }}
                >
                  <Link
                    href={ev.href}
                    className={cn(
                      "bento-card bento-card-hover block p-3.5",
                      ev.hasConflict && "border-coral/35",
                      ev.kind === "MEETING" &&
                        ev.status === "LIVE" &&
                        "border-amber-border",
                    )}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-1.5">
                      <Badge variant={getSekbidBadgeVariant(ev.divisionCode)}>
                        {ev.divisionCode}
                      </Badge>
                      {ev.hasConflict ? (
                        <Badge variant="coral">Bentrok</Badge>
                      ) : ev.kind === "MEETING" && ev.status === "LIVE" ? (
                        <Badge variant="amber">
                          <LiveDot tone="amber" className="h-1.5 w-1.5" />
                          Live
                        </Badge>
                      ) : ev.kind === "PROGRAM" ? (
                        <Badge variant="indigo">
                          {PROGRAM_STATUS_LABELS[ev.status] ?? ev.status}
                        </Badge>
                      ) : ev.kind === "TASK" ? (
                        <Badge variant="sky">
                          {TASK_PRIORITY_LABELS[ev.status] ?? ev.status}
                        </Badge>
                      ) : (
                        <Badge>Ditutup</Badge>
                      )}
                    </div>
                    <p className="mt-2 font-display text-sm font-bold leading-snug text-ink">
                      {ev.title}
                    </p>
                    <p className="mt-1 text-xs text-muted">
                      {ev.timeLabel ? `${ev.timeLabel} WIB · ` : ""}
                      {ev.location ? `${ev.location} · ` : ""}
                      {ev.subtitle}
                    </p>
                  </Link>
                </motion.div>
              ))
            )}
          </CardContent>
        </Card>
      </div>

      {/* Daftar Agenda Bulan Ini */}
      <Card>
        <CardHeader>
          <CardTitle>
            Semua Agenda Bulan Ini ({monthEvents.length})
          </CardTitle>
          <CardDescription>
            Urutan kronologis kegiatan pada{" "}
            <span className="capitalize">
              {getMonthLabel(viewYear, viewMonth)}
            </span>
            .
          </CardDescription>
        </CardHeader>
        <CardContent>
          {monthEvents.length === 0 ? (
            <p className="rounded-2xl border border-dashed border-wire-line bg-canvas py-8 text-center text-sm text-muted">
              Belum ada program kerja, rapat, atau tenggat tugas di bulan ini.
            </p>
          ) : (
            <div className="grid gap-3 md:grid-cols-2">
              {monthEvents.map((ev) => (
                <Link
                  key={ev.id}
                  href={ev.href}
                  className={cn(
                    "bento-card bento-card-hover flex items-start justify-between gap-3 p-4",
                    ev.hasConflict && "border-coral/35",
                  )}
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <Badge variant={getSekbidBadgeVariant(ev.divisionCode)}>
                        {ev.divisionCode}
                      </Badge>
                      <Badge
                        variant={
                          ev.hasConflict
                            ? "coral"
                            : ev.kind === "MEETING"
                              ? "amber"
                              : ev.kind === "TASK"
                                ? "sky"
                                : "indigo"
                        }
                      >
                        {ev.kind === "PROGRAM"
                          ? "Proker"
                          : ev.kind === "MEETING"
                            ? "Rapat"
                            : "Tugas"}
                      </Badge>
                    </div>
                    <p className="mt-2 font-display text-sm font-bold text-ink">
                      {ev.title}
                    </p>
                    <p className="mt-0.5 text-xs text-muted">
                      {ev.startDate === ev.endDate
                        ? formatDateId(ev.startDate)
                        : `${formatDateId(ev.startDate)} – ${formatDateId(ev.endDate)}`}
                      {ev.timeLabel ? ` · ${ev.timeLabel} WIB` : ""}
                      {ev.location ? ` · ${ev.location}` : ""}
                    </p>
                  </div>
                  <span className="shrink-0 rounded-full bg-indigo-soft px-2.5 py-1 text-[11px] font-semibold text-indigo-dark">
                    Buka →
                  </span>
                </Link>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
