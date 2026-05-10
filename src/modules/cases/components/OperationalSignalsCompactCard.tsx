import { ArrowUpRight, BellDot, Sparkles } from "lucide-react";
import { Link } from "react-router-dom";

import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  MOVEMENT_TYPE_LABELS,
  SUGGESTED_WORKFLOW_LABELS
} from "@/lib/movement-classification";
import type { OperationalEvent } from "@/types/domain";

import {
  operationalStatusLabel,
  operationalStatusTone,
  operationalEventTypeLabel,
  operationalUrgencyTone
} from "@/modules/notifications/lib/operationalEventUi";

interface OperationalSignalsCompactCardProps {
  trackedCaseId: string;
  events: OperationalEvent[];
  onFocusMovement?: (movementId: string) => void;
}

function isActiveEvent(status: OperationalEvent["status"]) {
  return status === "new" || status === "in_review" || status === "accepted";
}

function readMovementType(event: OperationalEvent) {
  return typeof event.metadata.movementType === "string" &&
    event.metadata.movementType in MOVEMENT_TYPE_LABELS
    ? (event.metadata.movementType as keyof typeof MOVEMENT_TYPE_LABELS)
    : undefined;
}

function readSuggestedWorkflow(event: OperationalEvent) {
  return typeof event.metadata.suggestedWorkflow === "string" &&
    event.metadata.suggestedWorkflow in SUGGESTED_WORKFLOW_LABELS
    ? (event.metadata.suggestedWorkflow as keyof typeof SUGGESTED_WORKFLOW_LABELS)
    : undefined;
}

export function OperationalSignalsCompactCard({
  trackedCaseId,
  events,
  onFocusMovement
}: OperationalSignalsCompactCardProps) {
  const visibleEvents = events
    .filter((event) => isActiveEvent(event.status) && event.eventType !== "task_suggestion")
    .slice(0, 3);

  if (!visibleEvents.length) {
    return (
      <div className="rounded-lg border border-border bg-surface px-4 py-4">
        <div className="flex items-center gap-2 text-muted">
          <BellDot className="h-4 w-4" />
          <p className="text-sm font-medium text-foreground">
            Sin señales activas en este expediente
          </p>
        </div>
        <p className="mt-2 text-sm leading-6 text-muted">
          La última sync no dejó alertas operativas pendientes para seguir desde acá.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between gap-3">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.16em] text-muted">
            Señales activas
          </p>
          <p className="mt-1 text-sm text-muted">
            Solo alertas que todavía requieren criterio o seguimiento.
          </p>
        </div>
        <Button asChild variant="ghost" size="sm">
          <Link to={`/operativa?trackedCaseId=${trackedCaseId}`}>
            Ver bandeja
            <ArrowUpRight className="h-4 w-4" />
          </Link>
        </Button>
      </div>
      {visibleEvents.map((event) => {
        const movementType = readMovementType(event);
        const workflow = readSuggestedWorkflow(event);
        const nextAction =
          (typeof event.metadata.operationalNextAction === "string" &&
            event.metadata.operationalNextAction.trim()) ||
          event.suggestedAction ||
          undefined;

        return (
          <div
            key={event.id}
            className="rounded-lg border border-border bg-surface px-4 py-4 transition hover:border-border-strong"
          >
            <div className="flex flex-wrap items-center gap-2">
              <Badge tone={operationalUrgencyTone[event.urgency]}>{event.urgency}</Badge>
              <Badge tone={operationalStatusTone[event.status]}>
                {operationalStatusLabel[event.status]}
              </Badge>
              <Badge tone="neutral">{operationalEventTypeLabel[event.eventType]}</Badge>
              {movementType ? <Badge tone="neutral">{MOVEMENT_TYPE_LABELS[movementType]}</Badge> : null}
              {workflow ? <Badge tone="success">{SUGGESTED_WORKFLOW_LABELS[workflow]}</Badge> : null}
            </div>
            <h4 className="mt-3 text-sm font-semibold leading-6 text-foreground">{event.title}</h4>
            {nextAction ? (
              <div className="mt-2 rounded-lg border border-primary/20 bg-primary/[0.06] px-3 py-2.5">
                <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-primary">
                  Qué revisar
                </p>
                <p className="mt-1 line-clamp-2 text-sm font-semibold leading-5 text-foreground">
                  {nextAction}
                </p>
              </div>
            ) : null}
            <p className="mt-2 line-clamp-2 text-sm leading-6 text-muted">
              {(typeof event.metadata.operationalImpact === "string"
                ? event.metadata.operationalImpact
                : undefined) ??
                event.summary ??
                "Sin resumen breve."}
            </p>
            <div className="mt-3 flex flex-wrap gap-2">
              {event.relatedMovementId && onFocusMovement ? (
                <Button
                  variant="surface"
                  size="sm"
                  onClick={() => {
                    onFocusMovement(event.relatedMovementId!);
                  }}
                >
                  <Sparkles className="h-4 w-4" />
                  Ir al foco
                </Button>
              ) : null}
            </div>
          </div>
        );
      })}
    </div>
  );
}
