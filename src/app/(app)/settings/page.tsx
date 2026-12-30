import Link from "next/link";
import { redirect } from "next/navigation";
import {
  Badge,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui";
import { getSession } from "@/lib/auth";
import { getDivisionsForPeriod, getSchoolContext } from "@/lib/queries";
import { formatRoleLabel } from "@/lib/utils";
import { SettingsClient } from "./SettingsClient";

export default async function SettingsPage() {
  const [session, school] = await Promise.all([
    getSession(),
    getSchoolContext(),
  ]);

  if (!session) {
    redirect("/login?next=/settings");
  }

  const canManage = session.role === "PEMBINA" || session.role === "BPH";

  if (!canManage) {
    return (
      <Card className="max-w-xl p-6">
        <CardHeader>
          <div className="flex items-center justify-between gap-2">
            <CardTitle>Akses Terbatas</CardTitle>
            <Badge variant="coral">403 Forbidden</Badge>
          </div>
          <CardDescription>
            Halaman Pengaturan Sekolah hanya dapat diakses oleh peran{" "}
            <strong className="text-ink">Pembina OSIS</strong> atau{" "}
            <strong className="text-ink">BPH</strong>.
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          <p className="text-sm text-ink-2">
            Akun Anda saat ini masuk sebagai{" "}
            <Badge variant="indigo">{formatRoleLabel(session.role)}</Badge>.
            Hubungi Pembina atau Ketua OSIS apabila memerlukan perubahan daftar
            Sekbid, format nomor surat, atau kode undangan divisi.
          </p>
          <div>
            <Link
              href="/dashboard"
              className="tactile-press inline-flex min-h-[44px] items-center justify-center rounded-[14px] border border-hair bg-paper px-4 text-sm font-semibold text-ink shadow-[var(--shadow-sm)] hover:bg-indigo-soft hover:text-indigo-dark"
            >
              Kembali ke Beranda
            </Link>
          </div>
        </CardContent>
      </Card>
    );
  }

  const periodId = school.activePeriod?.id;
  const divisionList =
    school.dbConnected && periodId ? await getDivisionsForPeriod(periodId) : [];

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-indigo-dark">
            Konfigurasi Dinamis
          </p>
          <h1 className="mt-0.5 font-display text-2xl font-extrabold tracking-tight text-ink sm:text-3xl">
            Pengaturan Sekolah
          </h1>
          <p className="mt-1 text-sm text-muted">
            Kelola identitas sekolah, struktur Seksi Bidang, format penomoran
            surat, alur persetujuan, dan kode undangan divisi.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Badge variant="indigo" mono>
            Periode {school.activePeriod?.label ?? "2026/2027"}
          </Badge>
          <Badge variant="mint">{formatRoleLabel(session.role)}</Badge>
          {session.role === "PEMBINA" && (
            <Link
              href="/settings/periods/regenerate"
              className="tactile-press inline-flex min-h-[36px] items-center rounded-xl border border-hair bg-paper px-3 text-xs font-semibold text-ink shadow-[var(--shadow-sm)] hover:border-indigo/40 hover:bg-indigo-soft hover:text-indigo-dark"
            >
              Arsip &amp; Regenerasi →
            </Link>
          )}
        </div>
      </div>

      <SettingsClient
        settings={{
          schoolName: school.settings.schoolName,
          npsn: school.settings.npsn,
          schoolType: school.settings.schoolType,
          logoUrl: school.settings.logoUrl,
          letterFormat: school.settings.letterFormat,
          approvalStepsJson: Array.isArray(school.settings.approvalStepsJson)
            ? school.settings.approvalStepsJson
            : ["BPH", "MPK", "PEMBINA"],
        }}
        periodLabel={school.activePeriod?.label ?? "2026/2027"}
        divisions={divisionList}
      />
    </div>
  );
}
