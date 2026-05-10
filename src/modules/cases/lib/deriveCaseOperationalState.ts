import { compareChronologyDesc } from "@/lib/case-chronology";
import { parseJudicialDateString } from "@/lib/legal-date";
import { classifyMovementForOperations } from "@/lib/movement-classification";
import type {
  CaseAiBrief,
  CaseMovement,
  CaseMovementCategory,
  CaseMovementIntent,
  CaseMovementType,
  CaseOperationalPhase,
  CaseOperationalState,
  CasePriority,
  CaseSuggestedWorkflow,
  TimelineItem
} from "@/types/domain";

import type { CaseTimelineViewModel } from "./buildCaseTimelineViewModel";

const INACTIVE_CASE_DAYS = 20;

const CASE_OPERATIONAL_PHASE_LABELS: Record<CaseOperationalPhase, string> = {
  impulso: "Impulso",
  prueba: "Prueba",
  decision: "Decisión",
  ejecucion: "Ejecución",
  comunicacion: "Comunicación",
  control: "Control",
  audiencia: "Audiencia",
  otro: "Seguimiento",
  seguimiento: "Seguimiento"
};

export interface ClassifiedMovementForOperationalState {
  movementId: string;
  title: string;
  body?: string;
  movementDate?: string;
  detectedAt?: string;
  createdAt?: string;
  movementType: CaseMovementType;
  movementCategory: CaseMovementCategory;
  movementIntent: CaseMovementIntent;
  suggestedWorkflow: CaseSuggestedWorkflow;
  relevanceWeight?: TimelineItem["relevanceWeight"];
  isAiFocus?: boolean;
  hasDocuments: boolean;
  notificationsCount: number;
}

interface DeriveCaseOperationalStateInput {
  timelineViewModel: CaseTimelineViewModel;
  aiBrief?: CaseAiBrief;
  latestMovement?: Pick<
    CaseMovement,
    "id" | "title" | "body" | "movementDate" | "detectedAt" | "createdAt" | "movementType"
  >;
  classifiedMovements: ClassifiedMovementForOperationalState[];
}

interface ResolvedOperationalDecision {
  currentPhase: CaseOperationalPhase;
  currentNeed: CaseMovementIntent;
  nextStep: CaseOperationalState["nextStep"];
}

function nowTimestamp() {
  return Date.now();
}

function toTimestamp(value?: string) {
  if (typeof value !== "string" || !value.trim()) {
    return Number.NaN;
  }

  return new Date(parseJudicialDateString(value) ?? value).getTime();
}

function resolveMovementDate(
  movement:
    | Pick<ClassifiedMovementForOperationalState, "movementDate" | "detectedAt" | "createdAt">
    | undefined
) {
  return movement?.movementDate ?? movement?.detectedAt ?? movement?.createdAt;
}

function getAgeInDays(value?: string) {
  const timestamp = toTimestamp(value);

  if (Number.isNaN(timestamp)) {
    return Number.POSITIVE_INFINITY;
  }

  return Math.floor((nowTimestamp() - timestamp) / (1000 * 60 * 60 * 24));
}

function resolvePriorityRank(priority: CasePriority | undefined) {
  switch (priority) {
    case "critica":
      return 4;
    case "alta":
      return 3;
    case "media":
      return 2;
    case "baja":
    default:
      return 1;
  }
}

function elevatePriority(current: CasePriority, incoming?: CasePriority) {
  return resolvePriorityRank(incoming) > resolvePriorityRank(current) ? incoming ?? current : current;
}

function resolveUrgency(
  base: CasePriority,
  aiBrief: CaseAiBrief | undefined
) {
  return elevatePriority(base, aiBrief?.urgency);
}

function collectMovementTimelineItems(viewModel: CaseTimelineViewModel) {
  const entries = viewModel.itemsByFilter.all;
  const items = new Map<string, TimelineItem>();

  for (const entry of entries) {
    if (entry.entryType === "item" && entry.item.kind === "movement") {
      items.set(entry.item.id, entry.item);
      continue;
    }

    if (entry.entryType === "group") {
      for (const item of entry.items) {
        if (item.kind === "movement") {
          items.set(item.id, item);
        }
      }
    }
  }

  return items;
}

export function classifyMovementsForOperationalState(input: {
  movements: CaseMovement[];
  timelineViewModel: CaseTimelineViewModel;
}) {
  const timelineItems = collectMovementTimelineItems(input.timelineViewModel);

  return [...input.movements]
    .sort(compareChronologyDesc)
    .map((movement) => {
      const timelineItem = timelineItems.get(movement.id);
      const classification = classifyMovementForOperations(
        {
          title: movement.title,
          body: movement.body,
          movementType: movement.movementType
        },
        undefined
      );

      return {
        movementId: movement.id,
        title: movement.title,
        body: movement.body,
        movementDate: movement.movementDate,
        detectedAt: movement.detectedAt,
        createdAt: movement.createdAt,
        movementType: classification.movementType,
        movementCategory: classification.movementCategory,
        movementIntent: classification.movementIntent,
        suggestedWorkflow: classification.suggestedWorkflow,
        relevanceWeight: timelineItem?.relevanceWeight,
        isAiFocus: timelineItem?.isAiFocus,
        hasDocuments: timelineItem?.hasDocuments === true,
        notificationsCount: timelineItem?.notificationsCount ?? 0
      } satisfies ClassifiedMovementForOperationalState;
    });
}

function buildResponseDecision(
  movement: ClassifiedMovementForOperationalState,
  aiBrief: CaseAiBrief | undefined
): ResolvedOperationalDecision {
  return {
    currentPhase: movement.movementCategory,
    currentNeed: movement.movementIntent,
    nextStep: {
      label: "Revisar traslado y preparar respuesta",
      type: "responder_traslado",
      urgency: resolveUrgency("alta", aiBrief),
      reason: `La última actuación visible es un traslado y requiere definir respuesta sobre "${movement.title}".`,
      sourceMovementId: movement.movementId
    }
  };
}

function buildSentenceDecision(
  movement: ClassifiedMovementForOperationalState,
  aiBrief: CaseAiBrief | undefined
): ResolvedOperationalDecision {
  return {
    currentPhase: "decision",
    currentNeed: "requiere_revision",
    nextStep: {
      label: "Revisar sentencia y definir estrategia",
      type: "revisar_sentencia",
      urgency: resolveUrgency("critica", aiBrief),
      reason: `La actuación principal resuelve o deja la causa a sentencia y exige revisar el impacto de "${movement.title}".`,
      sourceMovementId: movement.movementId
    }
  };
}

function buildPlanillaDecision(
  movement: ClassifiedMovementForOperationalState,
  aiBrief: CaseAiBrief | undefined
): ResolvedOperationalDecision {
  return {
    currentPhase: "control",
    currentNeed: "requiere_control",
    nextStep: {
      label: "Validar planilla presentada",
      type: "validar_planilla",
      urgency: resolveUrgency("media", aiBrief),
      reason: `La actuación reciente incorpora una planilla o liquidación y conviene validar el cálculo antes de seguir con "${movement.title}".`,
      sourceMovementId: movement.movementId
    }
  };
}

function buildWorkflowDecision(
  movement: ClassifiedMovementForOperationalState,
  aiBrief: CaseAiBrief | undefined
): ResolvedOperationalDecision {
  if (movement.movementType === "prueba" || movement.suggestedWorkflow === "revisar_prueba") {
    return {
      currentPhase: movement.movementCategory,
      currentNeed: "requiere_revision",
      nextStep: {
        label: "Revisar prueba incorporada",
        type: "revisar_prueba",
        urgency: resolveUrgency("media", aiBrief),
        reason: `La actuación reciente incorpora prueba o pericia y conviene revisar su impacto en "${movement.title}".`,
        sourceMovementId: movement.movementId
      }
    };
  }

  if (
    movement.suggestedWorkflow === "controlar_cumplimiento" ||
    movement.movementIntent === "requiere_control"
  ) {
    return {
      currentPhase: movement.movementCategory,
      currentNeed: "requiere_control",
      nextStep: {
        label: "Controlar cumplimiento inmediato",
        type: "controlar_cumplimiento",
        urgency: resolveUrgency("alta", aiBrief),
        reason: `La actuación "${movement.title}" exige verificar cumplimiento, plazo o impacto operativo antes de continuar.`,
        sourceMovementId: movement.movementId
      }
    };
  }

  if (movement.suggestedWorkflow === "revisar_documento" || movement.hasDocuments) {
    return {
      currentPhase: movement.movementCategory,
      currentNeed: "requiere_revision",
      nextStep: {
        label: "Revisar documento vinculado",
        type: "revisar_documento",
        urgency: resolveUrgency("media", aiBrief),
        reason: `La actuación "${movement.title}" trae contexto documental o informativo que conviene revisar antes del próximo paso.`,
        sourceMovementId: movement.movementId
      }
    };
  }

  return {
    currentPhase: movement.movementCategory,
    currentNeed: movement.movementIntent,
    nextStep: {
      label: "Seguir expediente",
      type: "seguimiento",
      urgency: resolveUrgency("media", aiBrief),
      reason: `La actuación "${movement.title}" no converge en una respuesta automática única y conviene dejar seguimiento manual.`,
      sourceMovementId: movement.movementId
    }
  };
}

function resolveDecisionFromMovement(
  movement: ClassifiedMovementForOperationalState,
  aiBrief: CaseAiBrief | undefined
) {
  if (movement.movementType === "traslado") {
    return buildResponseDecision(movement, aiBrief);
  }

  if (movement.movementType === "sentencia") {
    return buildSentenceDecision(movement, aiBrief);
  }

  if (movement.movementType === "planilla" || movement.movementType === "liquidacion") {
    return buildPlanillaDecision(movement, aiBrief);
  }

  return buildWorkflowDecision(movement, aiBrief);
}

function mapDecisionTypeFromMovement(
  movement: Pick<ClassifiedMovementForOperationalState, "movementType" | "suggestedWorkflow" | "movementIntent">
) {
  if (movement.movementType === "traslado") {
    return "responder_traslado";
  }

  if (movement.movementType === "sentencia") {
    return "revisar_sentencia";
  }

  if (movement.movementType === "planilla" || movement.movementType === "liquidacion") {
    return "validar_planilla";
  }

  if (movement.movementType === "prueba" || movement.suggestedWorkflow === "revisar_prueba") {
    return "revisar_prueba";
  }

  if (
    movement.suggestedWorkflow === "controlar_cumplimiento" ||
    movement.movementIntent === "requiere_control"
  ) {
    return "controlar_cumplimiento";
  }

  if (movement.suggestedWorkflow === "revisar_documento") {
    return "revisar_documento";
  }

  return "seguimiento";
}

function buildFollowUpDecision(
  input: Pick<DeriveCaseOperationalStateInput, "aiBrief"> & {
    sourceMovementId?: string;
    reason: string;
  }
): ResolvedOperationalDecision {
  return {
    currentPhase: "seguimiento",
    currentNeed: "requiere_seguimiento",
    nextStep: {
      label: "Seguir expediente",
      type: "seguimiento",
      urgency: resolveUrgency("media", input.aiBrief),
      reason: input.reason,
      sourceMovementId: input.sourceMovementId
    }
  };
}

function buildImpulseDecision(
  aiBrief: CaseAiBrief | undefined
): ResolvedOperationalDecision {
  return {
    currentPhase: "seguimiento",
    currentNeed: "requiere_seguimiento",
    nextStep: {
      label: "Evaluar impulso procesal",
      type: "evaluar_impulso",
      urgency: resolveUrgency("media", aiBrief),
      reason:
        "No hay una actuación reciente que ordene el frente de trabajo y conviene revisar si corresponde impulsar el expediente.",
      sourceMovementId: undefined
    }
  };
}

export function deriveCaseOperationalState({
  timelineViewModel,
  aiBrief,
  latestMovement,
  classifiedMovements
}: DeriveCaseOperationalStateInput): CaseOperationalState {
  const sortedMovements = [...classifiedMovements].sort(compareChronologyDesc);
  const focusMovement =
    sortedMovements.find((movement) => movement.movementId === timelineViewModel.focusItem?.id) ??
    sortedMovements.find((movement) => movement.isAiFocus);
  const latestRelevantMovement =
    sortedMovements.find((movement) => movement.relevanceWeight !== "low") ?? sortedMovements[0];
  const leadingMovement = focusMovement ?? latestRelevantMovement;

  const latestMovementDate = resolveMovementDate(
    leadingMovement || latestMovement
      ? {
          movementDate: leadingMovement?.movementDate ?? latestMovement?.movementDate,
          detectedAt: leadingMovement?.detectedAt ?? latestMovement?.detectedAt,
          createdAt: leadingMovement?.createdAt ?? latestMovement?.createdAt
        }
      : undefined
  );

  if (!leadingMovement || getAgeInDays(latestMovementDate) > INACTIVE_CASE_DAYS) {
    return {
      focusMovementId: timelineViewModel.focusItem?.id ?? leadingMovement?.movementId,
      ...buildImpulseDecision(aiBrief)
    };
  }

  const leadingDecisionType = mapDecisionTypeFromMovement(leadingMovement);
  const latestRelevantDecisionType =
    latestRelevantMovement && latestRelevantMovement.movementId !== leadingMovement.movementId
      ? mapDecisionTypeFromMovement(latestRelevantMovement)
      : leadingDecisionType;
  const focusDecisionType =
    focusMovement && focusMovement.movementId !== leadingMovement.movementId
      ? mapDecisionTypeFromMovement(focusMovement)
      : leadingDecisionType;

  if (
    focusMovement &&
    latestRelevantMovement &&
    focusMovement.movementId !== latestRelevantMovement.movementId &&
    focusDecisionType !== latestRelevantDecisionType
  ) {
    return {
      focusMovementId: focusMovement.movementId,
      ...buildFollowUpDecision({
        aiBrief,
        sourceMovementId: focusMovement.movementId,
        reason:
          "Las señales visibles no convergen en un único carril automático confiable; conviene revisar el expediente antes de abrir una acción definitiva."
      })
    };
  }

  const resolvedDecision = resolveDecisionFromMovement(leadingMovement, aiBrief);

  return {
    focusMovementId: focusMovement?.movementId ?? leadingMovement.movementId,
    ...resolvedDecision
  };
}

export { CASE_OPERATIONAL_PHASE_LABELS };
