"use client";

import { useRef, useState, useTransition } from "react";
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  Input,
  ShimmerProgress,
} from "@/components/ui";
import {
  compressImageToWebp,
  formatBytesCompact,
  type CompressedWebpResult,
} from "@/lib/compress-webp";
import { cn, formatDateTimeId, formatRupiah } from "@/lib/utils";
import {
  createLedgerEntryAction,
  verifyLedgerEntryAction,
  type FinanceActionState,
} from "@/app/(app)/finance/actions";

export interface LedgerEntryView {
  id: string;
  type: "IN" | "OUT";
  amount: number;
  note: string;
  receiptKey: string | null;
  createdAtIso: string;
  creatorName: string;
  verifierName: string | null;
}

export interface ProgramFinanceClientProps {
  programId: string;
  rabAmount: number;
  entries: LedgerEntryView[];
  canRecord: boolean;
  canVerify: boolean;
}

export function ProgramFinanceClient({
  programId,
  rabAmount,
  entries,
  canRecord,
  canVerify,
}: ProgramFinanceClientProps) {
  const [entryType, setEntryType] = useState<"IN" | "OUT">("OUT");
  const [amount, setAmount] = useState("");
  const [note, setNote] = useState("");
  const [compressed, setCompressed] = useState<CompressedWebpResult | null>(null);
  const [compressing, setCompressing] = useState(false);
  const [compressError, setCompressError] = useState<string | null>(null);
  const [formFeedback, setFormFeedback] = useState<FinanceActionState | null>(
    null,
  );
  const [isSubmitting, startSubmit] = useTransition();
  const [isVerifying, startVerify] = useTransition();
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const totalIn = entries
    .filter((e) => e.type === "IN")
    .reduce((sum, e) => sum + e.amount, 0);
  const totalOut = entries
    .filter((e) => e.type === "OUT")
    .reduce((sum, e) => sum + e.amount, 0);
  const remaining = rabAmount - totalOut;
  const absorptionPct =
    rabAmount > 0 ? Math.min(999, Math.round((totalOut / rabAmount) * 100)) : 0;
  const isOverBudget = remaining < 0;

  async function handleFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    setCompressError(null);
    if (!file) {
      setCompressed(null);
      return;
    }

    setCompressing(true);
    try {
      const result = await compressImageToWebp(file);
      if (compressed?.previewUrl) {
        URL.revokeObjectURL(compressed.previewUrl);
      }
      setCompressed(result);
    } catch (err) {
      setCompressed(null);
      setCompressError(
        err instanceof Error ? err.message : "Gagal mengompresi foto struk.",
      );
    } finally {
      setCompressing(false);
    }
  }

  function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setFormFeedback(null);

    if (entryType === "OUT" && !compressed?.file) {
      setFormFeedback({
        ok: false,
        error:
          "Transaksi pengeluaran (OUT) wajib melampirkan foto struk/kuitansi.",
      });
      return;
    }

    const fd = new FormData();
    fd.set("programId", programId);
    fd.set("type", entryType);
    fd.set("amount", amount);
    fd.set("note", note);
    if (compressed?.file) {
      fd.set("receipt", compressed.file);
    }

    startSubmit(async () => {
      const res = await createLedgerEntryAction({ ok: true }, fd);
      setFormFeedback(res);
      if (res.ok) {
        setAmount("");
        setNote("");
        if (compressed?.previewUrl) {
          URL.revokeObjectURL(compressed.previewUrl);
        }
        setCompressed(null);
        if (fileInputRef.current) fileInputRef.current.value = "";
      }
    });
  }

  function handleVerify(entryId: string) {
    const fd = new FormData();
    fd.set("entryId", entryId);
    startVerify(async () => {
      const res = await verifyLedgerEntryAction(fd);
      setFormFeedback(res);
    });
  }

  return (
    <div className="flex flex-col gap-5">
      <div className="grid gap-3.5 sm:grid-cols-3">
        <Card className="p-4 sm:p-5">
          <p className="text-xs font-semibold text-muted">RAB Disetujui</p>
          <p className="mt-1.5 font-display text-2xl font-extrabold text-ink tabular-nums">
            {formatRupiah(rabAmount)}
          </p>
          {totalIn > 0 && (
            <div className="mt-2">
              <Badge variant="sky" mono>
                Dana masuk: {formatRupiah(totalIn)}
              </Badge>
            </div>
          )}
        </Card>

        <Card variant={isOverBudget ? "coral" : "mint"} className="p-4 sm:p-5">
          <p
            className={cn(
              "text-xs font-semibold",
              isOverBudget ? "text-coral-dark" : "text-mint-dark",
            )}
          >
            Terpakai (OUT)
          </p>
          <p
            className={cn(
              "mt-1.5 font-display text-2xl font-extrabold tabular-nums",
              isOverBudget ? "text-coral-dark" : "text-mint-dark",
            )}
          >
            {formatRupiah(totalOut)}
          </p>
        </Card>

        <Card className="p-4 sm:p-5">
          <p className="text-xs font-semibold text-muted">Sisa Saldo RAB</p>
          <p
            className={cn(
              "mt-1.5 font-display text-2xl font-extrabold tabular-nums",
              isOverBudget ? "text-coral-dark" : "text-ink",
            )}
          >
            {formatRupiah(remaining)}
          </p>
        </Card>
      </div>

      <Card className="p-4 sm:p-5">
        <div className="flex items-center justify-between gap-2 text-xs font-semibold">
          <span className="text-ink-2">Penyerapan anggaran</span>
          <span
            className={cn(
              "tabular-nums",
              isOverBudget ? "text-coral-dark" : "text-mint-dark",
            )}
          >
            {absorptionPct}%
          </span>
        </div>
        <div className="mt-2.5">
          <ShimmerProgress
            value={Math.min(100, absorptionPct)}
            variant={isOverBudget ? "coral" : "mint"}
            size="lg"
            label="Penyerapan anggaran proker"
          />
        </div>
      </Card>

      <div className="grid gap-5 lg:grid-cols-12">
        {canRecord && (
          <Card className="lg:col-span-5">
            <CardHeader>
              <CardTitle>Catat Transaksi Kas</CardTitle>
              <CardDescription>
                Pengeluaran (OUT) wajib melampirkan foto struk yang dikompresi
                otomatis ke WebP (~150–250 KB) di browser.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <form onSubmit={handleSubmit} className="flex flex-col gap-4">
                <div
                  role="tablist"
                  aria-label="Jenis transaksi kas"
                  className="grid grid-cols-2 gap-1 rounded-2xl border border-hair bg-canvas p-1"
                >
                  <button
                    type="button"
                    role="tab"
                    aria-selected={entryType === "OUT"}
                    onClick={() => setEntryType("OUT")}
                    className={cn(
                      "min-h-[42px] cursor-pointer rounded-xl text-xs font-semibold transition-all duration-[180ms]",
                      entryType === "OUT"
                        ? "bg-ink text-white shadow-[var(--shadow-sm)]"
                        : "text-ink-2 hover:bg-paper",
                    )}
                  >
                    Pengeluaran (OUT)
                  </button>
                  <button
                    type="button"
                    role="tab"
                    aria-selected={entryType === "IN"}
                    onClick={() => setEntryType("IN")}
                    className={cn(
                      "min-h-[42px] cursor-pointer rounded-xl text-xs font-semibold transition-all duration-[180ms]",
                      entryType === "IN"
                        ? "bg-mint-dark text-white shadow-[var(--shadow-sm)]"
                        : "text-ink-2 hover:bg-paper",
                    )}
                  >
                    Pemasukan (IN)
                  </button>
                </div>

                <Input
                  type="number"
                  label="Nominal (Rp)"
                  placeholder="Contoh: 150000"
                  min={1}
                  step={500}
                  mono
                  required
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                />

                <Input
                  type="text"
                  label="Uraian Transaksi"
                  placeholder={
                    entryType === "OUT"
                      ? "Contoh: Cetak Banner & Piala"
                      : "Contoh: Dana Kesiswaan Sekolah"
                  }
                  required
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                />

                <div className="flex flex-col gap-2">
                  <label className="text-xs font-semibold text-ink">
                    Foto Struk / Kuitansi
                    {entryType === "OUT" ? (
                      <span className="ml-0.5 text-coral">*</span>
                    ) : (
                      <span className="ml-1 font-normal text-muted">
                        (Opsional)
                      </span>
                    )}
                  </label>
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/*"
                    onChange={handleFileChange}
                    className="block w-full cursor-pointer rounded-xl border border-hair bg-paper p-2 text-xs text-ink file:mr-3 file:min-h-[34px] file:cursor-pointer file:rounded-lg file:border-0 file:bg-indigo-soft file:px-3 file:text-xs file:font-semibold file:text-indigo-dark hover:border-wire-line"
                  />

                  {compressing && (
                    <p className="text-xs font-medium text-indigo-dark">
                      Mengompresi gambar ke WebP hemat kuota…
                    </p>
                  )}

                  {compressError && (
                    <p role="alert" className="text-xs font-medium text-coral-dark">
                      {compressError}
                    </p>
                  )}

                  {compressed && (
                    <div className="flex items-center gap-3 rounded-2xl border border-mint/30 bg-mint-soft p-3">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={compressed.previewUrl}
                        alt="Pratinjau struk WebP"
                        className="h-14 w-14 shrink-0 rounded-xl border border-mint/30 object-cover"
                      />
                      <div className="min-w-0 text-xs text-mint-dark">
                        <p className="font-semibold">Siap diunggah (WebP)</p>
                        <p className="font-mono text-[11px] tabular-nums">
                          {formatBytesCompact(compressed.originalBytes)} →{" "}
                          {formatBytesCompact(compressed.compressedBytes)} (
                          {compressed.width}×{compressed.height}px)
                        </p>
                      </div>
                    </div>
                  )}
                </div>

                {formFeedback?.error && (
                  <p role="alert" className="text-xs font-medium text-coral-dark">
                    {formFeedback.error}
                  </p>
                )}
                {formFeedback?.message && (
                  <p role="status" className="text-xs font-medium text-mint-dark">
                    {formFeedback.message}
                  </p>
                )}

                <Button
                  type="submit"
                  variant="primary"
                  fullWidth
                  loading={isSubmitting || compressing}
                >
                  {entryType === "OUT"
                    ? "+ Catat Pengeluaran & Struk"
                    : "+ Catat Pemasukan"}
                </Button>
              </form>
            </CardContent>
          </Card>
        )}

        <Card className={canRecord ? "lg:col-span-7" : "lg:col-span-12"}>
          <CardHeader>
            <CardTitle>Riwayat Buku Kas ({entries.length})</CardTitle>
            <CardDescription>
              Semua bukti struk disimpan di direktori privat (hanya dapat
              diakses pengguna login).
            </CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col gap-3">
            {entries.length === 0 ? (
              <p className="rounded-2xl border border-dashed border-wire-line bg-canvas py-8 text-center text-sm text-muted">
                Belum ada transaksi kas pada program kerja ini.
              </p>
            ) : (
              entries.map((entry) => (
                <div
                  key={entry.id}
                  className="rounded-2xl border border-hair bg-paper p-4 shadow-[var(--shadow-sm)]"
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="min-w-0 flex-1">
                      <p className="font-display text-sm font-bold text-ink">
                        <span
                          className={cn(
                            "mr-1.5 tabular-nums",
                            entry.type === "IN" ? "text-mint-dark" : "text-ink",
                          )}
                        >
                          {entry.type === "IN" ? "+" : "-"}{" "}
                          {formatRupiah(entry.amount)}
                        </span>
                        · {entry.note}
                      </p>
                      <p className="mt-0.5 text-xs text-muted">
                        Diunggah: {entry.creatorName} ·{" "}
                        {formatDateTimeId(entry.createdAtIso)}
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5">
                      <Badge variant={entry.type === "IN" ? "mint" : "default"}>
                        {entry.type === "IN" ? "Masuk" : "Keluar"}
                      </Badge>
                      {entry.receiptKey && (
                        <a
                          href={`/api/storage/receipts/${entry.receiptKey}`}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex min-h-[26px] items-center rounded-full bg-mint-soft px-2.5 text-[11px] font-semibold text-mint-dark transition-colors hover:bg-mint-dark hover:text-white"
                        >
                          Struk WebP
                        </a>
                      )}
                    </div>
                  </div>

                  <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-hair/70 pt-2.5 text-[11px] text-muted">
                    {entry.verifierName ? (
                      <Badge variant="mint">
                        Terverifikasi: {entry.verifierName}
                      </Badge>
                    ) : (
                      <span>Menunggu verifikasi Bendahara / Pembina</span>
                    )}

                    {canVerify && !entry.verifierName && (
                      <Button
                        size="sm"
                        variant="outline"
                        loading={isVerifying}
                        onClick={() => handleVerify(entry.id)}
                      >
                        Verifikasi
                      </Button>
                    )}
                  </div>
                </div>
              ))
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
