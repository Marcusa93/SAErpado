import type {
  CaseMovementIntent,
  CaseMovementType,
  CaseSuggestedWorkflow,
  OperationalEvent,
  OperationalInboxMetrics
} from "@/types/domain";

export const operationalEventTypeLabel: Record<OperationalEvent["eventType"], string> = {
  new_movement: "Movimiento",
  important_movement: "Relevante",
  new_document: "Documento",
  state_change: "Cambio",
  ai_attention: "IA",
  task_suggestion: "Tarea sugerida"
};

export const operationalEventSourceLabel: Record<OperationalEvent["sourceType"], string> = {
  movement: "Movimiento",
  document: "Documento",
  ai: "IA",
  sync: "Sync"
};

export const operationalUrgencyTone: Record<
  OperationalEvent["urgency"],
  "neutral" | "primary" | "warning" | "destructive"
> = {
  baja: "neutral",
  media: "primary",
  alta: "warning",
  critica: "destructive"
};

export const operationalStatusTone: Record<
  OperationalEvent["status"],
  "neutral" | "primary" | "success" | "warning" | "destructive"
> = {
  new: "primary",
  in_review: "warning",
  accepted: "success",
  converted_to_task: "success",
  dismissed: "neutral",
  auto_resolved: "neutral"
};

export const operationalStatusLabel: Record<OperationalEvent["status"], string> = {
  new: "Nueva",
  in_review: "En revisión",
  accepted: "Aceptada",
  converted_to_task: "Convertida",
  dismissed: "Descartada",
  auto_resolved: "Resuelta"
};

export function buildOperationalInboxHeadline(metrics: OperationalInboxMetrics) {
  if (metrics.urgentCount > 0) {
    return `${metrics.urgentCount} señal${metrics.urgentCount === 1 ? "" : "es"} alta${metrics.urgentCount === 1 ? "" : "s"} o crítica${metrics.urgentCount === 1 ? "" : "s"}`;
  }

  if (metrics.newCount > 0) {
    return `${metrics.newCount} novedad${metrics.newCount === 1 ? "" : "es"} nueva${metrics.newCount === 1 ? "" : "s"}`;
  }

  return "Bandeja operativa al día";
}

export function buildOperationalEventCaseHref(
  trackedCaseId: string,
  options: {
    eventId?: string;
    movementId?: string;
  } = {}
) {
  const params = new URLSearchParams();

  if (options.movementId) {
    params.set("highlightMovementId", options.movementId);
  }

  if (options.eventId) {
    params.set("sourceEventId", options.eventId);
  }

  const queryString = params.toString();
  return `/expedientes/${trackedCaseId}${queryString ? `?${queryString}` : ""}`;
}

export function resolveOperationalEventMovementId(
  event: Pick<OperationalEvent, "relatedMovementId" | "sourceMovementId">
) {
  return event.relatedMovementId ?? event.sourceMovementId;
}

function isMovementType(value: unknown): value is CaseMovementType {
  return value === "traslado" ||
    value === "intimacion" ||
    value === "planilla" ||
    value === "sentencia" ||
    value === "decreto" ||
    value === "providencia" ||
    value === "embargo" ||
    value === "cedula" ||
    value === "audiencia" ||
    value === "prueba" ||
    value === "oficio" ||
    value === "informe" ||
    value === "liquidacion" ||
    value === "ejecucion" ||
    value === "escrito_parte" ||
    value === "otro";
}

function isMovementIntent(value: unknown): value is CaseMovementIntent {
  return value === "requiere_respuesta" ||
    value === "requiere_revision" ||
    value === "requiere_control" ||
    value === "requiere_carga_documental" ||
    value === "requiere_seguimiento" ||
    value === "informativo" ||
    value === "sin_accion_clara";
}

function isSuggestedWorkflow(value: unknown): value is CaseSuggestedWorkflow {
  return value === "revisar_y_responder" ||
    value === "revisar_documento" ||
    value === "controlar_cumplimiento" ||
    value === "preparar_escrito" ||
    value === "esperar_movimiento" ||
    value === "verificar_plazo" ||
    value === "validar_calculo" ||
    value === "revisar_prueba" ||
    value === "revisar_sentencia" ||
    value === "seguimiento_simple";
}

export function readOperationalEventClassification(metadata: Record<string, unknown>) {
  return {
    movementType: isMovementType(metadata.movementType) ? metadata.movementType : undefined,
    movementIntent: isMovementIntent(metadata.movementIntent) ? metadata.movementIntent : undefined,
    suggestedWorkflow: isSuggestedWorkflow(metadata.suggestedWorkflow)
      ? metadata.suggestedWorkflow
      : undefined
  };
}
