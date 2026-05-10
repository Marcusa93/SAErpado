import { cn } from "@/lib/utils";

import type { OperationalInboxFilter } from "../lib/buildOperationalInbox";

interface OperationalDecisionSummaryStripProps {
  value: OperationalInboxFilter;
  onValueChange: (value: OperationalInboxFilter) => void;
  counts: {
    urgent: number;
    important: number;
    informative: number;
  };
  compact?: boolean;
}

const items: Array<{
  value: Exclude<OperationalInboxFilter, "all">;
  label: string;
  helper: string;
  accentClassName: string;
  activeClassName: string;
}> = [
  {
    value: "urgent",
    label: "Urgentes",
    helper: "Resolver primero",
    accentClassName: "border-destructive/30 bg-destructive/[0.04] text-destructive",
    activeClassName: "border-destructive/50 bg-destructive/[0.1]"
  },
  {
    value: "important",
    label: "Importantes",
    helper: "Atender hoy",
    accentClassName: "border-warning/30 bg-warning/[0.05] text-warning",
    activeClassName: "border-warning/50 bg-warning/[0.12]"
  },
  {
    value: "informative",
    label: "Seguimiento",
    helper: "Sin bloqueo inmediato",
    accentClassName: "border-primary/25 bg-primary/[0.04] text-primary",
    activeClassName: "border-primary/45 bg-primary/[0.1]"
  }
];

export function OperationalDecisionSummaryStrip({
  value,
  onValueChange,
  counts,
  compact = false
}: OperationalDecisionSummaryStripProps) {
  return (
    <div
      className={cn(
        "grid gap-2.5",
        compact ? "grid-cols-1" : "grid-cols-1 sm:grid-cols-3"
      )}
    >
      {items.map((item) => {
        const count = counts[item.value];
        const isActive = value === item.value;

        return (
          <button
            key={item.value}
            type="button"
            onClick={() => {
              onValueChange(item.value);
            }}
            className={cn(
              "panel-surface rounded-lg border px-4 py-3 text-left transition duration-200 hover:-translate-y-0.5 hover:border-border-strong hover:bg-surface",
              item.accentClassName,
              isActive ? item.activeClassName : "border-border/80"
            )}
          >
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-muted">
                  {item.label}
                </p>
                <p className="mt-1 text-xs text-muted">{item.helper}</p>
              </div>
              <span className="text-2xl font-semibold text-foreground">{count}</span>
            </div>
          </button>
        );
      })}
    </div>
  );
}
