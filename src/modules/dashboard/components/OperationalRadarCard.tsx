import { ArrowRight, Brain, CheckCircle2, Siren, Sparkles } from "lucide-react";
import { Link } from "react-router-dom";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { formatRelativeTime } from "@/lib/formatters";
import {
  MOVEMENT_TYPE_LABELS,
  SUGGESTED_WORKFLOW_LABELS
} from "@/lib/movement-classification";
import type { OperationalEventInboxItem } from "@/types/domain";

import {
  buildOperationalEventCaseHref,
  operationalEventTypeLabel,
  operationalStatusLabel,
  operationalStatusTone,
  operationalUrgencyTone
} from "@/modules/notifications/lib/operationalEventUi";

interface OperationalRadarCardProps {
  events: OperationalEventInboxItem[];
}

function isActiveEvent(status: OperationalEventInboxItem["status"]) {
  return status === "new" || status === "in_review" || status === "accepted";
}

export function OperationalRadarCard({ events }: OperationalRadarCardProps) {
  const activeEvents = events.filter((event) => isActiveEvent(event.status));
  const urgentCount = activeEvents.filter(
    (event) => event.urgency === "alta" || event.urgency === "critica"
  ).length;
  const newCount = activeEvents.filter((event) => event.isNew).length;
  const convertedTodayCount = events.filter(
    (event) =>
      event.status === "converted_to_task" &&
      new Date(event.updatedAt).toDateString() === new Date().toDateString()
  ).length;
  const insight =
    urgentCount > 0
      ? `${urgentCount} señal${urgentCount === 1 ? "" : "es"} requieren decisión prioritaria.`
      : newCount > 0
        ? `Entraron ${newCount} señal${newCount === 1 ? "" : "es"} nueva${newCount === 1 ? "" : "s"} desde la última revisión.`
        : activeEvents.length > 0
          ? `${activeEvents.length} señal${activeEvents.length === 1 ? "" : "es"} siguen pendientes de criterio humano.`
          : "No hay señales activas; la operación está al día.";
  const topEvents = activeEvents.slice(0, 3);

  return (
    <Card className="h-full overflow-hidden">
      <CardHeader className="flex-row items-end justify-between">
        <div>
          <CardTitle>Radar operativo</CardTitle>
          <CardDescription>{insight}</CardDescription>
        </div>
        <Button asChild variant="ghost" size="sm">
          <Link to="/operativa">
            Ir a bandeja
            <ArrowRight className="h-4 w-4" />
          </Link>
        </Button>
      </CardHeader>

      <CardContent className="space-y-4">
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          {[
            { label: "Nuevas", value: newCount, icon: Sparkles },
            { label: "Alta / crítica", value: urgentCount, icon: Siren },
            { label: "Pendientes", value: activeEvents.length, icon: Brain },
            { label: "Convertidas hoy", value: convertedTodayCount, icon: CheckCircle2 }
          ].map((metric) => {
            const Icon = metric.icon;

            return (
              <div
                key={metric.label}
                className="rounded-[20px] border border-border bg-surface-strong px-4 py-4"
              >
                <div className="flex items-center justify-between gap-3">
                  <span className="rounded-[14px] bg-surface-muted p-2 text-primary">
                    <Icon className="h-4 w-4" />
                  </span>
                  <p className="text-2xl font-semibold text-foreground">{metric.value}</p>
                </div>
                <p className="mt-3 text-[11px] font-semibold uppercase tracking-[0.16em] text-muted">
                  {metric.label}
                </p>
              </div>
            );
          })}
        </div>

        {topEvents.length ? (
          <div className="space-y-3">
            {topEvents.map((event) => (
              <article key={event.id} className="rounded-lg border border-border bg-surface px-4 py-4">
                {typeof event.metadata.movementType === "string" &&
                event.metadata.movementType in MOVEMENT_TYPE_LABELS ? (
                  <div className="mb-3 flex flex-wrap items-center gap-2">
                    <Badge tone="neutral">
                      {
                        MOVEMENT_TYPE_LABELS[
                          event.metadata.movementType as keyof typeof MOVEMENT_TYPE_LABELS
                        ]
                      }
                    </Badge>
                    {typeof event.metadata.suggestedWorkflow === "string" &&
                    event.metadata.suggestedWorkflow in SUGGESTED_WORKFLOW_LABELS ? (
                      <Badge tone="success">
                        {
                          SUGGESTED_WORKFLOW_LABELS[
                            event.metadata.suggestedWorkflow as keyof typeof SUGGESTED_WORKFLOW_LABELS
                          ]
                        }
                      </Badge>
                    ) : null}
                  </div>
                ) : null}
                <div className="flex flex-wrap items-center gap-2">
                  <Badge tone={operationalUrgencyTone[event.urgency]}>{event.urgency}</Badge>
                  <Badge tone={operationalStatusTone[event.status]}>
                    {operationalStatusLabel[event.status]}
                  </Badge>
                  <Badge tone="neutral">{operationalEventTypeLabel[event.eventType]}</Badge>
                </div>
                <h4 className="mt-3 text-sm font-semibold leading-6 text-foreground">
                  {event.title}
                </h4>
                <p className="mt-1 line-clamp-2 text-sm leading-6 text-muted">
                  {(typeof event.metadata.operationalImpact === "string"
                    ? event.metadata.operationalImpact
                    : undefined) ??
                    event.summary ??
                    event.suggestedAction ??
                    "Sin resumen breve."}
                </p>
                <div className="mt-3 flex items-center justify-between gap-3">
                  <p className="text-xs text-muted">
                    {event.trackedCase?.caseNumber ?? "SAE"} · {formatRelativeTime(event.detectedAt)}
                  </p>
                  {event.trackedCase ? (
                    <Button asChild size="sm" variant="surface">
                      <Link
                        to={buildOperationalEventCaseHref(event.trackedCase.id, {
                          movementId: event.relatedMovementId,
                          eventId: event.id
                        })}
                      >
                        Ver
                      </Link>
                    </Button>
                  ) : null}
                </div>
              </article>
            ))}
          </div>
        ) : null}
      </CardContent>
    </Card>
  );
}
