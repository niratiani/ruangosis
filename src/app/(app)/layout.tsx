import Link from "next/link";
import { BottomNav, Sidebar } from "@/components/ui";
import { getSession } from "@/lib/auth";
import { getSchoolContext } from "@/lib/queries";
import { logoutAction } from "./actions";

export default async function AppShellLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const [session, school] = await Promise.all([
    getSession(),
    getSchoolContext(),
  ]);

  const schoolName = school.settings.schoolName;
  const periodLabel = school.activePeriod?.label ?? "2026/2027";

  return (
    <div className="flex min-h-screen bg-canvas text-ink">
      <Sidebar
        schoolName={schoolName}
        periodLabel={periodLabel}
        userName={session?.fullName}
        userRole={session?.role}
        onLogoutAction={session ? logoutAction : undefined}
      />

      <div className="flex min-w-0 flex-1 flex-col">
        {/* Header ringkas khusus mobile */}
        <header className="sticky top-0 z-30 flex items-center justify-between gap-3 border-b border-hair/80 bg-canvas/88 px-4 py-3 backdrop-blur-md lg:hidden">
          <div className="flex min-w-0 items-center gap-2.5">
            <div
              aria-hidden="true"
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bento-hero-gradient font-display text-xs font-extrabold text-white"
            >
              RO
            </div>
            <div className="min-w-0">
              <p className="text-[10px] font-semibold uppercase tracking-wider text-indigo-dark">
                RuangOSIS
              </p>
              <p className="truncate font-display text-sm font-bold leading-tight text-ink">
                {schoolName}
              </p>
            </div>
          </div>
          <div className="flex shrink-0 items-center gap-2">
            <span className="inline-flex items-center rounded-full border border-hair bg-paper px-3 py-1 font-mono text-[11px] font-semibold tabular-nums text-indigo-dark shadow-[var(--shadow-sm)]">
              {periodLabel}
            </span>
            {!session && (
              <Link
                href="/login"
                className="inline-flex min-h-[36px] items-center rounded-xl bg-indigo px-3 text-xs font-semibold text-white shadow-[var(--shadow-indigo)] transition-transform active:scale-[0.97]"
              >
                Masuk
              </Link>
            )}
          </div>
        </header>

        <main className="mx-auto w-full max-w-6xl flex-1 px-4 pt-5 pb-28 sm:px-6 lg:px-8 lg:py-8">
          {!school.dbConnected && (
            <div
              role="status"
              className="mb-5 rounded-2xl border border-[#c7d2fe] bg-indigo-soft px-4 py-3 text-xs leading-relaxed text-indigo-dark shadow-[var(--shadow-sm)]"
            >
              <strong className="font-semibold">Database belum terhubung.</strong>{" "}
              Pastikan <code className="font-mono">DATABASE_URL</code> di file{" "}
              <code className="font-mono">.env</code> sudah aktif dan migrasi +
              seed telah dijalankan.
            </div>
          )}
          {children}
        </main>

        <BottomNav />
      </div>
    </div>
  );
}
