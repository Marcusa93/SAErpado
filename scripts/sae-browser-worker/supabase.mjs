import { createClient } from "@supabase/supabase-js";

import { BrowserConnectorError } from "./errors.mjs";

const CASE_DOCUMENTS_STORAGE_BUCKET =
  process.env.SAE_DOCUMENTS_STORAGE_BUCKET?.trim() || "case-documents";

function resolveSupabaseEnv() {
  const url = process.env.SUPABASE_URL ?? process.env.VITE_SUPABASE_URL;
  const publishableKey =
    process.env.SUPABASE_PUBLISHABLE_KEY ?? process.env.VITE_SUPABASE_PUBLISHABLE_KEY;

  if (!url || !publishableKey) {
    throw new BrowserConnectorError(
      "SAE_BROWSER_SUPABASE_ENV_MISSING",
      "browser-worker/supabase",
      "Faltan variables de entorno de Supabase para el worker browser.",
      "Definí SUPABASE_URL y SUPABASE_PUBLISHABLE_KEY o sus equivalentes VITE_* en .env.local.",
      500
    );
  }

  return {
    url,
    publishableKey
  };
}

export function decodeIntegrationSecret(secret) {
  return Buffer.from(secret, "base64").toString("utf8");
}

export function createUserSupabaseClient(accessToken) {
  const { url, publishableKey } = resolveSupabaseEnv();

  return createClient(url, publishableKey, {
    auth: {
      autoRefreshToken: false,
      persistSession: false
    },
    global: {
      headers: {
        Authorization: `Bearer ${accessToken}`
      }
    }
  });
}

function sanitizeStorageSegment(value, fallback = "documento") {
  if (typeof value !== "string" || !value.trim()) {
    return fallback;
  }

  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-zA-Z0-9._-]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 120) || fallback;
}

export function buildCaseDocumentStoragePath({
  userId,
  trackedCaseId,
  documentId,
  fileName
}) {
  const safeFileName = sanitizeStorageSegment(fileName, `${documentId}.pdf`);
  return `${userId}/${trackedCaseId}/${documentId}/${safeFileName}`;
}

export async function resolveUserContext(accessToken) {
  const client = createUserSupabaseClient(accessToken);
  const { data, error } = await client.auth.getUser(accessToken);

  if (error || !data.user) {
    throw new BrowserConnectorError(
      "SAE_BROWSER_AUTH_REQUIRED",
      "browser-worker/auth",
      "El BrowserConnector necesita una sesión válida de la app.",
      "La sesión de Supabase expiró o el worker recibió un JWT inválido.",
      401,
      {
        reason: error?.message
      }
    );
  }

  return {
    client,
    user: data.user
  };
}

export async function getIntegrationAccount(client) {
  const { data, error } = await client
    .from("integration_accounts")
    .select("*")
    .eq("provider", "sae")
    .order("updated_at", { ascending: false })
    .limit(1)
    .maybeSingle();

  if (error) {
    throw new BrowserConnectorError(
      "SAE_BROWSER_ACCOUNT_READ_ERROR",
      "browser-worker/integration-account",
      "No pudimos leer la integración SAE desde Supabase.",
      "La sesión no tiene acceso a integration_accounts o la consulta falló por RLS.",
      500,
      {
        reason: error.message
      }
    );
  }

  if (!data) {
    throw new BrowserConnectorError(
      "SAE_BROWSER_ACCOUNT_MISSING",
      "browser-worker/integration-account",
      "No hay una cuenta SAE configurada para esta sesión.",
      "Guardá credenciales en Configuración > Integraciones antes de usar el BrowserConnector.",
      400
    );
  }

  return data;
}

export async function getTrackedCase(client, trackedCaseId) {
  if (!trackedCaseId) {
    return null;
  }

  const { data, error } = await client
    .from("tracked_cases")
    .select("*")
    .eq("id", trackedCaseId)
    .maybeSingle();

  if (error) {
    throw new BrowserConnectorError(
      "SAE_BROWSER_TRACKED_CASE_READ_ERROR",
      "browser-worker/tracked-case",
      "No pudimos leer el expediente a vincular desde Supabase.",
      "La sesión no ve tracked_cases o el expediente no es accesible por RLS.",
      500,
      {
        trackedCaseId,
        reason: error.message
      }
    );
  }

  if (!data) {
    throw new BrowserConnectorError(
      "SAE_BROWSER_TRACKED_CASE_NOT_FOUND",
      "browser-worker/tracked-case",
      "El expediente que intentás vincular no existe para esta sesión.",
      "El `trackedCaseId` no pertenece al usuario autenticado o fue eliminado.",
      404,
      {
        trackedCaseId
      }
    );
  }

  return data;
}

export async function getCaseDocument(client, documentId, trackedCaseId = null) {
  let query = client.from("case_documents").select("*").eq("id", documentId);

  if (trackedCaseId) {
    query = query.eq("tracked_case_id", trackedCaseId);
  }

  const { data, error } = await query.maybeSingle();

  if (error) {
    throw new BrowserConnectorError(
      "SAE_BROWSER_DOCUMENT_READ_ERROR",
      "browser-worker/document",
      "No pudimos leer el documento solicitado desde Supabase.",
      "La sesión no ve case_documents o la consulta falló por RLS.",
      500,
      {
        documentId,
        trackedCaseId,
        reason: error.message
      }
    );
  }

  if (!data) {
    throw new BrowserConnectorError(
      "SAE_BROWSER_DOCUMENT_NOT_FOUND",
      "browser-worker/document",
      "El documento solicitado no existe para esta sesión.",
      "El `documentId` no pertenece al usuario autenticado o todavía no fue sembrado por la sync SAE.",
      404,
      {
        documentId,
        trackedCaseId
      }
    );
  }

  return data;
}

export async function getCaseDraftContext(client, trackedCaseId) {
  const trackedCase = await getTrackedCase(client, trackedCaseId);
  const [movementsResult, partiesResult, tasksResult, documentsResult] = await Promise.all([
    client
      .from("case_movements")
      .select(
        "id, tracked_case_id, movement_date, title, body, movement_type, detected_at, is_reviewed, review_status"
      )
      .eq("tracked_case_id", trackedCaseId)
      .order("movement_date", { ascending: false })
      .order("detected_at", { ascending: false })
      .order("created_at", { ascending: false })
      .limit(12),
    client
      .from("case_parties")
      .select("id, tracked_case_id, role, name")
      .eq("tracked_case_id", trackedCaseId)
      .order("created_at", { ascending: true })
      .limit(8),
    client
      .from("case_tasks")
      .select(
        "id, tracked_case_id, related_movement_id, title, description, status, priority, due_at"
      )
      .eq("tracked_case_id", trackedCaseId)
      .order("due_at", { ascending: true, nullsFirst: false })
      .order("created_at", { ascending: false })
      .limit(8),
    client
      .from("case_documents")
      .select(
        "id, tracked_case_id, related_movement_id, name, document_type, mime_type, has_binary_available, source_label, detected_at, created_at"
      )
      .eq("tracked_case_id", trackedCaseId)
      .order("detected_at", { ascending: false })
      .order("created_at", { ascending: false })
      .limit(8)
  ]);

  if (movementsResult.error) {
    throw new BrowserConnectorError(
      "LEGAL_DRAFT_MOVEMENTS_READ_ERROR",
      "browser-worker/legal-draft",
      "No pudimos leer actuaciones del expediente para generar el borrador.",
      "La sesión no tiene acceso a case_movements o la consulta falló por RLS.",
      500,
      {
        trackedCaseId,
        reason: movementsResult.error.message
      }
    );
  }

  if (partiesResult.error) {
    throw new BrowserConnectorError(
      "LEGAL_DRAFT_PARTIES_READ_ERROR",
      "browser-worker/legal-draft",
      "No pudimos leer las partes del expediente para generar el borrador.",
      "La sesión no tiene acceso a case_parties o la consulta falló por RLS.",
      500,
      {
        trackedCaseId,
        reason: partiesResult.error.message
      }
    );
  }

  if (tasksResult.error) {
    throw new BrowserConnectorError(
      "LEGAL_DRAFT_TASKS_READ_ERROR",
      "browser-worker/legal-draft",
      "No pudimos leer las tareas del expediente para generar el borrador.",
      "La sesión no tiene acceso a case_tasks o la consulta falló por RLS.",
      500,
      {
        trackedCaseId,
        reason: tasksResult.error.message
      }
    );
  }

  if (documentsResult.error) {
    throw new BrowserConnectorError(
      "LEGAL_DRAFT_DOCUMENTS_READ_ERROR",
      "browser-worker/legal-draft",
      "No pudimos leer los documentos del expediente para generar el borrador.",
      "La sesión no tiene acceso a case_documents o la consulta falló por RLS.",
      500,
      {
        trackedCaseId,
        reason: documentsResult.error.message
      }
    );
  }

  return {
    trackedCase,
    movements: movementsResult.data ?? [],
    parties: partiesResult.data ?? [],
    tasks: tasksResult.data ?? [],
    documents: documentsResult.data ?? []
  };
}

export async function listOpenCaseTasks(client, trackedCaseId) {
  const { data, error } = await client
    .from("case_tasks")
    .select("id, title, status, related_movement_id, metadata")
    .eq("tracked_case_id", trackedCaseId)
    .in("status", ["pendiente", "en_progreso"]);

  if (error) {
    throw new Error(`No pudimos leer tareas activas del expediente: ${error.message}`);
  }

  return (data ?? []).map((row) => ({
    id: row.id,
    title: row.title,
    status: row.status,
    relatedMovementId: row.related_movement_id ?? undefined,
    metadata:
      row.metadata && typeof row.metadata === "object" && !Array.isArray(row.metadata)
        ? row.metadata
        : {}
  }));
}

export async function updateIntegrationAccount(client, accountId, patch) {
  const { error } = await client
    .from("integration_accounts")
    .update(patch)
    .eq("id", accountId);

  if (error) {
    console.error("[sae-browser-worker] no pudimos actualizar integration_accounts", {
      accountId,
      error: error.message
    });
  }
}

export async function updateCaseDocument(client, documentId, patch) {
  const { error } = await client
    .from("case_documents")
    .update(patch)
    .eq("id", documentId);

  if (error) {
    console.error("[sae-browser-worker] no pudimos actualizar case_documents", {
      documentId,
      error: error.message,
      patch
    });
  }
}

export async function cacheCaseDocumentBinary(
  client,
  {
    userId,
    trackedCaseId,
    documentId,
    fileName,
    mimeType,
    body
  }
) {
  const storagePath = buildCaseDocumentStoragePath({
    userId,
    trackedCaseId,
    documentId,
    fileName
  });

  const { error } = await client.storage
    .from(CASE_DOCUMENTS_STORAGE_BUCKET)
    .upload(storagePath, body, {
      contentType: mimeType,
      cacheControl: "3600",
      upsert: true
    });

  if (error) {
    throw new BrowserConnectorError(
      "SAE_BROWSER_DOCUMENT_CACHE_WRITE_ERROR",
      "browser-document/cache",
      "No pudimos guardar el documento en el cache interno.",
      "Supabase Storage rechazó la subida o el bucket/políticas todavía no están listos.",
      500,
      {
        bucket: CASE_DOCUMENTS_STORAGE_BUCKET,
        storagePath,
        reason: error.message
      }
    );
  }

  return {
    bucket: CASE_DOCUMENTS_STORAGE_BUCKET,
    path: storagePath
  };
}

export async function insertSyncLog(client, payload) {
  const { data, error } = await client
    .from("sync_logs")
    .insert(payload)
    .select("id")
    .single();

  if (error) {
    console.error("[sae-browser-worker] no pudimos insertar sync_logs", {
      error: error.message,
      payload
    });

    return null;
  }

  return data?.id ?? null;
}

export async function updateSyncLog(client, logId, patch) {
  if (!logId) {
    return null;
  }

  const { error } = await client
    .from("sync_logs")
    .update(patch)
    .eq("id", logId);

  if (error) {
    console.error("[sae-browser-worker] no pudimos actualizar sync_logs", {
      logId,
      error: error.message,
      patch
    });

    return null;
  }

  return logId;
}

async function archiveSupersededOperationalSuggestions(
  client,
  trackedCaseId,
  activeFingerprints,
  refreshExisting
) {
  if (!refreshExisting) {
    return 0;
  }

  const { data: pendingRows, error } = await client
    .from("operational_action_suggestions")
    .select("id, fingerprint, raw_payload")
    .eq("tracked_case_id", trackedCaseId)
    .eq("source", "ai_brief")
    .eq("status", "pending_review");

  if (error) {
    throw new Error(
      `No pudimos revisar propuestas operativas pendientes: ${error.message}`
    );
  }

  const rowsToArchive = (pendingRows ?? []).filter(
    (row) => typeof row.id === "string" && !activeFingerprints.has(row.fingerprint)
  );

  if (!rowsToArchive.length) {
    return 0;
  }

  const now = new Date().toISOString();

  for (const row of rowsToArchive) {
    const currentPayload =
      row.raw_payload && typeof row.raw_payload === "object" && !Array.isArray(row.raw_payload)
        ? row.raw_payload
        : {};

    const { error: updateError } = await client
      .from("operational_action_suggestions")
      .update({
        status: "dismissed",
        reviewed_at: now,
        raw_payload: {
          ...currentPayload,
          systemDisposition: "superseded_by_latest_sync",
          supersededAt: now
        }
      })
      .eq("id", row.id);

    if (updateError) {
      throw new Error(
        `No pudimos retirar propuestas operativas superadas: ${updateError.message}`
      );
    }
  }

  return rowsToArchive.length;
}

export async function insertOperationalActionSuggestions(
  client,
  trackedCaseId,
  suggestions,
  options = {}
) {
  const refreshExisting = options?.refreshExisting === true;

  if (!Array.isArray(suggestions) || !suggestions.length) {
    const archivedSuggestions = await archiveSupersededOperationalSuggestions(
      client,
      trackedCaseId,
      new Set(),
      refreshExisting
    );

    return {
      newSuggestions: 0,
      duplicateSuggestions: 0,
      refreshedSuggestions: 0,
      archivedSuggestions
    };
  }

  const fingerprints = suggestions.map((suggestion) => suggestion.fingerprint);
  const { data: existingRows, error: existingError } = await client
    .from("operational_action_suggestions")
    .select("id, fingerprint, status")
    .eq("tracked_case_id", trackedCaseId)
    .in("fingerprint", fingerprints);

  if (existingError) {
    throw new Error(
      `No pudimos verificar propuestas operativas existentes: ${existingError.message}`
    );
  }

  const existingByFingerprint = new Map(
    (existingRows ?? [])
      .filter((row) => typeof row.fingerprint === "string" && typeof row.id === "string")
      .map((row) => [row.fingerprint, row])
  );

  const rowsToInsert = suggestions.filter(
    (suggestion) => !existingByFingerprint.has(suggestion.fingerprint)
  );
  const rowsToRefresh = suggestions
    .map((suggestion) => ({
      suggestion,
      existing: existingByFingerprint.get(suggestion.fingerprint)
    }))
    .filter(
      ({ existing }) =>
        existing &&
        (existing.status === "pending_review" || existing.status === "accepted")
    );

  if (!rowsToInsert.length && !rowsToRefresh.length) {
    return {
      newSuggestions: 0,
      duplicateSuggestions: suggestions.length,
      refreshedSuggestions: 0
    };
  }

  if (rowsToInsert.length) {
    const { error } = await client
      .from("operational_action_suggestions")
      .insert(rowsToInsert);

    if (error) {
      throw new Error(`No pudimos guardar propuestas operativas: ${error.message}`);
    }
  }

  for (const { suggestion, existing } of rowsToRefresh) {
    const { error: updateError } = await client
      .from("operational_action_suggestions")
      .update({
        related_movement_id: suggestion.related_movement_id ?? null,
        source_sync_log_id: suggestion.source_sync_log_id,
        reason: suggestion.reason,
        title: suggestion.title,
        description: suggestion.description,
        priority: suggestion.priority,
        suggested_for: suggestion.suggested_for,
        raw_payload: suggestion.raw_payload
      })
      .eq("id", existing.id);

    if (updateError) {
      throw new Error(`No pudimos refrescar propuestas operativas: ${updateError.message}`);
    }
  }

  const archivedSuggestions = await archiveSupersededOperationalSuggestions(
    client,
    trackedCaseId,
    new Set(suggestions.map((suggestion) => suggestion.fingerprint)),
    refreshExisting
  );

  return {
    newSuggestions: rowsToInsert.length,
    duplicateSuggestions: suggestions.length - rowsToInsert.length,
    refreshedSuggestions: rowsToRefresh.length,
    archivedSuggestions
  };
}

async function autoResolveOperationalEvents(
  client,
  ownerUserId,
  trackedCaseId,
  activeDedupeKeys,
  refreshExisting
) {
  if (!refreshExisting) {
    return 0;
  }

  const { data: activeRows, error } = await client
    .from("operational_events")
    .select("id, dedupe_key, metadata")
    .eq("owner_user_id", ownerUserId)
    .eq("tracked_case_id", trackedCaseId)
    .in("status", ["new", "in_review", "accepted"]);

  if (error) {
    throw new Error(`No pudimos revisar eventos operativos activos: ${error.message}`);
  }

  const rowsToResolve = (activeRows ?? []).filter(
    (row) => typeof row.id === "string" && !activeDedupeKeys.has(row.dedupe_key)
  );

  if (!rowsToResolve.length) {
    return 0;
  }

  const resolvedAt = new Date().toISOString();

  for (const row of rowsToResolve) {
    const currentMetadata =
      row.metadata && typeof row.metadata === "object" && !Array.isArray(row.metadata)
        ? row.metadata
        : {};

    const { error: updateError } = await client
      .from("operational_events")
      .update({
        status: "auto_resolved",
        dismissed_reason: "superseded_by_latest_sync",
        metadata: {
          ...currentMetadata,
          autoResolvedAt: resolvedAt,
          systemDisposition: "superseded_by_latest_sync"
        }
      })
      .eq("id", row.id);

    if (updateError) {
      throw new Error(`No pudimos cerrar eventos obsoletos: ${updateError.message}`);
    }
  }

  return rowsToResolve.length;
}

export async function upsertOperationalEvents(
  client,
  ownerUserId,
  trackedCaseId,
  events,
  options = {}
) {
  const refreshExisting = options?.refreshExisting === true;

  if (!Array.isArray(events) || !events.length) {
    const autoResolved = await autoResolveOperationalEvents(
      client,
      ownerUserId,
      trackedCaseId,
      new Set(),
      refreshExisting
    );

    return {
      newEvents: 0,
      duplicateEvents: 0,
      refreshedEvents: 0,
      autoResolvedEvents: autoResolved
    };
  }

  const dedupeKeys = events.map((event) => event.dedupe_key);
  const { data: existingRows, error: existingError } = await client
    .from("operational_events")
    .select("id, dedupe_key, status")
    .eq("owner_user_id", ownerUserId)
    .in("dedupe_key", dedupeKeys);

  if (existingError) {
    throw new Error(`No pudimos verificar eventos operativos existentes: ${existingError.message}`);
  }

  const existingByDedupeKey = new Map(
    (existingRows ?? [])
      .filter((row) => typeof row.id === "string" && typeof row.dedupe_key === "string")
      .map((row) => [row.dedupe_key, row])
  );

  const rowsToInsert = events.filter((event) => !existingByDedupeKey.has(event.dedupe_key));
  const rowsToRefresh = events
    .map((event) => ({
      event,
      existing: existingByDedupeKey.get(event.dedupe_key)
    }))
    .filter(
      ({ existing }) =>
        existing &&
        (existing.status === "new" ||
          existing.status === "in_review" ||
          existing.status === "accepted")
    );

  if (rowsToInsert.length) {
    const { error: insertError } = await client.from("operational_events").insert(rowsToInsert);

    if (insertError) {
      throw new Error(`No pudimos guardar eventos operativos: ${insertError.message}`);
    }
  }

  for (const { event, existing } of rowsToRefresh) {
    const { error: updateError } = await client
      .from("operational_events")
      .update({
        source_type: event.source_type,
        source_movement_id: event.source_movement_id ?? null,
        source_document_id: event.source_document_id ?? null,
        related_movement_id: event.related_movement_id ?? null,
        title: event.title,
        summary: event.summary,
        why_it_matters: event.why_it_matters,
        suggested_action: event.suggested_action,
        urgency: event.urgency,
        attention_score: event.attention_score,
        ai_generated: event.ai_generated,
        metadata: event.metadata
      })
      .eq("id", existing.id);

    if (updateError) {
      throw new Error(`No pudimos refrescar eventos operativos: ${updateError.message}`);
    }
  }

  const autoResolvedEvents = await autoResolveOperationalEvents(
    client,
    ownerUserId,
    trackedCaseId,
    new Set(events.map((event) => event.dedupe_key)),
    refreshExisting
  );

  return {
    newEvents: rowsToInsert.length,
    duplicateEvents: events.length - rowsToInsert.length,
    refreshedEvents: rowsToRefresh.length,
    autoResolvedEvents
  };
}
