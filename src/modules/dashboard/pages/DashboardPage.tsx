import { ArrowRight, RefreshCcw } from "lucide-react";
import { Link } from "react-router-dom";

import { useAuth } from "@/app/providers/AuthProvider";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/shared/EmptyState";
import { useBrowserWorkerHealth } from "@/hooks/useBrowserWorkerHealth";
import { useBulkCaseSync } from "@/hooks/useBulkCaseSync";
import { useIntegrationAccounts } from "@/hooks/useIntegrationAccounts";
import { useDashboard } from "@/hooks/useDashboard";

import { BulkCaseSyncPanel } from "@/modules/cases/components/BulkCaseSyncPanel";
import { DashboardPriorityStrip } from "../components/DashboardPriorityStrip";
import { DashboardAttentionCasesCard } from "../components/DashboardAttentionCasesCard";
import { DashboardRecentChangesCard } from "../components/DashboardRecentChangesCard";
import { UpcomingTasks } from "../components/UpcomingTasks";

export function DashboardPage() {
  const { isAuthenticated } = useAuth();
  const { data, isLoading } = useDashboard();
  const { data: accounts = [] } = useIntegrationAccounts();
  const { data: browserWorkerHealth } = useBrowserWorkerHealth({ enabled: isAuthenticated });
  const bulkSync = useBulkCaseSync();
  const activeAccount = accounts.find(
    (account) =>
      account.provider === "sae" &&
      account.hasStoredSecret &&
      account.status !== "disabled"
  );
  const canBulkSync = Boolean(activeAccount) && (browserWorkerHealth?.online ?? false);

  if (isLoading || !data) {
    return (
      <EmptyState
        icon={RefreshCcw}
        title="Cargando centro de mando"
        description="Preparando métricas, novedades y focos de atención."
      />
    );
  }

  const showEmptyLiveState = isAuthenticated && data.trackedCases.length === 0;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div />
        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant="secondary"
            size="sm"
            onClick={() => {
              void bulkSync.run();
            }}
            disabled={!canBulkSync || bulkSync.isPending}
            title={
              !activeAccount
                ? "Primero conectá una cuenta SAE."
                : !(browserWorkerHealth?.online ?? false)
                  ? "La conexión SAE no está disponible."
                  : undefined
            }
          >
            <RefreshCcw className={`h-4 w-4 ${bulkSync.isPending ? "animate-spin" : ""}`} />
            {bulkSync.isPending ? "Sincronizando todo..." : "Sincronizar todo"}
          </Button>
          <Button asChild>
            <Link to="/operativa">
              Ver decisiones
              <ArrowRight className="h-4 w-4" />
            </Link>
          </Button>
        </div>
      </div>

      <BulkCaseSyncPanel
        progress={bulkSync.progress}
        result={bulkSync.result}
        isPending={bulkSync.isPending}
        error={bulkSync.error instanceof Error ? bulkSync.error : null}
        onDismiss={bulkSync.reset}
      />

      {showEmptyLiveState ? (
        <EmptyState
          icon={RefreshCcw}
          title="Todavía no hay actividad para mostrar"
          description="Cuando tengas expedientes y sincronizaciones, este panel se va a poblar automáticamente."
        />
      ) : (
        <>
          <DashboardPriorityStrip
            metrics={{
              urgentCases: data.attentionCases.filter(
                (trackedCase) =>
                  trackedCase.aiBriefOperational?.urgency === "alta" ||
                  trackedCase.aiBriefOperational?.urgency === "critica" ||
                  trackedCase.priority === "critica"
              ).length,
              pendingMovements: data.metrics.pendingMovements,
              openTasks: data.tasks.filter(
                (task) => task.status === "pendiente" || task.status === "en_progreso"
              ).length,
              overdueTasks: data.metrics.overdueTasks
            }}
          />

          <div className="grid gap-5 xl:grid-cols-[1.18fr_0.82fr]">
            <DashboardAttentionCasesCard cases={data.attentionCases} />
            <UpcomingTasks tasks={data.upcomingTasks} />
          </div>

          <div className="grid gap-5 xl:grid-cols-[1.08fr_0.92fr]">
            <DashboardRecentChangesCard
              events={data.operationalEvents}
              pendingSuggestionsCount={data.pendingOperationalSuggestions.length}
            />
            <EmptyState
              icon={RefreshCcw}
              title="IA ya integrada al trabajo"
              description="El criterio IA ya vive en operativa y en cada expediente. Desde acá solo priorizamos qué abrir primero."
            />
          </div>
        </>
      )}
    </div>
  );
}
