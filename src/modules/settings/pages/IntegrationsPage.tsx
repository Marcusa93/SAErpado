import { useQuery } from "@tanstack/react-query";
import { Cpu, DatabaseBackup, RefreshCcw, WifiOff } from "lucide-react";

import { useAuth } from "@/app/providers/AuthProvider";
import { EmptyState } from "@/components/shared/EmptyState";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { useBrowserWorkerHealth } from "@/hooks/useBrowserWorkerHealth";
import { useIntegrationAccounts } from "@/hooks/useIntegrationAccounts";
import { formatDateTime } from "@/lib/formatters";
import { getBrowserConnectorUrl } from "@/services/api/browser-connector";
import { getRecentSyncLogs } from "@/services/api/integrations";

import { IntegrationAccountForm } from "../components/IntegrationAccountForm";

export function IntegrationsPage() {
  const { loading, isAuthenticated, session } = useAuth();
  const { data: accounts = [] } = useIntegrationAccounts();
  const { data: syncLogs = [] } = useQuery({
    queryKey: ["recent-sync-logs", isAuthenticated ? session?.user.id ?? "live" : "demo"],
    queryFn: () => getRecentSyncLogs(8),
    enabled: !loading
  });
  const saeAccount = accounts.find((account) => account.provider === "sae");
  const {
    data: browserWorkerHealth,
    refetch: refetchBrowserWorkerHealth,
    isFetching: isCheckingBrowserWorker
  } = useBrowserWorkerHealth({ enabled: isAuthenticated });

  return (
    <div className="space-y-6">
      {isAuthenticated ? (
        <Card className="panel-strong overflow-hidden rounded-2xl border-border-strong">
          <CardHeader>
            <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
              <div>
                <CardTitle>Conector SAE local</CardTitle>
                <CardDescription className="mt-2 max-w-3xl">
                  Este proceso local habilita importación, sincronización y apertura de documentos desde SAE.
                </CardDescription>
              </div>
              <div className="flex flex-wrap items-center gap-3">
                <Badge tone={browserWorkerHealth?.online ? "success" : "warning"} className="gap-2">
                  {browserWorkerHealth?.online ? (
                    <Cpu className="h-3.5 w-3.5" />
                  ) : (
                    <WifiOff className="h-3.5 w-3.5" />
                  )}
                  {browserWorkerHealth?.online ? "Conector activo" : "Conector inactivo"}
                </Badge>
                <Button
                  variant="secondary"
                  onClick={() => {
                    void refetchBrowserWorkerHealth();
                  }}
                  disabled={isCheckingBrowserWorker}
                >
                  <RefreshCcw className={`h-4 w-4 ${isCheckingBrowserWorker ? "animate-spin" : ""}`} />
                  {isCheckingBrowserWorker ? "Revisando..." : "Revisar estado"}
                </Button>
              </div>
            </div>
          </CardHeader>
          <CardContent className="grid gap-4 md:grid-cols-3">
            <div className="rounded-xl border border-border bg-surface-strong p-4">
              <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-muted">
                Endpoint local
              </p>
              <p className="mt-3 break-all text-sm font-medium">{getBrowserConnectorUrl()}</p>
              <p className="mt-1 text-sm text-muted">Chequeos y operaciones de conexión SAE</p>
            </div>
            <div className="rounded-xl border border-border bg-surface-strong p-4">
              <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-muted">
                Último chequeo
              </p>
              <p className="mt-3 text-sm font-medium">
                {formatDateTime(browserWorkerHealth?.checkedAt)}
              </p>
              <p className="mt-1 text-sm text-muted">{browserWorkerHealth?.message ?? "Sin chequeo todavía"}</p>
            </div>
            <div className="rounded-xl border border-border bg-surface-strong p-4">
              <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-muted">
                Comando
              </p>
              <p className="mt-3 font-mono text-sm font-medium">npm run sae:browser-worker</p>
              <p className="mt-1 text-sm text-muted">
                Ejecutalo en este equipo antes de importar o sincronizar expedientes.
              </p>
            </div>
          </CardContent>
        </Card>
      ) : null}

      <div className="grid gap-6 xl:grid-cols-[0.85fr_1.15fr]">
        <IntegrationAccountForm account={saeAccount} />

        <Card>
          <CardHeader>
            <CardTitle>Últimos logs técnicos</CardTitle>
            <CardDescription>
              Registro reciente de búsquedas, sincronizaciones y eventos de la conexión SAE.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            {syncLogs.length ? (
              syncLogs.map((log) => (
                <div key={log.id} className="rounded-lg border border-border bg-surface-strong p-4">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <p className="text-xs font-semibold uppercase tracking-[0.18em] text-primary">
                        {log.connectorMode}
                      </p>
                      <h4 className="mt-2 text-lg">{log.syncScope}</h4>
                    </div>
                    <p className="text-sm text-muted">{formatDateTime(log.startedAt)}</p>
                  </div>
                  <p className="mt-3 text-sm text-muted">
                    Estado {log.status} · {log.itemsRead} actuaciones leídas · {log.newMovements} nuevas
                    {typeof log.rawMeta.duplicateMovements === "number"
                      ? ` · ${log.rawMeta.duplicateMovements} duplicadas`
                      : ""}
                  </p>
                  {log.errorMessage ? (
                    <p className="mt-2 text-sm text-destructive">{log.errorMessage}</p>
                  ) : null}
                </div>
              ))
            ) : (
              <EmptyState
                icon={DatabaseBackup}
                title="Todavía no hay eventos registrados"
                description="Cuando uses la conexión SAE o corras sincronizaciones, el historial va a aparecer acá."
              />
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
