import {
  operationalActionSuggestionRows,
  operationalEventRows
} from "@/services/api/mock-data";
import { mapOperationalActionSuggestion } from "@/services/mappers/caseMappers";
import type {
  CreateCaseTaskInput,
  OperationalActionSuggestion
} from "@/types/domain";
import type { OperationalActionSuggestionRow, OperationalEventRow } from "@/types/api";

import { getSupabaseSession, supabaseClient } from "./client";
import { createCaseTask } from "./cases";
import { getWorkspaceDataMode, listSupabaseRows, resolveQueryResult } from "./runtime";

export interface OperationalSuggestionFiltersInput {
  trackedCaseId?: string;
  runId?: string;
}

function updateMockSuggestionRow(
  suggestionId: string,
  patch: Partial<OperationalActionSuggestionRow>
): OperationalActionSuggestion {
  const row = operationalActionSuggestionRows.find((entry) => entry.id === suggestionId);

  if (!row) {
    throw new Error("No encontramos la propuesta operativa seleccionada.");
  }

  Object.assign(row, patch, {
    updated_at: new Date().toISOString()
  });

  return mapOperationalActionSuggestion(row);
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

function suggestionMatchesEventRow(
  suggestion: OperationalActionSuggestion,
  row: Pick<OperationalEventRow, "related_movement_id" | "title" | "metadata">
) {
  const suggestionTemplateKey = readTemplateKeyFromRecord(suggestion.rawPayload);
  const eventTemplateKey =
    row.metadata && typeof row.metadata === "object" && !Array.isArray(row.metadata)
      ? readTemplateKeyFromRecord(row.metadata)
      : undefined;
  const sameMovement = (suggestion.relatedMovementId ?? null) === (row.related_movement_id ?? null);
  const sameTitle = normalizeText(suggestion.title) === normalizeText(row.title);
  const eventFingerprint =
    row.metadata &&
    typeof row.metadata === "object" &&
    !Array.isArray(row.metadata) &&
    typeof row.metadata.taskTemplateFingerprint === "string"
      ? row.metadata.taskTemplateFingerprint
      : undefined;

  return (
    sameMovement &&
    ((eventFingerprint && eventFingerprint === suggestion.fingerprint) ||
      (suggestionTemplateKey &&
        eventTemplateKey &&
        suggestionTemplateKey === eventTemplateKey &&
        sameTitle))
  );
}

function syncMatchingMockEventsForSuggestion(
  suggestion: OperationalActionSuggestion,
  patch: Partial<OperationalEventRow>
) {
  for (const row of operationalEventRows) {
    if (row.tracked_case_id !== suggestion.trackedCaseId || row.event_type !== "task_suggestion") {
      continue;
    }

    if (!suggestionMatchesEventRow(suggestion, row)) {
      continue;
    }

    Object.assign(row, patch, {
      updated_at: new Date().toISOString()
    });
  }
}

async function syncMatchingEventsForSuggestion(
  suggestion: OperationalActionSuggestion,
  patch: Partial<OperationalEventRow>
) {
  if (!supabaseClient) {
    return;
  }

  let query = supabaseClient
    .from("operational_events")
    .select("id, related_movement_id, title, metadata")
    .eq("tracked_case_id", suggestion.trackedCaseId)
    .eq("event_type", "task_suggestion")
    .in("status", ["new", "in_review", "accepted"]);

  query =
    suggestion.relatedMovementId != null
      ? query.eq("related_movement_id", suggestion.relatedMovementId)
      : query.is("related_movement_id", null);

  const { data, error } = await query;

  if (error) {
    throw new Error(
      `No pudimos sincronizar la señal asociada a la propuesta: ${error.message}`
    );
  }

  const matchingIds = (data ?? [])
    .filter((row) =>
      suggestionMatchesEventRow(suggestion, row as Pick<
        OperationalEventRow,
        "related_movement_id" | "title" | "metadata"
      >)
    )
    .map((row) => row.id);

  if (!matchingIds.length) {
    return;
  }

  const { error: updateError } = await supabaseClient
    .from("operational_events")
    .update(patch)
    .in("id", matchingIds);

  if (updateError) {
    throw new Error(
      `No pudimos actualizar la señal asociada a la propuesta: ${updateError.message}`
    );
  }
}

export async function getOperationalSuggestions(
  filters: OperationalSuggestionFiltersInput = {}
) {
  const mode = await getWorkspaceDataMode();

  if (mode === "live" && supabaseClient) {
    const query = supabaseClient
      .from("operational_action_suggestions")
      .select("*")
      .order("created_at", { ascending: false });

    if (filters.trackedCaseId) {
      query.eq("tracked_case_id", filters.trackedCaseId);
    }

    if (filters.runId) {
      query.eq("source_sync_log_id", filters.runId);
    }

    const rows = await listSupabaseRows<OperationalActionSuggestionRow>(
      query,
      "operational-suggestions/list"
    );

    return rows.map(mapOperationalActionSuggestion);
  }

  const filteredRows = operationalActionSuggestionRows.filter((row) => {
    const matchesCase = filters.trackedCaseId
      ? row.tracked_case_id === filters.trackedCaseId
      : true;
    const matchesRun = filters.runId ? row.source_sync_log_id === filters.runId : true;

    return matchesCase && matchesRun;
  });

  return resolveQueryResult(filteredRows.map(mapOperationalActionSuggestion), "demo", 90);
}

export async function dismissOperationalSuggestion(suggestionId: string) {
  const mode = await getWorkspaceDataMode();
  const reviewedAt = new Date().toISOString();

  if (mode === "demo") {
    const suggestion = updateMockSuggestionRow(suggestionId, {
      status: "dismissed",
      reviewed_at: reviewedAt
    });
    syncMatchingMockEventsForSuggestion(suggestion, {
      status: "dismissed",
      reviewed_at: reviewedAt,
      dismissed_reason: "descartado_manualmente"
    });

    return resolveQueryResult(suggestion, "demo", 90);
  }

  if (!supabaseClient) {
    throw new Error("Supabase no está disponible para descartar propuestas.");
  }

  const session = await getSupabaseSession();

  if (!session) {
    throw new Error("Iniciá sesión para revisar propuestas operativas.");
  }

  const { data: currentRow, error: currentError } = await supabaseClient
    .from("operational_action_suggestions")
    .select("*")
    .eq("id", suggestionId)
    .single();

  if (currentError) {
    throw new Error(`No pudimos leer la propuesta operativa: ${currentError.message}`);
  }

  const { data, error } = await supabaseClient
    .from("operational_action_suggestions")
    .update({
      status: "dismissed",
      reviewed_at: reviewedAt,
      reviewed_by: session.user.id
    })
    .eq("id", suggestionId)
    .select("*")
    .single();

  if (error) {
    throw new Error(`No pudimos descartar la propuesta: ${error.message}`);
  }

  const suggestion = mapOperationalActionSuggestion(data as OperationalActionSuggestionRow);
  await syncMatchingEventsForSuggestion(
    mapOperationalActionSuggestion(currentRow as OperationalActionSuggestionRow),
    {
      status: "dismissed",
      reviewed_at: reviewedAt,
      reviewed_by: session.user.id,
      dismissed_reason: "descartado_manualmente"
    }
  );

  return suggestion;
}

export async function acceptOperationalSuggestion(suggestionId: string) {
  const mode = await getWorkspaceDataMode();
  const reviewedAt = new Date().toISOString();

  if (mode === "demo") {
    const suggestion = updateMockSuggestionRow(suggestionId, {
      status: "accepted",
      reviewed_at: reviewedAt
    });
    syncMatchingMockEventsForSuggestion(suggestion, {
      status: "accepted",
      reviewed_at: reviewedAt
    });

    return resolveQueryResult(suggestion, "demo", 90);
  }

  if (!supabaseClient) {
    throw new Error("Supabase no está disponible para aceptar propuestas.");
  }

  const session = await getSupabaseSession();

  if (!session) {
    throw new Error("Iniciá sesión para revisar propuestas operativas.");
  }

  const { data: currentRow, error: currentError } = await supabaseClient
    .from("operational_action_suggestions")
    .select("*")
    .eq("id", suggestionId)
    .single();

  if (currentError) {
    throw new Error(`No pudimos leer la propuesta operativa: ${currentError.message}`);
  }

  const { data, error } = await supabaseClient
    .from("operational_action_suggestions")
    .update({
      status: "accepted",
      reviewed_at: reviewedAt,
      reviewed_by: session.user.id
    })
    .eq("id", suggestionId)
    .select("*")
    .single();

  if (error) {
    throw new Error(`No pudimos aceptar la propuesta: ${error.message}`);
  }

  const suggestion = mapOperationalActionSuggestion(data as OperationalActionSuggestionRow);
  await syncMatchingEventsForSuggestion(
    mapOperationalActionSuggestion(currentRow as OperationalActionSuggestionRow),
    {
      status: "accepted",
      reviewed_at: reviewedAt,
      reviewed_by: session.user.id
    }
  );

  return suggestion;
}

export async function convertOperationalSuggestionToTask(
  suggestion: OperationalActionSuggestion,
  taskInput: CreateCaseTaskInput
) {
  const mode = await getWorkspaceDataMode();
  const reviewedAt = new Date().toISOString();

  if (mode === "demo") {
    if (suggestion.status === "converted_to_task") {
      throw new Error("Esta propuesta ya fue convertida en una tarea real.");
    }

    const task = await createCaseTask(taskInput);
    const updatedSuggestion = updateMockSuggestionRow(suggestion.id, {
      status: "converted_to_task",
      reviewed_at: reviewedAt,
      accepted_task_id: task.id
    });
    syncMatchingMockEventsForSuggestion(updatedSuggestion, {
      status: "converted_to_task",
      reviewed_at: reviewedAt,
      converted_task_id: task.id
    });

    return {
      task,
      suggestion: await resolveQueryResult(updatedSuggestion, "demo", 90)
    };
  }

  if (!supabaseClient) {
    throw new Error("Supabase no está disponible para actualizar la propuesta.");
  }

  const session = await getSupabaseSession();

  if (!session) {
    throw new Error("Iniciá sesión para revisar propuestas operativas.");
  }

  const { data: currentRow, error: currentError } = await supabaseClient
    .from("operational_action_suggestions")
    .select("*")
    .eq("id", suggestion.id)
    .single();

  if (currentError) {
    throw new Error(`No pudimos leer la propuesta operativa: ${currentError.message}`);
  }

  const currentSuggestion = mapOperationalActionSuggestion(
    currentRow as OperationalActionSuggestionRow
  );

  if (currentSuggestion.status === "converted_to_task") {
    throw new Error("Esta propuesta ya fue convertida en una tarea real.");
  }

  if (currentSuggestion.status === "dismissed") {
    throw new Error("Esta propuesta ya fue descartada y no puede convertirse en tarea.");
  }

  const task = await createCaseTask(taskInput);

  const { data, error } = await supabaseClient
    .from("operational_action_suggestions")
    .update({
      status: "converted_to_task",
      reviewed_at: reviewedAt,
      reviewed_by: session.user.id,
      accepted_task_id: task.id
    })
    .eq("id", suggestion.id)
    .select("*")
    .single();

  if (error) {
    throw new Error(`La tarea quedó creada, pero no pudimos actualizar la propuesta: ${error.message}`);
  }

  await syncMatchingEventsForSuggestion(currentSuggestion, {
    status: "converted_to_task",
    reviewed_at: reviewedAt,
    reviewed_by: session.user.id,
    converted_task_id: task.id
  });

  return {
    task,
    suggestion: mapOperationalActionSuggestion(data as OperationalActionSuggestionRow)
  };
}
