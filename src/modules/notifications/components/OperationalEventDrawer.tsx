import { ArrowUpRight, Brain, FileStack, XCircle } from "lucide-react";
import { Link } from "react-router-dom";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Drawer, DrawerContent } from "@/components/ui/drawer";
import { formatDateTime, formatRelativeTime } from "@/lib/formatters";
import {
  MOVEMENT_INTENT_LABELS,
  MOVEMENT_TYPE_LABELS,
  SUGGESTED_WORKFLOW_LABELS
} from "@/lib/movement-classification";
import type { OperationalEventInboxItem, OperationalInboxItem } from "@/types/domain";
import { ExecutionPanel } from "@/modules/cases/components/ExecutionPanel";
import { buildExecutionPlan } from "@/modules/cases/lib/buildExecutionPlan";

import {
  buildOperationalEventCaseHref,
  operationalEventSourceLabel,
  operationalStatusLabel,
  operationalStatusTone,
  operationalEventTypeLabel,
  operationalUrgencyTone,
  readOperationalEventClassification
} from "../lib/operationalEventUi";

interface OperationalEventDrawerProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  item?: OperationalInboxItem;
  onReview?: (event: OperationalEventInboxItem) => void;
  onCreateTask?: (event: OperationalEventInboxItem) => void;
  onDismiss?: (event: OperationalEventInboxItem) => void;
  disabled?: boolean;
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

export function OperationalEventDrawer({
  open,
  onOpenChange,
  item,
  onReview,
  onCreateTask,
  onDismiss,
  disabled = false
}: OperationalEventDrawerProps) {
  const event = item?.sourceEvent;
  const classification = event ? readOperationalEventClassification(event.metadata) : undefined;
  const movementId = item?.movementId;
  const executionPlan =
    item?.sourceCase.caseOperationalState
      ? buildExecutionPlan({
          nextStepType: item.sourceCase.caseOperationalState.nextStep.type,
          movementTitle: item.movementTitle,
          hasDocuments: item.hasDocuments,
          hasTemplate:
            typeof item.sourceSuggestion?.rawPayload?.templateKey === "string" ||
            typeof item.sourceCase.caseOperationalState.suggestedTemplateKey === "string"
        })
      : undefined;

  return (
    <Drawer open={open} onOpenChange={onOpenChange}>
      <DrawerContent
        side="center"
        className="h-[100dvh] w-screen max-w-none rounded-none border-border-strong bg-background/96 p-0 backdrop-blur-2xl sm:h-[min(94vh,64rem)] sm:w-[min(94vw,62rem)] sm:rounded-xl"
      >
        <DialogHeader className="sr-only">
          <DialogTitle>{item?.movementTitle ?? event?.title ?? "Detalle de señal operativa"}</DialogTitle>
          <DialogDescription>
            Panel operativo con contexto, actuación foco y acciones disponibles para revisar, crear tarea o descartar la señal.
          </DialogDescription>
        </DialogHeader>
        <div className="flex h-full flex-col overflow-hidden">
          <div className="ops-header-shell border-b border-border/70 px-4 py-4 sm:px-5 sm:py-5">
            <div className="flex flex-wrap items-center gap-2">
              {event ? (
                <>
                  <Badge tone={item ? inboxUrgencyTone[item.urgency] : operationalUrgencyTone[event.urgency]}>
                    {item ? inboxUrgencyLabel[item.urgency] : event.urgency}
                  </Badge>
                  <Badge tone={operationalStatusTone[event.status]}>
                    {operationalStatusLabel[event.status]}
                  </Badge>
                  <Badge tone="neutral">{operationalEventTypeLabel[event.eventType]}</Badge>
                  <Badge tone="neutral">{operationalEventSourceLabel[event.sourceType]}</Badge>
                  {classification?.movementType ? (
                    <Badge tone="neutral">
                      {MOVEMENT_TYPE_LABELS[classification.movementType]}
                    </Badge>
                  ) : null}
                </>
              ) : null}
            </div>
            <h3 className="mt-3 text-lg font-semibold text-foreground sm:text-xl">
              {item?.movementTitle ?? event?.title ?? "Detalle de señal operativa"}
            </h3>
            <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-muted">
              {item ? <p className="font-medium text-foreground">{item.caseTitle}</p> : null}
              {event ? <span>Detectada {formatRelativeTime(event.detectedAt)}</span> : null}
            </div>
          </div>

          <div className="scroll-soft flex-1 space-y-3 overflow-y-auto bg-[rgba(7,19,33,0.02)] px-4 py-4 sm:px-5 dark:bg-white/[0.02]">
            {event ? (
              <>
                <div className="rounded-lg border border-border/70 bg-surface-strong px-4 py-4">
                  <div className="flex items-center gap-2 text-primary">
                    <FileStack className="h-4 w-4" />
                    <p className="text-[11px] font-semibold uppercase tracking-[0.16em]">
                      Qué hacer ahora
                    </p>
                  </div>
                  <p className="mt-3 text-base font-semibold leading-6 text-foreground">
                    {item?.nextStep ??
                      (typeof event.metadata.operationalNextAction === "string"
                        ? event.metadata.operationalNextAction
                        : undefined) ??
                      event.suggestedAction ??
                      "Revisar expediente y decidir acción manualmente."}
                  </p>
                  {event.eventType === "task_suggestion" ? (
                    <p className="mt-2 text-xs leading-5 text-muted">
                      Propuesta generada desde la última actuación. Podés ajustarla antes de
                      convertirla en tarea real.
                    </p>
                  ) : null}
                </div>

                <div className="grid gap-3 md:grid-cols-2">
                  <div className="rounded-lg border border-border/70 bg-surface-strong px-4 py-4">
                    <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-primary">
                      Actuación foco
                    </p>
                    <p className="mt-2 text-base font-medium text-foreground">
                      {item?.movementTitle ??
                        (typeof event.metadata.operationalFocus === "string"
                          ? event.metadata.operationalFocus
                          : undefined) ??
                        event.relatedMovement?.title ??
                        (typeof event.metadata.focusMovementTitle === "string"
                          ? event.metadata.focusMovementTitle
                          : "Sin referencia")}
                    </p>
                    <p className="mt-1 text-sm text-muted">
                      {item?.movementDateLabel ?? "Sin fecha"}
                    </p>
                    <div className="mt-3 flex flex-wrap gap-2">
                      {classification?.movementIntent ? (
                        <Badge tone="warning">
                          {MOVEMENT_INTENT_LABELS[classification.movementIntent]}
                        </Badge>
                      ) : null}
                      {classification?.suggestedWorkflow ? (
                        <Badge tone="success">
                          {SUGGESTED_WORKFLOW_LABELS[classification.suggestedWorkflow]}
                        </Badge>
                      ) : null}
                    </div>
                  </div>
                  <div className="rounded-lg border border-border/70 bg-surface-strong px-4 py-4">
                    <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-primary">
                      Detectada
                    </p>
                    <p className="mt-2 text-base font-medium text-foreground">
                      {formatDateTime(event.detectedAt)}
                    </p>
                    <p className="mt-1 text-sm text-muted">
                      {formatRelativeTime(event.detectedAt)}
                    </p>
                  </div>
                </div>

                <div className="rounded-lg border border-border/70 bg-surface-strong px-4 py-4">
                  <div className="flex items-center gap-2 text-primary">
                    <Brain className="h-4 w-4" />
                    <p className="text-[11px] font-semibold uppercase tracking-[0.16em]">
                      Contexto
                    </p>
                  </div>
                  <p className="mt-3 text-sm leading-6 text-muted">
                    {item?.summary ??
                      (typeof event.metadata.operationalImpact === "string"
                        ? event.metadata.operationalImpact
                        : undefined) ??
                      event.summary ??
                      "Sin resumen breve."}
                  </p>
                  <p className="mt-3 text-sm leading-6 text-muted">
                    {event.whyItMatters ?? "Sin fundamento extendido."}
                  </p>
                </div>
                {executionPlan ? (
                  <ExecutionPanel
                    eyebrow="Modo ejecución"
                    title={executionPlan.title}
                    description={executionPlan.description}
                    checklist={executionPlan.checklist}
                  />
                ) : null}
              </>
            ) : null}
          </div>

          <div className="ops-sticky-shell border-t border-border/70 px-4 py-3.5 sm:px-5">
            <div className="flex flex-wrap gap-2">
              {item?.sourceCase && event ? (
                <Button asChild variant="surface">
                  <Link
                    to={buildOperationalEventCaseHref(item.sourceCase.id, {
                      movementId,
                      eventId: event.id
                    })}
                  >
                    <ArrowUpRight className="h-4 w-4" />
                    Abrir expediente
                  </Link>
                </Button>
              ) : null}
              {item?.sourceCase && movementId && event ? (
                <Button asChild variant="outline">
                  <Link
                    to={buildOperationalEventCaseHref(item.sourceCase.id, {
                      movementId,
                      eventId: event.id
                    })}
                  >
                    Ir al movimiento
                  </Link>
                </Button>
              ) : null}
              <Button
                variant="primary"
                disabled={!event || disabled}
                onClick={() => {
                  if (event) {
                    onCreateTask?.(event);
                  }
                }}
              >
                Crear tarea
              </Button>
              <Button
                variant="outline"
                disabled={!event || disabled}
                onClick={() => {
                  if (event) {
                    onReview?.(event);
                  }
                }}
              >
                Revisar
              </Button>
              <Button
                variant="ghost"
                disabled={!event || disabled}
                onClick={() => {
                  if (event) {
                    onDismiss?.(event);
                  }
                }}
              >
                <XCircle className="h-4 w-4" />
                Descartar
              </Button>
            </div>
          </div>
        </div>
      </DrawerContent>
    </Drawer>
  );
}
