import { ArrowRight, Eye } from "lucide-react";
import { Link } from "react-router-dom";

import { PriorityBadge } from "@/components/shared/PriorityBadge";
import { StatusBadge } from "@/components/shared/StatusBadge";
import { EmptyState } from "@/components/shared/EmptyState";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { formatDateTime, formatRelativeTime } from "@/lib/formatters";
import type { CaseMovement, TrackedCase } from "@/types/domain";

interface RecentPendingMovementsProps {
  movements: CaseMovement[];
  trackedCases: TrackedCase[];
}

export function RecentPendingMovements({
  movements,
  trackedCases
}: RecentPendingMovementsProps) {
  if (!movements.length) {
    return (
      <EmptyState
        icon={Eye}
        title="Sin novedades pendientes"
        description="Las últimas actuaciones SAE ya fueron revisadas o todavía no entraron novedades nuevas."
      />
    );
  }

  return (
    <Card className="h-full">
      <CardHeader className="flex-row items-end justify-between">
        <div>
          <CardTitle>Últimas novedades SAE</CardTitle>
          <CardDescription>
            Lo más reciente que quedó pendiente de revisión jurídica.
          </CardDescription>
        </div>
        <Button asChild variant="ghost" size="sm">
          <Link to="/expedientes">
            Ir a expedientes
            <ArrowRight className="h-4 w-4" />
          </Link>
        </Button>
      </CardHeader>
      <CardContent className="space-y-4">
        {movements.map((movement) => {
          const trackedCase = trackedCases.find((entry) => entry.id === movement.trackedCaseId);

          return (
            <article
              key={movement.id}
              className="rounded-xl border border-warning/20 bg-warning/5 p-4"
            >
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <div className="flex flex-wrap gap-2">
                    <Badge tone="warning">Pendiente</Badge>
                    <StatusBadge status={trackedCase?.internalStatus ?? "activo"} />
                    <PriorityBadge priority={trackedCase?.priority ?? "media"} />
                  </div>
                  <h4 className="mt-3 text-lg">{movement.title}</h4>
                  <p className="mt-1 text-sm text-muted">
                    {trackedCase?.caseNumber} · {trackedCase?.caption}
                  </p>
                </div>
                <div className="text-right text-sm text-muted">
                  <p>{formatDateTime(movement.detectedAt)}</p>
                  <p className="mt-1">{formatRelativeTime(movement.detectedAt)}</p>
                </div>
              </div>

              {movement.body ? (
                <p className="mt-3 line-clamp-3 text-sm leading-6 text-muted">{movement.body}</p>
              ) : null}

              <div className="mt-4 flex items-center justify-between gap-3">
                <div className="flex flex-wrap gap-2">
                  <span className="rounded-full bg-surface-muted px-3 py-1 text-xs text-muted">
                    {movement.movementType ?? "acto procesal"}
                  </span>
                  {movement.importSyncLogId ? (
                    <span className="rounded-full bg-surface-muted px-3 py-1 text-xs text-muted">
                      vinculado a sync
                    </span>
                  ) : null}
                </div>
                {trackedCase ? (
                  <Button asChild variant="secondary" size="sm">
                    <Link to={`/expedientes/${trackedCase.id}`}>Revisar expediente</Link>
                  </Button>
                ) : null}
              </div>
            </article>
          );
        })}
      </CardContent>
    </Card>
  );
}
