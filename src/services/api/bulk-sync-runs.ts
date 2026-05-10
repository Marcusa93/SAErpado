import { syncAllTrackedCases } from "@/services/api/cases";
import { getSupabaseSession, supabaseClient } from "@/services/api/client";
import {
  compareDatesDesc,
  getWorkspaceDataMode,
  logSupabaseReadFailure,
  resolveQueryResult
} from "@/services/api/runtime";
import { mapBulkSyncRun } from "@/services/mappers/caseMappers";
import type { BulkSyncRunRow } from "@/types/api";
import type {
  BulkCaseSyncProgress,
  BulkCaseSyncResult,
  BulkSyncRun,
  BulkSyncTriggerType
} from "@/types/domain";

interface RunBulkSyncTrackedCasesInput {
  triggerType: BulkSyncTriggerType;
  onProgress?: (progress: BulkCaseSyncProgress) => void;
}

interface RunBulkSyncTrackedCasesResult {
  run: BulkSyncRun;
  result: BulkCaseSyncResult;
}

const bulkSyncRunRows: BulkSyncRunRow[] = [];
const STALE_RUNNING_THRESHOLD_MS = 90 * 60 * 1000;

function generateId(prefix: string) {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return `${prefix}-${crypto.randomUUID()}`;
  }

  return `${prefix}-${Math.random().toString(36).slice(2, 10)}`;
}

async function requireLiveUserId() {
  const session = await getSupabaseSession();

  if (!session) {
    throw new Error("Necesitas iniciar sesión para correr una sincronización SAE.");
  }

  return session.user.id;
}

function getLatestDemoBulkSyncRunRow() {
  return bulkSyncRunRows
    .slice()
    .sort((left, right) => compareDatesDesc(left.started_at, right.started_at))[0] ?? null;
}

async function getLatestLiveBulkSyncRunRow(userId: string) {
  if (!supabaseClient) {
    return null;
  }

  const { data, error } = await supabaseClient
    .from("bulk_sync_runs")
    .select("*")
    .eq("owner_user_id", userId)
    .eq("provider", "sae")
    .order("started_at", { ascending: false })
    .limit(1)
    .maybeSingle();

  if (error) {
    logSupabaseReadFailure("bulk_sync_runs/latest", error.message);
    return null;
  }

  return (data as BulkSyncRunRow | null) ?? null;
}

async function getRunningLiveBulkSyncRunRow(userId: string) {
  if (!supabaseClient) {
    return null;
  }

  const { data, error } = await supabaseClient
    .from("bulk_sync_runs")
    .select("*")
    .eq("owner_user_id", userId)
    .eq("provider", "sae")
    .eq("status", "running")
    .order("started_at", { ascending: false })
    .limit(1)
    .maybeSingle();

  if (error) {
    logSupabaseReadFailure("bulk_sync_runs/running", error.message);
    return null;
  }

  return (data as BulkSyncRunRow | null) ?? null;
}

async function markRunningRunAsFailed(runId: string, reason: string) {
  if (!supabaseClient) {
    return null;
  }

  const finishedAt = new Date().toISOString();
  const { data, error } = await supabaseClient
    .from("bulk_sync_runs")
    .update({
      status: "failed",
      finished_at: finishedAt,
      raw_meta: {
        source: "frontend",
        staleRecovery: true,
        staleReason: reason,
        recoveredAt: finishedAt
      },
      failures: [
        {
          trackedCaseId: "stale-lock",
          caseNumber: "SAE",
          caption: "Corrida global recuperada",
          message: reason
        }
      ],
      processed_cases: 0,
      cases_with_news: 0,
      total_movements_read: 0,
      total_new_movements: 0,
      total_duplicate_movements: 0
    })
    .eq("id", runId)
    .select("*")
    .single();

  if (error) {
    logSupabaseReadFailure("bulk_sync_runs/mark_failed", error.message);
    return null;
  }

  const patched = data as BulkSyncRunRow;
  patched.raw_meta = {
    ...(patched.raw_meta ?? {}),
    staleRecovery: true,
    staleReason: reason
  };
  return patched;
}

async function createLiveBulkSyncRun(userId: string, triggerType: BulkSyncTriggerType) {
  if (!supabaseClient) {
    throw new Error("Supabase no está disponible para persistir la corrida global.");
  }

  const runningRow = await getRunningLiveBulkSyncRunRow(userId);

  if (runningRow) {
    const ageMs = Date.now() - new Date(runningRow.started_at).getTime();

    if (ageMs > STALE_RUNNING_THRESHOLD_MS) {
      await markRunningRunAsFailed(
        runningRow.id,
        "Se liberó un lock de corrida global que quedó abierto demasiado tiempo."
      );
    } else {
      throw new Error(
        "Ya hay una sincronización SAE en curso. Esperá a que termine antes de iniciar otra."
      );
    }
  }

  const startedAt = new Date().toISOString();
  const { data, error } = await supabaseClient
    .from("bulk_sync_runs")
    .insert({
      owner_user_id: userId,
      provider: "sae",
      trigger_type: triggerType,
      status: "running",
      started_at: startedAt,
      processed_cases: 0,
      cases_with_news: 0,
      total_movements_read: 0,
      total_new_movements: 0,
      total_duplicate_movements: 0,
      failures: [],
      raw_meta: {
        source: "frontend",
        triggerType
      }
    })
    .select("*")
    .single();

  if (error) {
    const normalizedMessage = error.message.toLowerCase();

    if (
      normalizedMessage.includes("uniq_bulk_sync_runs_owner_running") ||
      normalizedMessage.includes("duplicate key")
    ) {
      throw new Error(
        "Ya hay una sincronización SAE en curso. Esperá a que termine antes de iniciar otra."
      );
    }

    throw new Error(`No pudimos crear la corrida global SAE: ${error.message}`);
  }

  return data as BulkSyncRunRow;
}

async function updateLiveBulkSyncRun(
  runId: string,
  triggerType: BulkSyncTriggerType,
  result: BulkCaseSyncResult
) {
  if (!supabaseClient) {
    throw new Error("Supabase no está disponible para actualizar la corrida global.");
  }

  const { data, error } = await supabaseClient
    .from("bulk_sync_runs")
    .update({
      status: result.status,
      finished_at: result.syncedAt,
      processed_cases: result.processedCases,
      cases_with_news: result.casesWithNews,
      total_movements_read: result.totalMovementsRead,
      total_new_movements: result.totalNewMovements,
      total_duplicate_movements: result.totalDuplicateMovements,
      failures: result.failures,
      raw_meta: {
        source: "frontend",
        triggerType,
        successfulCases: result.successfulCases,
        failedCases: result.failedCases,
        totalCases: result.totalCases
      }
    })
    .eq("id", runId)
    .select("*")
    .single();

  if (error) {
    throw new Error(`No pudimos cerrar la corrida global SAE: ${error.message}`);
  }

  return data as BulkSyncRunRow;
}

async function failLiveBulkSyncRun(runId: string, triggerType: BulkSyncTriggerType, error: Error) {
  if (!supabaseClient) {
    return null;
  }

  const finishedAt = new Date().toISOString();
  const { data, error: updateError } = await supabaseClient
    .from("bulk_sync_runs")
    .update({
      status: "failed",
      finished_at: finishedAt,
      processed_cases: 0,
      cases_with_news: 0,
      total_movements_read: 0,
      total_new_movements: 0,
      total_duplicate_movements: 0,
      failures: [],
      raw_meta: {
        source: "frontend",
        triggerType,
        fatalError: error.message
      }
    })
    .eq("id", runId)
    .select("*")
    .single();

  if (updateError) {
    logSupabaseReadFailure("bulk_sync_runs/fail", updateError.message);
    return null;
  }

  return data as BulkSyncRunRow;
}

export async function getLatestBulkSyncRun() {
  const mode = await getWorkspaceDataMode();

  if (mode === "demo") {
    const row = getLatestDemoBulkSyncRunRow();
    return resolveQueryResult(row ? mapBulkSyncRun(row) : null, "demo", 140);
  }

  const userId = await requireLiveUserId();
  const row = await getLatestLiveBulkSyncRunRow(userId);
  return row ? mapBulkSyncRun(row) : null;
}

export async function runBulkSyncTrackedCases({
  triggerType,
  onProgress
}: RunBulkSyncTrackedCasesInput): Promise<RunBulkSyncTrackedCasesResult> {
  const mode = await getWorkspaceDataMode();

  if (mode === "demo") {
    const result = await syncAllTrackedCases({
      onProgress,
      bulkSyncRunId: undefined
    });
    const row: BulkSyncRunRow = {
      id: generateId("bulk-sync"),
      owner_user_id: "user-1",
      provider: "sae",
      trigger_type: triggerType,
      status: result.status,
      started_at: result.syncedAt,
      finished_at: result.syncedAt,
      processed_cases: result.processedCases,
      cases_with_news: result.casesWithNews,
      total_movements_read: result.totalMovementsRead,
      total_new_movements: result.totalNewMovements,
      total_duplicate_movements: result.totalDuplicateMovements,
      failures: result.failures,
      raw_meta: {
        source: "demo",
        triggerType
      },
      created_at: result.syncedAt
    };

    bulkSyncRunRows.unshift(row);

    return resolveQueryResult(
      {
        run: mapBulkSyncRun(row),
        result
      },
      "demo",
      120
    );
  }

  const userId = await requireLiveUserId();
  const runRow = await createLiveBulkSyncRun(userId, triggerType);

  try {
    const result = await syncAllTrackedCases({
      onProgress,
      bulkSyncRunId: runRow.id
    });
    const updatedRunRow = await updateLiveBulkSyncRun(runRow.id, triggerType, result);

    return {
      run: mapBulkSyncRun(updatedRunRow),
      result
    };
  } catch (error) {
    await failLiveBulkSyncRun(
      runRow.id,
      triggerType,
      error instanceof Error ? error : new Error("Falló la corrida global SAE.")
    );

    throw error;
  }
}
