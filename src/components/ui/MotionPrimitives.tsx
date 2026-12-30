"use client";

import * as React from "react";
import { motion } from "framer-motion";
import { cn } from "@/lib/utils";

export const SPRING_EASE = [0.22, 1, 0.36, 1] as const;

export interface LiveDotProps {
  tone?: "amber" | "mint" | "coral";
  className?: string;
}

/**
 * Titik indikator status langsung (rapat live, periode aktif, tenggat mendesak).
 * Menghormati `prefers-reduced-motion` lewat class CSS terpisah.
 */
export function LiveDot({ tone = "amber", className }: LiveDotProps) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        "inline-block h-2 w-2 shrink-0 rounded-full",
        tone === "amber" && "bg-amber live-pulse-amber",
        tone === "mint" && "bg-mint live-pulse-mint",
        tone === "coral" && "bg-coral live-pulse-coral",
        className,
      )}
    />
  );
}

export interface ShimmerProgressProps {
  value: number;
  variant?: "onDark" | "mint" | "indigo" | "coral";
  label?: string;
  size?: "sm" | "md" | "lg";
  className?: string;
}

/**
 * Progress bar membulat dengan animasi lebar spring & efek kilau halus.
 */
export function ShimmerProgress({
  value,
  variant = "onDark",
  label,
  size = "md",
  className,
}: ShimmerProgressProps) {
  const clamped = Math.max(0, Math.min(100, value));
  const trackClass =
    variant === "onDark"
      ? "bg-white/22"
      : "bg-wire";
  const barClass =
    variant === "coral"
      ? "bg-coral"
      : variant === "indigo"
        ? "shimmer-bar-indigo"
        : "shimmer-bar";
  const heightClass =
    size === "sm" ? "h-1.5" : size === "lg" ? "h-2.5" : "h-2";

  return (
    <div
      className={cn("w-full overflow-hidden rounded-full", trackClass, heightClass, className)}
      role="progressbar"
      aria-valuenow={Math.round(clamped)}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-label={label}
    >
      <motion.div
        initial={{ width: 0 }}
        animate={{ width: `${clamped}%` }}
        transition={{ duration: 0.55, ease: SPRING_EASE }}
        className={cn("h-full rounded-full", barClass)}
      />
    </div>
  );
}

export interface MotionCardProps {
  children: React.ReactNode;
  className?: string;
  delay?: number;
  layout?: boolean;
  lift?: boolean;
}

/**
 * Wrapper kartu bento ringan dengan transisi masuk halus & hover lift.
 */
export function MotionCard({
  children,
  className,
  delay = 0,
  layout = false,
  lift = true,
}: MotionCardProps) {
  return (
    <motion.div
      layout={layout}
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.24, delay, ease: SPRING_EASE }}
      whileHover={lift ? { y: -3 } : undefined}
      className={className}
    >
      {children}
    </motion.div>
  );
}
