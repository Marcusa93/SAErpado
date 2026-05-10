import type { ReactNode } from "react";

import { cn } from "@/lib/utils";

interface MetadataRowProps {
  label: string;
  value: ReactNode;
  className?: string;
}

export function MetadataRow({ label, value, className }: MetadataRowProps) {
  return (
    <div
      className={cn(
        "grid gap-1 rounded-[20px] border border-border bg-surface-strong px-4 py-3",
        className
      )}
    >
      <dt className="text-[11px] font-semibold uppercase tracking-[0.18em] text-muted">
        {label}
      </dt>
      <dd className="text-sm font-medium text-foreground">{value}</dd>
    </div>
  );
}
