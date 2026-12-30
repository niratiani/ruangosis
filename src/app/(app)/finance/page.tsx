import Link from "next/link";
import { desc, eq, inArray } from "drizzle-orm";
import { redirect } from "next/navigation";
import { Badge, Card, ShimmerProgress } from "@/components/ui";
import { db } from "@/db";
import { financeLedger, programs } from "@/db/schema";
import { getSession } from "@/lib/auth";
import { getDivisionsForPeriod, getSchoolContext } from "@/lib/queries";
import { cn, formatRupiah, getSekbidBadgeVariant } from "@/lib/utils";

export const dynamic = "force-dynamic";

export default async function FinanceSummaryPage() {
  const [session, school] = await Promise.all([
    getSession(),
    getSchoolContext(),
  ]);

  if (!session) {
    redirect("/login?next=/finance");
  }

  const periodId = school.activePeriod?.id;
  const periodLabel = school.activePeriod?.label ?? "2026/2027";

  if (!school.dbConnected || !periodId) {
    return (
      <div className="flex flex-col gap-2">
        <h1 className="font-display text-2xl font-extrabold text-ink">
          Buku Kas &amp; RAB
        </h1>
        <p className="text-sm text-muted">
          Database belum terhubung atau belum ada periode aktif.
        </p>
      </div>
    );
  }

  const [divisionList, periodPrograms] = await Promise.all([
    getDivisionsForPeriod(periodId),
    db
      .select({
        id: programs.id,
        title: programs.title,
        divisionId: programs.divisionId,
        rabAmount: programs.rabAmount,
        status: programs.status,
      })
      .from(programs)
      .where(eq(programs.periodId, periodId))
      .orderBy(desc(programs.createdAt)),
  ]);

  const activePrograms = periodPrograms.filter((p) => p.status !== "CANCELLED");
  const programIds = activePrograms.map((p) => p.id);

  const allLedger =
    programIds.length > 0
      ? await db
          .select()
          .from(financeLedger)
          .where(inArray(financeLedger.programId, programIds))
      : [];

  const divisionMap = new Map(divisionList.map((d) => [d.id, d]));

  const totalRab = activePrograms.reduce((s, p) => s + p.rabAmount, 0);
  const totalOut = allLedger
    .filter((r) => r.type === "OUT")
    .reduce((s, r) => s + r.amount, 0);
  const totalIn = allLedger
    .filter((r) => r.type === "IN")
    .reduce((s, r) => s + r.amount, 0);
  const totalRemaining = totalRab - totalOut;
  const totalPct =
    totalRab > 0 ? Math.min(999, Math.round((totalOut / totalRab) * 100)) : 0;

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-indigo-dark">
            Transparansi Keuangan
          </p>
          <h1 className="mt-0.5 font-display text-2xl font-extrabold tracking-tight text-ink sm:text-3xl">
            Buku Kas &amp; RAB
          </h1>
          <p className="mt-1 text-sm text-muted">
            Ringkasan penyerapan anggaran seluruh program kerja aktif periode{" "}
            {periodLabel}.
          </p>
        </div>
        <Badge variant="indigo" mono>
          Periode {periodLabel}
        </Badge>
      </div>

      {/* Ringkasan Global Periode */}
      <div className="grid gap-3.5 sm:grid-cols-3">
        <Card className="p-4 sm:p-5">
          <p className="text-xs font-semibold text-muted">
            Total RAB Disetujui
          </p>
          <p className="mt-1.5 font-display text-2xl font-extrabold text-ink tabular-nums">
            {formatRupiah(totalRab)}
          </p>
          {totalIn > 0 && (
            <div className="mt-2">
              <Badge variant="sky" mono>
                Masuk: {formatRupiah(totalIn)}
              </Badge>
            </div>
          )}
        </Card>
        <Card variant="mint" className="p-4 sm:p-5">
          <p className="text-xs font-semibold text-mint-dark">
            Total Realisasi (OUT)
          </p>
          <p className="mt-1.5 font-display text-2xl font-extrabold text-mint-dark tabular-nums">
            {formatRupiah(totalOut)}
          </p>
          <div className="mt-2">
            <Badge variant="mint" mono>
              {totalPct}% terserap
            </Badge>
          </div>
        </Card>
        <Card variant={totalRemaining < 0 ? "coral" : "default"} className="p-4 sm:p-5">
          <p
            className={cn(
              "text-xs font-semibold",
              totalRemaining < 0 ? "text-coral-dark" : "text-muted",
            )}
          >
            Sisa Saldo RAB
          </p>
          <p
            className={cn(
              "mt-1.5 font-display text-2xl font-extrabold tabular-nums",
              totalRemaining < 0 ? "text-coral-dark" : "text-ink",
            )}
          >
            {formatRupiah(totalRemaining)}
          </p>
        </Card>
      </div>

      <Card className="p-4 sm:p-5">
        <div className="flex items-center justify-between text-xs font-semibold">
          <span className="text-ink-2">Penyerapan anggaran periode</span>
          <span
            className={cn(
              "tabular-nums",
              totalRemaining < 0 ? "text-coral-dark" : "text-mint-dark",
            )}
          >
            {totalPct}%
          </span>
        </div>
        <div className="mt-2.5">
          <ShimmerProgress
            value={Math.min(100, totalPct)}
            variant={totalRemaining < 0 ? "coral" : "mint"}
            size="lg"
            label="Penyerapan anggaran periode"
          />
        </div>
      </Card>

      {/* Daftar Buku Kas per Proker */}
      {activePrograms.length === 0 ? (
        <Card variant="canvas" className="py-12 text-center">
          <p className="font-display text-base font-bold text-ink">
            Belum ada program kerja aktif
          </p>
          <p className="mt-1 text-sm text-muted">
            Buat program kerja di menu Proker terlebih dahulu untuk mulai
            mencatat buku kas.
          </p>
        </Card>
      ) : (
        <div className="grid gap-3.5 md:grid-cols-2">
          {activePrograms.map((prog) => {
            const pRows = allLedger.filter((r) => r.programId === prog.id);
            const pOut = pRows
              .filter((r) => r.type === "OUT")
              .reduce((s, r) => s + r.amount, 0);
            const pRemaining = prog.rabAmount - pOut;
            const pPct =
              prog.rabAmount > 0
                ? Math.min(999, Math.round((pOut / prog.rabAmount) * 100))
                : 0;
            const div = divisionMap.get(prog.divisionId);

            return (
              <Link
                key={prog.id}
                href={`/programs/${prog.id}/finance`}
                className="group bento-card bento-card-hover block p-4 sm:p-5"
              >
                <div className="flex items-center justify-between gap-2">
                  <Badge variant={getSekbidBadgeVariant(div?.code)}>
                    {div?.code ?? "OSIS"}
                  </Badge>
                  <span className="text-xs font-medium text-muted tabular-nums">
                    {pRows.length} transaksi
                  </span>
                </div>
                <h2 className="mt-2.5 font-display text-base font-bold text-ink transition-colors group-hover:text-indigo">
                  {prog.title}
                </h2>
                <div className="mt-3 grid grid-cols-3 gap-2 border-t border-hair/70 pt-3 text-xs tabular-nums">
                  <div>
                    <span className="block text-[11px] font-medium text-muted">
                      RAB
                    </span>
                    <span className="font-semibold text-ink">
                      {formatRupiah(prog.rabAmount)}
                    </span>
                  </div>
                  <div>
                    <span className="block text-[11px] font-medium text-muted">
                      Terpakai
                    </span>
                    <span className="font-semibold text-mint-dark">
                      {formatRupiah(pOut)}
                    </span>
                  </div>
                  <div>
                    <span className="block text-[11px] font-medium text-muted">
                      Sisa
                    </span>
                    <span
                      className={cn(
                        "font-semibold",
                        pRemaining < 0 ? "text-coral-dark" : "text-ink",
                      )}
                    >
                      {formatRupiah(pRemaining)}
                    </span>
                  </div>
                </div>
                <div className="mt-3">
                  <ShimmerProgress
                    value={Math.min(100, pPct)}
                    variant={pRemaining < 0 ? "coral" : "mint"}
                    size="sm"
                    label={`Penyerapan ${prog.title}`}
                  />
                </div>
              </Link>
            );
          })}
        </div>
      )}
    </div>
  );
}
