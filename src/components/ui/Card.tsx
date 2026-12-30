import * as React from "react";
import { cn } from "@/lib/utils";

export type CardVariant =
  | "default"
  | "accent"
  | "hero"
  | "teal"
  | "mint"
  | "amber"
  | "coral"
  | "canvas";

export interface CardProps extends React.HTMLAttributes<HTMLDivElement> {
  variant?: CardVariant;
}

const variantClasses: Record<CardVariant, string> = {
  default:
    "border border-hair bg-paper shadow-[var(--shadow-sm)]",
  accent:
    "border border-[#c7d2fe] bg-indigo-soft/75 shadow-[var(--shadow-sm)]",
  hero:
    "border border-white/15 bento-hero-gradient text-white",
  teal:
    "border border-mint/25 bg-mint-soft shadow-[var(--shadow-sm)]",
  mint:
    "border border-mint/25 bg-mint-soft shadow-[var(--shadow-sm)]",
  amber:
    "border border-amber-border bg-amber-soft shadow-[var(--shadow-sm)]",
  coral:
    "border border-coral/25 bg-coral-soft shadow-[var(--shadow-sm)]",
  canvas:
    "border border-hair bg-wire/75 shadow-[var(--shadow-sm)]",
};

export function Card({
  className,
  variant = "default",
  ...props
}: CardProps) {
  return (
    <div
      className={cn(
        "rounded-2xl p-4 sm:p-5",
        variantClasses[variant],
        className,
      )}
      {...props}
    />
  );
}

export function CardHeader({
  className,
  ...props
}: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={cn("flex flex-col gap-1 border-b border-hair/80 pb-3.5", className)}
      {...props}
    />
  );
}

export function CardTitle({
  className,
  ...props
}: React.HTMLAttributes<HTMLHeadingElement>) {
  return (
    <h2
      className={cn(
        "font-display text-base font-bold tracking-tight text-ink sm:text-lg",
        className,
      )}
      {...props}
    />
  );
}

export function CardDescription({
  className,
  ...props
}: React.HTMLAttributes<HTMLParagraphElement>) {
  return (
    <p className={cn("text-xs leading-relaxed text-muted sm:text-sm", className)} {...props} />
  );
}

export function CardContent({
  className,
  ...props
}: React.HTMLAttributes<HTMLDivElement>) {
  return <div className={cn("pt-4", className)} {...props} />;
}

export function CardFooter({
  className,
  ...props
}: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={cn(
        "mt-4 flex flex-wrap items-center justify-end gap-2 border-t border-hair/80 pt-3.5",
        className,
      )}
      {...props}
    />
  );
}
