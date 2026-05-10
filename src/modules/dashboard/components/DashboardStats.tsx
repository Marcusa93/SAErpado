import {
  AlertTriangle,
  BellDot,
  BellRing,
  BriefcaseBusiness,
  RefreshCcw,
  ScanSearch
} from "lucide-react";

import { StatCard } from "@/components/shared/StatCard";

interface DashboardStatsProps {
  metrics: {
    activeCases: number;
    pendingMovements: number;
    newPendingMovements: number;
    casesWithPendingMovements: number;
    overdueTasks: number;
    failedSyncs: number;
  };
}

export function DashboardStats({ metrics }: DashboardStatsProps) {
  return (
    <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-6">
      <StatCard
        label="Expedientes activos"
        value={metrics.activeCases}
        hint="Carga viva del estudio en seguimiento."
        icon={BriefcaseBusiness}
        accent="primary"
      />
      <StatCard
        label="Actuaciones pendientes"
        value={metrics.pendingMovements}
        hint="Novedades SAE que todavía no fueron revisadas."
        icon={BellDot}
        accent="accent"
      />
      <StatCard
        label="Nuevas desde revisión"
        value={metrics.newPendingMovements}
        hint="Actuaciones detectadas desde la última vez que entraste a la bandeja."
        icon={BellRing}
        accent="primary"
      />
      <StatCard
        label="Expedientes con novedades"
        value={metrics.casesWithPendingMovements}
        hint="Casos que hoy necesitan triage jurídico."
        icon={ScanSearch}
        accent="warning"
      />
      <StatCard
        label="Tareas vencidas"
        value={metrics.overdueTasks}
        hint="Items que ya pasaron su fecha objetivo."
        icon={AlertTriangle}
        accent="destructive"
      />
      <StatCard
        label="Sync fallidas"
        value={metrics.failedSyncs}
        hint="Eventos técnicos que merecen revisión."
        icon={RefreshCcw}
        accent="destructive"
      />
    </div>
  );
}
