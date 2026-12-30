import * as React from "react";
import { cn } from "@/lib/utils";

export type ButtonVariant =
  | "primary"
  | "ink"
  | "outline"
  | "ghost"
  | "teal"
  | "mint"
  | "danger"
  | "soft";

export type ButtonSize = "sm" | "md" | "lg";

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  fullWidth?: boolean;
  loading?: boolean;
}

const variantClasses: Record<ButtonVariant, string> = {
  primary:
    "bg-indigo text-white border border-indigo shadow-[var(--shadow-indigo)] hover:bg-indigo-dark hover:border-indigo-dark hover:-translate-y-0.5",
  ink: "bg-ink text-white border border-ink shadow-[var(--shadow-sm)] hover:bg-indigo hover:border-indigo hover:-translate-y-0.5",
  outline:
    "bg-paper text-ink border border-hair shadow-[var(--shadow-sm)] hover:border-indigo/40 hover:bg-indigo-soft/50 hover:text-indigo-dark",
  ghost:
    "bg-transparent text-ink-2 border border-transparent hover:bg-wire hover:text-ink",
  teal: "bg-mint-dark text-white border border-mint-dark shadow-[0_8px_20px_rgba(4,120,87,0.2)] hover:bg-[#065f46] hover:border-[#065f46] hover:-translate-y-0.5",
  mint: "bg-mint-dark text-white border border-mint-dark shadow-[0_8px_20px_rgba(4,120,87,0.2)] hover:bg-[#065f46] hover:border-[#065f46] hover:-translate-y-0.5",
  soft: "bg-indigo-soft text-indigo-dark border border-transparent hover:bg-[#e0e7ff]",
  danger:
    "bg-coral-soft text-coral-dark border border-coral/25 hover:bg-coral hover:text-white hover:border-coral",
};

const sizeClasses: Record<ButtonSize, string> = {
  sm: "min-h-[40px] sm:min-h-[36px] px-3.5 text-xs rounded-xl",
  md: "min-h-[44px] px-4 text-sm rounded-[14px]",
  lg: "min-h-[48px] px-5 text-sm rounded-2xl",
};

/**
 * Tombol taktil RuangOSIS (Fresh Academic Pop) dengan efek press spring scale(0.97)
 * dan target sentuh ramah jempol minimum 44px.
 */
export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  function Button(
    {
      className,
      variant = "primary",
      size = "md",
      fullWidth = false,
      loading = false,
      disabled,
      type = "button",
      children,
      ...props
    },
    ref,
  ) {
    return (
      <button
        ref={ref}
        type={type}
        disabled={disabled || loading}
        aria-busy={loading || undefined}
        className={cn(
          "inline-flex cursor-pointer items-center justify-center gap-2 font-sans font-semibold tracking-tight transition-all duration-[180ms] ease-[cubic-bezier(0.22,1,0.36,1)] active:scale-[0.97] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo disabled:cursor-not-allowed disabled:opacity-55 disabled:hover:translate-y-0 disabled:active:scale-100",
          variantClasses[variant],
          sizeClasses[size],
          fullWidth && "w-full",
          className,
        )}
        {...props}
      >
        {loading && (
          <svg
            className="h-4 w-4 animate-spin"
            viewBox="0 0 24 24"
            fill="none"
            aria-hidden="true"
          >
            <circle
              className="opacity-25"
              cx="12"
              cy="12"
              r="10"
              stroke="currentColor"
              strokeWidth="3"
            />
            <path
              className="opacity-90"
              fill="currentColor"
              d="M4 12a8 8 0 0 1 8-8v3a5 5 0 0 0-5 5H4Z"
            />
          </svg>
        )}
        {children}
      </button>
    );
  },
);
