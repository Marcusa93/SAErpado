import { Slot } from "@radix-ui/react-slot";
import type { ButtonHTMLAttributes } from "react";

import { cn } from "@/lib/utils";

const variantClasses = {
  primary:
    "bg-primary text-primary-foreground shadow-[0_18px_36px_rgba(9,25,46,0.18)] hover:-translate-y-0.5 hover:shadow-[0_22px_46px_rgba(9,25,46,0.22)] active:translate-y-0",
  secondary:
    "border border-border-strong bg-surface-strong text-foreground shadow-[0_10px_24px_rgba(7,19,33,0.06)] hover:-translate-y-0.5 hover:bg-surface hover:shadow-[0_16px_32px_rgba(7,19,33,0.08)] active:translate-y-0",
  surface:
    "border border-border bg-surface-strong text-foreground shadow-[0_8px_22px_rgba(7,19,33,0.05)] hover:-translate-y-0.5 hover:border-border-strong hover:bg-surface active:translate-y-0",
  outline:
    "border border-border-strong bg-transparent text-foreground hover:-translate-y-0.5 hover:bg-surface-muted/80 active:translate-y-0",
  ghost:
    "bg-transparent text-foreground hover:-translate-y-0.5 hover:bg-surface-muted/70 active:translate-y-0",
  success:
    "border border-success/20 bg-success/14 text-success shadow-[0_10px_24px_rgba(18,123,85,0.12)] hover:-translate-y-0.5 hover:bg-success/18 hover:shadow-[0_14px_28px_rgba(18,123,85,0.16)] active:translate-y-0",
  destructive:
    "bg-destructive text-destructive-foreground hover:-translate-y-0.5 hover:bg-destructive/90 active:translate-y-0"
} as const;

const sizeClasses = {
  sm: "h-9 px-3 text-sm",
  md: "h-11 px-4 text-sm",
  lg: "h-12 px-5 text-base"
} as const;

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  asChild?: boolean;
  variant?: keyof typeof variantClasses;
  size?: keyof typeof sizeClasses;
}

export function Button({
  asChild,
  className,
  variant = "primary",
  size = "md",
  type = "button",
  ...props
}: ButtonProps) {
  const Component = asChild ? Slot : "button";
  const componentProps = asChild ? props : { type, ...props };

  return (
    <Component
      className={cn(
        "focus-ring inline-flex items-center justify-center gap-2 rounded-[14px] font-semibold transition-all duration-300 disabled:pointer-events-none disabled:opacity-60",
        variantClasses[variant],
        sizeClasses[size],
        className
      )}
      {...componentProps}
    />
  );
}
