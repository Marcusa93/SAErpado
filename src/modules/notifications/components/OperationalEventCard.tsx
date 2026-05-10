import { ArrowUpRight, Clock3, Ellipsis } from "lucide-react";
import { Link } from "react-router-dom";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger
} from "@/components/ui/dropdown-menu";
import { cn } from "@/lib/utils";
import type { OperationalEventInboxItem, OperationalInboxItem } from "@/types/domain";

import { buildOperationalEventCaseHref } from "../lib/operationalEventUi";

interface OperationalEventCardProps {
  item: OperationalInboxItem;
  expanded?: boolean;
  disabled?: boolean;
  compact?: boolean;
  highlighted?: boolean;
  onToggle?: () => void;
  onReview?: (event: OperationalEventInboxItem) => void;
  onCreateTask?: (event: OperationalEventInboxItem) => void;
  onDismiss?: (event: OperationalEventInboxItem) => void;
}

const inboxUrgencyTone = {
  critical: "destructive",
  high: "warning",
  medium: "primary",
  low: "neutral"
} as const;

const inboxUrgencyLabel = {
  critical: "crítica",
  high: "alta",
  medium: "media",
  low: "baja"
} as const;

function readUrgencyAccentClassName(urgency: OperationalInboxItem["urgency"]) {
  if (urgency === "critical") {
    return "border-l-destructive/80 bg-destructive/[0.03]";
  }

  if (urgency === "high") {
    return "border-l-warning/80 bg-warning/[0.05]";
  }

  if (urgency === "medium") {
    return "border-l-primary/70";
  }

  return "border-l-border";
}

export function OperationalEventCard({
  item,
  expanded = false,
  disabled = false,
  compact = false,
  highlighted = false,
  onToggle,
  onReview,
  onCreateTask,
  onDismiss
}: OperationalEventCardProps) {
  const event = item.sourceEvent;
  const movementId = item.movementId;
  const caseHref = item.sourceCase
    ? buildOperationalEventCaseHref(item.sourceCase.id, {
        movementId,
        eventId: event.id
      })
    : undefined;
  const primaryAction =
    event.eventType === "task_suggestion"
      ? {
          label: "Crear tarea",
          onClick: () => onCreateTask?.(event)
        }
      : {
          label: "Ver actuación",
          href: caseHref
        };

  return (
    <article
      className={cn(
        "panel-surface relative overflow-hidden rounded-lg border border-border bg-surface-strong px-4 py-3.5 transition duration-200",
        "border-l-[3px]",
        readUrgencyAccentClassName(item.urgency),
        highlighted && "ring-1 ring-primary/45 ring-offset-2 ring-offset-background",
        event.isNew && "animate-fade",
        compact ? "space-y-3" : "space-y-3"
      )}
    >
      <button
        type="button"
        className="absolute inset-0 z-0"
        onClick={onToggle}
        aria-label={`Abrir detalle de ${event.title}`}
      />

      <div className="relative z-10 space-y-3">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0 space-y-2">
            <div className="flex flex-wrap items-center gap-2">
              <Badge tone={inboxUrgencyTone[item.urgency]}>{inboxUrgencyLabel[item.urgency]}</Badge>
              {item.hasDocuments ? <Badge tone="neutral">Con PDF</Badge> : null}
              {item.hasTask || event.eventType === "task_suggestion" ? (
                <Badge tone="neutral">Tarea sugerida</Badge>
              ) : null}
              {event.aiGenerated ? <Badge tone="neutral">IA</Badge> : null}
            </div>

            <div className="min-w-0">
              <p className="line-clamp-1 text-sm font-semibold text-foreground">
                {item.caseTitle}
              </p>
              <p className="mt-1 line-clamp-1 text-xs text-muted">
                {item.movementTitle} · {item.movementDateLabel}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <span className="hidden text-xs text-muted sm:inline-flex">{item.createdAtLabel}</span>
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="ghost" size="sm" className="relative z-20 rounded-full px-2.5">
                  <Ellipsis className="h-4 w-4" />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                {caseHref ? (
                  <DropdownMenuItem asChild>
                    <Link to={caseHref}>Ver actuación</Link>
                  </DropdownMenuItem>
                ) : null}
                <DropdownMenuItem
                  onSelect={(eventObject) => {
                    eventObject.preventDefault();
                    onReview?.(event);
                  }}
                  disabled={disabled}
                >
                  Marcar en revisión
                </DropdownMenuItem>
                <DropdownMenuItem
                  onSelect={(eventObject) => {
                    eventObject.preventDefault();
                    onDismiss?.(event);
                  }}
                  disabled={disabled}
                >
                  Descartar
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </div>

        <div className="rounded-lg border border-border/70 bg-surface px-3 py-2.5">
          <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-primary">
            Qué hacer ahora
          </p>
          <p className="mt-1 line-clamp-2 text-sm font-semibold leading-5 text-foreground">
            {item.nextStep}
          </p>
        </div>

        <p className="line-clamp-2 text-sm leading-6 text-muted">{item.summary}</p>

        <div className="flex flex-wrap items-center gap-2 pt-0.5">
          {primaryAction.href ? (
            <Button asChild size="sm" className="relative z-20">
              <Link to={primaryAction.href}>
                <ArrowUpRight className="h-4 w-4" />
                {primaryAction.label}
              </Link>
            </Button>
          ) : (
            <Button
              size="sm"
              className="relative z-20"
              disabled={disabled}
              onClick={() => {
                primaryAction.onClick?.();
              }}
            >
              {primaryAction.label}
            </Button>
          )}

          {caseHref && event.eventType === "task_suggestion" ? (
            <Button asChild variant="secondary" size="sm" className="relative z-20">
              <Link to={caseHref}>Ver actuación</Link>
            </Button>
          ) : null}

          <span className="ml-auto inline-flex items-center gap-1 text-xs text-muted sm:hidden">
            <Clock3 className="h-3.5 w-3.5" />
            {item.createdAtLabel}
          </span>
        </div>

        {expanded ? (
          <div className="border-t border-border/70 pt-3 text-sm text-muted">
            {event.whyItMatters ?? "Abrí el detalle para revisar el contexto ampliado de esta señal."}
          </div>
        ) : null}
      </div>
    </article>
  );
}
