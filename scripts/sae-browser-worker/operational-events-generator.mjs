import { createHash } from "node:crypto";
import { sortChronologyDesc } from "./chronology.mjs";
import { generateOperationalBrief } from "./operational-brief.mjs";
import {
  buildTaskTemplateFingerprint,
  generateTaskTemplateFromMovementClassification
} from "./task-template-suggestions.mjs";

function normalizeText(value) {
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

function compactText(value, maxLength = 180) {
  if (typeof value !== "string" || !value.trim()) {
    return undefined;
  }

  const normalized = value.trim().replace(/\s+/g, " ");

  if (normalized.length <= maxLength) {
    return normalized;
  }

  return `${normalized.slice(0, maxLength - 1).trimEnd()}…`;
}

function resolveUrgencyRank(value) {
  switch (value) {
    case "critica":
      return 100;
    case "alta":
      return 78;
    case "media":
      return 55;
    case "baja":
    default:
      return 32;
  }
}

function elevateUrgency(currentUrgency, minimumUrgency) {
  return resolveUrgencyRank(minimumUrgency) > resolveUrgencyRank(currentUrgency)
    ? minimumUrgency
    : currentUrgency;
}

function resolveClassificationMinimumUrgency(operationalBrief) {
  if (!operationalBrief) {
    return "media";
  }

  switch (operationalBrief.suggestedWorkflow) {
    case "revisar_sentencia":
    case "revisar_y_responder":
      return "alta";
    case "validar_calculo":
    case "revisar_prueba":
    case "controlar_cumplimiento":
    case "verificar_plazo":
      return "media";
    case "revisar_documento":
    case "preparar_escrito":
    case "seguimiento_simple":
    case "esperar_movimiento":
    default:
      return "baja";
  }
}

function buildOperationalMetadata(operationalBrief) {
  return {
    operationalHeadline: operationalBrief?.headline ?? null,
    operationalFocus: operationalBrief?.focus ?? null,
    operationalImpact: operationalBrief?.impact ?? null,
    operationalNextAction: operationalBrief?.nextAction ?? null,
    movementType: operationalBrief?.movementType ?? null,
    movementCategory: operationalBrief?.movementCategory ?? null,
    movementIntent: operationalBrief?.movementIntent ?? null,
    suggestedWorkflow: operationalBrief?.suggestedWorkflow ?? null
  };
}

function resolveMovementExcerpt(movement, aiBrief) {
  return (
    compactText(aiBrief?.focusMovementSummary, 140) ??
    compactText(movement?.body, 140) ??
    compactText(movement?.title, 140)
  );
}

function buildDedupeKey({ trackedCaseId, eventType, relatedMovementId, title }) {
  const normalizedTitle = normalizeText(title) || "evento";

  return createHash("sha256")
    .update(
      [
        trackedCaseId,
        eventType,
        relatedMovementId ?? "sin-movimiento",
        normalizedTitle
      ].join("|")
    )
    .digest("hex");
}

function buildEventRow({
  ownerUserId,
  trackedCaseId,
  sourceType,
  sourceMovementId,
  sourceDocumentId,
  relatedMovementId,
  eventType,
  title,
  summary,
  whyItMatters,
  suggestedAction,
  urgency,
  attentionScore,
  aiGenerated,
  detectedAt,
  metadata,
  customDedupeKey
}) {
  return {
    owner_user_id: ownerUserId,
    tracked_case_id: trackedCaseId,
    source_type: sourceType,
    source_movement_id: sourceMovementId ?? null,
    source_document_id: sourceDocumentId ?? null,
    related_movement_id: relatedMovementId ?? null,
    event_type: eventType,
    title,
    summary: summary ?? null,
    why_it_matters: whyItMatters ?? null,
    suggested_action: suggestedAction ?? null,
    urgency,
    attention_score: attentionScore,
    status: "new",
    ai_generated: aiGenerated === true,
    dedupe_key:
      customDedupeKey ??
      buildDedupeKey({
        trackedCaseId,
        eventType,
        relatedMovementId,
        title
      }),
    detected_at: detectedAt,
    metadata
  };
}

function buildMovementEvent({
  ownerUserId,
  trackedCaseId,
  focusMovement,
  relatedMovementId,
  aiBrief,
  detectedAt,
  commonMetadata
}) {
  if (!focusMovement) {
    return null;
  }

  const urgency = aiBrief?.urgency ?? "media";
  const hasDocuments = focusMovement.rawPayload?.hasDocuments === true;
  const operationalBrief = generateOperationalBrief(aiBrief, focusMovement);
  const resolvedUrgency = elevateUrgency(
    urgency,
    resolveClassificationMinimumUrgency(operationalBrief)
  );
  const isActionableMovement =
    operationalBrief?.movementType &&
    operationalBrief.movementType !== "otro" &&
    operationalBrief.movementIntent !== "sin_accion_clara";
  const title =
    operationalBrief?.headline ??
    (resolvedUrgency === "alta" || resolvedUrgency === "critica" || hasDocuments
      ? "Nueva actuación relevante detectada"
      : "Nueva actuación incorporada");

  return buildEventRow({
    ownerUserId,
    trackedCaseId,
    sourceType: "movement",
    sourceMovementId: relatedMovementId,
    relatedMovementId,
    eventType:
      resolvedUrgency === "alta" ||
      resolvedUrgency === "critica" ||
      hasDocuments ||
      isActionableMovement
        ? "important_movement"
        : "new_movement",
    title,
    summary:
      operationalBrief?.impact ??
      resolveMovementExcerpt(focusMovement, aiBrief) ??
      "Entró una actuación nueva y quedó lista para revisión.",
    whyItMatters:
      compactText(aiBrief?.whyItMatters, 220) ??
      "La última sync trajo una actuación nueva que conviene revisar antes de seguir trabajando el expediente.",
    suggestedAction:
      operationalBrief?.nextAction ??
      compactText(aiBrief?.nextStep, 180) ??
      "Abrir expediente y revisar la actuación foco.",
    urgency: resolvedUrgency,
    attentionScore:
      resolveUrgencyRank(resolvedUrgency) +
      (hasDocuments ? 8 : 0) +
      (focusMovement.autoTags?.length ?? 0) * 2,
    aiGenerated: Boolean(aiBrief),
    detectedAt,
    metadata: {
      ...commonMetadata,
      ...buildOperationalMetadata(operationalBrief),
      focusMovementTitle: focusMovement.title,
      focusMovementDate: focusMovement.date,
      focusMovementSummary: compactText(focusMovement.body, 220),
      hasDocuments
    }
  });
}

function buildAiAttentionEvent({
  ownerUserId,
  trackedCaseId,
  aiBrief,
  relatedMovementId,
  detectedAt,
  commonMetadata
}) {
  if (!aiBrief) {
    return null;
  }

  const operationalBrief = generateOperationalBrief(aiBrief, {
    title: aiBrief.focusMovementTitle,
    date: aiBrief.focusMovementDate,
    body: aiBrief.focusMovementSummary
  });
  const resolvedUrgency = elevateUrgency(
    aiBrief.urgency ?? "media",
    resolveClassificationMinimumUrgency(operationalBrief)
  );

  const hasSignal =
    aiBrief.urgency === "alta" ||
    aiBrief.urgency === "critica" ||
    (Array.isArray(aiBrief.attentionPoints) && aiBrief.attentionPoints.length > 0);

  if (!hasSignal) {
    return null;
  }

  return buildEventRow({
    ownerUserId,
    trackedCaseId,
    sourceType: "ai",
    sourceMovementId: relatedMovementId,
    relatedMovementId,
    eventType: "ai_attention",
    title:
      operationalBrief?.headline ??
      compactText(aiBrief.statusHeadline, 90) ??
      "La IA detectó una señal operativa relevante",
    summary:
      operationalBrief?.impact ??
      compactText(aiBrief.attentionPoints?.[0], 140) ??
      compactText(aiBrief.summary, 140) ??
      "La lectura IA detectó una novedad que merece atención.",
    whyItMatters:
      compactText(aiBrief.whyItMatters, 220) ??
      "La última actuación cambió el contexto operativo del expediente.",
    suggestedAction:
      operationalBrief?.nextAction ??
      compactText(aiBrief.nextStep, 180) ??
      "Revisar el expediente y validar el siguiente paso sugerido.",
    urgency: resolvedUrgency,
    attentionScore: resolveUrgencyRank(resolvedUrgency) + 12,
    aiGenerated: true,
    detectedAt,
    metadata: {
      ...commonMetadata,
      ...buildOperationalMetadata(operationalBrief),
      attentionPoints: aiBrief.attentionPoints ?? [],
      nextStep: aiBrief.nextStep ?? null
    }
  });
}

function buildStateChangeEvent({
  ownerUserId,
  trackedCaseId,
  previousAiBrief,
  aiBrief,
  relatedMovementId,
  detectedAt,
  commonMetadata
}) {
  if (!aiBrief || !previousAiBrief) {
    return null;
  }

  const operationalBrief = generateOperationalBrief(aiBrief, {
    title: aiBrief.focusMovementTitle,
    date: aiBrief.focusMovementDate,
    body: aiBrief.focusMovementSummary
  });
  const resolvedUrgency = elevateUrgency(
    aiBrief.urgency ?? "media",
    resolveClassificationMinimumUrgency(operationalBrief)
  );

  const previousHeadline = normalizeText(previousAiBrief.statusHeadline);
  const nextHeadline = normalizeText(aiBrief.statusHeadline);
  const urgencyChanged = previousAiBrief.urgency !== aiBrief.urgency;
  const headlineChanged = previousHeadline && nextHeadline && previousHeadline !== nextHeadline;

  if (!urgencyChanged && !headlineChanged) {
    return null;
  }

  return buildEventRow({
    ownerUserId,
    trackedCaseId,
    sourceType: "sync",
    sourceMovementId: relatedMovementId,
    relatedMovementId,
    eventType: "state_change",
    title: "Cambió la lectura operativa del expediente",
    summary:
      headlineChanged
        ? operationalBrief?.headline ?? compactText(aiBrief.statusHeadline, 140)
        : `La urgencia pasó a ${aiBrief.urgency}.`,
    whyItMatters:
      compactText(aiBrief.whyItMatters, 220) ??
      "La última actualización alteró el estado procesal interpretado o el nivel de urgencia.",
    suggestedAction:
      operationalBrief?.nextAction ??
      compactText(aiBrief.nextStep, 180) ??
      "Validar el cambio de criterio y decidir el próximo paso.",
    urgency: resolvedUrgency,
    attentionScore: resolveUrgencyRank(resolvedUrgency) + 6,
    aiGenerated: true,
    detectedAt,
    metadata: {
      ...commonMetadata,
      ...buildOperationalMetadata(operationalBrief),
      previousUrgency: previousAiBrief.urgency ?? null,
      previousStatusHeadline: previousAiBrief.statusHeadline ?? null,
      nextStatusHeadline: aiBrief.statusHeadline ?? null
    }
  });
}

function buildTaskSuggestionEvents({
  ownerUserId,
  trackedCaseId,
  caseNumber,
  caption,
  aiBrief,
  focusMovement,
  relatedMovementId,
  openTasks,
  detectedAt,
  commonMetadata
}) {
  if (!aiBrief) {
    return [];
  }

  const operationalBrief = generateOperationalBrief(aiBrief, {
    title: aiBrief.focusMovementTitle,
    date: aiBrief.focusMovementDate,
    body: aiBrief.focusMovementSummary
  });
  const templateSuggestions = generateTaskTemplateFromMovementClassification({
    latestMovement: focusMovement
      ? {
          id: relatedMovementId ?? undefined,
          title: focusMovement.title,
          body: focusMovement.body,
          movementType: focusMovement.movementType,
          date: focusMovement.date
        }
      : undefined,
    movementType: operationalBrief?.movementType,
    movementCategory: operationalBrief?.movementCategory,
    movementIntent: operationalBrief?.movementIntent,
    suggestedWorkflow: operationalBrief?.suggestedWorkflow,
    aiBrief,
    aiBriefOperational: operationalBrief,
    trackedCase: {
      id: trackedCaseId,
      caseNumber,
      caption
    },
    relatedMovementId: relatedMovementId ?? undefined,
    existingOpenTasks: openTasks
  });

  return templateSuggestions.map((taskTemplate) => {
    const resolvedUrgency = elevateUrgency(
      taskTemplate.priority ?? aiBrief.urgency ?? "media",
      resolveClassificationMinimumUrgency(operationalBrief)
    );

    return buildEventRow({
      ownerUserId,
      trackedCaseId,
      sourceType: "ai",
      sourceMovementId: relatedMovementId,
      relatedMovementId,
      eventType: "task_suggestion",
      title: compactText(taskTemplate.title, 90) ?? "Tarea sugerida",
      summary:
        compactText(taskTemplate.reason, 140) ??
        compactText(taskTemplate.description, 140) ??
        operationalBrief?.impact ??
        "La clasificación de la última actuación dejó una tarea sugerida para revisión humana.",
      whyItMatters:
        compactText(aiBrief.whyItMatters, 220) ??
        "La actuación foco puede requerir una acción interna de seguimiento.",
      suggestedAction:
        compactText(taskTemplate.title, 180) ??
        operationalBrief?.nextAction ??
        "Abrir la propuesta, editarla si hace falta y convertirla en tarea.",
      urgency: resolvedUrgency,
      attentionScore: resolveUrgencyRank(resolvedUrgency) + 4,
      aiGenerated: true,
      detectedAt,
      customDedupeKey: buildTaskTemplateFingerprint(
        trackedCaseId,
        taskTemplate.templateKey,
        relatedMovementId ?? null,
        taskTemplate.title
      ),
      metadata: {
        ...commonMetadata,
        ...buildOperationalMetadata(operationalBrief),
        sourceKind: "movement_classification_template",
        templateKey: taskTemplate.templateKey,
        taskTemplateFingerprint: buildTaskTemplateFingerprint(
          trackedCaseId,
          taskTemplate.templateKey,
          relatedMovementId ?? null,
          taskTemplate.title
        ),
        taskTemplate,
        taskTemplateReason: taskTemplate.reason ?? null
      }
    });
  });
}

export function buildOperationalEventsFromSync({
  ownerUserId,
  trackedCaseId,
  caseNumber,
  caption,
  aiBrief,
  previousAiBrief,
  visibleMovements = [],
  newMovements = [],
  openTasks = [],
  movementIdsByFingerprint = new Map(),
  sourceSyncLogId = null,
  bulkSyncRunId = null,
  detectedAt = new Date().toISOString()
}) {
  const sortedVisibleMovements = sortChronologyDesc(visibleMovements);
  const sortedNewMovements = sortChronologyDesc(newMovements);
  const focusMovement =
    sortedVisibleMovements.find(
      (movement) =>
        movement.title === aiBrief?.focusMovementTitle &&
        movement.date === aiBrief?.focusMovementDate
    ) ??
    sortedNewMovements[0] ??
    sortedVisibleMovements[0];

  const relatedMovementId =
    focusMovement?.fingerprint && movementIdsByFingerprint instanceof Map
      ? movementIdsByFingerprint.get(focusMovement.fingerprint) ?? null
      : null;

  const commonMetadata = {
    caseNumber,
    caption,
    focusMovementTitle: aiBrief?.focusMovementTitle ?? focusMovement?.title ?? null,
    focusMovementDate: aiBrief?.focusMovementDate ?? focusMovement?.date ?? null,
    focusMovementSummary:
      aiBrief?.focusMovementSummary ?? compactText(focusMovement?.body, 220) ?? null,
    sourceSyncLogId,
    bulkSyncRunId
  };

  const rows = [
    buildMovementEvent({
      ownerUserId,
      trackedCaseId,
      focusMovement,
      relatedMovementId,
      aiBrief,
      detectedAt,
      commonMetadata
    }),
    buildAiAttentionEvent({
      ownerUserId,
      trackedCaseId,
      aiBrief,
      relatedMovementId,
      detectedAt,
      commonMetadata
    }),
    buildStateChangeEvent({
      ownerUserId,
      trackedCaseId,
      previousAiBrief,
      aiBrief,
      relatedMovementId,
      detectedAt,
      commonMetadata
    }),
    ...buildTaskSuggestionEvents({
      ownerUserId,
      trackedCaseId,
      caseNumber,
      caption,
      aiBrief,
      focusMovement,
      relatedMovementId,
      openTasks,
      detectedAt,
      commonMetadata
    })
  ].filter(Boolean);

  const relevantRows = rows.filter((row) => {
    if (!row) {
      return false;
    }

    if (row.event_type === "new_movement" || row.event_type === "important_movement") {
      return Array.isArray(newMovements) && newMovements.length > 0;
    }

    return true;
  });

  return relevantRows.filter((row, index, allRows) => {
    return allRows.findIndex((entry) => entry.dedupe_key === row.dedupe_key) === index;
  });
}
