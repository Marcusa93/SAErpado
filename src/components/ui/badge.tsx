import type { HTMLAttributes } from "react";

import { cn } from "@/lib/utils";

const toneClasses = {
  neutral: "border-border bg-surface-muted text-foreground",
  primary: "border-primary/16 bg-primary/10 text-primary",
  success: "border-success/20 bg-success/12 text-success",
  warning: "border-warning/22 bg-warning/12 text-warning",
  destructive: "border-destructive/18 bg-destructive/12 text-destructive"
} as const;

interface BadgeProps extends HTMLAttributes<HTMLSpanElement> {
  tone?: keyof typeof toneClasses;
}

export function Badge({ className, tone = "neutral", ...props }: BadgeProps) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-[11px] font-semibold leading-none",
        toneClasses[tone],
        className
      )}
      {...props}
    />
  );
}
