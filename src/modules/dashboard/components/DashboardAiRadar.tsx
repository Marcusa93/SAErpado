import { ArrowRight, Bot, Sparkles } from "lucide-react";
import { Link } from "react-router-dom";

import { PriorityBadge } from "@/components/shared/PriorityBadge";
import { EmptyState } from "@/components/shared/EmptyState";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { formatDateTime } from "@/lib/formatters";
import {
  MOVEMENT_TYPE_LABELS,
  SUGGESTED_WORKFLOW_LABELS
} from "@/lib/movement-classification";
import type { TrackedCase } from "@/types/domain";

interface DashboardAiRadarProps {
  trackedCases: TrackedCase[];
}

const urgencyRank = {
  critica: 4,
  alta: 3,
  media: 2,
  baja: 1
} as const;

export function DashboardAiRadar({ trackedCases }: DashboardAiRadarProps) {
  const cases = trackedCases
    .filter((trackedCase) => trackedCase.aiBriefOperational || trackedCase.aiBrief)
    .sort((left, right) => {
      const leftUrgency = left.aiBriefOperational
        ? urgencyRank[left.aiBriefOperational.urgency]
        : left.aiBrief
          ? urgencyRank[left.aiBrief.urgency]
          : 0;
      const rightUrgency = right.aiBriefOperational
        ? urgencyRank[right.aiBriefOperational.urgency]
        : right.aiBrief
          ? urgencyRank[right.aiBrief.urgency]
          : 0;

      if (leftUrgency !== rightUrgency) {
        return rightUrgency - leftUrgency;
      }

      return (right.pendingMovementsCount ?? 0) - (left.pendingMovementsCount ?? 0);
    })
    .slice(0, 3);

  if (!cases.length) {
    return (
      <EmptyState
        icon={Bot}
        title="Sin lecturas IA todavía"
        description="Después de la próxima sync con IA activa, acá vas a ver un radar con el criterio operativo del sistema."
      />
    );
  }

  return (
    <Card className="h-full overflow-hidden border-border-strong">
      <CardHeader className="flex-row items-end justify-between">
        <div>
          <CardTitle>Radar IA</CardTitle>
          <CardDescription>
            Lectura operativa automática de los expedientes que hoy merecen foco.
          </CardDescription>
        </div>
        <Button asChild variant="ghost" size="sm">
          <Link to="/operativa">
            Ir a novedades
            <ArrowRight className="h-4 w-4" />
          </Link>
        </Button>
      </CardHeader>

      <CardContent className="space-y-4">
        {cases.map((trackedCase) => {
          const brief = trackedCase.aiBrief;
          const operationalBrief = trackedCase.aiBriefOperational;

          if (!brief || !operationalBrief) {
            return null;
          }

          return (
            <article
              key={trackedCase.id}
              className="rounded-xl border border-border bg-surface-strong p-4"
            >
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="space-y-3">
                  <div className="flex flex-wrap gap-2">
                    <Badge tone="primary">IA</Badge>
                    <PriorityBadge priority={operationalBrief.urgency} />
                    <Badge tone="neutral">
                      {MOVEMENT_TYPE_LABELS[operationalBrief.movementType]}
                    </Badge>
                    <Badge tone="success">
                      {SUGGESTED_WORKFLOW_LABELS[operationalBrief.suggestedWorkflow]}
                    </Badge>
                    {trackedCase.pendingMovementsCount > 0 ? (
                      <Badge tone="warning">
                        {trackedCase.pendingMovementsCount} pendiente
                        {trackedCase.pendingMovementsCount === 1 ? "" : "s"}
                      </Badge>
                    ) : null}
                  </div>
                  <div>
                    <p className="text-sm font-semibold text-foreground">
                      {trackedCase.caseNumber} · {trackedCase.caption}
                    </p>
                    <p className="mt-1 line-clamp-1 text-sm text-muted">
                      {trackedCase.court ?? "Sin juzgado visible"}
                    </p>
                  </div>
                </div>

                <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-primary/12 text-primary">
                  <Sparkles className="h-4 w-4" />
                </div>
              </div>

              <div className="mt-4 grid gap-3 rounded-[20px] border border-border/70 bg-background/35 px-4 py-4">
                <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-primary">
                  {operationalBrief.headline}
                </p>
                <p className="line-clamp-1 text-sm font-medium text-foreground">
                  {operationalBrief.focus}
                </p>
                <p className="line-clamp-1 text-sm text-muted">{operationalBrief.impact}</p>
                <p className="line-clamp-1 text-sm text-foreground">
                  {operationalBrief.nextAction}
                </p>
              </div>

              <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
                <p className="text-xs text-muted">
                  Actualizado {formatDateTime(brief.generatedAt)} · foco en la última actuación
                </p>
                <Button asChild variant="secondary" size="sm">
                  <Link to={`/expedientes/${trackedCase.id}`}>Abrir expediente</Link>
                </Button>
              </div>
            </article>
          );
        })}
      </CardContent>
    </Card>
  );
}
