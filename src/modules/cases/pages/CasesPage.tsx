import { useDeferredValue, useEffect, useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { ArrowRight, DownloadCloud, RefreshCcw, WifiOff } from "lucide-react";
import { Link, useLocation, useNavigate } from "react-router-dom";

import { useAuth } from "@/app/providers/AuthProvider";
import { EmptyState } from "@/components/shared/EmptyState";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { useIntegrationAccounts } from "@/hooks/useIntegrationAccounts";
import { useBrowserWorkerHealth } from "@/hooks/useBrowserWorkerHealth";
import { useBulkCaseSync } from "@/hooks/useBulkCaseSync";
import { useCases } from "@/hooks/useCases";
import { invalidateBulkSyncQueries } from "@/lib/invalidateBulkSyncQueries";
import {
  archiveTrackedCase,
  deleteTrackedCasePermanently,
  restoreTrackedCase,
  setTrackedCaseFollowUpEnabled
} from "@/services/api/cases";
import { importTrackedCasesFromSae } from "@/services/api/integrations";
import type { TrackedCase } from "@/types/domain";

import { CaseFilters } from "../components/CaseFilters";
import { BulkCaseSyncPanel } from "../components/BulkCaseSyncPanel";
import { CaseTable } from "../components/CaseTable";

export function CasesPage() {
  const [search, setSearch] = useState("");
  const [visibility, setVisibility] = useState("active");
  const [priority, setPriority] = useState("all");

  const deferredSearch = useDeferredValue(search);
  const { isAuthenticated, session } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const queryScope = isAuthenticated ? session?.user.id ?? "live" : "demo";
  const { data: accounts = [] } = useIntegrationAccounts();
  const {
    data: browserWorkerHealth,
    refetch: refetchBrowserWorkerHealth,
    isFetching: isCheckingBrowserWorker
  } = useBrowserWorkerHealth({ enabled: isAuthenticated });
  const bulkSync = useBulkCaseSync();
  const [feedback, setFeedback] = useState<{
    tone: "success" | "warning" | "destructive";
    message: string;
  } | null>(null);

  useEffect(() => {
    const state = location.state as
      | {
          feedback?: {
            tone: "success" | "warning" | "destructive";
            message: string;
          };
        }
      | null;

    if (!state?.feedback) {
      return;
    }

    setFeedback(state.feedback);
    navigate(`${location.pathname}${location.search}`, { replace: true, state: null });
  }, [location.pathname, location.search, location.state, navigate]);

  const { data: cases = [], isLoading } = useCases({
    search: deferredSearch || undefined,
    visibility: visibility as "active" | "archived" | "all",
    priority: priority === "all" ? undefined : priority
  });

  const activeAccount = accounts.find(
    (account) =>
      account.provider === "sae" &&
      account.hasStoredSecret &&
      account.status !== "disabled"
  );
  const browserWorkerOnline = browserWorkerHealth?.online ?? false;
  const canImportFromSae = Boolean(activeAccount) && browserWorkerOnline;

  const importMutation = useMutation({
    mutationFn: importTrackedCasesFromSae,
    onSuccess: async (result) => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["cases"] }),
        queryClient.invalidateQueries({ queryKey: ["dashboard"] }),
        queryClient.invalidateQueries({ queryKey: ["recent-sync-logs"] })
      ]);

      setFeedback({
        tone: result.totalRead
          ? result.importedCount || result.updatedCount
            ? "success"
            : "warning"
          : "warning",
        message: result.totalRead
          ? `Importación SAE completada. ${result.importedCount} nuevos y ${result.updatedCount} actualizados.`
          : "SAE respondió sin expedientes visibles en Mis Expedientes para esta cuenta."
      });
    },
    onError: (error) => {
      setFeedback({
        tone: "destructive",
        message:
          error instanceof Error
            ? error.message
            : "No pudimos importar tus expedientes desde SAE."
      });
    }
  });
  const archiveMutation = useMutation({
    mutationFn: ({ trackedCase, nextArchived }: { trackedCase: TrackedCase; nextArchived: boolean }) =>
      nextArchived ? archiveTrackedCase(trackedCase.id) : restoreTrackedCase(trackedCase.id),
    onSuccess: async (result, variables) => {
      await invalidateBulkSyncQueries(queryClient, queryScope);

      setFeedback({
        tone: variables.nextArchived ? "warning" : "success",
        message: variables.nextArchived
          ? `${result.caseNumber} salió de la circulación operativa.`
          : `${result.caseNumber} volvió a la circulación operativa.`
      });
    },
    onError: (error) => {
      setFeedback({
        tone: "destructive",
        message:
          error instanceof Error
            ? error.message
            : "No pudimos actualizar el estado operativo del expediente."
      });
    }
  });
  const followUpMutation = useMutation({
    mutationFn: ({ trackedCase, enabled }: { trackedCase: TrackedCase; enabled: boolean }) =>
      setTrackedCaseFollowUpEnabled(trackedCase.id, enabled),
    onSuccess: async (result, variables) => {
      await invalidateBulkSyncQueries(queryClient, queryScope);

      setFeedback({
        tone: variables.enabled ? "success" : "warning",
        message: variables.enabled
          ? `${result.caseNumber} volvió a generar sync y señales operativas.`
          : `${result.caseNumber} quedó con seguimiento detenido.`
      });
    },
    onError: (error) => {
      setFeedback({
        tone: "destructive",
        message:
          error instanceof Error
            ? error.message
            : "No pudimos actualizar el seguimiento del expediente."
      });
    }
  });
  const deleteMutation = useMutation({
    mutationFn: (trackedCase: TrackedCase) => deleteTrackedCasePermanently(trackedCase.id),
    onSuccess: async (result) => {
      await invalidateBulkSyncQueries(queryClient, queryScope);

      setFeedback({
        tone: result.storageCleanupFailedCount > 0 ? "warning" : "success",
        message:
          result.storageCleanupFailedCount > 0
            ? `${result.caseNumber} se eliminó, pero quedaron ${result.storageCleanupFailedCount} archivo${result.storageCleanupFailedCount === 1 ? "" : "s"} cacheado${result.storageCleanupFailedCount === 1 ? "" : "s"} pendiente${result.storageCleanupFailedCount === 1 ? "" : "s"} de limpieza.`
            : "Expediente eliminado definitivamente."
      });
    },
    onError: (error) => {
      setFeedback({
        tone: "destructive",
        message:
          error instanceof Error
            ? error.message
            : "No pudimos eliminar definitivamente el expediente."
      });
    }
  });
  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div />
        <div className="flex flex-wrap items-center gap-2">
          {isAuthenticated ? (
            <Button
              disabled={!canImportFromSae || importMutation.isPending || bulkSync.isPending}
              onClick={() => {
                void bulkSync.run();
              }}
              variant="secondary"
              title={
                !activeAccount
                  ? "Primero conectá una cuenta SAE."
                  : !browserWorkerOnline
                    ? "La conexión SAE no está disponible."
                    : undefined
              }
              size="sm"
            >
              <RefreshCcw className={`h-4 w-4 ${bulkSync.isPending ? "animate-spin" : ""}`} />
              {bulkSync.isPending ? "Sincronizando todo..." : "Sincronizar todo"}
            </Button>
          ) : null}
          {isAuthenticated ? (
            <Button
              disabled={!canImportFromSae || importMutation.isPending || bulkSync.isPending}
              onClick={() => {
                setFeedback(null);
                void importMutation.mutateAsync();
              }}
              variant="secondary"
              title={
                !activeAccount
                  ? "Primero conectá una cuenta SAE."
                  : !browserWorkerOnline
                    ? "La conexión SAE no está disponible."
                    : undefined
              }
              size="sm"
            >
              <DownloadCloud className="h-4 w-4" />
              {importMutation.isPending ? "Importando SAE..." : "Importar desde SAE"}
            </Button>
          ) : null}
          <Button asChild size="sm">
            <Link to="/expedientes/nuevo">
              Nuevo expediente
              <ArrowRight className="h-4 w-4" />
            </Link>
          </Button>
        </div>
      </div>

      {feedback ? (
        <div
          className={`rounded-xl border px-4 py-3 text-sm ${
            feedback.tone === "success"
              ? "border-emerald-500/25 bg-emerald-500/10 text-emerald-200"
            : feedback.tone === "warning"
                ? "border-warning/30 bg-warning/10 text-warning"
                : "border-destructive/30 bg-destructive/10 text-destructive"
          }`}
        >
          <div className="flex flex-wrap items-center gap-2.5">
            <Badge
              tone={
                feedback.tone === "success"
                  ? "success"
                  : feedback.tone === "warning"
                    ? "warning"
                    : "destructive"
              }
            >
              SAE
            </Badge>
            <span>{feedback.message}</span>
          </div>
        </div>
      ) : null}

      <BulkCaseSyncPanel
        progress={bulkSync.progress}
        result={bulkSync.result}
        isPending={bulkSync.isPending}
        error={bulkSync.error instanceof Error ? bulkSync.error : null}
        onDismiss={bulkSync.reset}
      />

      {isAuthenticated && activeAccount && !browserWorkerOnline ? (
        <div className="rounded-xl border border-warning/30 bg-warning/10 px-4 py-3 text-sm text-warning">
          <div className="flex flex-col gap-2.5 lg:flex-row lg:items-center lg:justify-between">
            <div className="flex items-start gap-3">
              <WifiOff className="mt-0.5 h-4 w-4 shrink-0" />
              <div>
                <p className="font-medium text-foreground">Conector SAE no disponible</p>
                <p className="mt-1 leading-5 text-warning">
                  La importación desde SAE y la sincronización del expediente necesitan la conexión local activa.
                  Ejecutá <span className="font-mono">npm run sae:browser-worker</span> y volvé a intentar.
                </p>
              </div>
            </div>
            <div className="flex flex-wrap gap-2">
              <Button
                variant="secondary"
                size="sm"
                onClick={() => {
                  void refetchBrowserWorkerHealth();
                }}
                disabled={isCheckingBrowserWorker}
              >
                <RefreshCcw className={`h-4 w-4 ${isCheckingBrowserWorker ? "animate-spin" : ""}`} />
                {isCheckingBrowserWorker ? "Revisando..." : "Reintentar"}
              </Button>
              <Button asChild variant="outline" size="sm">
                <Link to="/configuracion/integraciones">Ver integración SAE</Link>
              </Button>
            </div>
          </div>
        </div>
      ) : null}

      <CaseFilters
        search={search}
        onSearchChange={setSearch}
        visibility={visibility}
        onVisibilityChange={setVisibility}
        priority={priority}
        onPriorityChange={setPriority}
      />

      {isLoading ? (
        <EmptyState
          icon={ArrowRight}
          title="Cargando expedientes"
          description="Preparando la base operativa para esta sesión."
        />
      ) : cases.length ? (
        <CaseTable
          cases={cases}
          onToggleArchived={(trackedCase, nextArchived) => {
            setFeedback(null);
            archiveMutation.mutate({ trackedCase, nextArchived });
          }}
          onToggleFollowUp={(trackedCase, enabled) => {
            setFeedback(null);
            followUpMutation.mutate({ trackedCase, enabled });
          }}
          onDeleteCase={(trackedCase) => {
            setFeedback(null);
            deleteMutation.mutate(trackedCase);
          }}
          pendingArchiveCaseId={archiveMutation.variables?.trackedCase.id}
          pendingFollowUpCaseId={followUpMutation.variables?.trackedCase.id}
          pendingDeleteCaseId={deleteMutation.variables?.id}
          isArchiving={archiveMutation.isPending}
          isTogglingFollowUp={followUpMutation.isPending}
          isDeleting={deleteMutation.isPending}
        />
      ) : (
        <EmptyState
          icon={ArrowRight}
          title="No hay expedientes para mostrar"
          description={
            isAuthenticated
              ? "Todavía no hay expedientes cargados para esta vista. Podés usar `Importar desde SAE` para traer tu lista."
              : "Ajustá los filtros o iniciá sesión para trabajar con tu base."
          }
        />
      )}
    </div>
  );
}
