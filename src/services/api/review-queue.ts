import { caseMovementRows, syncLogRows, trackedCaseRows } from "@/services/api/mock-data";
import {
  mapCaseMovement,
  mapSyncLog,
  mapTrackedCase
} from "@/services/mappers/caseMappers";
import type {
  CaseMovementRow,
  SyncLogRow,
  TrackedCaseRow
} from "@/types/api";
import type { PendingMovementInboxItem } from "@/types/domain";

import { supabaseClient } from "./client";
import { getCurrentUserReviewState } from "./review-state";
import {
  compareDatesDesc,
  getWorkspaceDataMode,
  listSupabaseRows,
  resolveQueryResult
} from "./runtime";
import { isTrackedCaseVisibleInOperationalViews } from "@/lib/tracked-case-state";

export interface PendingMovementsInboxFiltersInput {
  search?: string;
  priority?: string;
  onlyNew?: boolean;
  trackedCaseId?: string;
  bulkSyncRunId?: string;
  minCaseNewMovements?: number;
  movementDateRange?: "today" | "3d" | "7d" | "30d";
  recentlyImportedWindow?: "today" | "24h" | "72h" | "7d";
}

function applyDateRange(dateValue: string | undefined, range: PendingMovementsInboxFiltersInput["movementDateRange"]) {
  if (!range || !dateValue) {
    return true;
  }

  const now = Date.now();
  const targetMs = new Date(dateValue).getTime();

  if (!Number.isFinite(targetMs)) {
    return false;
  }

  if (range === "today") {
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    return targetMs >= today.getTime();
  }

  const dayMap = {
    "3d": 3,
    "7d": 7,
    "30d": 30
  } as const;

  return targetMs >= now - dayMap[range] * 24 * 60 * 60 * 1000;
}

function applyImportedWindow(
  dateValue: string | undefined,
  windowFilter: PendingMovementsInboxFiltersInput["recentlyImportedWindow"]
) {
  if (!windowFilter || !dateValue) {
    return true;
  }

  const now = Date.now();
  const targetMs = new Date(dateValue).getTime();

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

  return targetMs >= now - hourMap[windowFilter] * 60 * 60 * 1000;
}

function sortInboxItems(left: PendingMovementInboxItem, right: PendingMovementInboxItem) {
  const detectedOrder = compareDatesDesc(left.detectedAt, right.detectedAt);

  if (detectedOrder !== 0) {
    return detectedOrder;
  }

  return compareDatesDesc(left.movementDate, right.movementDate);
}

export async function getPendingMovementsInbox(
  filters: PendingMovementsInboxFiltersInput = {}
) {
  const mode = await getWorkspaceDataMode();
  const normalizedSearch = filters.search?.trim().toLowerCase();
  const reviewState = await getCurrentUserReviewState();
  const lastSeenAtMs = reviewState?.lastSeenAt
    ? new Date(reviewState.lastSeenAt).getTime()
    : Number.NaN;

  const trackedCases =
    mode === "live" && supabaseClient
      ? (
          await listSupabaseRows<TrackedCaseRow>(
            supabaseClient.from("tracked_cases").select("*"),
            "review-queue/tracked_cases"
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
              .eq("is_reviewed", false)
              .order("detected_at", { ascending: false })
              .order("movement_date", { ascending: false }),
            "review-queue/case_movements"
          )
        ).map(mapCaseMovement)
      : caseMovementRows
          .filter((row) => row.is_reviewed !== true)
          .map(mapCaseMovement);

  const pendingCountByCase = movements.reduce<Map<string, number>>((counts, movement) => {
    counts.set(movement.trackedCaseId, (counts.get(movement.trackedCaseId) ?? 0) + 1);
    return counts;
  }, new Map());
  const enrichedTrackedCases = trackedCases.map((trackedCase) => ({
    ...trackedCase,
    pendingMovementsCount: pendingCountByCase.get(trackedCase.id) ?? 0
  }));
  const visibleTrackedCases = enrichedTrackedCases.filter((trackedCase) =>
    isTrackedCaseVisibleInOperationalViews(trackedCase)
  );
  const visibleTrackedCaseIds = new Set(visibleTrackedCases.map((trackedCase) => trackedCase.id));

  const importSyncLogIds = Array.from(
    new Set(
      movements
        .map((movement) => movement.importSyncLogId)
        .filter((value): value is string => Boolean(value))
    )
  );

  const syncLogs =
    mode === "live" && supabaseClient
      ? importSyncLogIds.length
        ? (
            await listSupabaseRows<SyncLogRow>(
              supabaseClient
                .from("sync_logs")
                .select("*")
                .in("id", importSyncLogIds),
              "review-queue/sync_logs"
            )
          ).map(mapSyncLog)
        : []
      : syncLogRows.map(mapSyncLog);

  const syncLogsById = new Map(syncLogs.map((log) => [log.id, log]));
  const relevantSyncLogsForCaseCounts = filters.bulkSyncRunId
    ? syncLogs.filter(
        (log) =>
          typeof log.rawMeta.bulkSyncRunId === "string" &&
          log.rawMeta.bulkSyncRunId === filters.bulkSyncRunId
      )
    : syncLogs;
  const caseNewMovementsMap = relevantSyncLogsForCaseCounts.reduce<Map<string, number>>((counts, log) => {
    if (!log.trackedCaseId) {
      return counts;
    }

    counts.set(log.trackedCaseId, Math.max(counts.get(log.trackedCaseId) ?? 0, log.newMovements));
    return counts;
  }, new Map());

  const items = movements
    .filter((movement) => visibleTrackedCaseIds.has(movement.trackedCaseId))
    .map((movement) => {
      const trackedCase = visibleTrackedCases.find(
        (entry) => entry.id === movement.trackedCaseId
      );

      return {
        ...movement,
        isNew:
          !Number.isFinite(lastSeenAtMs) ||
          new Date(movement.detectedAt).getTime() > lastSeenAtMs,
        trackedCase,
        importSyncLog: movement.importSyncLogId
          ? syncLogsById.get(movement.importSyncLogId)
          : undefined
      } satisfies PendingMovementInboxItem;
    })
    .filter((movement) => {
      const matchesSearch = normalizedSearch
        ? [
            movement.trackedCase?.caseNumber,
            movement.trackedCase?.caption,
            movement.trackedCase?.court,
            movement.title
          ]
            .filter(Boolean)
            .some((value) => value?.toLowerCase().includes(normalizedSearch))
        : true;

      const matchesPriority = filters.priority
        ? movement.trackedCase?.priority === filters.priority
        : true;
      const matchesOnlyNew = filters.onlyNew ? movement.isNew : true;
      const matchesTrackedCase = filters.trackedCaseId
        ? movement.trackedCaseId === filters.trackedCaseId
        : true;
      const matchesRun = filters.bulkSyncRunId
        ? movement.importSyncLog
          ? typeof movement.importSyncLog.rawMeta.bulkSyncRunId === "string" &&
            movement.importSyncLog.rawMeta.bulkSyncRunId === filters.bulkSyncRunId
          : false
        : true;
      const matchesMinCaseNewMovements =
        typeof filters.minCaseNewMovements === "number"
          ? (caseNewMovementsMap.get(movement.trackedCaseId) ?? 0) >=
            filters.minCaseNewMovements
          : true;

      const matchesMovementDate = applyDateRange(
        movement.movementDate,
        filters.movementDateRange
      );
      const matchesImportedWindow = applyImportedWindow(
        movement.detectedAt,
        filters.recentlyImportedWindow
      );

      return (
        matchesSearch &&
        matchesPriority &&
        matchesOnlyNew &&
        matchesTrackedCase &&
        matchesRun &&
        matchesMinCaseNewMovements &&
        matchesMovementDate &&
        matchesImportedWindow
      );
    })
    .sort(sortInboxItems);

  return resolveQueryResult(items, mode, 140);
}
