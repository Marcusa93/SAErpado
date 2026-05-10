import { ArrowRight } from "lucide-react";
import { Link } from "react-router-dom";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { formatRelativeTime } from "@/lib/formatters";
import type { OperationalEventInboxItem } from "@/types/domain";
import {
  buildOperationalEventCaseHref,
  operationalEventTypeLabel,
  operationalStatusLabel,
  operationalStatusTone,
  operationalUrgencyTone
} from "@/modules/notifications/lib/operationalEventUi";

interface DashboardRecentChangesCardProps {
  events: OperationalEventInboxItem[];
  pendingSuggestionsCount: number;
}

function isVisibleEvent(status: OperationalEventInboxItem["status"]) {
  return status === "new" || status === "in_review" || status === "accepted";
}

export function DashboardRecentChangesCard({
  events,
  pendingSuggestionsCount
}: DashboardRecentChangesCardProps) {
  const visibleEvents = events.filter((event) => isVisibleEvent(event.status)).slice(0, 5);

  return (
    <Card className="h-full overflow-hidden border-border-strong">
      <CardHeader className="flex-row items-end justify-between gap-3">
        <div>
          <CardTitle>Cambios recientes</CardTitle>
          <CardDescription>
            Lo último que movió criterio operativo en el estudio.
          </CardDescription>
        </div>
        <Button asChild variant="ghost" size="sm">
          <Link to="/operativa">Ver decisiones</Link>
        </Button>
      </CardHeader>
      <CardContent className="space-y-3">
        {pendingSuggestionsCount > 0 ? (
          <div className="rounded-lg border border-primary/20 bg-primary/8 px-4 py-3">
            <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-primary">
              Revisión pendiente
            </p>
            <p className="mt-1 text-sm leading-5 text-foreground">
              Hay {pendingSuggestionsCount} propuesta{pendingSuggestionsCount === 1 ? "" : "s"} IA esperando criterio humano.
            </p>
          </div>
        ) : null}

        {visibleEvents.map((event) => (
          <article key={event.id} className="rounded-xl border border-border bg-surface-strong px-4 py-3">
            <div className="flex flex-wrap items-center gap-1.5">
              <Badge tone={operationalUrgencyTone[event.urgency]} className="px-2 py-0.5 text-[10px]">
                {event.urgency}
              </Badge>
              <Badge tone={operationalStatusTone[event.status]} className="px-2 py-0.5 text-[10px]">
                {operationalStatusLabel[event.status]}
              </Badge>
              <Badge tone="neutral" className="px-2 py-0.5 text-[10px]">
                {operationalEventTypeLabel[event.eventType]}
              </Badge>
            </div>
            <h4 className="mt-2 text-sm font-semibold leading-5 text-foreground">
              {event.title}
            </h4>
            <p className="mt-1 line-clamp-2 text-sm leading-5 text-muted">
              {event.summary ?? event.suggestedAction ?? "Sin resumen breve."}
            </p>
            <div className="mt-2 rounded-lg border border-primary/20 bg-primary/[0.06] px-3 py-2">
              <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-primary">
                Qué hacer ahora
              </p>
              <p className="mt-1 line-clamp-2 text-sm font-semibold leading-5 text-foreground">
                {(typeof event.metadata.operationalNextAction === "string" &&
                  event.metadata.operationalNextAction.trim()) ||
                  event.suggestedAction ||
                  "Revisar expediente y decidir próximo paso"}
              </p>
            </div>
            <div className="mt-2 flex items-center justify-between gap-3">
              <p className="text-xs text-muted">
                {event.trackedCase?.caseNumber ?? "SAE"} · {formatRelativeTime(event.detectedAt)}
              </p>
              {event.trackedCase ? (
                <div className="flex items-center gap-2">
                  <Button asChild variant="secondary" size="sm">
                    <Link
                      to={`/operativa?trackedCaseId=${event.trackedCase.id}&focusEventId=${event.id}`}
                    >
                      Ver decisión
                      <ArrowRight className="h-4 w-4" />
                    </Link>
                  </Button>
                  <Button asChild variant="ghost" size="sm">
                    <Link
                      to={buildOperationalEventCaseHref(event.trackedCase.id, {
                        movementId: event.relatedMovementId,
                        eventId: event.id
                      })}
                    >
                      Abrir caso
                    </Link>
                  </Button>
                </div>
              ) : null}
            </div>
          </article>
        ))}
      </CardContent>
    </Card>
  );
}
