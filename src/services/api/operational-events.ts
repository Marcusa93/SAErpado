import {
  caseMovementRows,
  operationalActionSuggestionRows,
  operationalEventRows,
  trackedCaseRows
} from "@/services/api/mock-data";
import {
  mapCaseMovement,
  mapOperationalEvent,
  mapTrackedCase
} from "@/services/mappers/caseMappers";
import type {
  CreateCaseTaskInput,
  OperationalEvent,
  OperationalEventInboxItem,
  OperationalInboxSnapshot
} from "@/types/domain";
import type {
  CaseMovementRow,
  OperationalActionSuggestionRow,
  OperationalEventRow,
  TrackedCaseRow
} from "@/types/api";

import { getSupabaseSession, supabaseClient } from "./client";
import { createCaseTask } from "./cases";
import { getCurrentUserReviewState } from "./review-state";
import {
  compareDatesDesc,
  getWorkspaceDataMode,
  listSupabaseRows,
  resolveQueryResult
} from "./runtime";
import { isTrackedCaseVisibleInOperationalViews } from "@/lib/tracked-case-state";
import { resolveOperationalEventMovementId } from "@/modules/notifications/lib/operationalEventUi";

export interface OperationalInboxFiltersInput {
  search?: string;
  quickFilter?:
    | "all"
    | "new"
    | "urgent"
    | "ai"
    | "unreviewed"
    | "with_suggestion"
    | "with_action";
  trackedCaseId?: string;
  detectedWindow?: "today" | "24h" | "72h" | "7d";
  runId?: string;
}

function isActiveStatus(status: OperationalEvent["status"]) {
  return status === "new" || status === "in_review" || status === "accepted";
}

function applyDetectedWindow(
  value: string | undefined,
  windowFilter: OperationalInboxFiltersInput["detectedWindow"]
) {
  if (!value || !windowFilter) {
    return true;
  }

  const targetMs = new Date(value).getTime();

  if (!Number.isFinite(targetMs)) {
    return false;
  }

  if (windowFilter === "today") {
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    return targetMs >= today.getTime();
  }

  const hourMap = {
    "24h": 24,
    "72h": 72,
    "7d": 24 * 7
  } as const;

  return targetMs >= Date.now() - hourMap[windowFilter] * 60 * 60 * 1000;
}

function buildInsight(snapshot: OperationalInboxSnapshot["metrics"]) {
  if (snapshot.urgentCount > 0) {
    return `${snapshot.urgentCount} expediente${snapshot.urgentCount === 1 ? "" : "s"} requieren atención prioritaria.`;
  }

  if (snapshot.newCount > 0) {
    return `Entraron ${snapshot.newCount} señal${snapshot.newCount === 1 ? "" : "es"} nueva${snapshot.newCount === 1 ? "" : "s"} para revisar.`;
  }

  if (snapshot.pendingCount > 0) {
    return `${snapshot.pendingCount} señal${snapshot.pendingCount === 1 ? "" : "es"} siguen pendientes de decisión.`;
  }

  return "No hay novedades relevantes pendientes en este momento.";
}

function applyQuickFilter(
  item: OperationalEventInboxItem,
  quickFilter: OperationalInboxFiltersInput["quickFilter"]
) {
  switch (quickFilter) {
    case "new":
      return item.isNew;
    case "urgent":
      return item.urgency === "alta" || item.urgency === "critica";
    case "ai":
      return item.aiGenerated || item.sourceType === "ai";
    case "unreviewed":
      return item.status === "new";
    case "with_suggestion":
    case "with_action":
      return Boolean(item.suggestedAction) || item.eventType === "task_suggestion";
    case "all":
    default:
      return true;
  }
}

function sortOperationalEvents(left: OperationalEventInboxItem, right: OperationalEventInboxItem) {
  const urgencyRank = {
    critica: 4,
    alta: 3,
    media: 2,
    baja: 1
  } as const;
  const urgencyOrder = urgencyRank[right.urgency] - urgencyRank[left.urgency];

  if (urgencyOrder !== 0) {
    return urgencyOrder;
  }

  const attentionOrder = right.attentionScore - left.attentionScore;

  if (attentionOrder !== 0) {
    return attentionOrder;
  }

  return compareDatesDesc(left.detectedAt, right.detectedAt);
}

function updateMockOperationalEventRow(
  eventId: string,
  patch: Partial<OperationalEventRow>
): OperationalEvent {
  const row = operationalEventRows.find((entry) => entry.id === eventId);

  if (!row) {
    throw new Error("No encontramos la señal operativa seleccionada.");
  }

  Object.assign(row, patch, {
    updated_at: new Date().toISOString()
  });

  return mapOperationalEvent(row);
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

function readTemplateKeyFromRecord(record: Record<string, unknown> | undefined) {
  if (!record || typeof record !== "object" || Array.isArray(record)) {
    return undefined;
  }

  return typeof record.templateKey === "string" && record.templateKey.trim()
    ? record.templateKey
    : undefined;
}

function eventMatchesSuggestionRow(
  event: OperationalEvent,
  row: Pick<
    OperationalActionSuggestionRow,
    "related_movement_id" | "title" | "raw_payload" | "fingerprint"
  >
) {
  const eventTemplateKey = readTemplateKeyFromRecord(event.metadata);
  const suggestionTemplateKey =
    row.raw_payload && typeof row.raw_payload === "object" && !Array.isArray(row.raw_payload)
      ? readTemplateKeyFromRecord(row.raw_payload)
      : undefined;
  const sameMovement = (event.relatedMovementId ?? null) === (row.related_movement_id ?? null);
  const sameTitle = normalizeText(event.title) === normalizeText(row.title);
  const eventFingerprint =
    typeof event.metadata.taskTemplateFingerprint === "string"
      ? event.metadata.taskTemplateFingerprint
      : undefined;

  return (
    sameMovement &&
    ((eventFingerprint && eventFingerprint === row.fingerprint) ||
      (eventTemplateKey &&
        suggestionTemplateKey &&
        eventTemplateKey === suggestionTemplateKey &&
        sameTitle))
  );
}

function syncMatchingMockSuggestionsForEvent(
  event: OperationalEvent,
  patch: Partial<OperationalActionSuggestionRow>
) {
  if (event.eventType !== "task_suggestion") {
    return;
  }

  for (const row of operationalActionSuggestionRows) {
    if (row.tracked_case_id !== event.trackedCaseId) {
      continue;
    }

    if (!eventMatchesSuggestionRow(event, row)) {
      continue;
    }

    Object.assign(row, patch, {
      updated_at: new Date().toISOString()
    });
  }
}

async function syncMatchingSuggestionsForEvent(
  event: OperationalEvent,
  patch: Partial<OperationalActionSuggestionRow>
) {
  if (event.eventType !== "task_suggestion" || !supabaseClient) {
    return;
  }

  let query = supabaseClient
    .from("operational_action_suggestions")
    .select("id, tracked_case_id, related_movement_id, title, raw_payload, fingerprint")
    .eq("tracked_case_id", event.trackedCaseId)
    .in("status", ["pending_review", "accepted"]);

  query =
    event.relatedMovementId != null
      ? query.eq("related_movement_id", event.relatedMovementId)
      : query.is("related_movement_id", null);

  const { data, error } = await query;

  if (error) {
    throw new Error(
      `No pudimos sincronizar la propuesta asociada a la señal: ${error.message}`
    );
  }

  const matchingIds = (data ?? [])
    .filter((row) =>
      eventMatchesSuggestionRow(event, row as Pick<
        OperationalActionSuggestionRow,
        "related_movement_id" | "title" | "raw_payload" | "fingerprint"
      >)
    )
    .map((row) => row.id);

  if (!matchingIds.length) {
    return;
  }

  const { error: updateError } = await supabaseClient
    .from("operational_action_suggestions")
    .update(patch)
    .in("id", matchingIds);

  if (updateError) {
    throw new Error(
      `No pudimos actualizar la propuesta asociada a la señal: ${updateError.message}`
    );
  }
}

async function listInboxBaseRows(mode: "demo" | "live", trackedCaseId?: string) {
  if (mode === "live" && supabaseClient) {
    const eventQuery = supabaseClient
      .from("operational_events")
      .select("*")
      .order("detected_at", { ascending: false });
    const caseQuery = supabaseClient.from("tracked_cases").select("*");
    const movementQuery = supabaseClient
      .from("case_movements")
      .select("*")
      .order("movement_date", { ascending: false });

    if (trackedCaseId) {
      eventQuery.eq("tracked_case_id", trackedCaseId);
      caseQuery.eq("id", trackedCaseId);
      movementQuery.eq("tracked_case_id", trackedCaseId);
    }

    const [eventRows, trackedCases, movementRows] = await Promise.all([
      listSupabaseRows<OperationalEventRow>(eventQuery, "operational-events/inbox"),
      listSupabaseRows<TrackedCaseRow>(caseQuery, "operational-events/tracked_cases"),
      listSupabaseRows<CaseMovementRow>(movementQuery, "operational-events/case_movements")
    ]);

    return {
      eventRows,
      trackedCases,
      movementRows
    };
  }

  return {
    eventRows: trackedCaseId
      ? operationalEventRows.filter((row) => row.tracked_case_id === trackedCaseId)
      : operationalEventRows,
    trackedCases: trackedCaseId
      ? trackedCaseRows.filter((row) => row.id === trackedCaseId)
      : trackedCaseRows,
    movementRows: trackedCaseId
      ? caseMovementRows.filter((row) => row.tracked_case_id === trackedCaseId)
      : caseMovementRows
  };
}

export async function getOperationalInbox(
  filters: OperationalInboxFiltersInput = {}
): Promise<OperationalInboxSnapshot> {
  const mode = await getWorkspaceDataMode();
  const reviewState = await getCurrentUserReviewState();
  const normalizedSearch = filters.search?.trim().toLowerCase();
  const lastSeenAtMs = reviewState?.lastSeenAt
    ? new Date(reviewState.lastSeenAt).getTime()
    : Number.NaN;
  const { eventRows, trackedCases, movementRows } = await listInboxBaseRows(
    mode,
    filters.trackedCaseId
  );

  const trackedCasesMapped = trackedCases.map(mapTrackedCase);
  const movementsMapped = movementRows.map(mapCaseMovement);
  const visibleTrackedCases = trackedCasesMapped.filter((trackedCase) =>
    isTrackedCaseVisibleInOperationalViews(trackedCase)
  );
  const visibleTrackedCaseIds = new Set(
    visibleTrackedCases.map((trackedCase) => trackedCase.id)
  );
  const activeEvents = eventRows
    .map(mapOperationalEvent)
    .filter((event) => visibleTrackedCaseIds.has(event.trackedCaseId));
  const todayStart = new Date();
  todayStart.setHours(0, 0, 0, 0);

  const metrics = {
    newCount: activeEvents.filter(
      (event) =>
        isActiveStatus(event.status) &&
        (!Number.isFinite(lastSeenAtMs) || new Date(event.detectedAt).getTime() > lastSeenAtMs)
    ).length,
    urgentCount: activeEvents.filter(
      (event) =>
        isActiveStatus(event.status) &&
        (event.urgency === "alta" || event.urgency === "critica")
    ).length,
    convertedTodayCount: activeEvents.filter(
      (event) =>
        event.status === "converted_to_task" &&
        new Date(event.updatedAt).getTime() >= todayStart.getTime()
    ).length,
    pendingCount: activeEvents.filter((event) => isActiveStatus(event.status)).length
  };

  const events = activeEvents
    .map((event) => ({
      ...event,
      isNew:
        !Number.isFinite(lastSeenAtMs) ||
        new Date(event.detectedAt).getTime() > lastSeenAtMs,
      trackedCase: visibleTrackedCases.find((trackedCase) => trackedCase.id === event.trackedCaseId),
      relatedMovement: resolveOperationalEventMovementId(event)
        ? movementsMapped.find(
            (movement) => movement.id === resolveOperationalEventMovementId(event)
          )
        : undefined
    }))
    .filter((event) => isActiveStatus(event.status))
    .filter((event) => {
      const matchesSearch = normalizedSearch
        ? [
            event.trackedCase?.caseNumber,
            event.trackedCase?.caption,
            event.relatedMovement?.title,
            event.title,
            event.summary
          ]
            .filter(Boolean)
            .some((value) => value?.toLowerCase().includes(normalizedSearch))
        : true;
      const matchesQuickFilter = applyQuickFilter(event, filters.quickFilter);
      const matchesDetectedWindow = applyDetectedWindow(
        event.detectedAt,
        filters.detectedWindow
      );
      const matchesRun = filters.runId
        ? event.metadata.sourceSyncLogId === filters.runId ||
          event.metadata.bulkSyncRunId === filters.runId
        : true;

      return matchesSearch && matchesQuickFilter && matchesDetectedWindow && matchesRun;
    })
    .sort(sortOperationalEvents);

  return resolveQueryResult(
    {
      metrics,
      insight: buildInsight(metrics),
      events
    },
    mode,
    120
  );
}

export async function getOperationalEventMetrics(
  filters: Omit<OperationalInboxFiltersInput, "search" | "quickFilter"> = {}
) {
  const snapshot = await getOperationalInbox(filters);
  return snapshot.metrics;
}

export async function markOperationalEventInReview(eventId: string) {
  const mode = await getWorkspaceDataMode();
  const reviewedAt = new Date().toISOString();

  if (mode === "demo") {
    const event = updateMockOperationalEventRow(eventId, {
      status: "in_review",
      reviewed_at: reviewedAt,
      reviewed_by: "user-1"
    });
    syncMatchingMockSuggestionsForEvent(event, {
      status: "accepted",
      reviewed_at: reviewedAt,
      reviewed_by: "user-1"
    });

    return resolveQueryResult(event, "demo", 80);
  }

  if (!supabaseClient) {
    throw new Error("Supabase no está disponible para revisar señales.");
  }

  const session = await getSupabaseSession();

  if (!session) {
    throw new Error("Iniciá sesión para revisar señales operativas.");
  }

  const { data: currentRow, error: currentError } = await supabaseClient
    .from("operational_events")
    .select("*")
    .eq("id", eventId)
    .single();

  if (currentError) {
    throw new Error(`No pudimos leer la señal operativa: ${currentError.message}`);
  }

  const { data, error } = await supabaseClient
    .from("operational_events")
    .update({
      status: "in_review",
      reviewed_at: reviewedAt,
      reviewed_by: session.user.id
    })
    .eq("id", eventId)
    .select("*")
    .single();

  if (error) {
    throw new Error(`No pudimos marcar la señal como revisada: ${error.message}`);
  }

  const event = mapOperationalEvent(data as OperationalEventRow);
  await syncMatchingSuggestionsForEvent(mapOperationalEvent(currentRow as OperationalEventRow), {
    status: "accepted",
    reviewed_at: reviewedAt,
    reviewed_by: session.user.id
  });

  return event;
}

export async function dismissOperationalEvent(
  eventId: string,
  dismissedReason = "descartado_manualmente"
) {
  const mode = await getWorkspaceDataMode();
  const reviewedAt = new Date().toISOString();

  if (mode === "demo") {
    const event = updateMockOperationalEventRow(eventId, {
      status: "dismissed",
      reviewed_at: reviewedAt,
      reviewed_by: "user-1",
      dismissed_reason: dismissedReason
    });
    syncMatchingMockSuggestionsForEvent(event, {
      status: "dismissed",
      reviewed_at: reviewedAt,
      reviewed_by: "user-1"
    });

    return resolveQueryResult(event, "demo", 80);
  }

  if (!supabaseClient) {
    throw new Error("Supabase no está disponible para descartar señales.");
  }

  const session = await getSupabaseSession();

  if (!session) {
    throw new Error("Iniciá sesión para descartar señales operativas.");
  }

  const { data: currentRow, error: currentError } = await supabaseClient
    .from("operational_events")
    .select("*")
    .eq("id", eventId)
    .single();

  if (currentError) {
    throw new Error(`No pudimos leer la señal operativa: ${currentError.message}`);
  }

  const { data, error } = await supabaseClient
    .from("operational_events")
    .update({
      status: "dismissed",
      reviewed_at: reviewedAt,
      reviewed_by: session.user.id,
      dismissed_reason: dismissedReason
    })
    .eq("id", eventId)
    .select("*")
    .single();

  if (error) {
    throw new Error(`No pudimos descartar la señal: ${error.message}`);
  }

  const event = mapOperationalEvent(data as OperationalEventRow);
  await syncMatchingSuggestionsForEvent(mapOperationalEvent(currentRow as OperationalEventRow), {
    status: "dismissed",
    reviewed_at: reviewedAt,
    reviewed_by: session.user.id
  });

  return event;
}

export async function convertOperationalEventToTask(
  event: OperationalEvent,
  taskInput: CreateCaseTaskInput
) {
  const mode = await getWorkspaceDataMode();
  const reviewedAt = new Date().toISOString();

  if (mode === "demo") {
    if (event.status === "converted_to_task") {
      throw new Error("Esta tarea sugerida ya fue convertida en una tarea real.");
    }

    const task = await createCaseTask(taskInput);
    const updatedEvent = updateMockOperationalEventRow(event.id, {
      status: "converted_to_task",
      reviewed_at: reviewedAt,
      reviewed_by: "user-1",
      converted_task_id: task.id
    });
    syncMatchingMockSuggestionsForEvent(updatedEvent, {
      status: "converted_to_task",
      reviewed_at: reviewedAt,
      reviewed_by: "user-1",
      accepted_task_id: task.id
    });

    return {
      task,
      event: await resolveQueryResult(updatedEvent, "demo", 80)
    };
  }

  if (!supabaseClient) {
    throw new Error("Supabase no está disponible para convertir la señal en tarea.");
  }

  const session = await getSupabaseSession();

  if (!session) {
    throw new Error("Iniciá sesión para convertir la señal en tarea.");
  }

  const { data: currentRow, error: currentError } = await supabaseClient
    .from("operational_events")
    .select("*")
    .eq("id", event.id)
    .single();

  if (currentError) {
    throw new Error(`No pudimos leer la señal operativa: ${currentError.message}`);
  }

  const currentEvent = mapOperationalEvent(currentRow as OperationalEventRow);

  if (currentEvent.status === "converted_to_task") {
    throw new Error("Esta tarea sugerida ya fue convertida en una tarea real.");
  }

  if (currentEvent.status === "dismissed" || currentEvent.status === "auto_resolved") {
    throw new Error("Esta señal ya no está disponible para crear una tarea.");
  }

  const task = await createCaseTask(taskInput);

  const { data, error } = await supabaseClient
    .from("operational_events")
    .update({
      status: "converted_to_task",
      reviewed_at: reviewedAt,
      reviewed_by: session.user.id,
      converted_task_id: task.id
    })
    .eq("id", event.id)
    .select("*")
    .single();

  if (error) {
    throw new Error(`La tarea quedó creada, pero no pudimos actualizar la señal: ${error.message}`);
  }

  await syncMatchingSuggestionsForEvent(currentEvent, {
    status: "converted_to_task",
    reviewed_at: reviewedAt,
    reviewed_by: session.user.id,
    accepted_task_id: task.id
  });

  return {
    task,
    event: mapOperationalEvent(data as OperationalEventRow)
  };
}
