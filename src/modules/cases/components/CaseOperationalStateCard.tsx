import { useState } from "react";
import {
  ArrowUpRight,
  ChevronDown,
  ChevronUp,
  ClipboardList,
  FileText,
  Sparkles
} from "lucide-react";

import { PriorityBadge } from "@/components/shared/PriorityBadge";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { describeMovementDate } from "@/lib/legal-date";
import { formatRelativeTime } from "@/lib/formatters";
import {
  classifyMovementForOperations,
  MOVEMENT_INTENT_LABELS,
  MOVEMENT_TYPE_LABELS,
  SUGGESTED_WORKFLOW_LABELS
} from "@/lib/movement-classification";
import { cn } from "@/lib/utils";
import { CASE_OPERATIONAL_PHASE_LABELS } from "@/modules/cases/lib/deriveCaseOperationalState";
import type {
  CaseDetail,
  CaseDocument,
  CaseOperationalNextStepType,
  CaseTask,
  TaskTemplateSuggestion
} from "@/types/domain";

interface CaseOperationalStateCardProps {
  trackedCase: CaseDetail;
  taskTemplate?: TaskTemplateSuggestion;
  onCreateTask?: () => void;
  onFocusMovement?: (movementId: string) => void;
  onOpenDocument?: (document: CaseDocument) => void;
  onOpenRelatedTask?: (task: CaseTask) => void;
  onOpenTemplate?: () => void;
  documentPreviewDisabled?: boolean;
}

function normalizeText(value: string | undefined) {
  if (typeof value !== "string" || !value.trim()) {
    return "";
  }

  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

function isTaskOpen(task: CaseTask) {
  return task.status === "pendiente" || task.status === "en_progreso";
}

function resolveConfidenceLabel(nextStepType: CaseOperationalNextStepType | undefined) {
  switch (nextStepType) {
    case "responder_traslado":
    case "revisar_sentencia":
    case "validar_planilla":
    case "revisar_prueba":
      return "Alta";
    case "controlar_cumplimiento":
    case "revisar_documento":
      return "Media";
    case "evaluar_impulso":
    case "seguimiento":
    default:
      return "Media";
  }
}

function resolveStoredConfidenceLabel(value: string | undefined) {
  switch (value) {
    case "alta":
      return "Alta";
    case "media":
      return "Media";
    case "baja":
      return "Baja";
    default:
      return undefined;
  }
}

function resolveNextStepWorkflowLabel(nextStepType: CaseOperationalNextStepType | undefined) {
  switch (nextStepType) {
    case "responder_traslado":
      return SUGGESTED_WORKFLOW_LABELS.revisar_y_responder;
    case "revisar_sentencia":
      return SUGGESTED_WORKFLOW_LABELS.revisar_sentencia;
    case "validar_planilla":
      return SUGGESTED_WORKFLOW_LABELS.validar_calculo;
    case "revisar_prueba":
      return SUGGESTED_WORKFLOW_LABELS.revisar_prueba;
    case "controlar_cumplimiento":
      return SUGGESTED_WORKFLOW_LABELS.controlar_cumplimiento;
    case "revisar_documento":
      return SUGGESTED_WORKFLOW_LABELS.revisar_documento;
    case "seguimiento":
    case "evaluar_impulso":
    default:
      return SUGGESTED_WORKFLOW_LABELS.seguimiento_simple;
  }
}

export function CaseOperationalStateCard({
  trackedCase,
  taskTemplate,
  onCreateTask,
  onFocusMovement,
  onOpenDocument,
  onOpenRelatedTask,
  onOpenTemplate,
  documentPreviewDisabled = false
}: CaseOperationalStateCardProps) {
  const [expanded, setExpanded] = useState(false);
  const state = trackedCase.caseOperationalState;

  if (!state) {
    return null;
  }

  const sourceMovementId = state.nextStep.sourceMovementId ?? state.focusMovementId;
  const sourceMovement = sourceMovementId
    ? trackedCase.movements.find((movement) => movement.id === sourceMovementId)
    : undefined;
  const sourceClassification = sourceMovement
    ? classifyMovementForOperations(
        {
          title: sourceMovement.title,
          body: sourceMovement.body,
          movementType: sourceMovement.movementType
        },
        trackedCase.aiBrief
      )
    : trackedCase.aiBriefOperational
      ? {
          movementType: trackedCase.aiBriefOperational.movementType,
          movementCategory: trackedCase.aiBriefOperational.movementCategory,
          movementIntent: trackedCase.aiBriefOperational.movementIntent,
          suggestedWorkflow: trackedCase.aiBriefOperational.suggestedWorkflow
        }
      : undefined;
  const relatedDocuments = sourceMovementId
    ? trackedCase.documents.filter((document) => document.relatedMovementId === sourceMovementId)
    : [];
  const primaryDocument = relatedDocuments[0];
  const templateKey = taskTemplate?.templateKey;
  const similarOpenTask =
    trackedCase.tasks.find(
      (task) =>
        isTaskOpen(task) &&
        ((sourceMovementId && task.relatedMovementId === sourceMovementId) ||
          (templateKey &&
            typeof task.metadata.templateKey === "string" &&
            task.metadata.templateKey === templateKey) ||
          normalizeText(task.title) === normalizeText(taskTemplate?.title))
    ) ?? undefined;
  const updatedAt =
    state.updatedAt ??
    trackedCase.aiBrief?.generatedAt ??
    trackedCase.lastSyncedAt ??
    trackedCase.updatedAt;
  const movementTypeLabel = sourceClassification
    ? MOVEMENT_TYPE_LABELS[sourceClassification.movementType]
    : CASE_OPERATIONAL_PHASE_LABELS[state.currentPhase];
  const workflowLabel = sourceClassification?.suggestedWorkflow
    ? SUGGESTED_WORKFLOW_LABELS[sourceClassification.suggestedWorkflow]
    : resolveNextStepWorkflowLabel(state.nextStep.type);
  const focusLine = sourceMovement
    ? `${sourceMovement.title} · ${describeMovementDate(sourceMovement.dateInfo, sourceMovement.movementDate).replace(/^Actuación del\s+/i, "")}`
    : trackedCase.lastActivityAt
      ? `Último registro operativo · ${formatRelativeTime(trackedCase.lastActivityAt)}`
      : "Sin actuación foco reciente";
  const impactLine =
    state.nextStep.type === "evaluar_impulso"
      ? "No hay actividad reciente y conviene revisar si corresponde impulsar."
      : state.nextStep.type === "seguimiento"
        ? "Las señales disponibles requieren seguimiento manual antes de abrir un frente definitivo."
        : trackedCase.aiBriefOperational?.impact ?? state.nextStep.reason;
  const blockers =
    state.blockers?.length ? state.blockers.join(" · ") : "Ninguno detectado";
  const primaryActionLabel = similarOpenTask ? "Ver tarea" : "Crear tarea";

  return (
    <Card className="panel-strong overflow-hidden border-border-strong shadow-[0_14px_34px_rgba(7,19,33,0.07)]">
      <CardContent className="space-y-4 px-5 pb-5 pt-5">
        <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-muted">
              Estado operativo
            </p>
          </div>
          <div className="inline-flex items-center gap-2 rounded-full border border-border bg-surface-strong px-2.5 py-1 text-[11px] text-muted">
            <Sparkles className="h-3 w-3 text-primary" />
            Actualizado {formatRelativeTime(updatedAt)}
          </div>
        </div>

        <div className="flex flex-wrap gap-1.5">
          <PriorityBadge priority={state.nextStep.urgency} />
          <Badge tone="neutral">{movementTypeLabel}</Badge>
          <Badge tone="warning">{MOVEMENT_INTENT_LABELS[state.currentNeed]}</Badge>
          <Badge tone="success">{workflowLabel}</Badge>
          {similarOpenTask ? <Badge tone="primary">Ya existe tarea vinculada</Badge> : null}
        </div>

        <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_auto] xl:items-start">
          <div className="min-w-0 space-y-3">
            <div>
              <h3 className="max-w-4xl text-[1.08rem] font-semibold leading-tight text-foreground sm:text-[1.22rem]">
                {state.nextStep.label}
              </h3>
            </div>

            <div className="grid gap-2 text-sm md:grid-cols-2">
              <p className="rounded-lg border border-border/70 bg-surface-strong/70 px-3 py-2 leading-5 text-foreground">
                <span className="font-medium text-muted">Actuación foco:</span>{" "}
                <span className="font-medium text-foreground">{focusLine}</span>
              </p>
              <p className="rounded-lg border border-border/70 bg-surface-strong/70 px-3 py-2 leading-5 text-foreground">
                <span className="font-medium text-muted">Impacto:</span>{" "}
                <span className="text-foreground">{impactLine}</span>
              </p>
            </div>
          </div>

          <div className="flex flex-wrap gap-2 xl:max-w-[18rem] xl:justify-end">
            {similarOpenTask && onOpenRelatedTask ? (
              <Button
                size="sm"
                onClick={() => {
                  onOpenRelatedTask(similarOpenTask);
                }}
              >
                <ClipboardList className="h-4 w-4" />
                {primaryActionLabel}
              </Button>
            ) : onCreateTask ? (
              <Button size="sm" onClick={onCreateTask}>
                <ClipboardList className="h-4 w-4" />
                {primaryActionLabel}
              </Button>
            ) : null}

            {sourceMovementId && onFocusMovement ? (
              <Button
                size="sm"
                variant="surface"
                onClick={() => {
                  onFocusMovement(sourceMovementId);
                }}
              >
                <ArrowUpRight className="h-4 w-4" />
                Ver actuación
              </Button>
            ) : null}

            {primaryDocument && onOpenDocument ? (
              <Button
                size="sm"
                variant="surface"
                onClick={() => {
                  onOpenDocument(primaryDocument);
                }}
                disabled={documentPreviewDisabled}
              >
                <FileText className="h-4 w-4" />
                Abrir PDF
              </Button>
            ) : null}

            <Button
              size="sm"
              variant="ghost"
              onClick={() => {
                setExpanded((currentValue) => !currentValue);
              }}
            >
              {expanded ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
              {expanded ? "Ocultar" : "Ver más"}
            </Button>
          </div>
        </div>

        {taskTemplate?.title ? (
          <div className="flex flex-col gap-2.5 rounded-lg border border-border/70 bg-surface-strong/80 px-3.5 py-3 md:flex-row md:items-center md:justify-between">
            <div className="min-w-0">
              <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-muted">
                Plantilla sugerida
              </p>
              <p className="mt-1 truncate text-sm font-medium text-foreground">
                {taskTemplate.title}
              </p>
              <p className="mt-0.5 text-xs text-muted">
                Documento del estudio compatible con la actuación foco
              </p>
            </div>
            <div className="flex shrink-0 items-center gap-2">
              <Button
                variant="outline"
                size="sm"
                onClick={() => {
                  onOpenTemplate?.();
                }}
                disabled={!onOpenTemplate}
              >
                Abrir borrador
              </Button>
            </div>
          </div>
        ) : null}

        <div
          className={cn(
            "grid overflow-hidden transition-all duration-200",
            expanded ? "grid-rows-[1fr] opacity-100" : "grid-rows-[0fr] opacity-0"
          )}
        >
          <div className="min-h-0">
            <div className="grid gap-2 border-t border-border/80 pt-3 md:grid-cols-2 xl:grid-cols-4">
              <article className="rounded-lg border border-border bg-surface-strong px-3.5 py-3">
                <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-muted">
                  Motivo
                </p>
                <p className="mt-1.5 text-sm leading-5 text-foreground">{state.nextStep.reason}</p>
              </article>

              <article className="rounded-lg border border-border bg-surface-strong px-3.5 py-3">
                <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-muted">
                  Confianza
                </p>
                <p className="mt-1.5 text-sm font-semibold text-foreground">
                  {resolveStoredConfidenceLabel(state.confidence)
                    ? resolveStoredConfidenceLabel(state.confidence)
                    : resolveConfidenceLabel(state.nextStep.type)}
                </p>
                <p className="mt-1.5 text-sm leading-5 text-muted">
                  La decisión usa la actuación foco, la clasificación y la cronología real del expediente.
                </p>
              </article>

              <article className="rounded-lg border border-border bg-surface-strong px-3.5 py-3">
                <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-muted">
                  Bloqueantes
                </p>
                <p className="mt-1.5 text-sm font-semibold text-foreground">{blockers}</p>
                <p className="mt-1.5 text-sm leading-5 text-muted">
                  {primaryDocument
                    ? `${relatedDocuments.length} adjunto${relatedDocuments.length === 1 ? "" : "s"} asociado${relatedDocuments.length === 1 ? "" : "s"} a la actuación foco.`
                    : "No hay bloqueo documental adicional detectado."}
                </p>
              </article>

              <article className="rounded-lg border border-border bg-surface-strong px-3.5 py-3">
                <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-muted">
                  Seguimiento
                </p>
                <p className="mt-1.5 text-sm font-semibold text-foreground">
                  {similarOpenTask ? similarOpenTask.title : "Sin tarea abierta similar"}
                </p>
                <p className="mt-1.5 text-sm leading-5 text-muted">
                  {similarOpenTask
                    ? "Ya existe una tarea abierta vinculada a esta actuación."
                    : trackedCase.aiBriefOperational?.headline ??
                      "No hay seguimiento complementario adicional para esta actuación."}
                </p>
              </article>
            </div>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}
