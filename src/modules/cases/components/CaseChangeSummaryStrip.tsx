import {
  ArrowUpRight,
  Bot,
  Radar,
  RefreshCcw,
  Sparkles
} from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { formatDateTime, formatRelativeTime } from "@/lib/formatters";
import { formatStandaloneJudicialDate } from "@/lib/legal-date";
import {
  MOVEMENT_TYPE_LABELS,
  SUGGESTED_WORKFLOW_LABELS
} from "@/lib/movement-classification";
import type { CaseDetail } from "@/types/domain";

interface CaseChangeSummaryStripProps {
  trackedCase: CaseDetail;
  onFocusMovement?: () => void;
}

function readNumericMeta(value: unknown) {
  return typeof value === "number" && Number.isFinite(value) ? value : 0;
}

function describeSyncScope(value?: string) {
  if (value === "case_refresh") {
    return "Actualización breve";
  }

  if (value === "case_detail_sync") {
    return "Sincronización profunda";
  }

  return "Sync SAE";
}

export function CaseChangeSummaryStrip({
  trackedCase,
  onFocusMovement
}: CaseChangeSummaryStripProps) {
  const latestLog = trackedCase.syncLogs[0];
  const operationalBrief = trackedCase.aiBriefOperational;
  const latestFocusMovementTitle =
    trackedCase.aiBrief?.focusMovementTitle ??
    (typeof latestLog?.rawMeta.aiFocusMovementTitle === "string"
      ? latestLog.rawMeta.aiFocusMovementTitle
      : undefined);
  const latestFocusMovementDate =
    trackedCase.aiBrief?.focusMovementDate ??
    (typeof latestLog?.rawMeta.aiFocusMovementDate === "string"
      ? latestLog.rawMeta.aiFocusMovementDate
      : undefined);
  const newMovements = latestLog?.newMovements ?? 0;
  const newSuggestions = readNumericMeta(latestLog?.rawMeta.newOperationalSuggestions);
  const newDocuments = latestLog?.newDocuments ?? 0;
  const hasSignals =
    Boolean(latestLog) ||
    Boolean(latestFocusMovementTitle) ||
    newMovements > 0 ||
    newSuggestions > 0 ||
    newDocuments > 0;

  if (!hasSignals) {
    return null;
  }

  return (
    <Card className="panel-strong animate-rise overflow-hidden rounded-xl border-border-strong">
      <CardContent className="space-y-3 px-4 py-4">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div className="max-w-3xl space-y-1.5">
            <div className="flex flex-wrap items-center gap-2">
              <Badge tone="primary">Cambios detectados</Badge>
              {latestLog ? <Badge tone="neutral">{describeSyncScope(latestLog.syncScope)}</Badge> : null}
              {operationalBrief ? <Badge tone="success">Lectura actualizada</Badge> : null}
            </div>
            <h3 className="max-w-2xl text-base font-semibold sm:text-lg">
              {newMovements > 0
                ? `${newMovements} movimiento${newMovements === 1 ? "" : "s"} nuevo${newMovements === 1 ? "" : "s"} detectado${newMovements === 1 ? "" : "s"}`
                : "La última actualización dejó el expediente al día"}
            </h3>
            <p className="text-sm leading-5 text-muted">
              {latestLog?.finishedAt
                ? `Última sync ${formatRelativeTime(latestLog.finishedAt)} · ${formatDateTime(latestLog.finishedAt)}`
                : "La ficha ya muestra el pulso operativo más reciente del expediente."}
            </p>
          </div>
          {latestFocusMovementTitle && onFocusMovement ? (
            <Button variant="surface" onClick={onFocusMovement} size="sm" className="w-full sm:w-auto">
              <ArrowUpRight className="h-4 w-4" />
              Ir a la actuación foco
            </Button>
          ) : null}
        </div>

        <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-4">
          <article className="min-w-0 rounded-lg border border-border bg-surface-strong px-3 py-2.5">
            <div className="flex items-center gap-2">
              <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
                <RefreshCcw className="h-4 w-4" />
              </div>
              <div className="min-w-0">
                <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-muted">
                  Movimientos
                </p>
                <p className="text-sm font-semibold text-foreground">
                  {newMovements > 0
                    ? `${newMovements} nuevo${newMovements === 1 ? "" : "s"}`
                    : "Sin novedades"}
                </p>
              </div>
            </div>
          </article>

          <article className="min-w-0 rounded-lg border border-border bg-surface-strong px-3 py-2.5">
            <div className="flex items-center gap-2">
              <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-warning/12 text-warning">
                <Radar className="h-4 w-4" />
              </div>
              <div className="min-w-0">
                <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-muted">
                  Actuación foco
                </p>
                <p className="line-clamp-2 text-sm font-semibold leading-5 text-foreground">
                  {latestFocusMovementTitle ?? "Sin foco detectado"}
                </p>
                {latestFocusMovementDate ? (
                  <p className="mt-0.5 text-xs text-muted">
                    {formatStandaloneJudicialDate(latestFocusMovementDate)}
                  </p>
                ) : null}
              </div>
            </div>
          </article>

          <article className="min-w-0 rounded-lg border border-border bg-surface-strong px-3 py-2.5">
            <div className="flex items-center gap-2">
              <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-success/12 text-success">
                <Bot className="h-4 w-4" />
              </div>
              <div className="min-w-0">
                <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-muted">
                  Lectura
                </p>
                <p className="line-clamp-2 text-sm font-semibold leading-5 text-foreground">
                  {operationalBrief?.headline ?? "Sin lectura disponible"}
                </p>
              </div>
            </div>
            {operationalBrief ? (
              <div className="mt-2 flex flex-wrap gap-1.5">
                <Badge tone="neutral" className="px-2 py-0.5 text-[10px]">
                  {MOVEMENT_TYPE_LABELS[operationalBrief.movementType]}
                </Badge>
                <Badge tone="success" className="px-2 py-0.5 text-[10px]">
                  {SUGGESTED_WORKFLOW_LABELS[operationalBrief.suggestedWorkflow]}
                </Badge>
              </div>
            ) : null}
          </article>

          <article className="min-w-0 rounded-lg border border-border bg-surface-strong px-3 py-2.5">
            <div className="flex items-center gap-2">
              <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-primary/12 text-primary">
                <Sparkles className="h-4 w-4" />
              </div>
              <div className="min-w-0">
                <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-muted">
                  Novedades
                </p>
                <p className="text-sm font-semibold text-foreground">
                  {newSuggestions > 0
                    ? `${newSuggestions} sugerencia${newSuggestions === 1 ? "" : "s"}`
                    : newDocuments > 0
                      ? `${newDocuments} adjunto${newDocuments === 1 ? "" : "s"}`
                      : "Sin nuevas"}
                </p>
              </div>
            </div>
          </article>
        </div>
      </CardContent>
    </Card>
  );
}
