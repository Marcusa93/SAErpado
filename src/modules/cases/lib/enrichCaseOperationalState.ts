import type {
  CaseOperationalState,
  CasePriority,
  TaskTemplateSuggestion,
  TrackedCase
} from "@/types/domain";

import type { ClassifiedMovementForOperationalState } from "./deriveCaseOperationalState";

interface EnrichCaseOperationalStateInput {
  state: CaseOperationalState;
  trackedCase?: Pick<
    TrackedCase,
    "internalStatus" | "followUpEnabled" | "lastSyncedAt" | "updatedAt"
  >;
  generatedAt?: string;
  classifiedMovements?: ClassifiedMovementForOperationalState[];
  taskTemplate?: Pick<TaskTemplateSuggestion, "templateKey">;
}

function uniqueValues(values: Array<string | undefined>) {
  return [...new Set(values.filter((value): value is string => Boolean(value && value.trim())))];
}

function resolveConfidence(state: CaseOperationalState) {
  switch (state.nextStep.type) {
    case "responder_traslado":
    case "revisar_sentencia":
    case "validar_planilla":
    case "revisar_prueba":
      return "alta" as const;
    case "controlar_cumplimiento":
    case "revisar_documento":
    case "evaluar_impulso":
      return "media" as const;
    case "seguimiento":
    default:
      return state.nextStep.sourceMovementId ? ("media" as const) : ("baja" as const);
  }
}

function resolveStaleAfter(baseTimestamp: string | undefined, urgency: CasePriority) {
  const base = baseTimestamp ? new Date(baseTimestamp) : new Date();

  if (Number.isNaN(base.getTime())) {
    return undefined;
  }

  switch (urgency) {
    case "critica":
      base.setHours(base.getHours() + 8);
      break;
    case "alta":
      base.setHours(base.getHours() + 24);
      break;
    case "media":
      base.setHours(base.getHours() + 72);
      break;
    case "baja":
    default:
      base.setHours(base.getHours() + 120);
      break;
  }

  return base.toISOString();
}

export function enrichCaseOperationalState({
  state,
  trackedCase,
  generatedAt,
  classifiedMovements = [],
  taskTemplate
}: EnrichCaseOperationalStateInput): CaseOperationalState {
  const updatedAt = generatedAt ?? trackedCase?.lastSyncedAt ?? trackedCase?.updatedAt;
  const sourceMovementIds = uniqueValues([
    state.focusMovementId,
    state.nextStep.sourceMovementId,
    classifiedMovements[0]?.movementId,
    classifiedMovements.find((movement) => movement.isAiFocus)?.movementId
  ]);
  const blockers = uniqueValues([
    trackedCase?.internalStatus === "archivado" ? "Expediente archivado" : undefined,
    trackedCase?.followUpEnabled === false ? "Seguimiento detenido" : undefined,
    !state.focusMovementId && state.nextStep.type !== "evaluar_impulso"
      ? "Sin actuación foco consolidada"
      : undefined
  ]);

  return {
    ...state,
    version: state.version ?? 1,
    updatedAt,
    confidence: state.confidence ?? resolveConfidence(state),
    blockers,
    staleAfter: state.staleAfter ?? resolveStaleAfter(updatedAt, state.nextStep.urgency),
    sourceMovementIds,
    suggestedTemplateKey: state.suggestedTemplateKey ?? taskTemplate?.templateKey
  };
}
