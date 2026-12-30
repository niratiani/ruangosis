"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { motion } from "framer-motion";
import {
  cn,
  formatRoleLabel,
  getAvatarGradient,
  getUserInitials,
} from "@/lib/utils";
import { Badge } from "./Badge";
import {
  CalendarIcon,
  DocumentsIcon,
  FinanceIcon,
  HomeIcon,
  LogoutIcon,
  MeetingsIcon,
  ProgramsIcon,
  SettingsIcon,
} from "./icons";
import { SPRING_EASE } from "./MotionPrimitives";

export interface SidebarProps {
  schoolName: string;
  periodLabel: string;
  userName?: string;
  userRole?: string;
  onLogoutAction?: () => Promise<void>;
  className?: string;
}

const NAV_ITEMS = [
  { label: "Beranda & Misi", href: "/dashboard", icon: HomeIcon },
  { label: "Program Kerja", href: "/programs", icon: ProgramsIcon },
  { label: "Kalender Sekolah", href: "/calendar", icon: CalendarIcon },
  { label: "Rapat & Notulensi", href: "/meetings", icon: MeetingsIcon },
  { label: "Buku Kas & RAB", href: "/finance", icon: FinanceIcon },
  { label: "Surat & LPJ", href: "/documents", icon: DocumentsIcon },
  {
    label: "Pengaturan Sekolah",
    href: "/settings",
    icon: SettingsIcon,
    adminOnly: true,
  },
] as const;

/**
 * Bilah samping navigasi desktop bergaya Soft Bento yang bersih & ramah mata.
 */
export function Sidebar({
  schoolName,
  periodLabel,
  userName,
  userRole,
  onLogoutAction,
  className,
}: SidebarProps) {
  const pathname = usePathname();
  const isSettingsRole = userRole === "PEMBINA" || userRole === "BPH";

  return (
    <aside
      aria-label="Navigasi utama desktop"
      className={cn(
        "hidden lg:sticky lg:top-0 lg:flex lg:h-screen lg:w-68 lg:shrink-0 lg:flex-col lg:border-r lg:border-hair lg:bg-paper",
        className,
      )}
    >
      {/* Brand & Sekolah Aktif */}
      <div className="px-5 pt-5 pb-4">
        <div className="flex items-center gap-3">
          <div
            aria-hidden="true"
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[14px] bento-hero-gradient font-display text-sm font-extrabold text-white"
          >
            RO
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <span className="font-display text-sm font-extrabold tracking-tight text-ink">
                RuangOSIS
              </span>
            </div>
            <p className="truncate text-xs font-medium text-muted">
              {schoolName}
            </p>
          </div>
        </div>
        <div className="mt-3.5 flex items-center justify-between rounded-xl bg-canvas px-3 py-2 border border-hair/70">
          <span className="text-[11px] font-medium text-muted">Periode Aktif</span>
          <Badge variant="indigo" mono>
            {periodLabel}
          </Badge>
        </div>
      </div>

      {/* Daftar Menu */}
      <nav className="flex flex-1 flex-col gap-1 overflow-y-auto px-3 py-2">
        <p className="px-3 pb-1 text-[11px] font-semibold uppercase tracking-wider text-muted/80">
          Navigasi
        </p>
        {NAV_ITEMS.map((item) => {
          const isActive =
            pathname === item.href || pathname.startsWith(`${item.href}/`);
          const Icon = item.icon;
          const locked = "adminOnly" in item && item.adminOnly && !isSettingsRole;

          return (
            <Link
              key={item.href}
              href={item.href}
              aria-current={isActive ? "page" : undefined}
              className={cn(
                "relative flex min-h-[44px] items-center gap-3 rounded-xl px-3 py-2 text-sm font-medium transition-colors duration-[180ms] active:scale-[0.98] focus-visible:outline-2 focus-visible:outline-offset-0 focus-visible:outline-indigo",
                isActive
                  ? "font-semibold text-indigo-dark"
                  : "text-ink-2 hover:bg-canvas hover:text-ink",
                locked && "opacity-65",
              )}
            >
              {isActive && (
                <motion.span
                  layoutId="sidebar-active-pill"
                  transition={{ duration: 0.22, ease: SPRING_EASE }}
                  aria-hidden="true"
                  className="absolute inset-0 -z-0 rounded-xl bg-indigo-soft"
                />
              )}
              <Icon
                className={cn(
                  "relative z-10 h-[18px] w-[18px] shrink-0",
                  isActive ? "text-indigo" : "text-muted",
                )}
              />
              <span className="relative z-10 flex-1 truncate">{item.label}</span>
              {"adminOnly" in item && item.adminOnly && (
                <span
                  className={cn(
                    "relative z-10 rounded-full px-2 py-0.5 text-[10px] font-semibold",
                    isActive
                      ? "bg-paper text-indigo-dark"
                      : "bg-wire text-muted",
                  )}
                >
                  Admin
                </span>
              )}
            </Link>
          );
        })}
      </nav>

      {/* Info Pengguna & Keluar */}
      <div className="p-3">
        <div className="rounded-2xl border border-hair/80 bg-canvas p-3">
          {userName && (
            <div className="mb-3 flex items-center gap-2.5">
              <div
                aria-hidden="true"
                className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[14px] font-display text-sm font-bold text-white shadow-[var(--shadow-sm)]"
                style={{ background: getAvatarGradient(userName) }}
              >
                {getUserInitials(userName)}
              </div>
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-semibold text-ink">
                  {userName}
                </p>
                {userRole && (
                  <div className="mt-0.5">
                    <Badge variant={isSettingsRole ? "mint" : "indigo"}>
                      {formatRoleLabel(userRole)}
                    </Badge>
                  </div>
                )}
              </div>
            </div>
          )}
          {onLogoutAction && (
            <form action={onLogoutAction}>
              <button
                type="submit"
                className="flex min-h-[40px] w-full cursor-pointer items-center justify-center gap-2 rounded-xl border border-hair bg-paper px-3 text-xs font-semibold text-ink-2 shadow-[0_1px_2px_rgba(15,23,42,0.03)] transition-all duration-[180ms] ease-[cubic-bezier(0.22,1,0.36,1)] hover:border-coral/35 hover:bg-coral-soft hover:text-coral-dark active:scale-[0.97] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo"
              >
                <LogoutIcon className="h-4 w-4" />
                Keluar
              </button>
            </form>
          )}
        </div>
      </div>
    </aside>
  );
}
