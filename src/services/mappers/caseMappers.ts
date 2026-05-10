import type {
  AlertDeliveryRow,
  BulkSyncRunRow,
  CaseDocumentRow,
  CaseMovementRow,
  CaseNotificationRow,
  OperationalEventRow,
  OperationalActionSuggestionRow,
  CasePartyRow,
  CaseTaskRow,
  IntegrationAccountRow,
  SyncLogRow,
  TrackedCaseRow,
  UserReviewStateRow
} from "@/types/api";
import type {
  AlertDelivery,
  CaseAiBrief,
  CaseAiBriefOperational,
  CaseAiSuggestedTask,
  CaseOperationalState,
  BulkSyncRun,
  CaseDetail,
  CaseDocument,
  CaseMovement,
  CaseNote,
  CaseNotification,
  OperationalEvent,
  OperationalActionSuggestion,
  CaseParty,
  CaseTask,
  IntegrationAccount,
  SyncLog,
  TrackedCase,
  UserReviewState
} from "@/types/domain";
import { generateOperationalBrief } from "@/lib/ai-brief-operational";
import { deriveTrackedCaseIntelligence } from "@/lib/case-intelligence";
import { deriveMovementAutoTags } from "@/lib/case-operational";
import {
  buildMovementDateInfo,
  buildNotificationDateInfo
} from "@/lib/legal-date";
import { classifyMovementForOperations } from "@/lib/movement-classification";

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function parseSuggestedTask(value: unknown): CaseAiSuggestedTask | null {
  if (!isRecord(value) || typeof value.title !== "string" || !value.title.trim()) {
    return null;
  }

  const priority =
    value.priority === "baja" ||
    value.priority === "media" ||
    value.priority === "alta" ||
    value.priority === "critica"
      ? value.priority
      : "media";

  return {
    title: value.title.trim(),
    description: typeof value.description === "string" ? value.description.trim() || undefined : undefined,
    priority
  };
}

function parseMovementType(value: unknown): CaseAiBrief["movementType"] | undefined {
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
    value === "otro"
    ? value
    : undefined;
}

function parseMovementCategory(value: unknown): CaseAiBrief["movementCategory"] | undefined {
  return value === "impulso" ||
    value === "prueba" ||
    value === "decision" ||
    value === "ejecucion" ||
    value === "comunicacion" ||
    value === "control" ||
    value === "audiencia" ||
    value === "otro"
    ? value
    : undefined;
}

function parseMovementIntent(value: unknown): CaseAiBrief["movementIntent"] | undefined {
  return value === "requiere_respuesta" ||
    value === "requiere_revision" ||
    value === "requiere_control" ||
    value === "requiere_carga_documental" ||
    value === "requiere_seguimiento" ||
    value === "informativo" ||
    value === "sin_accion_clara"
    ? value
    : undefined;
}

function parseSuggestedWorkflow(value: unknown): CaseAiBrief["suggestedWorkflow"] | undefined {
  return value === "revisar_y_responder" ||
    value === "revisar_documento" ||
    value === "controlar_cumplimiento" ||
    value === "preparar_escrito" ||
    value === "esperar_movimiento" ||
    value === "verificar_plazo" ||
    value === "validar_calculo" ||
    value === "revisar_prueba" ||
    value === "revisar_sentencia" ||
    value === "seguimiento_simple"
    ? value
    : undefined;
}

function parseTaskTemplateKey(value: unknown) {
  return value === "traslado_revisar_responder" ||
    value === "intimacion_controlar_cumplimiento" ||
    value === "planilla_validar_calculo" ||
    value === "sentencia_revisar_impacto" ||
    value === "prueba_revisar_incorporacion" ||
    value === "embargo_controlar_medida" ||
    value === "audiencia_preparar_seguimiento" ||
    value === "oficio_informe_verificar_cumplimiento" ||
    value === "actuacion_revisar_contexto"
    ? value
    : undefined;
}

function parseCaseAiBrief(metadata: Record<string, unknown>): CaseAiBrief | undefined {
  const rawBrief = metadata.aiBrief;

  if (!isRecord(rawBrief) || typeof rawBrief.summary !== "string" || !rawBrief.summary.trim()) {
    return undefined;
  }

  const attentionPoints = Array.isArray(rawBrief.attentionPoints)
    ? rawBrief.attentionPoints.filter(
        (item): item is string => typeof item === "string" && item.trim().length > 0
      )
    : [];
  const suggestedTasks = Array.isArray(rawBrief.suggestedTasks)
    ? rawBrief.suggestedTasks
        .map(parseSuggestedTask)
        .filter((item): item is CaseAiSuggestedTask => Boolean(item))
    : [];
  const urgency: CaseAiBrief["urgency"] =
    rawBrief.urgency === "baja" ||
    rawBrief.urgency === "media" ||
    rawBrief.urgency === "alta" ||
    rawBrief.urgency === "critica"
      ? rawBrief.urgency
      : "media";
  const baseBrief = {
    generatedAt:
      typeof rawBrief.generatedAt === "string" ? rawBrief.generatedAt : new Date().toISOString(),
    model: typeof rawBrief.model === "string" ? rawBrief.model : undefined,
    sourceCount:
      typeof rawBrief.sourceCount === "number" && Number.isFinite(rawBrief.sourceCount)
        ? rawBrief.sourceCount
        : 0,
    documentCount:
      typeof rawBrief.documentCount === "number" && Number.isFinite(rawBrief.documentCount)
        ? rawBrief.documentCount
        : 0,
    focusMovementTitle:
      typeof rawBrief.focusMovementTitle === "string" && rawBrief.focusMovementTitle.trim()
        ? rawBrief.focusMovementTitle.trim()
        : undefined,
    focusMovementDate:
      typeof rawBrief.focusMovementDate === "string" && rawBrief.focusMovementDate.trim()
        ? rawBrief.focusMovementDate
        : undefined,
    focusMovementSummary:
      typeof rawBrief.focusMovementSummary === "string" && rawBrief.focusMovementSummary.trim()
        ? rawBrief.focusMovementSummary.trim()
        : undefined,
    focusMovementHasDocuments: rawBrief.focusMovementHasDocuments === true,
    summary: rawBrief.summary.trim(),
    statusHeadline:
      typeof rawBrief.statusHeadline === "string" && rawBrief.statusHeadline.trim()
        ? rawBrief.statusHeadline.trim()
        : rawBrief.summary.trim(),
    whyItMatters:
      typeof rawBrief.whyItMatters === "string" && rawBrief.whyItMatters.trim()
        ? rawBrief.whyItMatters.trim()
        : "Sin explicación adicional.",
    nextStep:
      typeof rawBrief.nextStep === "string" && rawBrief.nextStep.trim()
        ? rawBrief.nextStep.trim()
        : "Revisar el expediente manualmente.",
    urgency,
    attentionPoints,
    suggestedTasks
  };
  const inferredClassification = classifyMovementForOperations(
    {
      title: baseBrief.focusMovementTitle,
      body: baseBrief.focusMovementSummary,
      movementType: parseMovementType(rawBrief.movementType)
    },
    baseBrief
  );

  return {
    ...baseBrief,
    movementType: parseMovementType(rawBrief.movementType) ?? inferredClassification.movementType,
    movementCategory:
      parseMovementCategory(rawBrief.movementCategory) ?? inferredClassification.movementCategory,
    movementIntent:
      parseMovementIntent(rawBrief.movementIntent) ?? inferredClassification.movementIntent,
    suggestedWorkflow:
      parseSuggestedWorkflow(rawBrief.suggestedWorkflow) ??
      inferredClassification.suggestedWorkflow
  };
}

function parseCaseOperationalState(
  metadata: Record<string, unknown>
): CaseOperationalState | undefined {
  const rawState = metadata.caseOperationalState;

  if (!isRecord(rawState) || !isRecord(rawState.nextStep)) {
    return undefined;
  }

  const currentPhase =
    rawState.currentPhase === "impulso" ||
    rawState.currentPhase === "prueba" ||
    rawState.currentPhase === "decision" ||
    rawState.currentPhase === "ejecucion" ||
    rawState.currentPhase === "comunicacion" ||
    rawState.currentPhase === "control" ||
    rawState.currentPhase === "audiencia" ||
    rawState.currentPhase === "otro" ||
    rawState.currentPhase === "seguimiento"
      ? rawState.currentPhase
      : undefined;
  const currentNeed =
    rawState.currentNeed === "requiere_respuesta" ||
    rawState.currentNeed === "requiere_revision" ||
    rawState.currentNeed === "requiere_control" ||
    rawState.currentNeed === "requiere_carga_documental" ||
    rawState.currentNeed === "requiere_seguimiento" ||
    rawState.currentNeed === "informativo" ||
    rawState.currentNeed === "sin_accion_clara"
      ? rawState.currentNeed
      : undefined;
  const nextStepType =
    rawState.nextStep.type === "responder_traslado" ||
    rawState.nextStep.type === "revisar_sentencia" ||
    rawState.nextStep.type === "validar_planilla" ||
    rawState.nextStep.type === "revisar_prueba" ||
    rawState.nextStep.type === "controlar_cumplimiento" ||
    rawState.nextStep.type === "revisar_documento" ||
    rawState.nextStep.type === "evaluar_impulso" ||
    rawState.nextStep.type === "seguimiento"
      ? rawState.nextStep.type
      : undefined;
  const urgency =
    rawState.nextStep.urgency === "baja" ||
    rawState.nextStep.urgency === "media" ||
    rawState.nextStep.urgency === "alta" ||
    rawState.nextStep.urgency === "critica"
      ? rawState.nextStep.urgency
      : undefined;

  if (
    !currentPhase ||
    !currentNeed ||
    !nextStepType ||
    !urgency ||
    typeof rawState.nextStep.label !== "string" ||
    !rawState.nextStep.label.trim() ||
    typeof rawState.nextStep.reason !== "string" ||
    !rawState.nextStep.reason.trim()
  ) {
    return undefined;
  }

  return {
    version: typeof rawState.version === "number" && Number.isFinite(rawState.version)
      ? rawState.version
      : undefined,
    focusMovementId:
      typeof rawState.focusMovementId === "string" && rawState.focusMovementId.trim()
        ? rawState.focusMovementId
        : undefined,
    currentPhase,
    currentNeed,
    updatedAt:
      typeof rawState.updatedAt === "string" && rawState.updatedAt.trim()
        ? rawState.updatedAt
        : undefined,
    confidence:
      rawState.confidence === "baja" ||
      rawState.confidence === "media" ||
      rawState.confidence === "alta"
        ? rawState.confidence
        : undefined,
    blockers: Array.isArray(rawState.blockers)
      ? rawState.blockers.filter(
          (item): item is string => typeof item === "string" && item.trim().length > 0
        )
      : undefined,
    staleAfter:
      typeof rawState.staleAfter === "string" && rawState.staleAfter.trim()
        ? rawState.staleAfter
        : undefined,
    sourceMovementIds: Array.isArray(rawState.sourceMovementIds)
      ? rawState.sourceMovementIds.filter(
          (item): item is string => typeof item === "string" && item.trim().length > 0
        )
      : undefined,
    suggestedTemplateKey:
      parseTaskTemplateKey(rawState.suggestedTemplateKey),
    nextStep: {
      label: rawState.nextStep.label.trim(),
      type: nextStepType,
      urgency,
      reason: rawState.nextStep.reason.trim(),
      sourceMovementId:
        typeof rawState.nextStep.sourceMovementId === "string" &&
        rawState.nextStep.sourceMovementId.trim()
          ? rawState.nextStep.sourceMovementId
          : undefined
    }
  };
}

function parseCaseAiBriefOperational(
  metadata: Record<string, unknown>,
  brief: CaseAiBrief | undefined
): CaseAiBriefOperational | undefined {
  const rawOperational = metadata.aiBriefOperational;

  if (isRecord(rawOperational)) {
    const urgency: CaseAiBriefOperational["urgency"] =
      rawOperational.urgency === "baja" ||
      rawOperational.urgency === "media" ||
      rawOperational.urgency === "alta" ||
      rawOperational.urgency === "critica"
        ? rawOperational.urgency
        : brief?.urgency ?? "media";

    if (
      typeof rawOperational.headline === "string" &&
      rawOperational.headline.trim() &&
      typeof rawOperational.focus === "string" &&
      rawOperational.focus.trim() &&
      typeof rawOperational.impact === "string" &&
      rawOperational.impact.trim() &&
      typeof rawOperational.nextAction === "string" &&
      rawOperational.nextAction.trim()
    ) {
      const fallbackClassification = brief
        ? classifyMovementForOperations(
            {
              title: brief.focusMovementTitle,
              body: brief.focusMovementSummary
            },
            brief
          )
        : undefined;

      return {
        headline: rawOperational.headline.trim(),
        focus: rawOperational.focus.trim(),
        impact: rawOperational.impact.trim(),
        nextAction: rawOperational.nextAction.trim(),
        urgency,
        movementType:
          parseMovementType(rawOperational.movementType) ??
          brief?.movementType ??
          fallbackClassification?.movementType ??
          "otro",
        movementCategory:
          parseMovementCategory(rawOperational.movementCategory) ??
          brief?.movementCategory ??
          fallbackClassification?.movementCategory ??
          "otro",
        movementIntent:
          parseMovementIntent(rawOperational.movementIntent) ??
          brief?.movementIntent ??
          fallbackClassification?.movementIntent ??
          "sin_accion_clara",
        suggestedWorkflow:
          parseSuggestedWorkflow(rawOperational.suggestedWorkflow) ??
          brief?.suggestedWorkflow ??
          fallbackClassification?.suggestedWorkflow ??
          "seguimiento_simple"
      };
    }
  }

  return generateOperationalBrief(
    brief,
    brief
      ? {
          title: brief.focusMovementTitle,
          date: brief.focusMovementDate,
          body: brief.focusMovementSummary
        }
      : undefined
  );
}

export function mapTrackedCase(row: TrackedCaseRow): TrackedCase {
  const aiBrief = parseCaseAiBrief(row.metadata);

  return {
    id: row.id,
    ownerUserId: row.owner_user_id ?? undefined,
    externalProvider: row.external_provider,
    externalCaseId: row.external_case_id ?? undefined,
    caseNumber: row.case_number,
    caption: row.caption,
    court: row.court ?? undefined,
    jurisdiction: row.jurisdiction ?? undefined,
    instanceLevel: row.instance_level ?? undefined,
    subjectMatter: row.subject_matter ?? undefined,
    proceduralStatus: row.procedural_status ?? undefined,
    internalStatus: row.internal_status as TrackedCase["internalStatus"],
    priority: row.priority as TrackedCase["priority"],
    isFavorite: row.is_favorite,
    trackedSince: row.tracked_since,
    lastSyncedAt: row.last_synced_at ?? undefined,
    lastActivityAt: row.last_activity_at ?? undefined,
    lastReviewedAt: row.last_reviewed_at ?? undefined,
    archivedAt: row.archived_at ?? undefined,
    archivedBy: row.archived_by ?? undefined,
    followUpEnabled: row.follow_up_enabled !== false,
    notes: row.notes ?? undefined,
    metadata: row.metadata,
    pendingMovementsCount: 0,
    interpretedProceduralStatus: row.procedural_status ?? undefined,
    latestRelevantMovement: undefined,
    aiBrief,
    aiBriefOperational: parseCaseAiBriefOperational(row.metadata, aiBrief),
    caseOperationalState: parseCaseOperationalState(row.metadata),
    createdAt: row.created_at,
    updatedAt: row.updated_at
  };
}

export function mapCaseParty(row: CasePartyRow): CaseParty {
  return {
    id: row.id,
    trackedCaseId: row.tracked_case_id,
    role: row.role,
    name: row.name,
    documentId: row.document_id ?? undefined,
    extraData: row.extra_data,
    createdAt: row.created_at
  };
}

export function mapCaseMovement(row: CaseMovementRow): CaseMovement {
  const dateInfo = buildMovementDateInfo({
    movementDate: row.movement_date,
    title: row.title,
    rawPayload: row.raw_payload,
    detectedAt: row.detected_at,
    createdAt: row.created_at
  });

  return {
    id: row.id,
    trackedCaseId: row.tracked_case_id,
    externalId: row.external_id ?? undefined,
    movementDate: dateInfo.value,
    dateInfo,
    title: row.title,
    body: row.body ?? undefined,
    movementType: row.movement_type ?? undefined,
    source: row.source,
    sourceUrl: row.source_url ?? undefined,
    fingerprint: row.fingerprint,
    rawPayload: row.raw_payload,
    autoTags: deriveMovementAutoTags({
      title: row.title,
      body: row.body ?? undefined,
      movementType: row.movement_type ?? undefined
    }),
    isReviewed: row.is_reviewed === true,
    reviewStatus: row.review_status === "revisada" ? "revisada" : "pendiente",
    reviewedAt: row.reviewed_at ?? undefined,
    importSyncLogId: row.import_sync_log_id ?? undefined,
    detectedAt: row.detected_at,
    createdAt: row.created_at
  };
}

export function mapCaseNotification(row: CaseNotificationRow): CaseNotification {
  const dateInfo = buildNotificationDateInfo({
    notificationDate: row.notification_date,
    rawPayload: row.raw_payload,
    detectedAt: row.detected_at,
    createdAt: row.created_at
  });

  return {
    id: row.id,
    trackedCaseId: row.tracked_case_id,
    relatedMovementId: row.related_movement_id ?? undefined,
    externalId: row.external_id ?? undefined,
    notificationDate: dateInfo.value,
    dateInfo,
    subject: row.subject,
    body: row.body ?? undefined,
    notificationType: row.notification_type ?? undefined,
    issuingBody: row.issuing_body ?? undefined,
    source: row.source,
    sourceUrl: row.source_url ?? undefined,
    fingerprint: row.fingerprint,
    isReviewed: row.is_reviewed,
    reviewStatus: row.review_status as CaseNotification["reviewStatus"],
    alertStatus: row.alert_status as CaseNotification["alertStatus"],
    rawPayload: row.raw_payload,
    detectedAt: row.detected_at,
    createdAt: row.created_at
  };
}

export function mapCaseDocument(row: CaseDocumentRow): CaseDocument {
  return {
    id: row.id,
    trackedCaseId: row.tracked_case_id,
    relatedMovementId: row.related_movement_id ?? undefined,
    relatedNotificationId: row.related_notification_id ?? undefined,
    externalProvider: row.external_provider,
    externalDocumentId: row.external_document_id ?? undefined,
    externalCaseId: row.external_case_id ?? undefined,
    name: row.name,
    documentType: row.document_type ?? undefined,
    mimeType: row.mime_type ?? undefined,
    fileExtension: row.file_extension ?? undefined,
    externalUrl: row.external_url ?? undefined,
    hasBinaryAvailable: row.has_binary_available === true,
    storagePath: row.storage_path ?? undefined,
    storageBucket: row.storage_bucket ?? undefined,
    fileSizeBytes:
      typeof row.file_size_bytes === "string"
        ? Number.parseInt(row.file_size_bytes, 10)
        : row.file_size_bytes ?? undefined,
    fingerprint: row.fingerprint,
    downloadStatus: row.download_status as CaseDocument["downloadStatus"],
    sourceLabel: row.source_label ?? undefined,
    rawPayload: row.raw_payload,
    detectedAt: row.detected_at,
    downloadedAt: row.downloaded_at ?? undefined,
    createdAt: row.created_at
  };
}

export function mapCaseTask(row: CaseTaskRow): CaseTask {
  return {
    id: row.id,
    trackedCaseId: row.tracked_case_id,
    relatedMovementId: row.related_movement_id ?? undefined,
    title: row.title,
    description: row.description ?? undefined,
    status: row.status as CaseTask["status"],
    priority: row.priority as CaseTask["priority"],
    dueAt: row.due_at ?? undefined,
    completedAt: row.completed_at ?? undefined,
    createdBy: row.created_by ?? undefined,
    assignedTo: row.assigned_to ?? undefined,
    metadata: row.metadata,
    createdAt: row.created_at,
    updatedAt: row.updated_at
  };
}

export function mapOperationalActionSuggestion(
  row: OperationalActionSuggestionRow
): OperationalActionSuggestion {
  return {
    id: row.id,
    trackedCaseId: row.tracked_case_id,
    relatedMovementId: row.related_movement_id ?? undefined,
    sourceSyncLogId: row.source_sync_log_id ?? undefined,
    acceptedTaskId: row.accepted_task_id ?? undefined,
    reviewedBy: row.reviewed_by ?? undefined,
    source: row.source,
    reason: row.reason,
    title: row.title,
    description: row.description ?? undefined,
    priority:
      row.priority === "baja" ||
      row.priority === "media" ||
      row.priority === "alta" ||
      row.priority === "critica"
        ? row.priority
        : "media",
    suggestedFor: row.suggested_for ?? undefined,
    status: row.status,
    fingerprint: row.fingerprint,
    rawPayload: row.raw_payload,
    reviewedAt: row.reviewed_at ?? undefined,
    createdAt: row.created_at,
    updatedAt: row.updated_at
  };
}

export function mapOperationalEvent(row: OperationalEventRow): OperationalEvent {
  return {
    id: row.id,
    ownerUserId: row.owner_user_id ?? undefined,
    trackedCaseId: row.tracked_case_id,
    sourceType: row.source_type,
    sourceMovementId: row.source_movement_id ?? undefined,
    sourceDocumentId: row.source_document_id ?? undefined,
    sourceNotificationId: row.source_notification_id ?? undefined,
    relatedMovementId: row.related_movement_id ?? undefined,
    eventType: row.event_type,
    title: row.title,
    summary: row.summary ?? undefined,
    whyItMatters: row.why_it_matters ?? undefined,
    suggestedAction: row.suggested_action ?? undefined,
    urgency:
      row.urgency === "baja" ||
      row.urgency === "media" ||
      row.urgency === "alta" ||
      row.urgency === "critica"
        ? row.urgency
        : "media",
    attentionScore:
      typeof row.attention_score === "number" && Number.isFinite(row.attention_score)
        ? row.attention_score
        : 0,
    status: row.status,
    aiGenerated: row.ai_generated === true,
    dedupeKey: row.dedupe_key,
    detectedAt: row.detected_at,
    reviewedAt: row.reviewed_at ?? undefined,
    reviewedBy: row.reviewed_by ?? undefined,
    convertedTaskId: row.converted_task_id ?? undefined,
    dismissedReason: row.dismissed_reason ?? undefined,
    expiresAt: row.expires_at ?? undefined,
    metadata: row.metadata,
    createdAt: row.created_at,
    updatedAt: row.updated_at
  };
}

export function mapAlertDelivery(row: AlertDeliveryRow): AlertDelivery {
  return {
    id: row.id,
    trackedCaseId: row.tracked_case_id,
    notificationId: row.notification_id ?? undefined,
    channel: row.channel,
    recipient: row.recipient,
    summary: row.summary,
    sentAt: row.sent_at,
    status: row.status as AlertDelivery["status"],
    result: row.result ?? undefined
  };
}

export function mapIntegrationAccount(row: IntegrationAccountRow): IntegrationAccount {
  return {
    id: row.id,
    ownerUserId: row.owner_user_id ?? undefined,
    provider: row.provider,
    username: row.username,
    status: row.status as IntegrationAccount["status"],
    lastLoginAt: row.last_login_at ?? undefined,
    lastSyncAt: row.last_sync_at ?? undefined,
    lastError: row.last_error ?? undefined,
    hasStoredSecret: Boolean(row.encrypted_secret),
    config: row.config,
    createdAt: row.created_at,
    updatedAt: row.updated_at
  };
}

export function mapBulkSyncRun(row: BulkSyncRunRow): BulkSyncRun {
  return {
    id: row.id,
    ownerUserId: row.owner_user_id ?? undefined,
    provider: row.provider,
    triggerType: row.trigger_type,
    status: row.status,
    startedAt: row.started_at,
    finishedAt: row.finished_at ?? undefined,
    processedCases: row.processed_cases,
    casesWithNews: row.cases_with_news,
    totalMovementsRead: row.total_movements_read,
    totalNewMovements: row.total_new_movements,
    totalDuplicateMovements: row.total_duplicate_movements,
    failures: row.failures,
    rawMeta: row.raw_meta,
    createdAt: row.created_at
  };
}

export function mapSyncLog(row: SyncLogRow): SyncLog {
  return {
    id: row.id,
    ownerUserId: row.owner_user_id ?? undefined,
    trackedCaseId: row.tracked_case_id ?? undefined,
    provider: row.provider,
    connectorMode: row.connector_mode,
    syncScope: row.sync_scope,
    status: row.status,
    startedAt: row.started_at,
    finishedAt: row.finished_at ?? undefined,
    itemsRead: row.items_read,
    newMovements: row.new_movements,
    newNotifications: row.new_notifications,
    newDocuments: row.new_documents,
    errorMessage: row.error_message ?? undefined,
    rawMeta: row.raw_meta,
    createdAt: row.created_at
  };
}

export function mapUserReviewState(row: UserReviewStateRow): UserReviewState {
  return {
    userId: row.user_id,
    lastSeenAt: row.last_seen_at ?? undefined,
    updatedAt: row.updated_at
  };
}

export function buildCaseDetail(
  trackedCase: TrackedCase,
  data: {
    parties: CaseParty[];
    movements: CaseMovement[];
    notifications: CaseNotification[];
    documents: CaseDocument[];
    tasks: CaseTask[];
    operationalEvents: OperationalEvent[];
    operationalSuggestions: OperationalActionSuggestion[];
    internalNotes: CaseNote[];
    tags: string[];
    syncLogs: SyncLog[];
  }
): CaseDetail {
  const intelligence = deriveTrackedCaseIntelligence({
    trackedCase,
    movements: data.movements,
    notifications: data.notifications,
    documents: data.documents
  });

  return {
    ...trackedCase,
    metadata: intelligence.metadata,
    ...intelligence.summary,
    dateIntegrityAlerts: intelligence.dateIntegrityAlerts,
    parties: data.parties,
    movements: data.movements,
    notifications: data.notifications,
    documents: data.documents,
    tasks: data.tasks,
    operationalEvents: data.operationalEvents,
    operationalSuggestions: data.operationalSuggestions,
    internalNotes: data.internalNotes,
    tags: data.tags,
    syncLogs: data.syncLogs,
    aiBrief: intelligence.aiBrief,
    aiBriefOperational: intelligence.aiBriefOperational,
    caseOperationalState: intelligence.caseOperationalState
  };
}
