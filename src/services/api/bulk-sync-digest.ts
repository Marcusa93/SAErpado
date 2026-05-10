import { syncLogRows, trackedCaseRows } from "@/services/api/mock-data";
import { mapSyncLog, mapTrackedCase } from "@/services/mappers/caseMappers";
import type { SyncLogRow, TrackedCaseRow } from "@/types/api";
import type { BulkSyncRunCaseSummary, BulkSyncRunDigest, SyncLog } from "@/types/domain";

import { getLatestBulkSyncRun } from "./bulk-sync-runs";
import { getSupabaseSession, supabaseClient } from "./client";
import {
  compareDatesDesc,
  getWorkspaceDataMode,
  listSupabaseRows,
  logSupabaseReadFailure,
  resolveQueryResult
} from "./runtime";

function extractBulkSyncRunId(log: SyncLog) {
  return typeof log.rawMeta.bulkSyncRunId === "string" ? log.rawMeta.bulkSyncRunId : null;
}

function extractDuplicateMovements(log: SyncLog) {
  return typeof log.rawMeta.duplicateMovements === "number" ? log.rawMeta.duplicateMovements : 0;
}

function buildSummaryText(
  totalNewMovements: number,
  casesWithNews: number,
  errors: number
) {
  if (totalNewMovements === 0) {
    return errors > 0
      ? `La última corrida no detectó actuaciones nuevas y dejó ${errors} error${errors === 1 ? "" : "es"} para revisar.`
      : "La última corrida no detectó actuaciones nuevas.";
  }

  const base = `En la última corrida se detectaron ${totalNewMovements} actuaciones nuevas en ${casesWithNews} expediente${casesWithNews === 1 ? "" : "s"}.`;

  if (!errors) {
    return base;
  }

  return `${base} Además quedaron ${errors} error${errors === 1 ? "" : "es"} en la trazabilidad técnica.`;
}

function toCaseSummaries(logs: SyncLog[], trackedCases: ReturnType<typeof mapTrackedCase>[]) {
  const trackedCasesById = new Map(trackedCases.map((trackedCase) => [trackedCase.id, trackedCase]));

  const summaries: BulkSyncRunCaseSummary[] = [];

  logs.forEach((log) => {
    if (!log.trackedCaseId) {
      return;
    }

    const trackedCase = trackedCasesById.get(log.trackedCaseId);

    if (!trackedCase) {
      return;
    }

    summaries.push({
      trackedCaseId: log.trackedCaseId,
      caseNumber: trackedCase.caseNumber,
      caption: trackedCase.caption,
      court: trackedCase.court,
      newMovements: log.newMovements,
      duplicateMovements: extractDuplicateMovements(log),
      status: log.status,
      syncLogId: log.id
    });
  });

  return summaries.sort((left, right) => {
      if (right.newMovements !== left.newMovements) {
        return right.newMovements - left.newMovements;
      }

      return compareDatesDesc(
        logs.find((log) => log.id === left.syncLogId)?.startedAt,
        logs.find((log) => log.id === right.syncLogId)?.startedAt
      );
    });
}

export async function getLatestBulkSyncDigest() {
  const latestRun = await getLatestBulkSyncRun();

  if (!latestRun) {
    return null;
  }

  const mode = await getWorkspaceDataMode();

  if (mode === "demo") {
    const trackedCases = trackedCaseRows.map(mapTrackedCase);
    const logs = syncLogRows
      .map(mapSyncLog)
      .filter((log) => log.syncScope === "case_detail_sync")
      .sort((left, right) => compareDatesDesc(left.startedAt, right.startedAt))
      .slice(0, Math.max(latestRun.processedCases, 5));

    return resolveQueryResult(
      {
        run: latestRun,
        summaryText: buildSummaryText(
          latestRun.totalNewMovements,
          latestRun.casesWithNews,
          latestRun.failures.length
        ),
        topCases: toCaseSummaries(logs, trackedCases).filter((entry) => entry.newMovements > 0).slice(0, 4)
      } satisfies BulkSyncRunDigest,
      "demo",
      120
    );
  }

  if (!supabaseClient) {
    return null;
  }

  const session = await getSupabaseSession();

  if (!session) {
    return null;
  }

  const runFinishedAt = latestRun.finishedAt ?? new Date().toISOString();
  const syncLogRowsResult = await listSupabaseRows<SyncLogRow>(
    supabaseClient
      .from("sync_logs")
      .select("*")
      .eq("provider", "sae")
      .eq("sync_scope", "case_detail_sync")
      .gte("started_at", latestRun.startedAt)
      .lte("started_at", runFinishedAt)
      .order("started_at", { ascending: false })
      .limit(Math.max(latestRun.processedCases * 4, 40)),
    "bulk-sync-digest/sync_logs"
  );

  const candidateLogs = syncLogRowsResult.map(mapSyncLog);
  const logsWithRunId = candidateLogs.filter(
    (log) => extractBulkSyncRunId(log) === latestRun.id
  );
  const relevantLogs = logsWithRunId.length > 0 ? logsWithRunId : candidateLogs;
  const trackedCaseIds = Array.from(
    new Set(
      relevantLogs
        .map((log) => log.trackedCaseId)
        .filter((value): value is string => Boolean(value))
    )
  );

  const trackedCases = trackedCaseIds.length
    ? (
        await listSupabaseRows<TrackedCaseRow>(
          supabaseClient.from("tracked_cases").select("*").in("id", trackedCaseIds),
          "bulk-sync-digest/tracked_cases"
        )
      ).map(mapTrackedCase)
    : [];

  if (!relevantLogs.length && latestRun.processedCases > 0) {
    logSupabaseReadFailure(
      "bulk-sync-digest",
      "No encontramos sync_logs asociados a la última corrida global SAE."
    );
  }

  return {
    run: latestRun,
    summaryText: buildSummaryText(
      latestRun.totalNewMovements,
      latestRun.casesWithNews,
      latestRun.failures.length
    ),
    topCases: toCaseSummaries(relevantLogs, trackedCases)
      .filter((entry) => entry.newMovements > 0)
      .slice(0, 4)
  } satisfies BulkSyncRunDigest;
}
