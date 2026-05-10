import { ArrowRight, Clock3 } from "lucide-react";
import { Link } from "react-router-dom";

import { PriorityBadge } from "@/components/shared/PriorityBadge";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { describeLatestActivity, describeTrackedCaseOperationalAge } from "@/lib/legal-date";
import type { TrackedCase } from "@/types/domain";

interface DashboardAttentionCasesCardProps {
  cases: TrackedCase[];
}

const urgencyRank = {
  critica: 4,
  alta: 3,
  media: 2,
  baja: 1
} as const;

export function DashboardAttentionCasesCard({
  cases
}: DashboardAttentionCasesCardProps) {
  const visibleCases = cases
    .slice()
    .sort((left, right) => {
      const leftUrgency = left.aiBriefOperational
        ? urgencyRank[left.aiBriefOperational.urgency]
        : urgencyRank[left.priority];
      const rightUrgency = right.aiBriefOperational
        ? urgencyRank[right.aiBriefOperational.urgency]
        : urgencyRank[right.priority];

      if (leftUrgency !== rightUrgency) {
        return rightUrgency - leftUrgency;
      }

      if (left.pendingMovementsCount !== right.pendingMovementsCount) {
        return right.pendingMovementsCount - left.pendingMovementsCount;
      }

      return new Date(right.lastActivityAt ?? 0).getTime() - new Date(left.lastActivityAt ?? 0).getTime();
    })
    .slice(0, 5);

  return (
    <Card className="h-full overflow-hidden border-border-strong">
      <CardHeader className="flex-row items-end justify-between gap-3">
        <div>
          <CardTitle>Expedientes para abrir ahora</CardTitle>
          <CardDescription>
            Casos con novedad o criterio operativo suficiente para tomar decisión.
          </CardDescription>
        </div>
        <Button asChild variant="ghost" size="sm">
          <Link to="/operativa">Ver operativa</Link>
        </Button>
      </CardHeader>
      <CardContent className="space-y-3">
        {visibleCases.map((trackedCase) => {
          const nextStep =
            trackedCase.caseOperationalState?.nextStep.label ??
            trackedCase.aiBriefOperational?.nextAction ??
            "Abrir expediente";
          const focusLabel =
            trackedCase.caseOperationalState?.nextStep.label ??
            trackedCase.latestRelevantMovement?.title ??
            trackedCase.aiBriefOperational?.focus ??
            "Sin actuación relevante";

          return (
            <article
              key={trackedCase.id}
              className="rounded-xl border border-border bg-surface-strong px-4 py-3"
            >
              <div className="flex flex-col gap-3 md:flex-row md:items-start md:justify-between">
                <div className="min-w-0 space-y-2">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <PriorityBadge priority={trackedCase.aiBriefOperational?.urgency ?? trackedCase.priority} />
                    {trackedCase.pendingMovementsCount > 0 ? (
                      <Badge tone="warning" className="px-2 py-0.5 text-[10px]">
                        {trackedCase.pendingMovementsCount} pendiente{trackedCase.pendingMovementsCount === 1 ? "" : "s"}
                      </Badge>
                    ) : null}
                  </div>
                  <div>
                    <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-muted">
                      {trackedCase.caseNumber}
                    </p>
                    <h4 className="mt-1 text-sm font-semibold leading-5 text-foreground">
                      {trackedCase.caption}
                    </h4>
                    <p className="mt-1 line-clamp-1 text-sm text-muted">
                      {trackedCase.court ?? "Sin juzgado visible"}
                    </p>
                  </div>
                  <div className="grid gap-2 sm:grid-cols-2">
                    <div className="rounded-lg border border-border/70 bg-background/35 px-3 py-2">
                      <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-muted">
                        Actuación foco
                      </p>
                      <p className="mt-1 line-clamp-2 text-sm leading-5 text-foreground">
                        {focusLabel}
                      </p>
                    </div>
                    <div className="rounded-lg border border-primary/20 bg-primary/[0.06] px-3 py-2">
                      <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-primary">
                        Qué hacer ahora
                      </p>
                      <p className="mt-1 line-clamp-2 text-sm leading-5 text-foreground">
                        {nextStep}
                      </p>
                    </div>
                  </div>
                </div>
                <div className="flex shrink-0 flex-wrap items-center gap-2 md:w-[11rem] md:justify-end">
                  <div className="inline-flex items-center gap-1 rounded-full bg-surface-muted px-2.5 py-1 text-[11px] text-muted">
                    <Clock3 className="h-3.5 w-3.5" />
                    {describeTrackedCaseOperationalAge(trackedCase)}
                  </div>
                  <p className="w-full text-xs text-muted md:text-right">
                    {describeLatestActivity(
                      trackedCase.latestRelevantMovement,
                      trackedCase.lastActivityAt
                    )}
                  </p>
                  <Button asChild size="sm">
                    <Link to={`/operativa?trackedCaseId=${trackedCase.id}`}>
                      Ver decisión
                      <ArrowRight className="h-4 w-4" />
                    </Link>
                  </Button>
                  <Button asChild variant="ghost" size="sm">
                    <Link to={`/expedientes/${trackedCase.id}`}>
                      Abrir caso
                      <ArrowRight className="h-4 w-4" />
                    </Link>
                  </Button>
                </div>
              </div>
            </article>
          );
        })}
      </CardContent>
    </Card>
  );
}
