import type {
  CaseAiBrief,
  CaseAiBriefOperational,
  CaseMovementCategory,
  CaseMovementIntent,
  CaseMovementType,
  CasePriority,
  CaseSuggestedWorkflow,
  TaskTemplateKey,
  TaskTemplateSuggestion,
  TrackedCase
} from "@/types/domain";

import { MOVEMENT_TYPE_LABELS, classifyMovementForOperations } from "./movement-classification";

interface TaskTemplateMovementContext {
  id?: string;
  title?: string;
  body?: string;
  movementType?: string;
  movementDate?: string;
  date?: string;
}

interface TaskTemplateTaskContext {
  title?: string;
  status?: string;
  relatedMovementId?: string;
  metadata?: Record<string, unknown>;
}

interface GenerateTaskTemplateInput {
  latestMovement?: TaskTemplateMovementContext;
  movementType?: CaseMovementType;
  movementCategory?: CaseMovementCategory;
  movementIntent?: CaseMovementIntent;
  suggestedWorkflow?: CaseSuggestedWorkflow;
  aiBrief?: CaseAiBrief;
  aiBriefOperational?: CaseAiBriefOperational;
  trackedCase?: Pick<TrackedCase, "id" | "caseNumber" | "caption">;
  relatedMovementId?: string;
  existingOpenTasks?: TaskTemplateTaskContext[];
}

interface TaskTemplateDefinition {
  templateKey: TaskTemplateKey;
  title: string;
  description: string;
  priority: CasePriority;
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

function isOpenTask(status: string | undefined) {
  return status === "pendiente" || status === "en_progreso" || typeof status !== "string";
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

function elevatePriority(current: CasePriority, incoming: CasePriority | undefined) {
  return resolvePriorityRank(incoming) > resolvePriorityRank(current) ? incoming ?? current : current;
}

function deriveSuggestedDueAt(baseDate: string | undefined, priority: CasePriority) {
  const date = baseDate ? new Date(baseDate) : new Date();
  const base = Number.isNaN(date.getTime()) ? new Date() : date;

  switch (priority) {
    case "critica":
      base.setHours(base.getHours() + 6);
      break;
    case "alta":
      base.setDate(base.getDate() + 1);
      break;
    case "media":
      base.setDate(base.getDate() + 2);
      break;
    case "baja":
    default:
      base.setDate(base.getDate() + 4);
      break;
  }

  return base.toISOString();
}

function buildTemplateDefinition(
  movementType: CaseMovementType,
  workflow: CaseSuggestedWorkflow
): TaskTemplateDefinition {
  switch (movementType) {
    case "traslado":
      return {
        templateKey: "traslado_revisar_responder",
        title: "Revisar traslado y definir respuesta",
        description:
          "Analizar el contenido del traslado detectado, verificar alcance procesal y definir si corresponde contestación o presentación.",
        priority: "alta"
      };
    case "intimacion":
      return {
        templateKey: "intimacion_controlar_cumplimiento",
        title: "Controlar intimación y preparar cumplimiento",
        description:
          "Verificar contenido de la intimación, plazo aplicable y documentación o acción necesaria para cumplir.",
        priority: "alta"
      };
    case "planilla":
    case "liquidacion":
      return {
        templateKey: "planilla_validar_calculo",
        title: "Validar planilla o liquidación presentada",
        description:
          "Revisar cálculo, conceptos incluidos, consistencia de montos y eventual observación o impugnación.",
        priority: "media"
      };
    case "sentencia":
      return {
        templateKey: "sentencia_revisar_impacto",
        title: "Revisar sentencia y evaluar impacto",
        description:
          "Analizar alcance de la sentencia, puntos resolutivos, efectos sobre el caso y próximos pasos posibles.",
        priority: "critica"
      };
    case "prueba":
      return {
        templateKey: "prueba_revisar_incorporacion",
        title: "Revisar prueba incorporada",
        description:
          "Analizar la prueba agregada, su valor estratégico y si requiere respuesta o producción complementaria.",
        priority: "media"
      };
    case "embargo":
    case "ejecucion":
      return {
        templateKey: "embargo_controlar_medida",
        title: "Controlar medida de embargo",
        description:
          "Verificar alcance, ejecución y consecuencias de la medida informada, y definir control o reacción procesal.",
        priority: "alta"
      };
    case "audiencia":
      return {
        templateKey: "audiencia_preparar_seguimiento",
        title: "Preparar audiencia o seguimiento de audiencia",
        description:
          "Revisar convocatoria o resultado de audiencia, ordenar puntos relevantes y preparar intervención o seguimiento.",
        priority: "alta"
      };
    case "oficio":
    case "informe":
      return {
        templateKey: "oficio_informe_verificar_cumplimiento",
        title: "Verificar oficio o informe incorporado",
        description:
          "Revisar contenido, cumplimiento y relevancia del oficio o informe para el avance del expediente.",
        priority: "media"
      };
    case "otro":
    default:
      return {
        templateKey: "actuacion_revisar_contexto",
        title:
          workflow === "revisar_y_responder"
            ? "Revisar actuación y definir respuesta"
            : workflow === "controlar_cumplimiento"
              ? "Controlar actuación reciente"
              : "Revisar nueva actuación detectada",
        description:
          "Analizar la actuación reciente y definir si corresponde respuesta, control o simple seguimiento.",
        priority: "media"
      };
  }
}

function resolveClassification(input: GenerateTaskTemplateInput) {
  if (
    input.movementType &&
    input.movementCategory &&
    input.movementIntent &&
    input.suggestedWorkflow
  ) {
    return {
      movementType: input.movementType,
      movementCategory: input.movementCategory,
      movementIntent: input.movementIntent,
      suggestedWorkflow: input.suggestedWorkflow
    };
  }

  if (input.aiBriefOperational) {
    return {
      movementType: input.aiBriefOperational.movementType,
      movementCategory: input.aiBriefOperational.movementCategory,
      movementIntent: input.aiBriefOperational.movementIntent,
      suggestedWorkflow: input.aiBriefOperational.suggestedWorkflow
    };
  }

  if (input.aiBrief) {
    return {
      movementType: input.aiBrief.movementType,
      movementCategory: input.aiBrief.movementCategory,
      movementIntent: input.aiBrief.movementIntent,
      suggestedWorkflow: input.aiBrief.suggestedWorkflow
    };
  }

  return classifyMovementForOperations(
    {
      title: input.latestMovement?.title,
      body: input.latestMovement?.body,
      movementType: input.latestMovement?.movementType
    },
    input.aiBrief
  );
}

function isDuplicateTemplateTask(
  tasks: TaskTemplateTaskContext[] | undefined,
  templateKey: TaskTemplateKey,
  relatedMovementId: string | undefined,
  title: string
) {
  const normalizedTitle = normalizeText(title);

  return (tasks ?? []).some((task) => {
    if (!isOpenTask(task.status)) {
      return false;
    }

    const relatedMatch = (task.relatedMovementId ?? null) === (relatedMovementId ?? null);
    const metadata = task.metadata && typeof task.metadata === "object" ? task.metadata : {};
    const existingTemplateKey =
      typeof metadata.templateKey === "string"
        ? metadata.templateKey
        : typeof metadata.taskTemplateKey === "string"
          ? metadata.taskTemplateKey
          : undefined;

    return (
      (relatedMatch && normalizeText(task.title) === normalizedTitle) ||
      (relatedMatch && existingTemplateKey === templateKey)
    );
  });
}

export function generateTaskTemplateFromMovementClassification(
  input: GenerateTaskTemplateInput
): TaskTemplateSuggestion[] {
  const classification = resolveClassification(input);
  const template = buildTemplateDefinition(
    classification.movementType,
    classification.suggestedWorkflow
  );
  const relatedMovementId = input.relatedMovementId ?? input.latestMovement?.id;

  if (
    isDuplicateTemplateTask(
      input.existingOpenTasks,
      template.templateKey,
      relatedMovementId,
      template.title
    )
  ) {
    return [];
  }

  let priority = template.priority;
  priority = elevatePriority(priority, input.aiBriefOperational?.urgency);
  priority = elevatePriority(priority, input.aiBrief?.urgency);

  const movementDate = input.latestMovement?.movementDate ?? input.latestMovement?.date;
  const movementLabel =
    input.aiBriefOperational?.focus ??
    input.aiBrief?.focusMovementTitle ??
    input.latestMovement?.title ??
    MOVEMENT_TYPE_LABELS[classification.movementType];
  const reason =
    input.aiBriefOperational?.impact ??
    `Sugerencia generada desde una actuación clasificada como ${MOVEMENT_TYPE_LABELS[classification.movementType].toLowerCase()}.`;

  return [
    {
      title: template.title,
      description: template.description,
      priority,
      suggestedDueAt: deriveSuggestedDueAt(movementDate ?? input.aiBrief?.focusMovementDate, priority),
      reason,
      templateKey: template.templateKey,
      relatedMovementId,
      metadata: {
        sourceKind: "movement_classification_template",
        templateKey: template.templateKey,
        movementType: classification.movementType,
        movementCategory: classification.movementCategory,
        movementIntent: classification.movementIntent,
        suggestedWorkflow: classification.suggestedWorkflow,
        headline: input.aiBriefOperational?.headline ?? input.aiBrief?.statusHeadline ?? null,
        impact: input.aiBriefOperational?.impact ?? input.aiBrief?.whyItMatters ?? null,
        focus: movementLabel,
        trackedCaseId: input.trackedCase?.id ?? null,
        trackedCaseNumber: input.trackedCase?.caseNumber ?? null,
        trackedCaseCaption: input.trackedCase?.caption ?? null
      }
    }
  ];
}

export function readTaskTemplateSuggestion(
  value: unknown
): TaskTemplateSuggestion | undefined {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    return undefined;
  }

  const candidate = value as Record<string, unknown>;

  if (typeof candidate.title !== "string" || !candidate.title.trim()) {
    return undefined;
  }

  if (typeof candidate.templateKey !== "string" || !candidate.templateKey.trim()) {
    return undefined;
  }

  const priority =
    candidate.priority === "baja" ||
    candidate.priority === "media" ||
    candidate.priority === "alta" ||
    candidate.priority === "critica"
      ? candidate.priority
      : "media";

  return {
    title: candidate.title.trim(),
    description:
      typeof candidate.description === "string" && candidate.description.trim()
        ? candidate.description.trim()
        : undefined,
    priority,
    suggestedDueAt:
      typeof candidate.suggestedDueAt === "string" && candidate.suggestedDueAt.trim()
        ? candidate.suggestedDueAt
        : null,
    reason:
      typeof candidate.reason === "string" && candidate.reason.trim()
        ? candidate.reason.trim()
        : undefined,
    templateKey: candidate.templateKey as TaskTemplateKey,
    relatedMovementId:
      typeof candidate.relatedMovementId === "string" && candidate.relatedMovementId.trim()
        ? candidate.relatedMovementId
        : undefined,
    metadata:
      candidate.metadata && typeof candidate.metadata === "object" && !Array.isArray(candidate.metadata)
        ? (candidate.metadata as Record<string, unknown>)
        : undefined
  };
}

export function buildTaskTemplateFingerprint(
  trackedCaseId: string,
  templateKey: string,
  relatedMovementId: string | null | undefined,
  title: string
) {
  return [
    trackedCaseId,
    templateKey,
    relatedMovementId ?? "sin-movimiento",
    normalizeText(title) || "tarea"
  ].join(":");
}
