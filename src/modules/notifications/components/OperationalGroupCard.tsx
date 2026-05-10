import {
  ArrowRightLeft,
  ArrowUpRight,
  Calculator,
  ChevronDown,
  ChevronUp,
  ClipboardCheck,
  FlaskConical,
  Scale,
  Sparkles
} from "lucide-react";
import { Link } from "react-router-dom";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { formatRelativeTime } from "@/lib/formatters";
import {
  MOVEMENT_TYPE_LABELS,
  SUGGESTED_WORKFLOW_LABELS
} from "@/lib/movement-classification";
import { cn } from "@/lib/utils";
import type { OperationalEventInboxItem } from "@/types/domain";

import {
  buildOperationalEventCaseHref,
  operationalEventTypeLabel,
  operationalStatusLabel,
  operationalStatusTone,
  operationalUrgencyTone,
  readOperationalEventClassification,
  resolveOperationalEventMovementId
} from "../lib/operationalEventUi";
import type { OperationalWorkGroup } from "../lib/operationalGroups";

interface OperationalGroupCardProps {
  group: OperationalWorkGroup;
  expanded?: boolean;
  compact?: boolean;
  disabled?: boolean;
  onToggle?: () => void;
  onOpenEvent?: (event: OperationalEventInboxItem) => void;
  onCreateTask?: (event: OperationalEventInboxItem) => void;
}

const groupVisuals = {
  traslados: {
    icon: ArrowRightLeft,
    iconClassName: "bg-primary/12 text-primary"
  },
  planillas: {
    icon: Calculator,
    iconClassName: "bg-violet-500/12 text-violet-300"
  },
  sentencias: {
    icon: Scale,
    iconClassName: "bg-destructive/12 text-destructive"
  },
  prueba: {
    icon: FlaskConical,
    iconClassName: "bg-success/12 text-success"
  },
  control: {
    icon: ClipboardCheck,
    iconClassName: "bg-warning/12 text-warning"
  },
  otros: {
    icon: Sparkles,
    iconClassName: "bg-surface-muted text-muted"
  }
} as const;

function readFocusLabel(event: OperationalEventInboxItem) {
  return (
    (typeof event.metadata.operationalFocus === "string"
      ? event.metadata.operationalFocus
      : undefined) ??
    event.relatedMovement?.title ??
    (typeof event.metadata.focusMovementTitle === "string"
      ? event.metadata.focusMovementTitle
      : undefined) ??
    "Sin actuación foco"
  );
}

function readImpactLabel(event: OperationalEventInboxItem) {
  return (
    (typeof event.metadata.operationalImpact === "string"
      ? event.metadata.operationalImpact
      : undefined) ??
    (typeof event.metadata.operationalNextAction === "string"
      ? event.metadata.operationalNextAction
      : undefined) ??
    event.summary ??
    event.suggestedAction ??
    "Sin resumen operativo"
  );
}

export function OperationalGroupCard({
  group,
  expanded = false,
  compact = false,
  disabled = false,
  onToggle,
  onOpenEvent,
  onCreateTask
}: OperationalGroupCardProps) {
  const Icon = groupVisuals[group.key].icon;
  const summaryLabel = `${group.caseCount} expediente${group.caseCount === 1 ? "" : "s"} requieren acción`;

  return (
    <article className="panel-surface rounded-xl border border-border bg-surface-strong px-4 py-4 sm:px-5">
      <div className="space-y-4">
        <div className="flex items-start justify-between gap-4">
          <div className="min-w-0 space-y-3">
            <div className="flex flex-wrap items-center gap-2">
              <div
                className={cn(
                  "flex h-10 w-10 items-center justify-center rounded-lg",
                  groupVisuals[group.key].iconClassName
                )}
              >
                <Icon className="h-4 w-4" />
              </div>
              <Badge tone={operationalUrgencyTone[group.urgency]}>{group.urgency}</Badge>
              <Badge tone="neutral">{group.count} señales</Badge>
            </div>

            <div className="space-y-1.5">
              <h3 className="text-lg font-semibold text-foreground">{group.title}</h3>
              <p className="text-sm font-medium text-foreground">{summaryLabel}</p>
              <p className="text-sm text-muted">
                Último movimiento {formatRelativeTime(group.lastActivityAt)} · {group.helper}
              </p>
            </div>
          </div>
        </div>

        <div className="space-y-2">
          {group.previewItems.map((event) => (
            <div
              key={event.id}
              className="rounded-lg border border-border/70 bg-surface px-3 py-3"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="line-clamp-1 text-sm font-medium text-foreground">
                    {event.trackedCase?.caption ?? event.trackedCase?.caseNumber ?? "Expediente SAE"}
                  </p>
                  <p className="mt-1 line-clamp-1 text-sm text-muted">{readFocusLabel(event)}</p>
                </div>
                <span className="shrink-0 text-xs text-muted">
                  {formatRelativeTime(event.detectedAt)}
                </span>
              </div>
            </div>
          ))}

          {group.hiddenCount > 0 ? (
            <p className="text-sm text-muted">+{group.hiddenCount} más en este frente</p>
          ) : null}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant="primary"
            size="sm"
            disabled={disabled}
            onClick={onToggle}
            className="min-w-[10.5rem]"
          >
            {expanded ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
            {expanded ? "Ocultar grupo" : group.primaryActionLabel}
          </Button>
          <Button
            variant="ghost"
            size="sm"
            disabled={disabled || !group.items[0]}
            onClick={() => {
              if (group.items[0]) {
                onOpenEvent?.(group.items[0]);
              }
            }}
          >
            Ver detalle
          </Button>
        </div>

        <div
          className={cn(
            "grid overflow-hidden transition-all duration-300",
            expanded ? "grid-rows-[1fr] opacity-100" : "grid-rows-[0fr] opacity-0"
          )}
        >
          <div className="min-h-0">
            <div className="space-y-3 border-t border-border/70 pt-4">
              {group.items.map((event) => {
                const classification = readOperationalEventClassification(event.metadata);
                const movementId = resolveOperationalEventMovementId(event);
                const primaryHref =
                  event.trackedCase &&
                  event.eventType !== "task_suggestion"
                    ? buildOperationalEventCaseHref(event.trackedCase.id, {
                        movementId,
                        eventId: event.id
                      })
                    : undefined;

                return (
                  <article
                    key={event.id}
                    className="rounded-lg border border-border bg-surface px-4 py-4"
                  >
                    <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
                      <div className="min-w-0 flex-1 space-y-3">
                        <div className="flex flex-wrap items-center gap-2">
                          <Badge tone="neutral">
                            {event.trackedCase?.caseNumber ?? "SAE"}
                          </Badge>
                          <Badge tone={operationalUrgencyTone[event.urgency]}>
                            {event.urgency}
                          </Badge>
                          <Badge tone={operationalStatusTone[event.status]}>
                            {operationalStatusLabel[event.status]}
                          </Badge>
                          <Badge tone="neutral">
                            {operationalEventTypeLabel[event.eventType]}
                          </Badge>
                          {classification.movementType ? (
                            <Badge tone="neutral">
                              {MOVEMENT_TYPE_LABELS[classification.movementType]}
                            </Badge>
                          ) : null}
                          {classification.suggestedWorkflow ? (
                            <Badge tone="success">
                              {SUGGESTED_WORKFLOW_LABELS[classification.suggestedWorkflow]}
                            </Badge>
                          ) : null}
                        </div>

                        <div className="space-y-1.5">
                          <h4 className="text-sm font-semibold text-foreground">{event.title}</h4>
                          <p className="line-clamp-1 text-sm text-muted">
                            {event.trackedCase?.caption ?? "Expediente sin carátula visible"}
                          </p>
                          <p className="line-clamp-1 text-sm font-medium text-foreground">
                            {readFocusLabel(event)}
                          </p>
                          <p className="line-clamp-2 text-sm text-muted">
                            {readImpactLabel(event)}
                          </p>
                        </div>
                      </div>

                      <div
                        className={cn(
                          "flex flex-wrap gap-2",
                          compact ? "w-full" : "lg:max-w-[14rem] lg:justify-end"
                        )}
                      >
                        {primaryHref ? (
                          <Button
                            asChild
                            variant="secondary"
                            size="sm"
                            className={cn(compact && "w-full")}
                          >
                            <Link to={primaryHref}>
                              <ArrowUpRight className="h-4 w-4" />
                              Ver expediente
                            </Link>
                          </Button>
                        ) : (
                          <Button
                            variant="primary"
                            size="sm"
                            disabled={disabled}
                            className={cn(compact && "w-full")}
                            onClick={() => {
                              onCreateTask?.(event);
                            }}
                          >
                            Crear tarea
                          </Button>
                        )}
                        <Button
                          variant="ghost"
                          size="sm"
                          disabled={disabled}
                          className={cn(compact && "w-full")}
                          onClick={() => {
                            onOpenEvent?.(event);
                          }}
                        >
                          Ver señal
                        </Button>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </article>
  );
}
