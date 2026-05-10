export type ExternalProvider = "sae";
export type ConnectorMode = "request" | "browser" | "auto";
export type BulkSyncTriggerType = "manual" | "scheduled";
export type BulkSyncRunStatus = "running" | "success" | "partial" | "failed";

export type CasePriority = "baja" | "media" | "alta" | "critica";
export type CaseMovementType =
  | "traslado"
  | "intimacion"
  | "planilla"
  | "sentencia"
  | "decreto"
  | "providencia"
  | "embargo"
  | "cedula"
  | "audiencia"
  | "prueba"
  | "oficio"
  | "informe"
  | "liquidacion"
  | "ejecucion"
  | "escrito_parte"
  | "otro";
export type CaseMovementCategory =
  | "impulso"
  | "prueba"
  | "decision"
  | "ejecucion"
  | "comunicacion"
  | "control"
  | "audiencia"
  | "otro";
export type CaseMovementIntent =
  | "requiere_respuesta"
  | "requiere_revision"
  | "requiere_control"
  | "requiere_carga_documental"
  | "requiere_seguimiento"
  | "informativo"
  | "sin_accion_clara";
export type CaseSuggestedWorkflow =
  | "revisar_y_responder"
  | "revisar_documento"
  | "controlar_cumplimiento"
  | "preparar_escrito"
  | "esperar_movimiento"
  | "verificar_plazo"
  | "validar_calculo"
  | "revisar_prueba"
  | "revisar_sentencia"
  | "seguimiento_simple";

export type CaseInternalStatus =
  | "activo"
  | "en_seguimiento"
  | "pendiente_revision"
  | "cerrado"
  | "archivado";

export type ReviewStatus =
  | "pendiente"
  | "en_revision"
  | "revisada"
  | "descartada";

export type MovementReviewStatus = "pendiente" | "revisada";
export type DocumentDownloadStatus =
  | "pending"
  | "available_remote"
  | "cached"
  | "error";

export type AlertStatus =
  | "no_enviada"
  | "enviada"
  | "omitida"
  | "error";

export type CaseTaskStatus =
  | "pendiente"
  | "en_progreso"
  | "completada"
  | "cancelada";

export type CaseNoteTone = "estrategia" | "cliente" | "operativa";
export type MovementAutoTag = "traslado" | "audiencia" | "sentencia" | "cedula";
export type LegalDraftAction =
  | "automatico_operativo"
  | "escrito_por_intencion"
  | "contestacion"
  | "escrito_simple"
  | "resumir_expediente"
  | "explicar_ultima_actuacion";
export type LegalDraftMode = "automatic" | "intent" | "manual";
export type LegalDraftRefinementAction =
  | "mas_formal"
  | "mas_breve"
  | "agregar_fundamentos"
  | "reescribir";

export type TimelineItemKind = "movement" | "notification" | "document";
export type CaseLegalDateSource =
  | "movement_date"
  | "notification_date"
  | "raw_payload"
  | "title_embedded"
  | "detected_at"
  | "created_at";
export type CaseLegalDatePrecision = "date" | "datetime";
export type OperationalSuggestionStatus =
  | "pending_review"
  | "accepted"
  | "dismissed"
  | "converted_to_task";
export type OperationalSuggestionReason =
  | "next_step"
  | "attention_point"
  | "suggested_task";
export type OperationalEventStatus =
  | "new"
  | "in_review"
  | "accepted"
  | "converted_to_task"
  | "dismissed"
  | "auto_resolved";

export type OperationalEventUrgency = "baja" | "media" | "alta" | "critica";
export type OperationalEventType =
  | "new_movement"
  | "important_movement"
  | "new_document"
  | "state_change"
  | "ai_attention"
  | "task_suggestion";
export type TaskTemplateKey =
  | "traslado_revisar_responder"
  | "intimacion_controlar_cumplimiento"
  | "planilla_validar_calculo"
  | "sentencia_revisar_impacto"
  | "prueba_revisar_incorporacion"
  | "embargo_controlar_medida"
  | "audiencia_preparar_seguimiento"
  | "oficio_informe_verificar_cumplimiento"
  | "actuacion_revisar_contexto";

export interface CaseAiSuggestedTask {
  title: string;
  description?: string;
  priority: CasePriority;
}

export interface TaskTemplateSuggestion {
  title: string;
  description?: string;
  priority: CasePriority;
  suggestedDueAt?: string | null;
  reason?: string;
  templateKey: TaskTemplateKey;
  relatedMovementId?: string;
  metadata?: Record<string, unknown>;
}

export interface CaseLegalDateInfo {
  value: string;
  source: CaseLegalDateSource;
  precision: CaseLegalDatePrecision;
  rawValue?: string;
  wasRecovered?: boolean;
  isFallback?: boolean;
}

export interface CaseDateIntegrityAlert {
  id: string;
  severity: "info" | "warning" | "critical";
  title: string;
  message: string;
  affectedCount?: number;
}

export interface TrackedCaseDeletionPreview {
  trackedCaseId: string;
  caseNumber: string;
  caption: string;
  movementsCount: number;
  documentsCount: number;
  cachedFilesCount: number;
  operationalEventsCount: number;
  operationalSuggestionsCount: number;
  tasksCount: number;
  hasSaeLink: boolean;
  externalCaseId?: string;
}

export interface DeleteTrackedCasePermanentlyResult extends TrackedCaseDeletionPreview {
  deletedAt: string;
  storageFilesDeleted: number;
  storageCleanupFailedCount: number;
}

export interface CaseAiBriefOperational {
  headline: string;
  focus: string;
  impact: string;
  nextAction: string;
  urgency: CasePriority;
  movementType: CaseMovementType;
  movementCategory: CaseMovementCategory;
  movementIntent: CaseMovementIntent;
  suggestedWorkflow: CaseSuggestedWorkflow;
}

export interface CaseAiBrief {
  generatedAt: string;
  model?: string;
  sourceCount: number;
  documentCount: number;
  focusMovementTitle?: string;
  focusMovementDate?: string;
  focusMovementSummary?: string;
  focusMovementHasDocuments?: boolean;
  summary: string;
  statusHeadline: string;
  whyItMatters: string;
  nextStep: string;
  urgency: CasePriority;
  movementType: CaseMovementType;
  movementCategory: CaseMovementCategory;
  movementIntent: CaseMovementIntent;
  suggestedWorkflow: CaseSuggestedWorkflow;
  attentionPoints: string[];
  suggestedTasks: CaseAiSuggestedTask[];
}

export type CaseOperationalPhase = CaseMovementCategory | "seguimiento";
export type CaseOperationalConfidence = "baja" | "media" | "alta";

export type CaseOperationalNextStepType =
  | "responder_traslado"
  | "revisar_sentencia"
  | "validar_planilla"
  | "revisar_prueba"
  | "controlar_cumplimiento"
  | "revisar_documento"
  | "evaluar_impulso"
  | "seguimiento";

export interface CaseOperationalNextStep {
  label: string;
  type: CaseOperationalNextStepType;
  urgency: CasePriority;
  reason: string;
  sourceMovementId?: string;
}

export interface CaseOperationalState {
  version?: number;
  focusMovementId?: string;
  currentPhase: CaseOperationalPhase;
  currentNeed: CaseMovementIntent;
  updatedAt?: string;
  confidence?: CaseOperationalConfidence;
  blockers?: string[];
  staleAfter?: string;
  sourceMovementIds?: string[];
  suggestedTemplateKey?: TaskTemplateKey;
  nextStep: CaseOperationalNextStep;
}

export interface OperationalActionSuggestion {
  id: string;
  trackedCaseId: string;
  relatedMovementId?: string;
  sourceSyncLogId?: string;
  acceptedTaskId?: string;
  reviewedBy?: string;
  source: "ai_brief";
  reason: OperationalSuggestionReason;
  title: string;
  description?: string;
  priority: CasePriority;
  suggestedFor?: string;
  status: OperationalSuggestionStatus;
  fingerprint: string;
  rawPayload: Record<string, unknown>;
  reviewedAt?: string;
  createdAt: string;
  updatedAt: string;
}

export interface OperationalActionSuggestionInboxItem extends OperationalActionSuggestion {
  trackedCase?: TrackedCase;
}

export interface OperationalEvent {
  id: string;
  ownerUserId?: string;
  trackedCaseId: string;
  sourceType: "movement" | "document" | "ai" | "sync";
  sourceMovementId?: string;
  sourceDocumentId?: string;
  sourceNotificationId?: string;
  relatedMovementId?: string;
  eventType: OperationalEventType;
  title: string;
  summary?: string;
  whyItMatters?: string;
  suggestedAction?: string;
  urgency: OperationalEventUrgency;
  attentionScore: number;
  status: OperationalEventStatus;
  aiGenerated: boolean;
  dedupeKey: string;
  detectedAt: string;
  reviewedAt?: string;
  reviewedBy?: string;
  convertedTaskId?: string;
  dismissedReason?: string;
  expiresAt?: string;
  metadata: Record<string, unknown>;
  createdAt: string;
  updatedAt: string;
}

export interface OperationalEventInboxItem extends OperationalEvent {
  isNew: boolean;
  trackedCase?: TrackedCase;
  relatedMovement?: CaseMovement;
}

export interface OperationalInboxMetrics {
  newCount: number;
  urgentCount: number;
  convertedTodayCount: number;
  pendingCount: number;
}

export interface OperationalInboxSnapshot {
  metrics: OperationalInboxMetrics;
  insight: string;
  events: OperationalEventInboxItem[];
}

export type OperationalInboxUrgency = "critical" | "high" | "medium" | "low";
export type OperationalInboxCategory = "urgent" | "important" | "informative";

export interface OperationalInboxItem {
  id: string;
  caseId: string;
  caseTitle: string;
  movementId?: string;
  movementTitle: string;
  movementDate: string;
  movementDateLabel: string;
  summary: string;
  nextStep: string;
  urgency: OperationalInboxUrgency;
  category: OperationalInboxCategory;
  hasDocuments: boolean;
  hasTask: boolean;
  createdAt: string;
  createdAtLabel: string;
  sourceEvent: OperationalEventInboxItem;
  sourceCase: TrackedCase;
  sourceSuggestion?: OperationalActionSuggestion;
}

export interface TrackedCase {
  id: string;
  ownerUserId?: string;
  externalProvider: ExternalProvider;
  externalCaseId?: string;
  caseNumber: string;
  caption: string;
  court?: string;
  jurisdiction?: string;
  instanceLevel?: string;
  subjectMatter?: string;
  proceduralStatus?: string;
  internalStatus: CaseInternalStatus;
  priority: CasePriority;
  isFavorite: boolean;
  trackedSince: string;
  lastSyncedAt?: string;
  lastActivityAt?: string;
  lastReviewedAt?: string;
  archivedAt?: string;
  archivedBy?: string;
  followUpEnabled: boolean;
  notes?: string;
  metadata: Record<string, unknown>;
  pendingMovementsCount: number;
  interpretedProceduralStatus?: string;
  latestRelevantMovement?: CaseLatestActivity;
  dateIntegrityAlerts?: CaseDateIntegrityAlert[];
  aiBrief?: CaseAiBrief;
  aiBriefOperational?: CaseAiBriefOperational;
  caseOperationalState?: CaseOperationalState;
  createdAt: string;
  updatedAt: string;
}

export interface CaseParty {
  id: string;
  trackedCaseId: string;
  role: string;
  name: string;
  documentId?: string;
  extraData: Record<string, unknown>;
  createdAt: string;
}

export interface CaseMovement {
  id: string;
  trackedCaseId: string;
  externalId?: string;
  movementDate: string;
  dateInfo: CaseLegalDateInfo;
  title: string;
  body?: string;
  movementType?: string;
  source: ExternalProvider;
  sourceUrl?: string;
  fingerprint: string;
  rawPayload: Record<string, unknown>;
  autoTags: MovementAutoTag[];
  isReviewed: boolean;
  reviewStatus: MovementReviewStatus;
  reviewedAt?: string;
  importSyncLogId?: string;
  detectedAt: string;
  createdAt: string;
}

export interface CaseNotification {
  id: string;
  trackedCaseId: string;
  relatedMovementId?: string;
  externalId?: string;
  notificationDate: string;
  dateInfo: CaseLegalDateInfo;
  subject: string;
  body?: string;
  notificationType?: string;
  issuingBody?: string;
  source: ExternalProvider;
  sourceUrl?: string;
  fingerprint: string;
  isReviewed: boolean;
  reviewStatus: ReviewStatus;
  alertStatus: AlertStatus;
  rawPayload: Record<string, unknown>;
  detectedAt: string;
  createdAt: string;
}

export interface CaseDocument {
  id: string;
  trackedCaseId: string;
  relatedMovementId?: string;
  relatedNotificationId?: string;
  externalProvider: ExternalProvider;
  externalDocumentId?: string;
  externalCaseId?: string;
  name: string;
  documentType?: string;
  mimeType?: string;
  fileExtension?: string;
  externalUrl?: string;
  hasBinaryAvailable: boolean;
  storagePath?: string;
  storageBucket?: string;
  fileSizeBytes?: number;
  fingerprint: string;
  downloadStatus: DocumentDownloadStatus;
  sourceLabel?: string;
  rawPayload: Record<string, unknown>;
  detectedAt: string;
  downloadedAt?: string;
  createdAt: string;
}

export interface CaseDocumentBinaryResult {
  documentId: string;
  fileName: string;
  mimeType: string;
  mode: "remote" | "cached";
  blob: Blob;
}

export interface CaseTask {
  id: string;
  trackedCaseId: string;
  relatedMovementId?: string;
  relatedMovementTitle?: string;
  title: string;
  description?: string;
  status: CaseTaskStatus;
  priority: CasePriority;
  dueAt?: string;
  completedAt?: string;
  createdBy?: string;
  assignedTo?: string;
  metadata: Record<string, unknown>;
  createdAt: string;
  updatedAt: string;
}

export interface CaseNote {
  id: string;
  trackedCaseId: string;
  title: string;
  body: string;
  tone: CaseNoteTone;
  author: string;
  createdAt: string;
}

export interface TimelineItemAction {
  id: string;
  label: string;
  onClick?: () => void;
  disabled?: boolean;
  tone?: "neutral" | "primary" | "success" | "warning";
}

export type TimelineDisplayDateSource = CaseLegalDateSource;

export interface TimelineItem {
  id: string;
  kind: TimelineItemKind;
  date: string;
  displayDate?: string;
  displayDateSource?: TimelineDisplayDateSource;
  movementDate?: string;
  detectedAt?: string;
  createdAt?: string;
  title: string;
  summary?: string;
  detail?: string;
  badgeLabel?: string;
  tags?: string[];
  meta: string[];
   movementType?: CaseMovementType;
   movementIntent?: CaseMovementIntent;
  suggestedWorkflow?: CaseSuggestedWorkflow;
  hasDocuments?: boolean;
  documentsCount?: number;
  notificationsCount?: number;
  isAiFocus?: boolean;
  relevanceWeight?: "focus" | "high" | "medium" | "low";
  isPendingReview?: boolean;
  highlightLevel?: "hero" | "new" | "standard" | "compact" | "compressed";
  actions?: TimelineItemAction[];
}

export interface AlertDelivery {
  id: string;
  trackedCaseId: string;
  notificationId?: string;
  channel: "email";
  recipient: string;
  summary: string;
  sentAt: string;
  status: AlertStatus;
  result?: string;
}

export interface SyncLog {
  id: string;
  ownerUserId?: string;
  trackedCaseId?: string;
  provider: ExternalProvider;
  connectorMode: ConnectorMode;
  syncScope: string;
  status: "started" | "success" | "partial" | "failed";
  startedAt: string;
  finishedAt?: string;
  itemsRead: number;
  newMovements: number;
  newNotifications: number;
  newDocuments: number;
  errorMessage?: string;
  rawMeta: Record<string, unknown>;
  createdAt: string;
}

export interface IntegrationAccountConfig extends Record<string, unknown> {
  connectorMode?: ConnectorMode;
  automationEnabled?: boolean;
  syncEveryMinutes?: number;
  notificationWindowMinutes?: number;
}

export interface IntegrationAccount {
  id: string;
  ownerUserId?: string;
  provider: ExternalProvider;
  username: string;
  status: "active" | "disabled" | "error";
  lastLoginAt?: string;
  lastSyncAt?: string;
  lastError?: string;
  hasStoredSecret: boolean;
  config: IntegrationAccountConfig;
  createdAt: string;
  updatedAt: string;
}

export interface SaveIntegrationAccountInput {
  provider: ExternalProvider;
  username: string;
  secret: string;
  config: IntegrationAccountConfig;
}

export interface IntegrationConnectionCheckResult {
  provider: ExternalProvider;
  status: "success" | "error";
  checkedAt: string;
  connectorMode: ConnectorMode;
  message: string;
}

export interface SaeCaseCandidate {
  externalCaseId: string;
  caseNumber: string;
  caption: string;
  court?: string;
  jurisdiction?: string;
  connectorMode: ConnectorMode;
  matchReason: string;
  rawPayload: unknown;
}

export interface SaeImportTrackedCasesResult {
  importedCount: number;
  updatedCount: number;
  totalRead: number;
  connectorMode: "browser";
  logId?: string | null;
  cases: Array<
    Pick<TrackedCase, "id" | "caseNumber" | "caption" | "externalCaseId" | "court" | "jurisdiction">
  >;
}

export interface SaeOpenedCase {
  externalCaseId: string;
  caseNumber: string;
  caption: string;
  court?: string;
  jurisdiction?: string;
  subjectMatter?: string;
  instanceLevel?: string;
  proceduralStatus?: string;
  parties: Array<{
    role?: string;
    name: string;
  }>;
  movements: Array<{
    externalId: string;
    date?: string;
    title: string;
    body?: string;
    hasDocuments?: boolean;
  }>;
  rawSnapshot: Record<string, unknown>;
  rawPayload?: Record<string, unknown>;
}

export interface LinkTrackedCaseInput {
  trackedCaseId: string;
  candidate: SaeCaseCandidate;
}

export interface LinkTrackedCaseResult {
  trackedCase: TrackedCase;
  candidate: SaeCaseCandidate;
  persisted: boolean;
}

export interface CaseLatestActivity {
  title: string;
  date: string;
  dateInfo?: CaseLegalDateInfo;
  movementType?: string;
  autoTags?: MovementAutoTag[];
}

export interface CreateCaseTaskInput {
  trackedCaseId: string;
  relatedMovementId?: string;
  title: string;
  description?: string;
  priority: CasePriority;
  dueAt?: string;
  metadata?: Record<string, unknown>;
}

export interface GenerateLegalDraftInput {
  caseId: string;
  action: LegalDraftAction;
  mode?: LegalDraftMode;
  intent?: string;
  currentDraft?: string;
  refinement?: LegalDraftRefinementAction;
}

export interface LegalDraftContextSection {
  id: string;
  title: string;
  items: string[];
}

export interface LegalDraftResult {
  action: LegalDraftAction;
  mode: LegalDraftMode;
  intent?: string;
  refinement?: LegalDraftRefinementAction;
  generatedAt: string;
  title: string;
  draft: string;
  model?: string;
  message: string;
  contextUsed: LegalDraftContextSection[];
}

export interface SyncCaseDetailResult {
  trackedCaseId: string;
  connectorMode: "browser";
  syncedAt: string;
  movementsRead: number;
  newMovements: number;
  duplicateMovements: number;
  newDocuments: number;
  duplicateDocuments: number;
  newOperationalSuggestions?: number;
  duplicateOperationalSuggestions?: number;
  archivedOperationalSuggestions?: number;
  newOperationalEvents?: number;
  duplicateOperationalEvents?: number;
  autoResolvedOperationalEvents?: number;
  latestActivity?: CaseLatestActivity;
  aiStatus: "generated" | "disabled" | "error";
  aiSummary?: string;
  aiMessage?: string;
  aiBrief?: CaseAiBrief;
  aiBriefOperational?: CaseAiBriefOperational;
  logId?: string | null;
}

export interface RefreshCaseFromSaeResult {
  trackedCaseId: string;
  connectorMode: "browser";
  refreshedAt: string;
  movementsRead: number;
  newMovements: number;
  duplicateMovements: number;
  newParties: number;
  updatedFields: Array<
    | "caption"
    | "court"
    | "jurisdiction"
    | "subjectMatter"
    | "instanceLevel"
    | "proceduralStatus"
  >;
  changesDetected: boolean;
  aiRefreshed: boolean;
  latestActivity?: CaseLatestActivity;
  aiStatus: "generated" | "disabled" | "error";
  aiSummary?: string;
  aiMessage?: string;
  aiBrief?: CaseAiBrief;
  aiBriefOperational?: CaseAiBriefOperational;
  newOperationalSuggestions?: number;
  duplicateOperationalSuggestions?: number;
  archivedOperationalSuggestions?: number;
  newOperationalEvents?: number;
  duplicateOperationalEvents?: number;
  autoResolvedOperationalEvents?: number;
  logId?: string | null;
}

export interface BulkCaseSyncFailure {
  trackedCaseId: string;
  caseNumber: string;
  caption: string;
  message: string;
}

export interface BulkCaseSyncProgress {
  totalCases: number;
  processedCases: number;
  successfulCases: number;
  failedCases: number;
  casesWithNews: number;
  totalMovementsRead: number;
  totalNewMovements: number;
  totalDuplicateMovements: number;
  currentCaseId?: string;
  currentCaseNumber?: string;
  currentCaseCaption?: string;
}

export interface BulkCaseSyncResult extends BulkCaseSyncProgress {
  status: "success" | "partial" | "failed";
  syncedAt: string;
  failures: BulkCaseSyncFailure[];
}

export interface BulkSyncRun {
  id: string;
  ownerUserId?: string;
  provider: ExternalProvider;
  triggerType: BulkSyncTriggerType;
  status: BulkSyncRunStatus;
  startedAt: string;
  finishedAt?: string;
  processedCases: number;
  casesWithNews: number;
  totalMovementsRead: number;
  totalNewMovements: number;
  totalDuplicateMovements: number;
  failures: BulkCaseSyncFailure[];
  rawMeta: Record<string, unknown>;
  createdAt: string;
}

export interface PendingMovementInboxItem extends CaseMovement {
  isNew: boolean;
  trackedCase?: TrackedCase;
  importSyncLog?: SyncLog;
}

export interface UserReviewState {
  userId: string;
  lastSeenAt?: string;
  updatedAt: string;
}

export interface BulkSyncRunCaseSummary {
  trackedCaseId: string;
  caseNumber: string;
  caption: string;
  court?: string;
  newMovements: number;
  duplicateMovements: number;
  status: SyncLog["status"];
  syncLogId: string;
}

export interface BulkSyncRunDigest {
  run: BulkSyncRun;
  summaryText: string;
  topCases: BulkSyncRunCaseSummary[];
}

export interface DashboardSnapshot {
  trackedCases: TrackedCase[];
  parties: CaseParty[];
  movements: CaseMovement[];
  notifications: CaseNotification[];
  documents: CaseDocument[];
  tasks: CaseTask[];
  pendingOperationalSuggestions: OperationalActionSuggestionInboxItem[];
  operationalEvents: OperationalEventInboxItem[];
  alerts: AlertDelivery[];
  syncLogs: SyncLog[];
  integrationAccounts: IntegrationAccount[];
  metrics: {
    activeCases: number;
    pendingMovements: number;
    newPendingMovements: number;
    casesWithPendingMovements: number;
    overdueTasks: number;
    failedSyncs: number;
  };
  recentPendingMovements: CaseMovement[];
  attentionCases: TrackedCase[];
  upcomingTasks: Array<CaseTask & { trackedCase?: TrackedCase }>;
  recentActivity: SyncLog[];
}

export interface CaseDetail extends TrackedCase {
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
