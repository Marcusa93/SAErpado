import { AlertTriangle, CheckCircle2, LoaderCircle, XCircle } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import type { BulkCaseSyncProgress, BulkCaseSyncResult } from "@/types/domain";

interface BulkCaseSyncPanelProps {
  progress: BulkCaseSyncProgress;
  result: BulkCaseSyncResult | null;
  isPending: boolean;
  error?: Error | null;
  onDismiss?: () => void;
}

function resolveTone(result: BulkCaseSyncResult | null, error?: Error | null) {
  if (error) {
    return "destructive";
  }

  if (result?.status === "failed") {
    return "destructive";
  }

  if (result?.status === "partial") {
    return "warning";
  }

  if (result?.status === "success") {
    return "success";
  }

  return "neutral";
}

export function BulkCaseSyncPanel({
  progress,
  result,
  isPending,
  error,
  onDismiss
}: BulkCaseSyncPanelProps) {
  if (!isPending && !result && !error) {
    return null;
  }

  const tone = resolveTone(result, error);
  const badgeTone =
    tone === "destructive"
      ? "destructive"
      : tone === "warning"
        ? "warning"
        : tone === "success"
          ? "success"
          : "neutral";

  return (
    <Card className="panel-strong overflow-hidden rounded-2xl border-border-strong">
      <CardContent className="space-y-5 p-5">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
          <div className="space-y-3">
            <div className="flex flex-wrap items-center gap-2">
              <Badge tone={badgeTone} className="gap-2">
                {isPending ? (
                  <LoaderCircle className="h-3.5 w-3.5 animate-spin" />
                ) : error || result?.status === "failed" ? (
                  <XCircle className="h-3.5 w-3.5" />
                ) : result?.status === "partial" ? (
                  <AlertTriangle className="h-3.5 w-3.5" />
                ) : (
                  <CheckCircle2 className="h-3.5 w-3.5" />
                )}
                {isPending ? "Sincronización en curso" : "Resumen de corrida"}
              </Badge>
              <Badge tone="neutral">
                {progress.processedCases}/{progress.totalCases || result?.totalCases || 0} expedientes
              </Badge>
            </div>
            <div>
              <h3 className="text-xl">
                {isPending
                  ? "Sincronizando actuaciones SAE"
                  : error
                    ? "La corrida masiva no pudo iniciarse"
                    : result?.status === "failed"
                      ? "La corrida masiva terminó con errores"
                      : result?.status === "partial"
                        ? "La corrida masiva terminó con incidencias parciales"
                        : "La corrida masiva terminó correctamente"}
              </h3>
              <p className="mt-2 text-sm leading-6 text-muted">
                {isPending
                  ? progress.currentCaseNumber
                    ? `Procesando ${progress.currentCaseNumber}: ${progress.currentCaseCaption ?? "expediente SAE"}`
                    : "Preparando expedientes vinculados para sincronizar actuaciones."
                  : error
                    ? error.message
                    : result
                      ? `${result.successfulCases} expedientes sincronizados, ${result.failedCases} con error y ${result.casesWithNews} con novedades nuevas.`
                      : null}
              </p>
            </div>
          </div>
          {!isPending && onDismiss ? (
            <Button variant="ghost" size="sm" onClick={onDismiss}>
              Cerrar
            </Button>
          ) : null}
        </div>

        <div className="grid gap-3 md:grid-cols-5">
          <div className="rounded-lg border border-border bg-surface-strong px-4 py-3">
            <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-muted">
              Leídas
            </p>
            <p className="mt-2 text-xl font-semibold">{progress.totalMovementsRead}</p>
          </div>
          <div className="rounded-lg border border-border bg-surface-strong px-4 py-3">
            <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-muted">
              Nuevas
            </p>
            <p className="mt-2 text-xl font-semibold">{progress.totalNewMovements}</p>
          </div>
          <div className="rounded-lg border border-border bg-surface-strong px-4 py-3">
            <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-muted">
              Duplicadas
            </p>
            <p className="mt-2 text-xl font-semibold">{progress.totalDuplicateMovements}</p>
          </div>
          <div className="rounded-lg border border-border bg-surface-strong px-4 py-3">
            <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-muted">
              Con novedades
            </p>
            <p className="mt-2 text-xl font-semibold">{progress.casesWithNews}</p>
          </div>
          <div className="rounded-lg border border-border bg-surface-strong px-4 py-3">
            <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-muted">
              Errores
            </p>
            <p className="mt-2 text-xl font-semibold">{progress.failedCases}</p>
          </div>
        </div>

        {result?.failures.length ? (
          <div className="space-y-3">
            {result.failures.slice(0, 4).map((failure) => (
              <div
                key={failure.trackedCaseId}
                className="rounded-lg border border-destructive/25 bg-destructive/10 p-4"
              >
                <p className="text-sm font-medium text-foreground">{failure.caseNumber}</p>
                <p className="mt-1 text-sm text-muted">{failure.caption}</p>
                <p className="mt-2 text-sm text-destructive">{failure.message}</p>
              </div>
            ))}
            {result.failures.length > 4 ? (
              <p className="text-sm text-muted">
                {result.failures.length - 4} errores adicionales quedaron registrados en la corrida.
              </p>
            ) : null}
          </div>
        ) : null}
      </CardContent>
    </Card>
  );
}
