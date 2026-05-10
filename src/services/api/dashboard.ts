import {
  alertDeliveryRows,
  caseMovementRows,
  caseNotificationRows,
  operationalEventRows,
  operationalActionSuggestionRows,
  caseTaskRows,
  syncLogRows,
  trackedCaseRows
} from "@/services/api/mock-data";
import {
  mapAlertDelivery,
  mapCaseMovement,
  mapCaseNotification,
  mapOperationalEvent,
  mapOperationalActionSuggestion,
  mapCaseTask,
  mapSyncLog,
  mapTrackedCase
} from "@/services/mappers/caseMappers";
import type {
  AlertDeliveryRow,
  CaseMovementRow,
  CaseNotificationRow,
  OperationalEventRow,
  OperationalActionSuggestionRow,
  CaseTaskRow,
  SyncLogRow,
  TrackedCaseRow
} from "@/types/api";

import { supabaseClient } from "./client";
import {
  compareDatesDesc,
  getWorkspaceDataMode,
  listSupabaseRows,
  resolveQueryResult
} from "./runtime";
import { getCurrentUserReviewState } from "./review-state";
import {
  isTrackedCaseArchived,
  isTrackedCaseVisibleInOperationalViews
} from "@/lib/tracked-case-state";

export async function getDashboardSnapshot() {
  const mode = await getWorkspaceDataMode();
  const reviewState = await getCurrentUserReviewState();
  const lastSeenAtMs = reviewState?.lastSeenAt
    ? new Date(reviewState.lastSeenAt).getTime()
    : Number.NaN;

  const trackedCases =
    mode === "live" && supabaseClient
      ? (
          await listSupabaseRows<TrackedCaseRow>(
            supabaseClient
              .from("tracked_cases")
              .select("*")
              .order("last_activity_at", { ascending: false, nullsFirst: false })
              .order("created_at", { ascending: false }),
            "dashboard/tracked_cases"
          )
        ).map(mapTrackedCase)
      : trackedCaseRows.map(mapTrackedCase);

  const movements =
    mode === "live" && supabaseClient
      ? (
          await listSupabaseRows<CaseMovementRow>(
            supabaseClient
              .from("case_movements")
              .select("*")
              .order("detected_at", { ascending: false }),
            "dashboard/case_movements"
          )
        ).map(mapCaseMovement)
      : caseMovementRows.map(mapCaseMovement);

  const notifications =
    mode === "live" && supabaseClient
      ? (
          await listSupabaseRows<CaseNotificationRow>(
            supabaseClient
              .from("case_notifications")
              .select("*")
              .order("notification_date", { ascending: false }),
            "dashboard/case_notifications"
          )
        ).map(mapCaseNotification)
      : caseNotificationRows.map(mapCaseNotification);

  const tasks =
    mode === "live" && supabaseClient
      ? (
          await listSupabaseRows<CaseTaskRow>(
            supabaseClient
              .from("case_tasks")
              .select("*")
              .order("due_at", { ascending: true, nullsFirst: false })
              .order("created_at", { ascending: false }),
            "dashboard/case_tasks"
          )
        ).map(mapCaseTask)
      : caseTaskRows.map(mapCaseTask);

  const syncLogs =
    mode === "live" && supabaseClient
      ? (
          await listSupabaseRows<SyncLogRow>(
            supabaseClient
              .from("sync_logs")
              .select("*")
              .order("started_at", { ascending: false }),
            "dashboard/sync_logs"
          )
        ).map(mapSyncLog)
      : syncLogRows.map(mapSyncLog);

  const operationalSuggestions =
    mode === "live" && supabaseClient
      ? (
          await listSupabaseRows<OperationalActionSuggestionRow>(
            supabaseClient
              .from("operational_action_suggestions")
              .select("*")
              .eq("status", "pending_review")
              .order("created_at", { ascending: false }),
            "dashboard/operational_action_suggestions"
          )
        ).map(mapOperationalActionSuggestion)
      : operationalActionSuggestionRows.map(mapOperationalActionSuggestion);

  const operationalEvents =
    mode === "live" && supabaseClient
      ? (
          await listSupabaseRows<OperationalEventRow>(
            supabaseClient
              .from("operational_events")
              .select("*")
              .order("detected_at", { ascending: false }),
            "dashboard/operational_events"
          )
        ).map(mapOperationalEvent)
      : operationalEventRows.map(mapOperationalEvent);

  const recentAlerts =
    mode === "live" && supabaseClient
      ? (
          await listSupabaseRows<AlertDeliveryRow>(
            supabaseClient
              .from("case_alerts")
              .select("*")
              .order("sent_at", { ascending: false }),
            "dashboard/case_alerts"
          )
        ).map(mapAlertDelivery)
      : alertDeliveryRows.map(mapAlertDelivery);

  const pendingMovements = movements.filter((movement) => !movement.isReviewed);
  const newPendingMovements = pendingMovements.filter(
    (movement) =>
      !Number.isFinite(lastSeenAtMs) ||
      new Date(movement.detectedAt).getTime() > lastSeenAtMs
  );
  const pendingCountByCase = pendingMovements.reduce<Map<string, number>>((counts, movement) => {
    counts.set(movement.trackedCaseId, (counts.get(movement.trackedCaseId) ?? 0) + 1);
    return counts;
  }, new Map());
  const enrichedTrackedCases = trackedCases.map((trackedCase) => ({
    ...trackedCase,
    pendingMovementsCount: pendingCountByCase.get(trackedCase.id) ?? 0
  }));
  const activeTrackedCases = enrichedTrackedCases.filter(
    (trackedCase) => !isTrackedCaseArchived(trackedCase)
  );
  const operationalTrackedCases = activeTrackedCases.filter((trackedCase) =>
    isTrackedCaseVisibleInOperationalViews(trackedCase)
  );
  const activeTrackedCaseIds = new Set(activeTrackedCases.map((trackedCase) => trackedCase.id));
  const operationalTrackedCaseIds = new Set(
    operationalTrackedCases.map((trackedCase) => trackedCase.id)
  );
  const operationalPendingMovements = pendingMovements.filter((movement) =>
    operationalTrackedCaseIds.has(movement.trackedCaseId)
  );
  const newOperationalPendingMovements = newPendingMovements.filter((movement) =>
    operationalTrackedCaseIds.has(movement.trackedCaseId)
  );
  const operationalSuggestionsVisible = operationalSuggestions.filter((suggestion) =>
    operationalTrackedCaseIds.has(suggestion.trackedCaseId)
  );
  const operationalEventsVisible = operationalEvents.filter((event) =>
    operationalTrackedCaseIds.has(event.trackedCaseId)
  );
  const upcomingTasksVisible = tasks.filter(
    (task) => task.status !== "completada" && activeTrackedCaseIds.has(task.trackedCaseId)
  );
  const recentActivityVisible = syncLogs
    .filter((log) => !log.trackedCaseId || operationalTrackedCaseIds.has(log.trackedCaseId))
    .slice()
    .sort((left, right) => compareDatesDesc(left.startedAt, right.startedAt))
    .slice(0, 5);

  return resolveQueryResult({
    trackedCases: operationalTrackedCases,
    metrics: {
      activeCases: operationalTrackedCases.length,
      pendingMovements: operationalPendingMovements.length,
      newPendingMovements: newOperationalPendingMovements.length,
      casesWithPendingMovements: operationalTrackedCases.filter((trackedCase) => trackedCase.pendingMovementsCount > 0).length,
      overdueTasks: tasks.filter(
        (task) =>
          activeTrackedCaseIds.has(task.trackedCaseId) &&
          task.dueAt &&
          new Date(task.dueAt).getTime() < Date.now()
      ).length,
      failedSyncs: recentActivityVisible.filter((log) => log.status === "failed").length
    },
    recentPendingMovements: operationalPendingMovements
      .slice()
      .sort((left, right) => compareDatesDesc(left.detectedAt, right.detectedAt))
      .slice(0, 4),
    attentionCases: operationalTrackedCases.filter(
      (trackedCase) =>
        trackedCase.pendingMovementsCount > 0 ||
        trackedCase.priority === "critica" ||
        trackedCase.internalStatus === "pendiente_revision"
    ),
    upcomingTasks: upcomingTasksVisible.slice(0, 4),
    pendingOperationalSuggestions: operationalSuggestionsVisible
      .filter((suggestion) => suggestion.status === "pending_review")
      .slice(0, 6)
      .map((suggestion) => ({
        ...suggestion,
        trackedCase: activeTrackedCases.find((trackedCase) => trackedCase.id === suggestion.trackedCaseId)
      })),
    operationalEvents: operationalEventsVisible
      .map((event) => ({
        ...event,
        isNew:
          !Number.isFinite(lastSeenAtMs) ||
          new Date(event.detectedAt).getTime() > lastSeenAtMs,
        trackedCase: activeTrackedCases.find((trackedCase) => trackedCase.id === event.trackedCaseId),
        relatedMovement: movements.find((movement) => movement.id === event.relatedMovementId)
      }))
      .sort((left, right) => compareDatesDesc(left.detectedAt, right.detectedAt)),
    recentActivity: recentActivityVisible,
    recentAlerts,
    parties: [],
    movements,
    notifications,
    documents: [],
    tasks,
    alerts: recentAlerts,
    syncLogs,
    integrationAccounts: []
  }, mode);
}
