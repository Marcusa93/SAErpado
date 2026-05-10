import { AlertTriangle, Info, ShieldAlert } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import type { CaseDateIntegrityAlert } from "@/types/domain";

interface CaseDateIntegrityNoticeProps {
  alerts: CaseDateIntegrityAlert[];
}

const alertToneClass = {
  info: "border-primary/20 bg-primary/8 text-foreground",
  warning: "border-warning/25 bg-warning/10 text-foreground",
  critical: "border-destructive/30 bg-destructive/10 text-foreground"
} as const;

const alertBadgeTone = {
  info: "primary",
  warning: "warning",
  critical: "destructive"
} as const;

function resolveAlertIcon(severity: CaseDateIntegrityAlert["severity"]) {
  if (severity === "critical") {
    return ShieldAlert;
  }

  if (severity === "warning") {
    return AlertTriangle;
  }

  return Info;
}

export function CaseDateIntegrityNotice({ alerts }: CaseDateIntegrityNoticeProps) {
  if (!alerts.length) {
    return null;
  }

  return (
    <div className="space-y-3 rounded-xl border border-border bg-surface-strong px-5 py-4">
      <div className="flex flex-wrap items-center gap-2">
        <Badge tone="warning">Control de fechas</Badge>
        <p className="text-sm text-muted">
          La ficha marca explícitamente cuándo una fecha jurídica fue recuperada o cuándo SAE no la informó.
        </p>
      </div>

      <div className="space-y-3">
        {alerts.map((alert) => {
          const Icon = resolveAlertIcon(alert.severity);

          return (
            <div
              key={alert.id}
              className={`rounded-lg border px-4 py-3 ${alertToneClass[alert.severity]}`}
            >
              <div className="flex items-start gap-3">
                <Icon className="mt-0.5 h-4 w-4 shrink-0" />
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="font-medium">{alert.title}</p>
                    <Badge tone={alertBadgeTone[alert.severity]}>
                      {alert.severity === "critical"
                        ? "Crítico"
                        : alert.severity === "warning"
                          ? "Atención"
                          : "Info"}
                    </Badge>
                    {typeof alert.affectedCount === "number" ? (
                      <Badge tone="neutral">{alert.affectedCount}</Badge>
                    ) : null}
                  </div>
                  <p className="mt-1 text-sm leading-6 text-muted">{alert.message}</p>
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
