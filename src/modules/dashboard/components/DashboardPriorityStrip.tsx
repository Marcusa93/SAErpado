import {
  AlertTriangle,
  BellDot,
  BriefcaseBusiness,
  CheckCircle2
} from "lucide-react";
import { Link } from "react-router-dom";

import { cn } from "@/lib/utils";

interface DashboardPriorityStripProps {
  metrics: {
    urgentCases: number;
    pendingMovements: number;
    openTasks: number;
    overdueTasks: number;
  };
}

const items = [
  {
    key: "urgentCases",
    label: "Abrir ahora",
    icon: AlertTriangle,
    tone: "warning",
    href: "/operativa?quick=urgent"
  },
  {
    key: "pendingMovements",
    label: "Cambios sin revisar",
    icon: BellDot,
    tone: "primary",
    href: "/operativa?quick=unreviewed"
  },
  {
    key: "openTasks",
    label: "Tareas abiertas",
    icon: BriefcaseBusiness,
    tone: "neutral",
    href: "/tareas"
  },
  {
    key: "overdueTasks",
    label: "Vencidas",
    icon: CheckCircle2,
    tone: "destructive",
    href: "/tareas"
  }
] as const;

const toneClasses = {
  primary: "bg-primary/12 text-primary",
  neutral: "bg-surface-muted text-foreground",
  warning: "bg-warning/14 text-warning",
  destructive: "bg-destructive/14 text-destructive"
} as const;

export function DashboardPriorityStrip({
  metrics
}: DashboardPriorityStripProps) {
  return (
    <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-4">
      {items.map((item) => {
        const Icon = item.icon;
        const value = metrics[item.key];

        return (
          <Link
            key={item.key}
            to={item.href}
            className="rounded-xl border border-border bg-surface-strong px-4 py-3"
          >
            <div className="flex items-center justify-between gap-3">
              <div>
                <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-muted">
                  {item.label}
                </p>
                <p className="mt-1 text-2xl font-semibold text-foreground">{value}</p>
              </div>
              <div
                className={cn(
                  "flex h-9 w-9 items-center justify-center rounded-lg",
                  toneClasses[item.tone]
                )}
              >
                <Icon className="h-4 w-4" />
              </div>
            </div>
          </Link>
        );
      })}
    </div>
  );
}
