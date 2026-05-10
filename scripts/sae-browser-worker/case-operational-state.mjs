import { generateTaskTemplateFromMovementClassification } from "./task-template-suggestions.mjs";

function normalizeUrgency(value) {
  return value === "baja" || value === "media" || value === "alta" || value === "critica"
    ? value
    : "media";
}

function uniqueValues(values) {
  return [...new Set(values.filter((value) => typeof value === "string" && value.trim()))];
}

function resolveConfidence(nextStepType) {
  switch (nextStepType) {
    case "responder_traslado":
    case "revisar_sentencia":
    case "validar_planilla":
    case "revisar_prueba":
      return "alta";
    case "controlar_cumplimiento":
    case "revisar_documento":
    case "evaluar_impulso":
      return "media";
    case "seguimiento":
    default:
      return "baja";
  }
}

function resolveStaleAfter(baseTimestamp, urgency) {
  const base = new Date(baseTimestamp);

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

function buildNextStep(operationalBrief, latestMovement) {
  const movementTitle =
    typeof latestMovement?.title === "string" && latestMovement.title.trim()
      ? latestMovement.title.trim()
      : typeof operationalBrief?.focus === "string" && operationalBrief.focus.trim()
        ? operationalBrief.focus.trim()
        : "la última actuación";
  const movementType = operationalBrief?.movementType;
  const movementIntent = operationalBrief?.movementIntent;
  const workflow = operationalBrief?.suggestedWorkflow;

  if (movementType === "traslado") {
    return {
      label: "Revisar traslado y preparar respuesta",
      type: "responder_traslado",
      urgency: normalizeUrgency(operationalBrief?.urgency ?? "alta"),
      reason: `La última actuación visible es un traslado y requiere definir respuesta sobre "${movementTitle}".`
    };
  }

  if (movementType === "sentencia") {
    return {
      label: "Revisar sentencia y definir estrategia",
      type: "revisar_sentencia",
      urgency: normalizeUrgency(operationalBrief?.urgency ?? "critica"),
      reason: `La actuación principal exige revisar el impacto de "${movementTitle}".`
    };
  }

  if (movementType === "planilla" || movementType === "liquidacion") {
    return {
      label: "Validar planilla presentada",
      type: "validar_planilla",
      urgency: normalizeUrgency(operationalBrief?.urgency ?? "media"),
      reason: `La actuación reciente incorpora una planilla o liquidación y conviene validar el cálculo antes de seguir con "${movementTitle}".`
    };
  }

  if (movementType === "prueba" || workflow === "revisar_prueba") {
    return {
      label: "Revisar prueba incorporada",
      type: "revisar_prueba",
      urgency: normalizeUrgency(operationalBrief?.urgency ?? "media"),
      reason: `La actuación reciente incorpora prueba o pericia y conviene revisar su impacto en "${movementTitle}".`
    };
  }

  if (workflow === "controlar_cumplimiento" || movementIntent === "requiere_control") {
    return {
      label: "Controlar cumplimiento inmediato",
      type: "controlar_cumplimiento",
      urgency: normalizeUrgency(operationalBrief?.urgency ?? "alta"),
      reason: `La actuación "${movementTitle}" exige verificar cumplimiento, plazo o impacto operativo antes de continuar.`
    };
  }

  if (workflow === "revisar_documento") {
    return {
      label: "Revisar documento vinculado",
      type: "revisar_documento",
      urgency: normalizeUrgency(operationalBrief?.urgency ?? "media"),
      reason: `La actuación "${movementTitle}" trae contexto documental o informativo que conviene revisar antes del próximo paso.`
    };
  }

  return {
    label: latestMovement ? "Seguir expediente" : "Evaluar impulso procesal",
    type: latestMovement ? "seguimiento" : "evaluar_impulso",
    urgency: normalizeUrgency(operationalBrief?.urgency ?? "media"),
    reason: latestMovement
      ? `La actuación "${movementTitle}" no converge en una respuesta automática única y conviene dejar seguimiento manual.`
      : "No hay una actuación reciente que ordene el frente de trabajo y conviene revisar si corresponde impulsar el expediente."
  };
}

export function buildPersistedCaseOperationalState({
  aiBrief,
  operationalBrief,
  latestMovement,
  latestMovementId,
  trackedCase,
  updatedAt
}) {
  if (!operationalBrief) {
    return undefined;
  }

  const nextStep = buildNextStep(operationalBrief, latestMovement);
  const [taskTemplate] = generateTaskTemplateFromMovementClassification({
    latestMovement: latestMovement
      ? {
          id: latestMovementId ?? undefined,
          title: latestMovement.title,
          body: latestMovement.body,
          movementType: latestMovement.movementType,
          date: latestMovement.date
        }
      : undefined,
    aiBrief,
    aiBriefOperational: operationalBrief,
    trackedCase: trackedCase
      ? {
          id: trackedCase.id,
          caseNumber: trackedCase.case_number,
          caption: trackedCase.caption
        }
      : undefined,
    relatedMovementId: latestMovementId ?? undefined
  });
  const blockers = uniqueValues([
    trackedCase?.internal_status === "archivado" ? "Expediente archivado" : undefined,
    trackedCase?.follow_up_enabled === false ? "Seguimiento detenido" : undefined
  ]);
  const sourceMovementIds = uniqueValues([latestMovementId]);

  return {
    version: 1,
    focusMovementId: latestMovementId ?? undefined,
    currentPhase: operationalBrief.movementCategory ?? "seguimiento",
    currentNeed: operationalBrief.movementIntent ?? "requiere_seguimiento",
    updatedAt,
    confidence: resolveConfidence(nextStep.type),
    blockers,
    staleAfter: resolveStaleAfter(updatedAt, nextStep.urgency),
    sourceMovementIds,
    suggestedTemplateKey: taskTemplate?.templateKey,
    nextStep: {
      ...nextStep,
      sourceMovementId: latestMovementId ?? undefined
    }
  };
}
