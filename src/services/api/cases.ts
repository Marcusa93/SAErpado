import {
  alertDeliveryRows,
  caseNoteRecords,
  caseDocumentRows,
  caseMovementRows,
  caseNotificationRows,
  casePartyRows,
  operationalEventRows,
  operationalActionSuggestionRows,
  caseTaskRows,
  syncLogRows,
  trackedCaseRows
} from "@/services/api/mock-data";
import {
  buildCaseDetail,
  mapCaseDocument,
  mapCaseMovement,
  mapCaseNotification,
  mapOperationalEvent,
  mapOperationalActionSuggestion,
  mapCaseParty,
  mapCaseTask,
  mapSyncLog,
  mapTrackedCase
} from "@/services/mappers/caseMappers";
import { deriveTrackedCaseIntelligence } from "@/lib/case-intelligence";
import {
  attachRelatedMovementContext,
  deriveCaseOperationalSummary
} from "@/lib/case-operational";
import { sortChronologyDesc } from "@/lib/case-chronology";
import { resolveTrackedCaseOperationalDate } from "@/lib/legal-date";
import {
  getTrackedCaseSyncBlockedReason,
  isTrackedCaseVisibleInOperationalViews,
  matchesTrackedCaseVisibility,
  type CaseVisibilityFilter
} from "@/lib/tracked-case-state";
import type {
  BulkCaseSyncProgress,
  BulkCaseSyncResult,
  CaseDetail,
  CaseNote,
  CreateCaseTaskInput,
  DeleteTrackedCasePermanentlyResult,
  RefreshCaseFromSaeResult,
  SyncCaseDetailResult,
  TrackedCaseDeletionPreview,
  TrackedCase
} from "@/types/domain";
import type {
  CaseDocumentRow,
  CaseMovementRow,
  CaseNotificationRow,
  OperationalEventRow,
  OperationalActionSuggestionRow,
  CasePartyRow,
  CaseTaskRow,
  SyncLogRow,
  TrackedCaseRow
} from "@/types/api";

import { getSupabaseSession, supabaseClient } from "./client";
import {
  getBrowserWorkerHealth,
  refreshTrackedCaseViaBrowserWorker,
  syncTrackedCaseDetailViaBrowserWorker
} from "./browser-connector";
import {
  compareDatesAsc,
  compareDatesDesc,
  getWorkspaceDataMode,
  isUuid,
  listSupabaseRows,
  logSupabaseReadFailure,
  resolveQueryResult
} from "./runtime";

export interface CaseFiltersInput {
  search?: string;
  visibility?: CaseVisibilityFilter;
  internalStatus?: string;
  priority?: string;
}

type CaseSource = "mock" | "supabase";

interface CaseCollectionResult {
  cases: TrackedCase[];
  source: CaseSource;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function extractTags(metadata: Record<string, unknown>) {
  const tags = metadata.tags;

  if (!Array.isArray(tags)) {
    return [];
  }

  return tags.filter((tag): tag is string => typeof tag === "string" && tag.trim().length > 0);
}

function extractInternalNotes(
  caseId: string,
  metadata: Record<string, unknown>
): CaseNote[] {
  const rawNotes = metadata.internalNotes ?? metadata.internal_notes;

  if (!Array.isArray(rawNotes)) {
    return caseNoteRecords[caseId] ?? [];
  }

  return rawNotes
    .flatMap((note, index) => {
      if (!isRecord(note) || typeof note.body !== "string" || !note.body.trim()) {
        return [];
      }

      const tone =
        note.tone === "estrategia" || note.tone === "cliente" || note.tone === "operativa"
          ? note.tone
          : "operativa";

      const createdAt =
        typeof note.createdAt === "string"
          ? note.createdAt
          : typeof note.created_at === "string"
            ? note.created_at
            : new Date().toISOString();

      return [
        {
          id: typeof note.id === "string" ? note.id : `${caseId}-note-${index + 1}`,
          trackedCaseId: caseId,
          title:
            typeof note.title === "string" && note.title.trim()
              ? note.title
              : "Nota interna",
          body: note.body,
          tone,
          author:
            typeof note.author === "string" && note.author.trim()
              ? note.author
              : "Sistema",
          createdAt
        } satisfies CaseNote
      ];
    })
    .sort((left, right) => compareDatesDesc(left.createdAt, right.createdAt));
}

function cloneCaseMetadata(metadata: Record<string, unknown>) {
  return { ...metadata };
}

function buildArchivedMetadata(
  metadata: Record<string, unknown>,
  currentStatus: TrackedCase["internalStatus"]
) {
  const nextMetadata = cloneCaseMetadata(metadata);
  const currentArchive =
    isRecord(nextMetadata.operationalArchive) ? nextMetadata.operationalArchive : {};

  nextMetadata.operationalArchive = {
    ...currentArchive,
    previousInternalStatus:
      currentStatus === "archivado"
        ? typeof currentArchive.previousInternalStatus === "string"
          ? currentArchive.previousInternalStatus
          : "activo"
        : currentStatus
  };

  return nextMetadata;
}

function readRestoredInternalStatus(metadata: Record<string, unknown>): TrackedCase["internalStatus"] {
  const archiveRecord =
    isRecord(metadata.operationalArchive) ? metadata.operationalArchive : undefined;
  const previousStatus = archiveRecord?.previousInternalStatus;

  return previousStatus === "activo" ||
    previousStatus === "en_seguimiento" ||
    previousStatus === "pendiente_revision" ||
    previousStatus === "cerrado"
    ? previousStatus
    : "activo";
}

function removeRowsByTrackedCaseId<T extends { tracked_case_id?: string | null; trackedCaseId?: string }>(
  rows: T[],
  trackedCaseId: string
) {
  for (let index = rows.length - 1; index >= 0; index -= 1) {
    const row = rows[index];
    const rowTrackedCaseId = "tracked_case_id" in row ? row.tracked_case_id : row.trackedCaseId;

    if (rowTrackedCaseId === trackedCaseId) {
      rows.splice(index, 1);
    }
  }
}

function parseDeletionPreview(value: unknown): TrackedCaseDeletionPreview {
  if (!isRecord(value) || typeof value.trackedCaseId !== "string" || typeof value.caseNumber !== "string") {
    throw new Error("No pudimos interpretar el impacto del borrado del expediente.");
  }

  return {
    trackedCaseId: value.trackedCaseId,
    caseNumber: value.caseNumber,
    caption: typeof value.caption === "string" ? value.caption : "Sin carátula",
    movementsCount: typeof value.movementsCount === "number" ? value.movementsCount : 0,
    documentsCount: typeof value.documentsCount === "number" ? value.documentsCount : 0,
    cachedFilesCount: typeof value.cachedFilesCount === "number" ? value.cachedFilesCount : 0,
    operationalEventsCount:
      typeof value.operationalEventsCount === "number" ? value.operationalEventsCount : 0,
    operationalSuggestionsCount:
      typeof value.operationalSuggestionsCount === "number"
        ? value.operationalSuggestionsCount
        : 0,
    tasksCount: typeof value.tasksCount === "number" ? value.tasksCount : 0,
    hasSaeLink: value.hasSaeLink === true,
    externalCaseId:
      typeof value.externalCaseId === "string" && value.externalCaseId.trim()
        ? value.externalCaseId
        : undefined
  };
}

function buildMockTrackedCaseDeletionPreview(caseId: string): TrackedCaseDeletionPreview {
  const trackedCaseRow = requireMockTrackedCase(caseId);

  return {
    trackedCaseId: trackedCaseRow.id,
    caseNumber: trackedCaseRow.case_number,
    caption: trackedCaseRow.caption,
    movementsCount: caseMovementRows.filter((row) => row.tracked_case_id === caseId).length,
    documentsCount: caseDocumentRows.filter((row) => row.tracked_case_id === caseId).length,
    cachedFilesCount: caseDocumentRows.filter(
      (row) =>
        row.tracked_case_id === caseId &&
        typeof row.storage_bucket === "string" &&
        row.storage_bucket.trim() &&
        typeof row.storage_path === "string" &&
        row.storage_path.trim()
    ).length,
    operationalEventsCount: operationalEventRows.filter((row) => row.tracked_case_id === caseId).length,
    operationalSuggestionsCount: operationalActionSuggestionRows.filter(
      (row) => row.tracked_case_id === caseId
    ).length,
    tasksCount: caseTaskRows.filter((row) => row.tracked_case_id === caseId).length,
    hasSaeLink: typeof trackedCaseRow.external_case_id === "string" && trackedCaseRow.external_case_id.trim().length > 0,
    externalCaseId: trackedCaseRow.external_case_id ?? undefined
  };
}

function getMockTrackedCases() {
  const baseCases = trackedCaseRows.map(mapTrackedCase);
  const movements = caseMovementRows.map(mapCaseMovement);
  const notifications = caseNotificationRows.map(mapCaseNotification);
  const documents = caseDocumentRows.map(mapCaseDocument);
  const pendingCounts = buildPendingMovementCountMap(caseMovementRows);

  return attachOperationalCaseInsights(
    attachPendingMovementCounts(baseCases, pendingCounts),
    movements,
    notifications,
    documents
  );
}

function buildPendingMovementCountMap(
  rows: Array<Pick<CaseMovementRow, "tracked_case_id" | "is_reviewed">>
) {
  return rows.reduce<Map<string, number>>((counts, row) => {
    if (row.is_reviewed === true) {
      return counts;
    }

    counts.set(row.tracked_case_id, (counts.get(row.tracked_case_id) ?? 0) + 1);
    return counts;
  }, new Map());
}

function attachPendingMovementCounts(
  cases: TrackedCase[],
  counts: Map<string, number>
) {
  return cases.map((trackedCase) => ({
    ...trackedCase,
    pendingMovementsCount: counts.get(trackedCase.id) ?? 0
  }));
}

function attachOperationalCaseInsights(
  cases: TrackedCase[],
  movements: Array<Pick<ReturnType<typeof mapCaseMovement>, "trackedCaseId"> & ReturnType<typeof mapCaseMovement>>,
  notifications: Array<
    Pick<ReturnType<typeof mapCaseNotification>, "trackedCaseId"> & ReturnType<typeof mapCaseNotification>
  > = [],
  documents: Array<
    Pick<ReturnType<typeof mapCaseDocument>, "trackedCaseId"> & ReturnType<typeof mapCaseDocument>
  > = []
) {
  const movementsByCase = movements.reduce<Map<string, ReturnType<typeof mapCaseMovement>[]>>(
    (groups, movement) => {
      const current = groups.get(movement.trackedCaseId) ?? [];
      current.push(movement);
      groups.set(movement.trackedCaseId, current);
      return groups;
    },
    new Map()
  );
  const notificationsByCase = notifications.reduce<
    Map<string, ReturnType<typeof mapCaseNotification>[]>
  >((groups, notification) => {
    const current = groups.get(notification.trackedCaseId) ?? [];
    current.push(notification);
    groups.set(notification.trackedCaseId, current);
    return groups;
  }, new Map());
  const documentsByCase = documents.reduce<Map<string, ReturnType<typeof mapCaseDocument>[]>>(
    (groups, document) => {
      const current = groups.get(document.trackedCaseId) ?? [];
      current.push(document);
      groups.set(document.trackedCaseId, current);
      return groups;
    },
    new Map()
  );

  return cases.map((trackedCase) => {
    const intelligence = deriveTrackedCaseIntelligence({
      trackedCase,
      movements: movementsByCase.get(trackedCase.id) ?? [],
      notifications: notificationsByCase.get(trackedCase.id) ?? [],
      documents: documentsByCase.get(trackedCase.id) ?? []
    });

    return {
      ...trackedCase,
      metadata: intelligence.metadata,
      ...intelligence.summary,
      dateIntegrityAlerts: intelligence.dateIntegrityAlerts,
      aiBrief: intelligence.aiBrief,
      aiBriefOperational: intelligence.aiBriefOperational,
      caseOperationalState: intelligence.caseOperationalState
    };
  });
}

function getMockCaseDetail(caseId: string): CaseDetail {
  const movementRows = caseMovementRows.filter((row) => row.tracked_case_id === caseId);
  const trackedCase = getMockTrackedCases().find((entry) => entry.id === caseId);

  if (!trackedCase) {
    throw new Error(`No se encontró el expediente ${caseId}`);
  }

  const movements = movementRows
    .map(mapCaseMovement);
  const sortedMovements = sortChronologyDesc(movements);

  return buildCaseDetail(trackedCase, {
    parties: casePartyRows.filter((row) => row.tracked_case_id === caseId).map(mapCaseParty),
    movements: sortedMovements,
    notifications: caseNotificationRows
      .filter((row) => row.tracked_case_id === caseId)
      .map(mapCaseNotification)
      .sort((left, right) => compareDatesDesc(left.notificationDate, right.notificationDate)),
    documents: caseDocumentRows
      .filter((row) => row.tracked_case_id === caseId)
      .map(mapCaseDocument)
      .sort((left, right) => compareDatesDesc(left.detectedAt, right.detectedAt)),
    tasks: attachRelatedMovementContext(
      caseTaskRows
      .filter((row) => row.tracked_case_id === caseId)
      .map(mapCaseTask)
      .sort((left, right) => compareDatesAsc(left.dueAt, right.dueAt)),
      sortedMovements
    ),
    operationalEvents: operationalEventRows
      .filter((row) => row.tracked_case_id === caseId)
      .map(mapOperationalEvent)
      .sort((left, right) => compareDatesDesc(left.detectedAt, right.detectedAt)),
    operationalSuggestions: operationalActionSuggestionRows
      .filter((row) => row.tracked_case_id === caseId)
      .map(mapOperationalActionSuggestion)
      .sort((left, right) => compareDatesDesc(left.createdAt, right.createdAt)),
    internalNotes: caseNoteRecords[caseId] ?? [],
    tags: extractTags(trackedCase.metadata),
    syncLogs: syncLogRows
      .filter((row) => row.tracked_case_id === caseId)
      .map(mapSyncLog)
      .sort((left, right) => compareDatesDesc(left.startedAt, right.startedAt))
  });
}

async function getTrackedCasesFromSupabase(): Promise<TrackedCase[] | null> {
  if (!supabaseClient) {
    return null;
  }

  const session = await getSupabaseSession();

  if (!session) {
    return null;
  }

  const { data, error } = await supabaseClient
    .from("tracked_cases")
    .select("*")
    .order("last_activity_at", { ascending: false, nullsFirst: false })
    .order("created_at", { ascending: false });

  if (error) {
    logSupabaseReadFailure("tracked_cases", error.message);
    return null;
  }

  const movementRows = await listSupabaseRows<Pick<CaseMovementRow, "tracked_case_id" | "is_reviewed">>(
    supabaseClient
      .from("case_movements")
      .select("tracked_case_id, is_reviewed"),
    "tracked_cases/pending_movements"
  );

  const operationalMovementRows = await listSupabaseRows<CaseMovementRow>(
    supabaseClient
      .from("case_movements")
      .select("*")
      .order("movement_date", { ascending: false })
      .order("detected_at", { ascending: false })
      .order("created_at", { ascending: false }),
    "tracked_cases/operational_movements"
  );
  const operationalNotificationRows = await listSupabaseRows<CaseNotificationRow>(
    supabaseClient
      .from("case_notifications")
      .select("*")
      .order("notification_date", { ascending: false })
      .order("detected_at", { ascending: false })
      .order("created_at", { ascending: false }),
    "tracked_cases/operational_notifications"
  );
  const operationalDocumentRows = await listSupabaseRows<CaseDocumentRow>(
    supabaseClient
      .from("case_documents")
      .select("*")
      .order("detected_at", { ascending: false })
      .order("created_at", { ascending: false }),
    "tracked_cases/operational_documents"
  );

  return attachOperationalCaseInsights(
    attachPendingMovementCounts(
    ((data ?? []) as TrackedCaseRow[]).map(mapTrackedCase),
    buildPendingMovementCountMap(movementRows)
    ),
    operationalMovementRows.map(mapCaseMovement),
    operationalNotificationRows.map(mapCaseNotification),
    operationalDocumentRows.map(mapCaseDocument)
  );
}

async function loadTrackedCases(): Promise<CaseCollectionResult> {
  const mode = await getWorkspaceDataMode();

  if (mode === "live") {
    return {
      cases: (await getTrackedCasesFromSupabase()) ?? [],
      source: "supabase"
    };
  }

  return { cases: getMockTrackedCases(), source: "mock" };
}

async function getCaseDetailFromSupabase(caseId: string): Promise<CaseDetail | null> {
  if (!supabaseClient || !isUuid(caseId)) {
    return null;
  }

  const session = await getSupabaseSession();

  if (!session) {
    return null;
  }

  const { data, error } = await supabaseClient
    .from("tracked_cases")
    .select("*")
    .eq("id", caseId)
    .maybeSingle();

  if (error) {
    logSupabaseReadFailure(`tracked_cases/${caseId}`, error.message);
    return null;
  }

  if (!data) {
    return null;
  }

  const trackedCaseRow = data as TrackedCaseRow;
  const trackedCase = mapTrackedCase(trackedCaseRow);

  const [
    partiesRows,
    movementRows,
    notificationRows,
    documentRows,
    taskRows,
    syncLogRowsResult,
    operationalEventRowsResult,
    operationalSuggestionRows
  ] =
    await Promise.all([
      listSupabaseRows<CasePartyRow>(
        supabaseClient
          .from("case_parties")
          .select("*")
          .eq("tracked_case_id", caseId)
          .order("created_at", { ascending: true }),
        `case_parties/${caseId}`
      ),
      listSupabaseRows<CaseMovementRow>(
        supabaseClient
          .from("case_movements")
          .select("*")
          .eq("tracked_case_id", caseId)
          .order("movement_date", { ascending: false })
          .order("detected_at", { ascending: false })
          .order("created_at", { ascending: false }),
        `case_movements/${caseId}`
      ),
      listSupabaseRows<CaseNotificationRow>(
        supabaseClient
          .from("case_notifications")
          .select("*")
          .eq("tracked_case_id", caseId)
          .order("notification_date", { ascending: false }),
        `case_notifications/${caseId}`
      ),
      listSupabaseRows<CaseDocumentRow>(
        supabaseClient
          .from("case_documents")
          .select("*")
          .eq("tracked_case_id", caseId)
          .order("detected_at", { ascending: false }),
        `case_documents/${caseId}`
      ),
      listSupabaseRows<CaseTaskRow>(
        supabaseClient
          .from("case_tasks")
          .select("*")
          .eq("tracked_case_id", caseId)
          .order("due_at", { ascending: true, nullsFirst: false }),
        `case_tasks/${caseId}`
      ),
      listSupabaseRows<SyncLogRow>(
        supabaseClient
          .from("sync_logs")
          .select("*")
          .eq("tracked_case_id", caseId)
          .order("started_at", { ascending: false }),
        `sync_logs/${caseId}`
      ),
      listSupabaseRows<OperationalEventRow>(
        supabaseClient
          .from("operational_events")
          .select("*")
          .eq("tracked_case_id", caseId)
          .order("detected_at", { ascending: false }),
        `operational_events/${caseId}`
      ),
      listSupabaseRows<OperationalActionSuggestionRow>(
        supabaseClient
          .from("operational_action_suggestions")
          .select("*")
          .eq("tracked_case_id", caseId)
          .order("created_at", { ascending: false }),
        `operational_action_suggestions/${caseId}`
      )
    ]);

  const parties = partiesRows.map(mapCaseParty);
  const movements = sortChronologyDesc(movementRows.map(mapCaseMovement));
  const trackedCaseWithCounts = {
    ...trackedCase,
    pendingMovementsCount: movements.filter((movement) => !movement.isReviewed).length,
    ...deriveCaseOperationalSummary(movements, trackedCase.proceduralStatus)
  };
  const notifications = notificationRows
    .map(mapCaseNotification)
    .sort((left, right) => compareDatesDesc(left.notificationDate, right.notificationDate));
  const documents = documentRows
    .map(mapCaseDocument)
    .sort((left, right) => compareDatesDesc(left.detectedAt, right.detectedAt));
  const tasks = attachRelatedMovementContext(
    taskRows
      .map(mapCaseTask)
      .sort((left, right) => compareDatesAsc(left.dueAt, right.dueAt)),
    movements
  );
  const syncLogs = syncLogRowsResult
    .map(mapSyncLog)
    .sort((left, right) => compareDatesDesc(left.startedAt, right.startedAt));
  const operationalEvents = operationalEventRowsResult
    .map(mapOperationalEvent)
    .sort((left, right) => compareDatesDesc(left.detectedAt, right.detectedAt));
  const operationalSuggestions = operationalSuggestionRows
    .map(mapOperationalActionSuggestion)
    .sort((left, right) => compareDatesDesc(left.createdAt, right.createdAt));

  return buildCaseDetail(trackedCaseWithCounts, {
    parties,
    movements,
    notifications,
    documents,
    tasks,
    operationalEvents,
    operationalSuggestions,
    internalNotes: extractInternalNotes(caseId, trackedCase.metadata),
    tags: extractTags(trackedCase.metadata),
    syncLogs
  });
}

function filterCases(cases: TrackedCase[], filters: CaseFiltersInput = {}) {
  const normalizedSearch = filters.search?.trim().toLowerCase();

  return cases.filter((trackedCase) => {
    const matchesSearch = normalizedSearch
      ? [
          trackedCase.caseNumber,
          trackedCase.caption,
          trackedCase.court,
          trackedCase.jurisdiction
        ]
          .filter(Boolean)
          .some((value) => value?.toLowerCase().includes(normalizedSearch))
      : true;

    const matchesStatus = filters.internalStatus
      ? trackedCase.internalStatus === filters.internalStatus
      : true;
    const matchesVisibility = matchesTrackedCaseVisibility(
      trackedCase,
      filters.visibility
    );

    const matchesPriority = filters.priority
      ? trackedCase.priority === filters.priority
      : true;

    return matchesSearch && matchesStatus && matchesVisibility && matchesPriority;
  });
}

function filterSyncEligibleCases(cases: TrackedCase[]) {
  return cases.filter(
    (trackedCase) =>
      trackedCase.externalProvider === "sae" &&
      Boolean(trackedCase.externalCaseId) &&
      isTrackedCaseVisibleInOperationalViews(trackedCase)
  );
}

async function getTrackedCaseSummaryById(caseId: string) {
  const { cases } = await loadTrackedCases();
  return cases.find((trackedCase) => trackedCase.id === caseId) ?? null;
}

async function ensureTrackedCaseCanSync(caseId: string) {
  const trackedCase = await getTrackedCaseSummaryById(caseId);

  if (!trackedCase) {
    throw new Error("No encontramos el expediente que querés sincronizar.");
  }

  const blockedReason = getTrackedCaseSyncBlockedReason(trackedCase);

  if (blockedReason) {
    throw new Error(blockedReason);
  }

  return trackedCase;
}

function buildInitialBulkProgress(totalCases: number): BulkCaseSyncProgress {
  return {
    totalCases,
    processedCases: 0,
    successfulCases: 0,
    failedCases: 0,
    casesWithNews: 0,
    totalMovementsRead: 0,
    totalNewMovements: 0,
    totalDuplicateMovements: 0
  };
}

export async function getCases(filters: CaseFiltersInput = {}) {
  const { cases, source } = await loadTrackedCases();
  const filtered = filterCases(cases, filters);

  return resolveQueryResult(filtered, source === "mock" ? "demo" : "live");
}

export async function getCaseDetail(caseId: string): Promise<CaseDetail> {
  const mode = await getWorkspaceDataMode();
  const liveDetail = await getCaseDetailFromSupabase(caseId);

  if (liveDetail) {
    return liveDetail;
  }

  if (mode === "live") {
    throw new Error(`No se encontró el expediente ${caseId}`);
  }

  return resolveQueryResult(getMockCaseDetail(caseId), "demo");
}

export async function syncCaseDetail(caseId: string): Promise<SyncCaseDetailResult> {
  await ensureTrackedCaseCanSync(caseId);
  const mode = await getWorkspaceDataMode();

  if (mode === "demo") {
    const detail = getMockCaseDetail(caseId);
    const latestMovement = detail.movements[0];

    return resolveQueryResult(
      {
        trackedCaseId: caseId,
        connectorMode: "browser",
        syncedAt: new Date().toISOString(),
        movementsRead: detail.movements.length,
        newMovements: 0,
        duplicateMovements: detail.movements.length,
        newDocuments: 0,
        duplicateDocuments: detail.documents.length,
        newOperationalSuggestions: detail.operationalSuggestions.filter(
          (suggestion) => suggestion.status === "pending_review"
        ).length,
        duplicateOperationalSuggestions: 0,
        latestActivity: latestMovement
          ? {
              title: latestMovement.title,
              date: latestMovement.movementDate
            }
          : undefined,
        aiStatus: detail.notes ? "generated" : "disabled",
        aiSummary: detail.notes,
        aiBrief: detail.aiBrief,
        aiBriefOperational: detail.aiBriefOperational,
        aiMessage: detail.notes
          ? "Se reutilizó la síntesis disponible."
          : "La síntesis automática no está disponible en esta vista."
      },
      "demo",
      280
    );
  }

  const session = await getSupabaseSession();

  if (!session) {
    throw new Error("Iniciá sesión para sincronizar actuaciones desde SAE.");
  }

  return syncTrackedCaseDetailViaBrowserWorker(caseId);
}

export async function refreshCaseFromSaeBrowser(
  caseId: string
): Promise<RefreshCaseFromSaeResult> {
  await ensureTrackedCaseCanSync(caseId);
  const mode = await getWorkspaceDataMode();

  if (mode === "demo") {
    const detail = getMockCaseDetail(caseId);
    const latestMovement = detail.movements[0];

    return resolveQueryResult(
      {
        trackedCaseId: caseId,
        connectorMode: "browser",
        refreshedAt: new Date().toISOString(),
        movementsRead: Math.min(detail.movements.length, 10),
        newMovements: 0,
        duplicateMovements: Math.min(detail.movements.length, 10),
        newParties: 0,
        updatedFields: [],
        changesDetected: false,
        aiRefreshed: Boolean(detail.aiBrief),
        latestActivity: latestMovement
          ? {
              title: latestMovement.title,
              date: latestMovement.movementDate
            }
          : undefined,
        aiStatus: detail.aiBrief ? "generated" : "disabled",
        aiSummary: detail.aiBrief?.summary ?? detail.notes,
        aiMessage: detail.aiBrief
          ? "Se reutilizó la lectura IA disponible."
          : "La lectura IA no está disponible en esta vista.",
        aiBrief: detail.aiBrief,
        aiBriefOperational: detail.aiBriefOperational,
        newOperationalSuggestions: 0,
        duplicateOperationalSuggestions: detail.operationalSuggestions.filter(
          (suggestion) => suggestion.status === "pending_review"
        ).length,
        archivedOperationalSuggestions: 0
      },
      "demo",
      220
    );
  }

  const session = await getSupabaseSession();

  if (!session) {
    throw new Error("Iniciá sesión para actualizar el expediente desde SAE.");
  }

  return refreshTrackedCaseViaBrowserWorker(caseId);
}

interface SyncAllTrackedCasesOptions {
  onProgress?: (progress: BulkCaseSyncProgress) => void;
  bulkSyncRunId?: string;
}

export async function syncAllTrackedCases(
  options: SyncAllTrackedCasesOptions = {}
): Promise<BulkCaseSyncResult> {
  const mode = await getWorkspaceDataMode();
  const { cases } = await loadTrackedCases();
  const eligibleCases = filterSyncEligibleCases(cases);
  const progress = buildInitialBulkProgress(eligibleCases.length);

  options.onProgress?.(progress);

  if (!eligibleCases.length) {
    return resolveQueryResult(
      {
        ...progress,
        status: "success",
        syncedAt: new Date().toISOString(),
        failures: []
      },
      mode,
      220
    );
  }

  if (mode === "live") {
    const workerHealth = await getBrowserWorkerHealth();

    if (!workerHealth.online) {
      throw new Error(
        "No pudimos iniciar la sincronización porque la conexión SAE no está disponible. Ejecutá `npm run sae:browser-worker` y reintentá."
      );
    }
  }

  const failures: BulkCaseSyncResult["failures"] = [];

  for (const trackedCase of eligibleCases) {
    progress.currentCaseId = trackedCase.id;
    progress.currentCaseNumber = trackedCase.caseNumber;
    progress.currentCaseCaption = trackedCase.caption;
    options.onProgress?.({ ...progress });

    try {
      const result = await syncTrackedCaseDetailViaBrowserWorker(trackedCase.id, {
        bulkSyncRunId: options.bulkSyncRunId
      });

      progress.processedCases += 1;
      progress.successfulCases += 1;
      progress.totalMovementsRead += result.movementsRead;
      progress.totalNewMovements += result.newMovements;
      progress.totalDuplicateMovements += result.duplicateMovements;

      if (result.newMovements > 0) {
        progress.casesWithNews += 1;
      }
    } catch (error) {
      progress.processedCases += 1;
      progress.failedCases += 1;
      failures.push({
        trackedCaseId: trackedCase.id,
        caseNumber: trackedCase.caseNumber,
        caption: trackedCase.caption,
        message:
          error instanceof Error
            ? error.message
            : "No pudimos sincronizar este expediente."
      });
    }

    options.onProgress?.({ ...progress });
  }

  const status =
    failures.length === 0
      ? "success"
      : failures.length === eligibleCases.length
        ? "failed"
        : "partial";

  progress.currentCaseId = undefined;
  progress.currentCaseNumber = undefined;
  progress.currentCaseCaption = undefined;

  return resolveQueryResult(
    {
      ...progress,
      status,
      syncedAt: new Date().toISOString(),
      failures
    },
    mode,
    120
  );
}

export async function getCasesRequiringAttention() {
  const { cases, source } = await loadTrackedCases();
  const filtered = cases
    .filter(
      (trackedCase) =>
        trackedCase.pendingMovementsCount > 0 ||
        trackedCase.priority === "critica" ||
        trackedCase.internalStatus === "pendiente_revision"
    );

  return resolveQueryResult(filtered, source === "mock" ? "demo" : "live");
}

export async function getInactiveCases(referenceDays = 10): Promise<TrackedCase[]> {
  const threshold = Date.now() - referenceDays * 24 * 60 * 60 * 1000;

  const { cases, source } = await loadTrackedCases();
  const inactiveCases = cases
    .filter((trackedCase) => {
      const operationalDate = resolveTrackedCaseOperationalDate(trackedCase);

      if (!operationalDate) {
        return true;
      }

      return new Date(operationalDate).getTime() < threshold;
    });

  return resolveQueryResult(inactiveCases, source === "mock" ? "demo" : "live");
}

function generateClientId(prefix: string) {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return `${prefix}-${crypto.randomUUID()}`;
  }

  return `${prefix}-${Math.random().toString(36).slice(2, 10)}`;
}

function createMockCaseTask(input: CreateCaseTaskInput) {
  const now = new Date().toISOString();
  const taskMetadata = input.metadata ?? {};
  const newRow: CaseTaskRow = {
    id: generateClientId("task"),
    tracked_case_id: input.trackedCaseId,
    related_movement_id: input.relatedMovementId ?? null,
    title: input.title,
    description: input.description ?? null,
    status: "pendiente",
    priority: input.priority,
    due_at: input.dueAt ?? null,
    metadata: {
      source: input.relatedMovementId ? "movement-link" : "manual",
      ...taskMetadata
    },
    created_at: now,
    updated_at: now
  };

  caseTaskRows.unshift(newRow);
  return mapCaseTask(newRow);
}

export async function createCaseTask(input: CreateCaseTaskInput) {
  const mode = await getWorkspaceDataMode();

  if (mode === "demo") {
    return resolveQueryResult(createMockCaseTask(input), "demo", 140);
  }

  if (!supabaseClient) {
    throw new Error("Supabase no está disponible para crear tareas.");
  }

  const session = await getSupabaseSession();

  if (!session) {
    throw new Error("Iniciá sesión para crear tareas.");
  }

  const { data, error } = await supabaseClient
    .from("case_tasks")
    .insert({
      tracked_case_id: input.trackedCaseId,
      related_movement_id: input.relatedMovementId ?? null,
      title: input.title,
      description: input.description ?? null,
      status: "pendiente",
      priority: input.priority,
      due_at: input.dueAt ?? null,
      created_by: session.user.id,
      metadata: {
        source: input.relatedMovementId ? "movement-link" : "manual",
        ...(input.metadata ?? {})
      }
    })
    .select("*")
    .single();

  if (error) {
    throw new Error(`No pudimos crear la tarea: ${error.message}`);
  }

  return mapCaseTask(data as CaseTaskRow);
}

async function touchTrackedCaseReviewTimestamp(trackedCaseId: string, reviewedAt: string) {
  if (!supabaseClient) {
    return;
  }

  const { error } = await supabaseClient
    .from("tracked_cases")
    .update({ last_reviewed_at: reviewedAt, updated_at: reviewedAt })
    .eq("id", trackedCaseId);

  if (error) {
    logSupabaseReadFailure(`tracked_cases/${trackedCaseId}/last_reviewed_at`, error.message);
  }
}

function markMockMovementReviewed(movementId: string) {
  const row = caseMovementRows.find((entry) => entry.id === movementId);

  if (!row) {
    throw new Error("No encontramos la actuación que querés revisar.");
  }

  if (row.is_reviewed === true) {
    return {
      trackedCaseId: row.tracked_case_id,
      updatedCount: 0
    };
  }

  const reviewedAt = new Date().toISOString();
  row.is_reviewed = true;
  row.review_status = "revisada";
  row.reviewed_at = reviewedAt;

  const trackedCaseRow = trackedCaseRows.find((entry) => entry.id === row.tracked_case_id);

  if (trackedCaseRow) {
    trackedCaseRow.last_reviewed_at = reviewedAt;
    trackedCaseRow.updated_at = reviewedAt;
  }

  return {
    trackedCaseId: row.tracked_case_id,
    updatedCount: 1
  };
}

export async function markMovementReviewed(movementId: string) {
  const mode = await getWorkspaceDataMode();

  if (mode === "demo") {
    return resolveQueryResult(markMockMovementReviewed(movementId), "demo", 120);
  }

  if (!supabaseClient) {
    throw new Error("Supabase no está disponible para actualizar la revisión.");
  }

  const session = await getSupabaseSession();

  if (!session) {
    throw new Error("Iniciá sesión para revisar actuaciones.");
  }

  const reviewedAt = new Date().toISOString();
  const { data, error } = await supabaseClient
    .from("case_movements")
    .update({
      is_reviewed: true,
      review_status: "revisada",
      reviewed_at: reviewedAt
    })
    .eq("id", movementId)
    .eq("is_reviewed", false)
    .select("id, tracked_case_id");

  if (error) {
    throw new Error(`No pudimos marcar la actuación como revisada: ${error.message}`);
  }

  const updatedRow = (data ?? [])[0] as { tracked_case_id: string } | undefined;

  if (updatedRow?.tracked_case_id) {
    await touchTrackedCaseReviewTimestamp(updatedRow.tracked_case_id, reviewedAt);
  }

  return {
    trackedCaseId: updatedRow?.tracked_case_id,
    updatedCount: data?.length ?? 0
  };
}

function markAllMockCaseMovementsReviewed(caseId: string) {
  const reviewedAt = new Date().toISOString();
  let updatedCount = 0;

  caseMovementRows.forEach((row) => {
    if (row.tracked_case_id !== caseId || row.is_reviewed === true) {
      return;
    }

    row.is_reviewed = true;
    row.review_status = "revisada";
    row.reviewed_at = reviewedAt;
    updatedCount += 1;
  });

  const trackedCaseRow = trackedCaseRows.find((entry) => entry.id === caseId);

  if (trackedCaseRow && updatedCount > 0) {
    trackedCaseRow.last_reviewed_at = reviewedAt;
    trackedCaseRow.updated_at = reviewedAt;
  }

  return {
    trackedCaseId: caseId,
    updatedCount
  };
}

export async function markCaseMovementsReviewed(caseId: string) {
  const mode = await getWorkspaceDataMode();

  if (mode === "demo") {
    return resolveQueryResult(markAllMockCaseMovementsReviewed(caseId), "demo", 140);
  }

  if (!supabaseClient) {
    throw new Error("Supabase no está disponible para actualizar la revisión.");
  }

  const session = await getSupabaseSession();

  if (!session) {
    throw new Error("Iniciá sesión para revisar actuaciones.");
  }

  const reviewedAt = new Date().toISOString();
  const { data, error } = await supabaseClient
    .from("case_movements")
    .update({
      is_reviewed: true,
      review_status: "revisada",
      reviewed_at: reviewedAt
    })
    .eq("tracked_case_id", caseId)
    .eq("is_reviewed", false)
    .select("id");

  if (error) {
    throw new Error(`No pudimos marcar las actuaciones como revisadas: ${error.message}`);
  }

  if ((data?.length ?? 0) > 0) {
    await touchTrackedCaseReviewTimestamp(caseId, reviewedAt);
  }

  return {
    trackedCaseId: caseId,
    updatedCount: data?.length ?? 0
  };
}

function requireMockTrackedCase(caseId: string) {
  const trackedCaseRow = trackedCaseRows.find((entry) => entry.id === caseId);

  if (!trackedCaseRow) {
    throw new Error("No encontramos el expediente seleccionado.");
  }

  return trackedCaseRow;
}

export async function archiveTrackedCase(caseId: string) {
  const mode = await getWorkspaceDataMode();
  const archivedAt = new Date().toISOString();

  if (mode === "demo") {
    const trackedCaseRow = requireMockTrackedCase(caseId);

    trackedCaseRow.metadata = buildArchivedMetadata(
      trackedCaseRow.metadata,
      trackedCaseRow.internal_status as TrackedCase["internalStatus"]
    );
    trackedCaseRow.internal_status = "archivado";
    trackedCaseRow.archived_at = archivedAt;
    trackedCaseRow.archived_by = "user-1";
    trackedCaseRow.updated_at = archivedAt;

    return resolveQueryResult(mapTrackedCase(trackedCaseRow), "demo", 120);
  }

  if (!supabaseClient) {
    throw new Error("Supabase no está disponible para archivar expedientes.");
  }

  const session = await getSupabaseSession();

  if (!session) {
    throw new Error("Iniciá sesión para archivar expedientes.");
  }

  const { data: currentRow, error: currentError } = await supabaseClient
    .from("tracked_cases")
    .select("*")
    .eq("id", caseId)
    .single();

  if (currentError) {
    throw new Error(`No pudimos leer el expediente: ${currentError.message}`);
  }

  const typedCurrentRow = currentRow as TrackedCaseRow;
  const { data, error } = await supabaseClient
    .from("tracked_cases")
    .update({
      internal_status: "archivado",
      archived_at: archivedAt,
      archived_by: session.user.id,
      metadata: buildArchivedMetadata(
        typedCurrentRow.metadata,
        typedCurrentRow.internal_status as TrackedCase["internalStatus"]
      ),
      updated_at: archivedAt
    })
    .eq("id", caseId)
    .select("*")
    .single();

  if (error) {
    throw new Error(`No pudimos archivar el expediente: ${error.message}`);
  }

  return mapTrackedCase(data as TrackedCaseRow);
}

export async function restoreTrackedCase(caseId: string) {
  const mode = await getWorkspaceDataMode();
  const restoredAt = new Date().toISOString();

  if (mode === "demo") {
    const trackedCaseRow = requireMockTrackedCase(caseId);

    trackedCaseRow.internal_status = readRestoredInternalStatus(trackedCaseRow.metadata);
    trackedCaseRow.archived_at = null;
    trackedCaseRow.archived_by = null;
    trackedCaseRow.updated_at = restoredAt;

    return resolveQueryResult(mapTrackedCase(trackedCaseRow), "demo", 120);
  }

  if (!supabaseClient) {
    throw new Error("Supabase no está disponible para reactivar expedientes.");
  }

  const session = await getSupabaseSession();

  if (!session) {
    throw new Error("Iniciá sesión para reactivar expedientes.");
  }

  const { data: currentRow, error: currentError } = await supabaseClient
    .from("tracked_cases")
    .select("*")
    .eq("id", caseId)
    .single();

  if (currentError) {
    throw new Error(`No pudimos leer el expediente: ${currentError.message}`);
  }

  const typedCurrentRow = currentRow as TrackedCaseRow;
  const { data, error } = await supabaseClient
    .from("tracked_cases")
    .update({
      internal_status: readRestoredInternalStatus(typedCurrentRow.metadata),
      archived_at: null,
      archived_by: null,
      updated_at: restoredAt
    })
    .eq("id", caseId)
    .select("*")
    .single();

  if (error) {
    throw new Error(`No pudimos reactivar el expediente: ${error.message}`);
  }

  return mapTrackedCase(data as TrackedCaseRow);
}

export async function setTrackedCaseFollowUpEnabled(caseId: string, enabled: boolean) {
  const mode = await getWorkspaceDataMode();
  const updatedAt = new Date().toISOString();

  if (mode === "demo") {
    const trackedCaseRow = requireMockTrackedCase(caseId);

    trackedCaseRow.follow_up_enabled = enabled;
    trackedCaseRow.updated_at = updatedAt;

    return resolveQueryResult(mapTrackedCase(trackedCaseRow), "demo", 120);
  }

  if (!supabaseClient) {
    throw new Error("Supabase no está disponible para actualizar el seguimiento.");
  }

  const session = await getSupabaseSession();

  if (!session) {
    throw new Error("Iniciá sesión para actualizar el seguimiento.");
  }

  const { data, error } = await supabaseClient
    .from("tracked_cases")
    .update({
      follow_up_enabled: enabled,
      updated_at: updatedAt
    })
    .eq("id", caseId)
    .select("*")
    .single();

  if (error) {
    throw new Error(
      `No pudimos ${enabled ? "reanudar" : "detener"} el seguimiento: ${error.message}`
    );
  }

  return mapTrackedCase(data as TrackedCaseRow);
}

function deleteMockTrackedCaseRelations(caseId: string) {
  removeRowsByTrackedCaseId(casePartyRows, caseId);
  removeRowsByTrackedCaseId(caseMovementRows, caseId);
  removeRowsByTrackedCaseId(caseNotificationRows, caseId);
  removeRowsByTrackedCaseId(caseDocumentRows, caseId);
  removeRowsByTrackedCaseId(caseTaskRows, caseId);
  removeRowsByTrackedCaseId(syncLogRows, caseId);
  removeRowsByTrackedCaseId(operationalEventRows, caseId);
  removeRowsByTrackedCaseId(operationalActionSuggestionRows, caseId);
  removeRowsByTrackedCaseId(alertDeliveryRows, caseId);
  delete caseNoteRecords[caseId];
}

export async function getTrackedCaseDeletionPreview(
  caseId: string
): Promise<TrackedCaseDeletionPreview> {
  const mode = await getWorkspaceDataMode();

  if (mode === "demo") {
    return resolveQueryResult(buildMockTrackedCaseDeletionPreview(caseId), "demo", 100);
  }

  if (!supabaseClient) {
    throw new Error("Supabase no está disponible para calcular el impacto del borrado.");
  }

  const session = await getSupabaseSession();

  if (!session) {
    throw new Error("Iniciá sesión para revisar el impacto del borrado.");
  }

  const { data, error } = await supabaseClient.rpc("preview_tracked_case_deletion", {
    target_case_id: caseId
  });

  if (error) {
    throw new Error(`No pudimos calcular el impacto del borrado: ${error.message}`);
  }

  return parseDeletionPreview(data);
}

async function removeTrackedCaseCachedFiles(
  storageFiles: Array<{ bucket: string; path: string }>
) {
  if (!supabaseClient || !storageFiles.length) {
    return {
      deletedCount: 0,
      failedCount: 0
    };
  }

  const filesByBucket = storageFiles.reduce<Map<string, string[]>>((groups, storageFile) => {
    const current = groups.get(storageFile.bucket) ?? [];
    current.push(storageFile.path);
    groups.set(storageFile.bucket, current);
    return groups;
  }, new Map());

  let deletedCount = 0;
  let failedCount = 0;

  for (const [bucket, paths] of filesByBucket.entries()) {
    const { error } = await supabaseClient.storage.from(bucket).remove(paths);

    if (error) {
      failedCount += paths.length;
      continue;
    }

    deletedCount += paths.length;
  }

  return {
    deletedCount,
    failedCount
  };
}

export async function deleteTrackedCasePermanently(
  caseId: string
): Promise<DeleteTrackedCasePermanentlyResult> {
  const mode = await getWorkspaceDataMode();

  if (mode === "demo") {
    const preview = buildMockTrackedCaseDeletionPreview(caseId);
    const trackedCaseIndex = trackedCaseRows.findIndex((entry) => entry.id === caseId);

    if (trackedCaseIndex === -1) {
      throw new Error("No encontramos el expediente que querés eliminar.");
    }

    trackedCaseRows.splice(trackedCaseIndex, 1);
    deleteMockTrackedCaseRelations(caseId);

    return resolveQueryResult(
      {
        ...preview,
        deletedAt: new Date().toISOString(),
        storageFilesDeleted: preview.cachedFilesCount,
        storageCleanupFailedCount: 0
      },
      "demo",
      120
    );
  }

  if (!supabaseClient) {
    throw new Error("Supabase no está disponible para eliminar expedientes.");
  }

  const session = await getSupabaseSession();

  if (!session) {
    throw new Error("Iniciá sesión para eliminar expedientes.");
  }

  const [preview, storageRowsResult] = await Promise.all([
    getTrackedCaseDeletionPreview(caseId),
    listSupabaseRows<{ storage_bucket?: string | null; storage_path?: string | null }>(
      supabaseClient
        .from("case_documents")
        .select("storage_bucket, storage_path")
        .eq("tracked_case_id", caseId)
        .not("storage_path", "is", null),
      `tracked_case_delete/storage_refs/${caseId}`
    )
  ]);

  const { data, error } = await supabaseClient.rpc("delete_tracked_case_permanently", {
    target_case_id: caseId
  });

  if (error) {
    throw new Error(`No pudimos eliminar el expediente: ${error.message}`);
  }

  const storageFiles = storageRowsResult.flatMap((row) => {
    if (
      typeof row.storage_bucket !== "string" ||
      !row.storage_bucket.trim() ||
      typeof row.storage_path !== "string" ||
      !row.storage_path.trim()
    ) {
      return [];
    }

    return [
      {
        bucket: row.storage_bucket,
        path: row.storage_path
      }
    ];
  });
  const storageCleanup = await removeTrackedCaseCachedFiles(storageFiles);
  const deletedPreview = parseDeletionPreview(data);

  return {
    ...preview,
    ...deletedPreview,
    deletedAt:
      isRecord(data) && typeof data.deletedAt === "string"
        ? data.deletedAt
        : new Date().toISOString(),
    storageFilesDeleted: storageCleanup.deletedCount,
    storageCleanupFailedCount: storageCleanup.failedCount
  };
}
