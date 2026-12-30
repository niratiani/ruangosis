"use client";

import { useActionState, useState } from "react";
import Link from "next/link";
import { motion } from "framer-motion";
import { Badge, Button, Card, Input, SPRING_EASE } from "@/components/ui";
import { cn } from "@/lib/utils";
import {
  joinWithInviteAction,
  loginAction,
  type AuthFormState,
} from "./actions";

export interface LoginFormProps {
  schoolName: string;
  schoolType: string;
  periodLabel: string;
  activeDivisionCount: number;
  dbConnected: boolean;
  initialTab?: "login" | "invite";
  initialInviteCode?: string;
  nextPath?: string;
}

const initialState: AuthFormState = { ok: true };

export function LoginForm({
  schoolName,
  schoolType,
  periodLabel,
  activeDivisionCount,
  dbConnected,
  initialTab = "login",
  initialInviteCode = "",
  nextPath = "/dashboard",
}: LoginFormProps) {
  const [tab, setTab] = useState<"login" | "invite">(initialTab);
  const [loginState, submitLogin, isLoginPending] = useActionState(
    loginAction,
    initialState,
  );
  const [inviteState, submitInvite, isInvitePending] = useActionState(
    joinWithInviteAction,
    initialState,
  );

  const schoolTypeLabel =
    schoolType === "SMK" ? "SMK" : schoolType === "MA" ? "MA" : "SMA";

  return (
    <motion.div
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.25, ease: SPRING_EASE }}
      className="flex w-full max-w-md flex-col gap-5"
    >
      {/* Header Identitas Sekolah */}
      <div className="flex flex-col items-center gap-2 text-center">
        <div
          aria-hidden="true"
          className="flex h-12 w-12 items-center justify-center rounded-2xl bento-hero-gradient font-display text-lg font-extrabold text-white"
        >
          RO
        </div>
        <span className="text-xs font-semibold uppercase tracking-wider text-indigo-dark">
          RuangOSIS
        </span>
        <h1 className="font-display text-2xl font-extrabold leading-tight tracking-tight text-ink sm:text-3xl">
          {schoolName}
        </h1>
        <p className="text-sm text-muted">
          Satu ruang kerja terpadu untuk pengurus OSIS, MPK, dan Pembina.
        </p>
      </div>

      {/* Ringkasan Konfigurasi Aktif */}
      <div className="flex items-center justify-between gap-3 rounded-2xl bento-hero-gradient px-4 py-3.5 text-white">
        <div>
          <p className="font-display text-sm font-bold text-white">
            Konfigurasi Aktif
          </p>
          <p className="mt-0.5 text-xs text-indigo-100 tabular-nums">
            {schoolTypeLabel} · {activeDivisionCount} Seksi Bidang aktif
          </p>
        </div>
        <Badge variant="onDark" mono>
          {periodLabel}
        </Badge>
      </div>

      {!dbConnected && (
        <div
          role="status"
          className="rounded-2xl border border-amber-border bg-amber-soft px-4 py-3 text-xs leading-relaxed text-amber-dark"
        >
          <strong className="font-semibold">Mode Pratinjau UI:</strong> Database
          PostgreSQL belum terhubung, sehingga profil sekolah sementara
          menampilkan nilai bawaan.
        </div>
      )}

      {/* Pill Tab Switcher */}
      <div
        role="tablist"
        aria-label="Pilih metode akses RuangOSIS"
        className="grid grid-cols-2 gap-1 rounded-2xl border border-hair bg-paper p-1.5 shadow-[var(--shadow-sm)]"
      >
        {(
          [
            { key: "login", label: "Masuk Akun" },
            { key: "invite", label: "Kode Undangan" },
          ] as const
        ).map((item) => {
          const active = tab === item.key;
          return (
            <button
              key={item.key}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setTab(item.key)}
              className={cn(
                "relative min-h-[42px] cursor-pointer rounded-xl px-3 text-xs font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-indigo sm:text-sm",
                active ? "text-indigo-dark" : "text-muted hover:text-ink",
              )}
            >
              {active && (
                <motion.span
                  layoutId="login-tab-pill"
                  transition={{ duration: 0.22, ease: SPRING_EASE }}
                  aria-hidden="true"
                  className="absolute inset-0 rounded-xl bg-indigo-soft"
                />
              )}
              <span className="relative z-10">{item.label}</span>
            </button>
          );
        })}
      </div>

      {/* Form Panel */}
      <Card className="p-5 sm:p-6 shadow-[var(--shadow-md)]">
        {tab === "login" ? (
          <form action={submitLogin} className="flex flex-col gap-4" noValidate>
            <input type="hidden" name="next" value={nextPath} />

            <Input
              name="email"
              type="email"
              label="Email Sekolah / Pribadi"
              placeholder="nama@sman1sagaranten.sch.id"
              autoComplete="email"
              required
              error={loginState.fieldErrors?.email}
            />

            <Input
              name="password"
              type="password"
              label="Kata Sandi"
              placeholder="Masukkan kata sandi"
              autoComplete="current-password"
              required
              error={loginState.fieldErrors?.password}
            />

            {loginState.error && (
              <div
                role="alert"
                className="rounded-xl border border-coral/30 bg-coral-soft px-3.5 py-2.5 text-xs font-medium text-coral-dark"
              >
                {loginState.error}
              </div>
            )}

            <Button
              type="submit"
              variant="primary"
              fullWidth
              loading={isLoginPending}
            >
              Masuk ke RuangOSIS
            </Button>

            <Button
              type="button"
              variant="outline"
              fullWidth
              onClick={() => setTab("invite")}
            >
              Gabung via Kode Undangan Divisi
            </Button>
          </form>
        ) : (
          <form action={submitInvite} className="flex flex-col gap-4" noValidate>
            <div className="rounded-xl border border-mint/25 bg-mint-soft px-3.5 py-2.5 text-xs leading-relaxed text-mint-dark">
              Masukkan <strong>Kode Undangan Divisi</strong> yang dibagikan oleh
              Pembina atau BPH untuk bergabung ke periode {periodLabel}.
            </div>

            <Input
              name="inviteCode"
              type="text"
              label="Kode Undangan Divisi"
              placeholder="ROS.xxxxx.xxxxx"
              defaultValue={initialInviteCode}
              mono
              required
              autoComplete="off"
              error={inviteState.fieldErrors?.inviteCode}
            />

            <Input
              name="fullName"
              type="text"
              label="Nama Lengkap"
              placeholder="Contoh: Aulia Rahma"
              autoComplete="name"
              required
              error={inviteState.fieldErrors?.fullName}
            />

            <Input
              name="email"
              type="email"
              label="Email Aktif"
              placeholder="nama@sman1sagaranten.sch.id"
              autoComplete="email"
              required
              error={inviteState.fieldErrors?.email}
            />

            <Input
              name="phoneWa"
              type="tel"
              label="Nomor WhatsApp (Opsional)"
              placeholder="0812xxxxxxxx"
              autoComplete="tel"
              error={inviteState.fieldErrors?.phoneWa}
            />

            <Input
              name="password"
              type="password"
              label="Buat Kata Sandi"
              placeholder="Minimal 8 karakter"
              autoComplete="new-password"
              required
              hint="Gunakan kombinasi huruf dan angka minimal 8 karakter."
              error={inviteState.fieldErrors?.password}
            />

            {inviteState.error && (
              <div
                role="alert"
                className="rounded-xl border border-coral/30 bg-coral-soft px-3.5 py-2.5 text-xs font-medium text-coral-dark"
              >
                {inviteState.error}
              </div>
            )}

            <Button
              type="submit"
              variant="mint"
              fullWidth
              loading={isInvitePending}
            >
              Verifikasi Kode &amp; Gabung
            </Button>

            <Button
              type="button"
              variant="outline"
              fullWidth
              onClick={() => setTab("login")}
            >
              Sudah punya akun? Kembali ke Masuk
            </Button>
          </form>
        )}
      </Card>

      <p className="text-center text-xs text-muted">
        Admin atau Pembina? Masuk terlebih dahulu untuk membuka{" "}
        <Link
          href="/settings"
          className="font-semibold text-indigo-dark underline underline-offset-2 hover:text-ink"
        >
          Pengaturan Sekolah &amp; Divisi
        </Link>
        .
      </p>
    </motion.div>
  );
}
