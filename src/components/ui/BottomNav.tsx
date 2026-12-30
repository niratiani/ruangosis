"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { motion } from "framer-motion";
import { cn } from "@/lib/utils";
import {
  FinanceIcon,
  HomeIcon,
  MeetingsIcon,
  MenuIcon,
  ProgramsIcon,
} from "./icons";
import { SPRING_EASE } from "./MotionPrimitives";

export interface BottomNavItem {
  label: string;
  href: string;
  matchPrefixes: string[];
  icon: "home" | "programs" | "meetings" | "finance" | "menu";
}

const DEFAULT_ITEMS: readonly BottomNavItem[] = [
  {
    label: "Beranda",
    href: "/dashboard",
    matchPrefixes: ["/dashboard"],
    icon: "home",
  },
  {
    label: "Proker",
    href: "/programs",
    matchPrefixes: ["/programs"],
    icon: "programs",
  },
  {
    label: "Rapat",
    href: "/meetings",
    matchPrefixes: ["/meetings"],
    icon: "meetings",
  },
  {
    label: "Kas",
    href: "/finance",
    matchPrefixes: ["/finance"],
    icon: "finance",
  },
  {
    label: "Menu",
    href: "/settings",
    matchPrefixes: ["/settings", "/documents", "/calendar"],
    icon: "menu",
  },
];

function renderIcon(icon: BottomNavItem["icon"]) {
  switch (icon) {
    case "home":
      return <HomeIcon className="h-[18px] w-[18px]" />;
    case "programs":
      return <ProgramsIcon className="h-[18px] w-[18px]" />;
    case "meetings":
      return <MeetingsIcon className="h-[18px] w-[18px]" />;
    case "finance":
      return <FinanceIcon className="h-[18px] w-[18px]" />;
    case "menu":
      return <MenuIcon className="h-[18px] w-[18px]" />;
  }
}

export interface BottomNavProps {
  items?: readonly BottomNavItem[];
  className?: string;
}

/**
 * Floating bottom navigation (rounded-[22px]) dengan pill indikator aktif lembut
 * dan target sentuh >= 44px untuk zona jempol mobile.
 */
export function BottomNav({ items = DEFAULT_ITEMS, className }: BottomNavProps) {
  const pathname = usePathname();

  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-0 z-40 px-3 pb-[max(12px,env(safe-area-inset-bottom))] lg:hidden">
      <nav
        aria-label="Navigasi utama seluler"
        className={cn(
          "pointer-events-auto mx-auto grid max-w-md grid-cols-5 gap-1 rounded-[22px] border border-hair/90 bg-paper/94 p-1.5 shadow-[var(--shadow-nav)] backdrop-blur-md",
          className,
        )}
      >
        {items.map((item) => {
          const isActive = item.matchPrefixes.some(
            (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`),
          );

          return (
            <Link
              key={item.href}
              href={item.href}
              aria-current={isActive ? "page" : undefined}
              className={cn(
                "relative flex min-h-[48px] flex-col items-center justify-center gap-0.5 rounded-[16px] px-1 py-1.5 text-[11px] font-semibold leading-none transition-colors duration-[180ms] active:scale-[0.95] focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-indigo",
                isActive ? "text-indigo-dark" : "text-muted hover:text-ink",
              )}
            >
              {isActive && (
                <motion.span
                  layoutId="bottom-nav-active-pill"
                  transition={{ duration: 0.24, ease: SPRING_EASE }}
                  aria-hidden="true"
                  className="absolute inset-0 -z-10 rounded-[16px] bg-indigo-soft"
                />
              )}
              <span className="relative z-10 flex flex-col items-center gap-1">
                {renderIcon(item.icon)}
                <span className="truncate">{item.label}</span>
              </span>
            </Link>
          );
        })}
      </nav>
    </div>
  );
}
