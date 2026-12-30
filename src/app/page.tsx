import Link from "next/link";
import { LiveDot } from "@/components/ui";
import { getSchoolContext } from "@/lib/queries";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const school = await getSchoolContext();
  const periodLabel = school.activePeriod?.label ?? "2026/2027";

  return (
    <main className="mx-auto flex min-h-screen max-w-4xl flex-col items-center justify-center px-4 py-12 sm:px-6">
      <section className="grid w-full gap-8 rounded-[28px] bento-banner-gradient p-7 text-white sm:p-11 md:grid-cols-[1.25fr_0.75fr] md:items-center">
        <div>
          <span className="inline-flex items-center gap-2 rounded-full border border-white/20 bg-white/12 px-3.5 py-1.5 text-xs font-semibold text-indigo-100 backdrop-blur-xs">
            <LiveDot tone="mint" />
            Periode Aktif {periodLabel}
          </span>
          <h1 className="mt-4 font-display text-4xl font-extrabold leading-[1.06] tracking-tight text-white sm:text-5xl">
            RuangOSIS
          </h1>
          <p className="mt-2 font-display text-lg font-bold text-indigo-200">
            {school.settings.schoolName}
          </p>
          <p className="mt-3 max-w-lg text-sm leading-relaxed text-slate-300 sm:text-[15px]">
            Satu ruang kerja terpadu untuk Visi-Misi, Program Kerja lintas
            Sekbid, Rapat &amp; Notulensi QR, Buku Kas, Persuratan, dan
            Regenerasi pengurus.
          </p>

          <div className="mt-6 flex flex-col gap-3 sm:flex-row">
            <Link
              href="/login"
              className="tactile-press inline-flex min-h-[48px] items-center justify-center rounded-[14px] bg-indigo px-6 text-sm font-semibold text-white shadow-[var(--shadow-indigo)] hover:bg-[#6366f1]"
            >
              Masuk ke RuangOSIS
            </Link>
            <Link
              href="/login?tab=invite"
              className="tactile-press inline-flex min-h-[48px] items-center justify-center rounded-[14px] border border-white/20 bg-white/10 px-6 text-sm font-semibold text-white backdrop-blur-xs hover:bg-white/18"
            >
              Gabung via Kode Undangan
            </Link>
          </div>
        </div>

        <div className="flex flex-col gap-3 rounded-[20px] border border-white/14 bg-white/8 p-5 backdrop-blur-xs">
          <div className="flex items-center justify-between border-b border-white/12 pb-3 text-sm text-slate-200">
            <span>Jenjang</span>
            <strong className="font-display text-base font-bold text-white">
              {school.settings.schoolType}
            </strong>
          </div>
          <div className="flex items-center justify-between border-b border-white/12 pb-3 text-sm text-slate-200">
            <span>Sekbid Aktif</span>
            <strong className="font-display text-base font-bold text-white tabular-nums">
              {school.activeDivisionCount} Bidang
            </strong>
          </div>
          <div className="flex items-center justify-between text-sm text-slate-200">
            <span>Periode</span>
            <strong className="font-display text-base font-bold text-white tabular-nums">
              {periodLabel}
            </strong>
          </div>
        </div>
      </section>
    </main>
  );
}
