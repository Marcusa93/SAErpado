interface OperationalInboxHeaderProps {
  headline: string;
  insight: string;
  compact?: boolean;
}

export function OperationalInboxHeader({
  headline,
  insight,
  compact = false
}: OperationalInboxHeaderProps) {
  return (
    <section className={compact ? "space-y-2" : "space-y-2.5"}>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="space-y-1">
          <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-primary">
            Torre de control
          </p>
          <h1
            className={compact ? "text-lg font-semibold text-foreground" : "text-xl font-semibold text-foreground"}
          >
            Bandeja operativa
          </h1>
        </div>
        <p className="text-xs text-muted">{insight}</p>
      </div>
      <p className={compact ? "text-sm text-muted" : "text-sm leading-6 text-muted"}>
        <span className="font-medium text-foreground">{headline}</span>
      </p>
    </section>
  );
}
