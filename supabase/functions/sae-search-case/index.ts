import "jsr:@supabase/functions-js/edge-runtime.d.ts";

import { createClient } from "npm:@supabase/supabase-js@2";

import { corsHeaders } from "../_shared/cors.ts";
import { decodeIntegrationSecret } from "../_shared/integration-secrets.ts";
import {
  authenticateWithSae,
  SaeRequestError,
  searchCaseByNumberWithSae
} from "../_shared/sae-request-connector.ts";

interface IntegrationAccountRow {
  id: string;
  owner_user_id: string | null;
  provider: "sae";
  username: string;
  encrypted_secret: string;
  status: string;
  last_login_at: string | null;
  last_sync_at: string | null;
  last_error: string | null;
  config: Record<string, unknown>;
}

interface SyncLogRow {
  id: string;
}

interface SearchRequestBody {
  caseNumber?: string;
  trackedCaseId?: string;
  jurisdictionHint?: string;
}

interface SaeCaseCandidate {
  externalCaseId: string;
  caseNumber: string;
  caption: string;
  court?: string;
  jurisdiction?: string;
  connectorMode: "request";
  matchReason: string;
  rawPayload: unknown;
}

interface ErrorResponsePayload {
  code: string;
  error: string;
  probableCause?: string;
  scope?: string;
  status?: number;
}

function jsonResponse(status: number, body: unknown) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      ...corsHeaders,
      "Content-Type": "application/json"
    }
  });
}

function buildMatchReason(caseNumber: string, candidateCaseNumber: string) {
  const normalizedInput = caseNumber.trim().toLowerCase();
  const normalizedCandidate = candidateCaseNumber.trim().toLowerCase();

  if (normalizedInput === normalizedCandidate) {
    return "Coincidencia exacta por número en SAE";
  }

  if (normalizedCandidate.includes(normalizedInput)) {
    return "Coincidencia parcial por número en SAE";
  }

  return "Resultado real recuperado desde SAE";
}

async function recordStartedLog(
  supabase: ReturnType<typeof createClient>,
  {
    ownerUserId,
    trackedCaseId,
    connectorMode,
    caseNumber
  }: {
    ownerUserId: string;
    trackedCaseId?: string;
    connectorMode: "request";
    caseNumber: string;
  }
) {
  const startedAt = new Date().toISOString();
  const { data, error } = await supabase
    .from("sync_logs")
    .insert({
      owner_user_id: ownerUserId,
      tracked_case_id: trackedCaseId ?? null,
      provider: "sae",
      connector_mode: connectorMode,
      sync_scope: "case_search",
      status: "started",
      started_at: startedAt,
      finished_at: null,
      items_read: 0,
      new_movements: 0,
      new_notifications: 0,
      new_documents: 0,
      error_message: null,
      raw_meta: {
        caseNumber,
        stage: "starting"
      }
    })
    .select("id")
    .single();

  if (error) {
    console.warn("[sae-search-case] no pudimos crear sync_log inicial", error.message);
    return {
      id: null,
      startedAt
    };
  }

  return {
    id: (data as SyncLogRow).id,
    startedAt
  };
}

async function updateSyncLog(
  supabase: ReturnType<typeof createClient>,
  logId: string | null,
  patch: Record<string, unknown>
) {
  if (!logId) {
    return;
  }

  const { error } = await supabase.from("sync_logs").update(patch).eq("id", logId);

  if (error) {
    console.warn("[sae-search-case] no pudimos actualizar sync_log", error.message);
  }
}

async function updateIntegrationAccount(
  supabase: ReturnType<typeof createClient>,
  accountId: string,
  patch: Record<string, unknown>
) {
  const { error } = await supabase.from("integration_accounts").update(patch).eq("id", accountId);

  if (error) {
    console.warn("[sae-search-case] no pudimos actualizar integration_account", error.message);
  }
}

Deno.serve(async (request) => {
  if (request.method === "OPTIONS") {
    return new Response("ok", {
      headers: corsHeaders
    });
  }

  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  const supabaseAnonKey = Deno.env.get("SUPABASE_ANON_KEY");
  const authorization = request.headers.get("Authorization");

  if (!supabaseUrl || !supabaseAnonKey) {
    return jsonResponse(500, {
      error: "La función SAE no tiene configuradas las variables de Supabase."
    });
  }

  if (!authorization) {
    return jsonResponse(401, {
      error: "Necesitas una sesión autenticada para consultar SAE."
    });
  }

  const supabase = createClient(supabaseUrl, supabaseAnonKey, {
    global: {
      headers: {
        Authorization: authorization
      }
    }
  });

  const {
    data: { user },
    error: userError
  } = await supabase.auth.getUser();

  if (userError || !user) {
    return jsonResponse(401, {
      error: "No pudimos validar la sesión del usuario para consultar SAE."
    });
  }

  console.info("[sae-search-case] request received", {
    userId: user.id
  });

  let body: SearchRequestBody;

  try {
    body = (await request.json()) as SearchRequestBody;
  } catch {
    return jsonResponse(400, {
      error: "El cuerpo del pedido SAE no es JSON válido."
    });
  }

  const caseNumber = body.caseNumber?.trim();

  if (!caseNumber) {
    return jsonResponse(400, {
      error: "Necesitamos el número de expediente para consultar SAE."
    });
  }

  const { data: accountData, error: accountError } = await supabase
    .from("integration_accounts")
    .select("*")
    .eq("owner_user_id", user.id)
    .eq("provider", "sae")
    .order("updated_at", { ascending: false })
    .limit(1)
    .maybeSingle();

  if (accountError) {
    return jsonResponse(500, {
      error: `No pudimos cargar la cuenta SAE: ${accountError.message}`
    });
  }

  if (!accountData) {
    return jsonResponse(404, {
      error: "No encontramos una cuenta SAE activa para este usuario."
    });
  }

  const account = accountData as IntegrationAccountRow;

  if (!account.encrypted_secret?.trim()) {
    return jsonResponse(400, {
      error: "La cuenta SAE no tiene una credencial guardada."
    });
  }

  if (body.trackedCaseId) {
    const { data: trackedCase, error: trackedCaseError } = await supabase
      .from("tracked_cases")
      .select("id")
      .eq("id", body.trackedCaseId)
      .eq("owner_user_id", user.id)
      .maybeSingle();

    if (trackedCaseError) {
      return jsonResponse(500, {
        error: `No pudimos validar el expediente a vincular: ${trackedCaseError.message}`
      });
    }

    if (!trackedCase) {
      return jsonResponse(404, {
        error: "El expediente a vincular no existe o no pertenece a esta sesión."
      });
    }
  }

  const log = await recordStartedLog(supabase, {
    ownerUserId: user.id,
    trackedCaseId: body.trackedCaseId,
    connectorMode: "request",
    caseNumber
  });

  try {
    const password = decodeIntegrationSecret(account.encrypted_secret);
    const session = await authenticateWithSae({
      username: account.username,
      password
    });

    await updateIntegrationAccount(supabase, account.id, {
      status: "active",
      last_login_at: new Date().toISOString(),
      last_error: null
    });

    const searchResult = await searchCaseByNumberWithSae(
      {
        caseNumber,
        jurisdictionHint: body.jurisdictionHint
      },
      session
    );

    const finishedAt = new Date().toISOString();
    const searchStatus = searchResult.results.length ? "found" : "not_found";
    const candidates: SaeCaseCandidate[] = searchResult.results.map((result) => ({
      externalCaseId: result.externalCaseId,
      caseNumber: result.caseNumber,
      caption: result.caption,
      court: result.court,
      jurisdiction: result.jurisdiction,
      connectorMode: "request",
      matchReason: buildMatchReason(caseNumber, result.caseNumber),
      rawPayload: result.sourceSnapshot ?? result
    }));

    await updateIntegrationAccount(supabase, account.id, {
      status: "active",
      last_sync_at: finishedAt,
      last_error: null
    });

    await updateSyncLog(supabase, log.id, {
      status: "success",
      finished_at: finishedAt,
      items_read: searchResult.results.length,
      error_message: null,
      raw_meta: {
        caseNumber,
        jurisdictionsScanned: searchResult.jurisdictionsScanned,
        authenticatedSearchConfirmed: searchResult.authenticatedSearchConfirmed,
        connectorMode: "request",
        candidates: candidates.length,
        searchStatus
      }
    });

    console.info("[sae-search-case] search completed", {
      userId: user.id,
      trackedCaseId: body.trackedCaseId ?? null,
      caseNumber,
      candidates: candidates.length,
      searchStatus,
      logId: log.id
    });

    return jsonResponse(200, {
      candidates,
      meta: {
        connectorMode: "request",
        jurisdictionsScanned: searchResult.jurisdictionsScanned,
        authenticatedSearchConfirmed: searchResult.authenticatedSearchConfirmed,
        searchStatus,
        logId: log.id
      }
    });
  } catch (error) {
    const finishedAt = new Date().toISOString();
    const normalizedError =
      error instanceof SaeRequestError
        ? error
        : new SaeRequestError(
            "SAE_UNKNOWN_ERROR",
            "unknown",
            error instanceof Error ? error.message : "Error inesperado consultando SAE.",
            "La integración mínima encontró un error no controlado."
          );

    await updateIntegrationAccount(supabase, account.id, {
      status: "error",
      last_error: normalizedError.message
    });

    await updateSyncLog(supabase, log.id, {
      status: "failed",
      finished_at: finishedAt,
      error_message: normalizedError.message,
      raw_meta: {
        caseNumber,
        connectorMode: "request",
        code: normalizedError.code,
        scope: normalizedError.scope,
        probableCause: normalizedError.probableCause,
        status: normalizedError.status,
        details: normalizedError.details ?? null
      }
    });

    console.error("[sae-search-case] search failed", {
      userId: user.id,
      trackedCaseId: body.trackedCaseId ?? null,
      caseNumber,
      logId: log.id,
      code: normalizedError.code,
      scope: normalizedError.scope,
      message: normalizedError.message,
      probableCause: normalizedError.probableCause,
      status: normalizedError.status
    });

    const responseBody: ErrorResponsePayload = {
      code: normalizedError.code,
      error: normalizedError.message,
      probableCause: normalizedError.probableCause,
      scope: normalizedError.scope,
      status: normalizedError.status
    };

    return jsonResponse(502, responseBody);
  }
});
