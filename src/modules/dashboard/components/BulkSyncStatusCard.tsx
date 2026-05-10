import {
  Activity,
  ArrowRight,
  BellRing,
  Bot,
  FolderSearch,
  RefreshCcw,
  TriangleAlert
} from "lucide-react";
import { Link } from "react-router-dom";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import {
  formatDateTime,
  formatDurationBetween,
  formatNumber
} from "@/lib/formatters";
import type { BulkSyncRun, BulkSyncRunDigest, IntegrationAccount } from "@/types/domain";

interface BulkSyncStatusCardProps {
  account: IntegrationAccount | null;
  digest: BulkSyncRunDigest | null | undefined;
}

function resolveRunTone(run: BulkSyncRun | null | undefined) {
  if (!run) {
    return "neutral";
  }

  if (run.status === "failed") {
    return "destructive";
  }

  if (run.status === "partial") {
    return "warning";
  }

  if (run.status === "success") {
    return "success";
  }

  return "neutral";
}

function resolveRunLabel(run: BulkSyncRun | null | undefined) {
  if (!run) {
    return "Sin corridas";
  }

  if (run.status === "running") {
    return "En curso";
  }

  if (run.status === "partial") {
    return "Parcial";
  }

  if (run.status === "failed") {
    return "Fallida";
  }

  return "Exitosa";
}

export function BulkSyncStatusCard({
  account,
  digest
}: BulkSyncStatusCardProps) {
  const latestRun = digest?.run;
  const automationEnabled = account?.config.automationEnabled === true;
  const frequencyMinutes = account?.config.syncEveryMinutes;
  const runTone = resolveRunTone(latestRun);
  const failuresCount = latestRun?.failures.length ?? 0;
  const runId = latestRun?.id;
  const minCaseNewThreshold = 3;

  return (
    <Card className="panel-strong overflow-hidden rounded-2xl border-border-strong">
      <CardHeader className="relative overflow-hidden">
        <div className="absolute inset-y-0 right-0 w-56 bg-[radial-gradient(circle_at_top_right,rgba(15,92,166,0.16),transparent_70%)]" />
        <div className="relative flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
          <div className="space-y-3">
            <div className="flex flex-wrap items-center gap-2">
              <Badge tone={automationEnabled ? "success" : "neutral"} className="gap-2">
                <Bot className="h-3.5 w-3.5" />
                {automationEnabled ? "Automatización activa" : "Automatización inactiva"}
              </Badge>
              <Badge tone={runTone}>{resolveRunLabel(latestRun)}</Badge>
            </div>
            <div>
              <CardTitle>Última sincronización SAE</CardTitle>
              <CardDescription className="mt-2 max-w-2xl">
                Esta automatización reutiliza la sincronización masiva actual y funciona mientras la app siga abierta y la conexión SAE local esté disponible.
              </CardDescription>
            </div>
          </div>
          <div className="rounded-xl border border-border bg-surface-strong px-4 py-3">
            <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-muted">
              Frecuencia
            </p>
            <p className="mt-2 text-base font-medium">
              {typeof frequencyMinutes === "number"
                ? `Cada ${frequencyMinutes} min`
                : "Sin configurar"}
            </p>
            <p className="mt-1 text-sm text-muted">
              {latestRun
                ? latestRun.triggerType === "scheduled"
                  ? "Última corrida automática"
                  : "Última corrida manual"
                : "Todavía no hay corridas globales"}
            </p>
          </div>
        </div>
      </CardHeader>

      <CardContent className="space-y-5">
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-5">
          <div className="rounded-xl border border-border bg-surface-strong p-4">
            <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-muted">
              Última ejecución
            </p>
            <p className="mt-3 text-base font-medium">{formatDateTime(latestRun?.startedAt)}</p>
            <p className="mt-1 text-sm text-muted">
              {latestRun ? `Trigger ${latestRun.triggerType}` : "Todavía no se registraron corridas"}
            </p>
          </div>
          <div className="rounded-xl border border-border bg-surface-strong p-4">
            <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-muted">
              Duración
            </p>
            <p className="mt-3 text-base font-medium">
              {latestRun?.status === "running"
                ? "En curso"
                : formatDurationBetween(latestRun?.startedAt, latestRun?.finishedAt)}
            </p>
            <p className="mt-1 text-sm text-muted">
              {latestRun?.status === "running" ? "La corrida todavía está en curso" : "Tiempo total de la corrida"}
            </p>
          </div>
          <div className="rounded-xl border border-border bg-surface-strong p-4">
            <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-muted">
              Expedientes
            </p>
            <p className="mt-3 text-base font-medium">{formatNumber(latestRun?.processedCases ?? 0)}</p>
            <p className="mt-1 text-sm text-muted">
              {formatNumber(latestRun?.casesWithNews ?? 0)} con novedades
            </p>
          </div>
          <div className="rounded-xl border border-border bg-surface-strong p-4">
            <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-muted">
              Actuaciones nuevas
            </p>
            <p className="mt-3 text-base font-medium">
              {formatNumber(latestRun?.totalNewMovements ?? 0)}
            </p>
            <p className="mt-1 text-sm text-muted">
              {formatNumber(latestRun?.totalDuplicateMovements ?? 0)} duplicadas
            </p>
          </div>
          <div className="rounded-xl border border-border bg-surface-strong p-4">
            <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-muted">
              Errores
            </p>
            <p className="mt-3 text-base font-medium">{formatNumber(failuresCount)}</p>
            <p className="mt-1 text-sm text-muted">
              {formatNumber(latestRun?.totalMovementsRead ?? 0)} leídas en total
            </p>
          </div>
        </div>

        <div className="grid gap-4 lg:grid-cols-[1.05fr_0.95fr]">
          <div className="rounded-[26px] border border-border bg-surface-muted p-5">
            <div className="flex items-start gap-3">
              <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-primary/12 text-primary">
                <RefreshCcw className="h-4 w-4" />
              </div>
              <div className="space-y-1">
                <h3 className="text-lg">Estado operativo</h3>
                <p className="text-sm leading-6 text-muted">
                  {automationEnabled
                    ? "La automatización está armada sobre la corrida global existente. Si la app sigue abierta, intenta sincronizar SAE según la frecuencia configurada y registra cada corrida en bulk_sync_runs."
                    : "La automatización todavía está inactiva. La sync masiva sigue disponible manualmente y podés activarla desde Integraciones."}
                </p>
              </div>
            </div>
          </div>

          <div className="rounded-[26px] border border-border bg-surface-muted p-5">
            <div className="flex items-start gap-3">
              <div
                className={`flex h-11 w-11 items-center justify-center rounded-2xl ${
                  failuresCount > 0 || latestRun?.status === "failed"
                    ? "bg-warning/12 text-warning"
                    : "bg-success/12 text-success"
                }`}
              >
                {failuresCount > 0 || latestRun?.status === "failed" ? (
                  <TriangleAlert className="h-4 w-4" />
                ) : (
                  <Activity className="h-4 w-4" />
                )}
              </div>
              <div className="space-y-1">
                <h3 className="text-lg">Trazabilidad</h3>
                <p className="text-sm leading-6 text-muted">
                  {digest
                    ? digest.summaryText
                    : "Todavía no hay una corrida global registrada. La primera ejecución va a dejar métricas completas para auditoría técnica."}
                </p>
              </div>
            </div>
          </div>
        </div>

        <div className="grid gap-4 xl:grid-cols-[1.05fr_0.95fr]">
          <div className="rounded-[26px] border border-border bg-surface-muted p-5">
            <div className="flex items-start gap-3">
              <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-primary/12 text-primary">
                <BellRing className="h-4 w-4" />
              </div>
              <div className="w-full space-y-4">
                <div className="space-y-1">
                  <h3 className="text-lg">Lectura operativa</h3>
                  <p className="text-sm leading-6 text-muted">
                    {digest?.summaryText ??
                      "Cuando exista una corrida global registrada, acá vas a tener una lectura resumida y accionable de lo último que entró desde SAE."}
                  </p>
                </div>

                <div className="flex flex-wrap gap-2">
                  {runId ? (
                    <Button asChild size="sm" variant="secondary">
                      <Link to={`/operativa?runId=${runId}`}>Ver última corrida</Link>
                    </Button>
                  ) : (
                    <Button size="sm" variant="secondary" disabled>
                      Ver última corrida
                    </Button>
                  )}
                  <Button asChild size="sm" variant="secondary">
                    <Link to="/operativa?imported=today">Importadas hoy</Link>
                  </Button>
                  {runId ? (
                    <Button asChild size="sm" variant="outline">
                      <Link to={`/operativa?runId=${runId}&minCaseNew=${minCaseNewThreshold}`}>
                        {minCaseNewThreshold}+ nuevas por expediente
                      </Link>
                    </Button>
                  ) : (
                    <Button size="sm" variant="outline" disabled>
                      {minCaseNewThreshold}+ nuevas por expediente
                    </Button>
                  )}
                </div>
              </div>
            </div>
          </div>

          <div className="rounded-[26px] border border-border bg-surface-muted p-5">
            <div className="flex items-start gap-3">
              <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-primary/12 text-primary">
                <FolderSearch className="h-4 w-4" />
              </div>
              <div className="w-full space-y-4">
                <div className="space-y-1">
                  <h3 className="text-lg">Expedientes con más novedades</h3>
                  <p className="text-sm leading-6 text-muted">
                    Priorizá primero los expedientes con más actuaciones nuevas en la última corrida.
                  </p>
                </div>

                {digest?.topCases.length ? (
                  <div className="space-y-3">
                    {digest.topCases.map((trackedCase) => (
                      <div
                        key={trackedCase.syncLogId}
                        className="flex items-center justify-between gap-3 rounded-[20px] border border-border bg-surface-strong px-4 py-3"
                      >
                        <div className="min-w-0">
                          <p className="text-sm font-medium text-foreground">
                            {trackedCase.caseNumber}
                          </p>
                          <p className="truncate text-sm text-muted">
                            {trackedCase.caption}
                          </p>
                          <p className="mt-1 text-xs text-muted">
                            {trackedCase.court ?? "Tribunal sin registrar"}
                          </p>
                        </div>
                        <div className="flex items-center gap-3">
                          <div className="text-right text-xs text-muted">
                            <p>{formatNumber(trackedCase.newMovements)} nuevas</p>
                            <p>{formatNumber(trackedCase.duplicateMovements)} duplicadas</p>
                          </div>
                          <Button asChild size="sm" variant="ghost">
                            <Link
                              to={
                                runId
                                  ? `/operativa?runId=${runId}&trackedCaseId=${trackedCase.trackedCaseId}`
                                  : `/operativa?trackedCaseId=${trackedCase.trackedCaseId}`
                              }
                            >
                              Ver
                              <ArrowRight className="h-4 w-4" />
                            </Link>
                          </Button>
                        </div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="text-sm leading-6 text-muted">
                    La última corrida no dejó expedientes con actuaciones nuevas para destacar.
                  </p>
                )}
              </div>
            </div>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}
