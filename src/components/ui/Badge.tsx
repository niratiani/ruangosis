import * as React from "react";
import { cn } from "@/lib/utils";

export type BadgeVariant =
  | "default"
  | "indigo"
  | "mint"
  | "amber"
  | "coral"
  | "sky"
  | "violet"
  | "orange"
  | "cyan"
  | "pink"
  | "lime"
  | "cobalt"
  | "teal"
  | "ink"
  | "danger"
  | "onDark";

export interface BadgeProps extends React.HTMLAttributes<HTMLSpanElement> {
  variant?: BadgeVariant;
  mono?: boolean;
}

const variantClasses: Record<BadgeVariant, string> = {
  default: "bg-wire text-ink-2 border-transparent",
  indigo: "bg-indigo-soft text-indigo-dark border-transparent",
  mint: "bg-mint-soft text-mint-dark border-transparent",
  amber: "bg-amber-soft text-amber-dark border-transparent",
  coral: "bg-coral-soft text-coral-dark border-transparent",
  sky: "bg-sky-soft text-sky-dark border-transparent",
  violet: "bg-violet-soft text-violet-dark border-transparent",
  orange: "bg-orange-soft text-orange-dark border-transparent",
  cyan: "bg-cyan-soft text-cyan-dark border-transparent",
  pink: "bg-pink-soft text-pink-dark border-transparent",
  lime: "bg-lime-soft text-lime-dark border-transparent",
  cobalt: "bg-indigo-soft text-indigo-dark border-transparent",
  teal: "bg-mint-soft text-mint-dark border-transparent",
  ink: "bg-ink text-white border-transparent",
  danger: "bg-coral-soft text-coral-dark border-transparent",
  onDark: "bg-white/20 text-white border-white/15 backdrop-blur-xs",
};

/**
 * Pastel pill badge bergaya Fresh Academic Pop (Soft Bento).
 */
export function Badge({
  className,
  variant = "default",
  mono = false,
  ...props
}: BadgeProps) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border px-2.5 py-0.5 text-[11px] font-semibold leading-tight tracking-[0.005em]",
        mono && "font-mono tabular-nums",
        variantClasses[variant],
        className,
      )}
      {...props}
    />
  );
}
