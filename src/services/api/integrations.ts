import type {
  NormalizedCase
} from "@/modules/external-sync/domain/models/NormalizedModels";
import type {
  RawCaseSearchResult,
  SearchCaseInput
} from "@/modules/external-sync/domain/models/RawModels";
import {
  integrationAccountRows,
  saeCaseSearchResults,
  syncLogRows,
  trackedCaseRows
} from "@/services/api/mock-data";
import {
  BrowserWorkerConnectorError,
  importTrackedCasesViaBrowserWorker,
  searchSaeCasesViaBrowserWorker
} from "@/services/api/browser-connector";
import { getSupabaseSession, supabaseClient } from "@/services/api/client";
import { encodeIntegrationSecret } from "@/services/api/integration-secrets";
import {
  compareDatesDesc,
  getWorkspaceDataMode,
  listSupabaseRows,
  logSupabaseReadFailure,
  resolveQueryResult
} from "@/services/api/runtime";
import {
  mapIntegrationAccount,
  mapSyncLog,
  mapTrackedCase
} from "@/services/mappers/caseMappers";
import type {
  IntegrationAccountRow,
  SyncLogRow,
  TrackedCaseRow
} from "@/types/api";
import type {
  ConnectorMode,
  IntegrationAccount,
  IntegrationAccountConfig,
  IntegrationConnectionCheckResult,
  LinkTrackedCaseInput,
  LinkTrackedCaseResult,
  SaveIntegrationAccountInput,
  SaeCaseCandidate,
  SaeImportTrackedCasesResult
} from "@/types/domain";

interface SearchSaeCasesOptions {
  trackedCaseId?: string;
}

interface SearchSaeCasesFunctionResponse {
  candidates: SaeCaseCandidate[];
  meta?: {
    connectorMode: ConnectorMode;
    jurisdictionsScanned?: number;
    authenticatedSearchConfirmed?: boolean;
    searchStatus?: "found" | "not_found";
    logId?: string | null;
  };
}

interface SearchSaeCasesFunctionErrorPayload {
  code?: string;
  error?: string;
  probableCause?: string;
  scope?: string;
  status?: number;
}

class SaeSearchConnectorError extends Error {
  constructor(
    readonly code: string,
    readonly probableCause: string,
    readonly connectorMode: "request" | "browser",
    readonly scope: string,
    readonly status?: number
  ) {
    super(buildUserFacingSearchMessage(code, connectorMode));
    this.name = "SaeSearchConnectorError";
  }
}

function buildUserFacingSearchMessage(
  code: string,
  connectorMode: "request" | "browser"
) {
  if (code === "SAE_BROWSER_WORKER_UNAVAILABLE") {
    return "No pudimos consultar SAE porque la conexión local no está disponible.";
  }

  if (code === "SAE_BROWSER_LOGIN_INVALID") {
    return "No pudimos validar la cuenta SAE. Revisá el usuario y la clave.";
  }

  if (
    code === "SAE_SEARCH_UNCONFIRMED_SESSION" ||
    code === "SAE_SEARCH_SESSION_REJECTED" ||
    code === "SAE_BROWSER_SEARCH_UNCONFIRMED_SESSION" ||
    code === "SAE_BROWSER_SESSION_REJECTED" ||
    code === "SAE_REQUEST_BAD_RESPONSE" ||
    code === "SAE_BROWSER_BAD_RESPONSE"
  ) {
    return "No pudimos consultar SAE en este momento. Reintentá nuevamente.";
  }

  if (connectorMode === "browser") {
    return "No pudimos completar la consulta en SAE desde la conexión local.";
  }

  return "No pudimos completar la consulta en SAE.";
}

function buildSearchErrorFromPayload(
  payload: SearchSaeCasesFunctionErrorPayload,
  connectorMode: "request" | "browser"
) {
  return new SaeSearchConnectorError(
    payload.code ?? "SAE_SEARCH_ERROR",
    payload.probableCause ??
      "SAE devolvió un error no clasificado. Revisá logs técnicos para más detalle.",
    connectorMode,
    payload.scope ?? `sae-${connectorMode}`,
    payload.status
  );
}

function toVisibleSearchError(error: unknown) {
  if (error instanceof SaeSearchConnectorError) {
    return new Error(buildUserFacingSearchMessage(error.code, error.connectorMode));
  }

  if (error instanceof BrowserWorkerConnectorError) {
    if (error.code === "SAE_BROWSER_WORKER_UNAVAILABLE") {
      return new Error("No pudimos consultar SAE porque la conexión local no está disponible.");
    }

    if (error.code === "SAE_BROWSER_NO_SESSION") {
      return new Error("Iniciá sesión para buscar expedientes en SAE.");
    }

    return new Error("No pudimos consultar SAE en este momento. Reintentá nuevamente.");
  }

  return error;
}

function isSaeSearchConnectorError(
  error: unknown
): error is SaeSearchConnectorError | BrowserWorkerConnectorError {
  return (
    error instanceof SaeSearchConnectorError ||
    error instanceof BrowserWorkerConnectorError
  );
}

function shouldFallbackToBrowser(
  error: unknown
): error is SaeSearchConnectorError | BrowserWorkerConnectorError {
  if (!isSaeSearchConnectorError(error)) {
    return false;
  }

  return new Set([
    "SAE_SEARCH_UNCONFIRMED_SESSION",
    "SAE_AUTH_SESSION_REJECTED",
    "SAE_AUTH_REDIRECT_LOOP",
    "SAE_AUTH_CSRF_MISSING",
    "SAE_AUTH_REQUEST_REJECTED",
    "SAE_SEARCH_SESSION_REJECTED"
  ]).has(error.code);
}

async function searchSaeCasesViaRequest(
  input: SearchCaseInput,
  options: SearchSaeCasesOptions | undefined
) {
  if (!supabaseClient) {
    throw new SaeSearchConnectorError(
      "SAE_REQUEST_SUPABASE_UNAVAILABLE",
      "La app no pudo inicializar Supabase Functions para invocar la búsqueda request.",
      "request",
      "request/invoke"
    );
  }

  const { data, error } = await supabaseClient.functions.invoke<
    SearchSaeCasesFunctionResponse
  >("sae-search-case", {
    body: {
      caseNumber: input.caseNumber?.trim() ?? "",
      trackedCaseId: options?.trackedCaseId,
      jurisdictionHint: input.jurisdiction?.trim() ?? ""
    }
  });

  if (error) {
    const contextResponse = (error as { context?: Response }).context;

    if (contextResponse) {
      try {
        const payload =
          (await contextResponse.json()) as SearchSaeCasesFunctionErrorPayload;
        throw buildSearchErrorFromPayload(payload, "request");
      } catch (contextError) {
        if (isSaeSearchConnectorError(contextError)) {
          throw contextError;
        }
      }
    }

    throw new SaeSearchConnectorError(
      "SAE_REQUEST_INVOKE_ERROR",
      error.message,
      "request",
      "request/invoke"
    );
  }

  if (!data || !Array.isArray(data.candidates)) {
    throw new SaeSearchConnectorError(
      "SAE_REQUEST_BAD_RESPONSE",
      "La edge function respondió sin un arreglo de candidatos normalizados.",
      "request",
      "request/response"
    );
  }

  return data.candidates;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function generateId(prefix: string) {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return `${prefix}-${crypto.randomUUID()}`;
  }

  return `${prefix}-${Math.random().toString(36).slice(2, 10)}`;
}

function normalizeIntegrationConfig(
  config: IntegrationAccountConfig | undefined
): IntegrationAccountConfig {
  const parsedSyncEveryMinutes =
    typeof config?.syncEveryMinutes === "number" && Number.isFinite(config.syncEveryMinutes)
      ? Math.max(5, Math.round(config.syncEveryMinutes))
      : 20;
  const parsedNotificationWindowMinutes =
    typeof config?.notificationWindowMinutes === "number" &&
    Number.isFinite(config.notificationWindowMinutes)
      ? Math.max(5, Math.round(config.notificationWindowMinutes))
      : 15;

  return {
    ...config,
    connectorMode:
      config?.connectorMode === "request" ||
      config?.connectorMode === "browser" ||
      config?.connectorMode === "auto"
        ? config.connectorMode
        : "auto",
    automationEnabled: config?.automationEnabled === true,
    syncEveryMinutes: parsedSyncEveryMinutes,
    notificationWindowMinutes: parsedNotificationWindowMinutes
  };
}

function buildNormalizedCase(result: RawCaseSearchResult): NormalizedCase {
  return {
    externalCaseId: result.externalCaseId,
    caseNumber: result.caseNumber,
    caption: result.caption,
    court: result.court,
    jurisdiction: result.jurisdiction,
    parties: [],
    rawPayload: result.sourceSnapshot ?? result
  };
}

function buildMatchReason(result: RawCaseSearchResult, input: SearchCaseInput) {
  const normalizedCaseNumber = input.caseNumber?.trim().toLowerCase();
  const normalizedCaption = input.caption?.trim().toLowerCase();

  if (normalizedCaseNumber && result.caseNumber.toLowerCase() === normalizedCaseNumber) {
    return "Coincidencia exacta por número de expediente";
  }

  if (normalizedCaseNumber && result.caseNumber.toLowerCase().includes(normalizedCaseNumber)) {
    return "Coincidencia parcial por número de expediente";
  }

  if (normalizedCaption && result.caption.toLowerCase().includes(normalizedCaption)) {
    return "Coincidencia por carátula";
  }

  return "Coincidencia técnica del stub SAE";
}

function mapSearchResultToCandidate(
  result: RawCaseSearchResult,
  input: SearchCaseInput,
  connectorMode: ConnectorMode
): SaeCaseCandidate {
  const normalizedCase = buildNormalizedCase(result);

  return {
    externalCaseId: normalizedCase.externalCaseId,
    caseNumber: normalizedCase.caseNumber,
    caption: normalizedCase.caption,
    court: normalizedCase.court,
    jurisdiction: normalizedCase.jurisdiction,
    connectorMode,
    matchReason: buildMatchReason(result, input),
    rawPayload: normalizedCase.rawPayload
  };
}

function buildConnectionTestResult(
  account: IntegrationAccount,
  status: "success" | "error",
  checkedAt: string
): IntegrationConnectionCheckResult {
  return {
    provider: account.provider,
    status,
    checkedAt,
    connectorMode: account.config.connectorMode ?? "auto",
    message:
      status === "success"
        ? "La cuenta SAE quedó guardada y lista para usarse en búsquedas y vínculos."
        : "La cuenta SAE no tiene credenciales utilizables para probar conexión."
  };
}

function appendMockSyncLog(row: SyncLogRow) {
  syncLogRows.unshift(row);
}

function getDemoIntegrationAccountRow(provider: "sae" = "sae") {
  return integrationAccountRows.find((row) => row.provider === provider) ?? null;
}

async function getLiveIntegrationAccountRow(provider: "sae" = "sae") {
  if (!supabaseClient) {
    return null;
  }

  const session = await getSupabaseSession();

  if (!session) {
    return null;
  }

  const { data, error } = await supabaseClient
    .from("integration_accounts")
    .select("*")
    .eq("owner_user_id", session.user.id)
    .eq("provider", provider)
    .order("updated_at", { ascending: false })
    .limit(1)
    .maybeSingle();

  if (error) {
    logSupabaseReadFailure("integration_accounts/current", error.message);
    return null;
  }

  return (data as IntegrationAccountRow | null) ?? null;
}

async function getPrimaryIntegrationAccount(provider: "sae" = "sae") {
  const mode = await getWorkspaceDataMode();
  const row =
    mode === "live"
      ? await getLiveIntegrationAccountRow(provider)
      : getDemoIntegrationAccountRow(provider);

  return row ? mapIntegrationAccount(row) : null;
}

async function requireLiveUserId() {
  const session = await getSupabaseSession();

  if (!session) {
    throw new Error("Necesitas iniciar sesión para guardar esta integración.");
  }

  return session.user.id;
}

async function insertLiveSyncLog(row: Omit<SyncLogRow, "id" | "created_at">) {
  if (!supabaseClient) {
    return;
  }

  const { error } = await supabaseClient.from("sync_logs").insert({
    owner_user_id: row.owner_user_id ?? null,
    tracked_case_id: row.tracked_case_id ?? null,
    provider: row.provider,
    connector_mode: row.connector_mode,
    sync_scope: row.sync_scope,
    status: row.status,
    started_at: row.started_at,
    finished_at: row.finished_at ?? null,
    items_read: row.items_read,
    new_movements: row.new_movements,
    new_notifications: row.new_notifications,
    new_documents: row.new_documents,
    error_message: row.error_message ?? null,
    raw_meta: row.raw_meta
  });

  if (error) {
    logSupabaseReadFailure("sync_logs/insert", error.message);
  }
}

export async function getIntegrationAccounts() {
  const mode = await getWorkspaceDataMode();

  if (mode === "live" && supabaseClient) {
    const rows = await listSupabaseRows<IntegrationAccountRow>(
      supabaseClient
        .from("integration_accounts")
        .select("*")
        .order("updated_at", { ascending: false }),
      "integration_accounts/list"
    );

    return rows.map(mapIntegrationAccount);
  }

  return resolveQueryResult(
    integrationAccountRows.map(mapIntegrationAccount),
    "demo"
  );
}

export async function getRecentSyncLogs(limit = 8) {
  const mode = await getWorkspaceDataMode();

  if (mode === "live" && supabaseClient) {
    const rows = await listSupabaseRows<SyncLogRow>(
      supabaseClient
        .from("sync_logs")
        .select("*")
        .eq("provider", "sae")
        .order("started_at", { ascending: false })
        .limit(limit),
      "sync_logs/recent"
    );

    return rows.map(mapSyncLog);
  }

  return resolveQueryResult(
    syncLogRows
      .map(mapSyncLog)
      .sort((left, right) => compareDatesDesc(left.startedAt, right.startedAt))
      .slice(0, limit),
    "demo"
  );
}

export async function saveIntegrationAccount(input: SaveIntegrationAccountInput) {
  const mode = await getWorkspaceDataMode();
  const now = new Date().toISOString();
  const normalizedConfig = normalizeIntegrationConfig(input.config);

  if (mode === "demo") {
    const existingIndex = integrationAccountRows.findIndex(
      (row) => row.provider === input.provider
    );
    const existingRow = existingIndex >= 0 ? integrationAccountRows[existingIndex] : null;
    const encodedSecret =
      input.secret.trim().length > 0
        ? encodeIntegrationSecret(input.secret)
        : existingRow?.encrypted_secret ?? "";

    const nextRow: IntegrationAccountRow = {
      id: existingRow?.id ?? generateId("integration"),
      owner_user_id: existingRow?.owner_user_id ?? "user-1",
      provider: input.provider,
      username: input.username,
      encrypted_secret: encodedSecret,
      status: "active",
      last_login_at: existingRow?.last_login_at ?? null,
      last_sync_at: existingRow?.last_sync_at ?? null,
      last_error: null,
      config: normalizedConfig,
      created_at: existingRow?.created_at ?? now,
      updated_at: now
    };

    if (existingIndex >= 0) {
      integrationAccountRows[existingIndex] = nextRow;
    } else {
      integrationAccountRows.unshift(nextRow);
    }

    return mapIntegrationAccount(nextRow);
  }

  if (!supabaseClient) {
    throw new Error("Supabase no está disponible para guardar la integración.");
  }

  const userId = await requireLiveUserId();
  const existingRow = await getLiveIntegrationAccountRow(input.provider);
  const encodedSecret =
    input.secret.trim().length > 0
      ? encodeIntegrationSecret(input.secret)
      : existingRow?.encrypted_secret ?? "";

  if (!encodedSecret) {
    throw new Error("Necesitas informar una credencial SAE para guardar la conexión.");
  }

  const payload = {
    owner_user_id: userId,
    provider: input.provider,
    username: input.username,
    encrypted_secret: encodedSecret,
    status: "active",
    last_error: null,
    config: normalizedConfig
  };

  const query = existingRow
    ? supabaseClient
        .from("integration_accounts")
        .update(payload)
        .eq("id", existingRow.id)
        .select("*")
        .single()
    : supabaseClient
        .from("integration_accounts")
        .insert(payload)
        .select("*")
        .single();

  const { data, error } = await query;

  if (error) {
    throw new Error(`No pudimos guardar la cuenta SAE: ${error.message}`);
  }

  return mapIntegrationAccount(data as IntegrationAccountRow);
}

export async function testIntegrationConnection(provider: "sae" = "sae") {
  const mode = await getWorkspaceDataMode();
  const account = await getPrimaryIntegrationAccount(provider);

  if (!account) {
    throw new Error("Primero necesitás conectar una cuenta SAE.");
  }

  const checkedAt = new Date().toISOString();
  const status =
    account.hasStoredSecret && account.username.trim().length > 0 ? "success" : "error";
  const result = buildConnectionTestResult(account, status, checkedAt);

  if (mode === "demo") {
    const row = getDemoIntegrationAccountRow(provider);

    if (row) {
      row.status = status === "success" ? "active" : "error";
      row.last_login_at = status === "success" ? checkedAt : row.last_login_at ?? null;
      row.last_error = status === "success" ? null : result.message;
      row.updated_at = checkedAt;
    }

    appendMockSyncLog({
      id: generateId("sync"),
      owner_user_id: "user-1",
      tracked_case_id: null,
      provider,
      connector_mode: account.config.connectorMode ?? "auto",
      sync_scope: "connection_test",
      status: status === "success" ? "success" : "failed",
      started_at: checkedAt,
      finished_at: checkedAt,
      items_read: 1,
      new_movements: 0,
      new_notifications: 0,
      new_documents: 0,
      error_message: status === "success" ? null : result.message,
      raw_meta: {
        stub: true,
        kind: "connection-test"
      },
      created_at: checkedAt
    });

    return resolveQueryResult(result, "demo", 280);
  }

  if (!supabaseClient) {
    throw new Error("Supabase no está disponible para probar la conexión.");
  }

  const liveRow = await getLiveIntegrationAccountRow(provider);

  if (!liveRow) {
    throw new Error("No encontramos una cuenta SAE para probar.");
  }

  const { error } = await supabaseClient
    .from("integration_accounts")
    .update({
      status: status === "success" ? "active" : "error",
      last_login_at: status === "success" ? checkedAt : liveRow.last_login_at,
      last_error: status === "success" ? null : result.message
    })
    .eq("id", liveRow.id);

  if (error) {
    throw new Error(`No pudimos registrar la prueba de conexión: ${error.message}`);
  }

  await insertLiveSyncLog({
    owner_user_id: liveRow.owner_user_id ?? (await requireLiveUserId()),
    tracked_case_id: null,
    provider,
    connector_mode: account.config.connectorMode ?? "auto",
    sync_scope: "connection_test",
    status: status === "success" ? "success" : "failed",
    started_at: checkedAt,
    finished_at: checkedAt,
    items_read: 1,
    new_movements: 0,
    new_notifications: 0,
    new_documents: 0,
    error_message: status === "success" ? null : result.message,
    raw_meta: {
      stub: true,
      kind: "connection-test"
    }
  });

  return result;
}

export async function disconnectIntegrationAccount(accountId?: string) {
  const mode = await getWorkspaceDataMode();

  if (mode === "demo") {
    const index = integrationAccountRows.findIndex((row) => row.id === accountId || row.provider === "sae");

    if (index >= 0) {
      integrationAccountRows.splice(index, 1);
    }

    return resolveQueryResult(true, "demo", 160);
  }

  if (!supabaseClient) {
    throw new Error("Supabase no está disponible para desconectar la integración.");
  }

  const userId = await requireLiveUserId();
  const query = accountId
    ? supabaseClient
        .from("integration_accounts")
        .delete()
        .eq("id", accountId)
        .eq("owner_user_id", userId)
    : supabaseClient
        .from("integration_accounts")
        .delete()
        .eq("owner_user_id", userId)
        .eq("provider", "sae");

  const { error } = await query;

  if (error) {
    throw new Error(`No pudimos desconectar SAE: ${error.message}`);
  }

  return true;
}

export async function searchSaeCases(
  input: SearchCaseInput,
  options?: SearchSaeCasesOptions
) {
  const mode = await getWorkspaceDataMode();
  const account = await getPrimaryIntegrationAccount("sae");

  if (!account || !account.hasStoredSecret || account.status === "disabled") {
    throw new Error("Conectá una cuenta SAE con credenciales válidas antes de buscar expedientes.");
  }

  if (mode === "live") {
    const connectorMode = account.config.connectorMode ?? "auto";

    if (connectorMode === "request") {
      try {
        return await searchSaeCasesViaRequest(input, options);
      } catch (error) {
        throw toVisibleSearchError(error);
      }
    }

    if (connectorMode === "browser") {
      try {
        const response = await searchSaeCasesViaBrowserWorker({
          caseNumber: input.caseNumber?.trim() ?? "",
          trackedCaseId: options?.trackedCaseId,
          jurisdictionHint: input.jurisdiction?.trim() ?? ""
        });

        return response.candidates;
      } catch (error) {
        throw toVisibleSearchError(error);
      }
    }

    try {
      return await searchSaeCasesViaRequest(input, options);
    } catch (requestError) {
      if (!shouldFallbackToBrowser(requestError)) {
        throw toVisibleSearchError(requestError);
      }

      try {
        const browserResponse = await searchSaeCasesViaBrowserWorker({
          caseNumber: input.caseNumber?.trim() ?? "",
          trackedCaseId: options?.trackedCaseId,
          jurisdictionHint: input.jurisdiction?.trim() ?? ""
        });

        return browserResponse.candidates;
      } catch (browserError) {
        throw toVisibleSearchError(browserError);
      }
    }
  }

  const normalizedCaseNumber = input.caseNumber?.trim().toLowerCase();
  const normalizedCaption = input.caption?.trim().toLowerCase();
  const normalizedCourt = input.court?.trim().toLowerCase();
  const normalizedJurisdiction = input.jurisdiction?.trim().toLowerCase();

  const results = saeCaseSearchResults
    .filter((candidate) => {
      const matchesCaseNumber = normalizedCaseNumber
        ? candidate.caseNumber.toLowerCase().includes(normalizedCaseNumber)
        : true;
      const matchesCaption = normalizedCaption
        ? candidate.caption.toLowerCase().includes(normalizedCaption)
        : true;
      const matchesCourt = normalizedCourt
        ? candidate.court?.toLowerCase().includes(normalizedCourt)
        : true;
      const matchesJurisdiction = normalizedJurisdiction
        ? candidate.jurisdiction?.toLowerCase().includes(normalizedJurisdiction)
        : true;

      return matchesCaseNumber && matchesCaption && matchesCourt && matchesJurisdiction;
    })
    .map((candidate) =>
      mapSearchResultToCandidate(candidate, input, account.config.connectorMode ?? "auto")
    );

  return resolveQueryResult(results, mode, 320);
}

export async function importTrackedCasesFromSae(): Promise<SaeImportTrackedCasesResult> {
  const mode = await getWorkspaceDataMode();
  const account = await getPrimaryIntegrationAccount("sae");

  if (!account || !account.hasStoredSecret || account.status === "disabled") {
    throw new Error("Conectá una cuenta SAE con credenciales válidas antes de importar expedientes.");
  }

  if (mode === "demo") {
    const cases = trackedCaseRows.slice(0, 3).map(mapTrackedCase);

    return resolveQueryResult(
      {
        importedCount: cases.length,
        updatedCount: 0,
        totalRead: cases.length,
        connectorMode: "browser",
        logId: null,
        cases: cases.map((trackedCase) => ({
          id: trackedCase.id,
          caseNumber: trackedCase.caseNumber,
          caption: trackedCase.caption,
          externalCaseId: trackedCase.externalCaseId,
          court: trackedCase.court,
          jurisdiction: trackedCase.jurisdiction
        }))
      },
      "demo",
      420
    );
  }

  return importTrackedCasesViaBrowserWorker();
}

export async function linkTrackedCaseToSae(
  input: LinkTrackedCaseInput
): Promise<LinkTrackedCaseResult> {
  const mode = await getWorkspaceDataMode();
  const now = new Date().toISOString();

  if (mode === "demo") {
    const targetCase = trackedCaseRows.find((row) => row.id === input.trackedCaseId);

    if (!targetCase) {
      throw new Error("No encontramos el expediente a vincular.");
    }

    const nextMetadata = {
      ...(isRecord(targetCase.metadata) ? targetCase.metadata : {}),
      saeLink: {
        linkedAt: now,
        externalCaseId: input.candidate.externalCaseId,
        matchReason: input.candidate.matchReason,
        connectorMode: input.candidate.connectorMode,
        source: "stub-search"
      }
    };

    targetCase.external_provider = "sae";
    targetCase.external_case_id = input.candidate.externalCaseId;
    targetCase.case_number = input.candidate.caseNumber;
    targetCase.caption = input.candidate.caption;
    targetCase.court = input.candidate.court ?? targetCase.court;
    targetCase.jurisdiction = input.candidate.jurisdiction ?? targetCase.jurisdiction;
    targetCase.metadata = nextMetadata;
    targetCase.updated_at = now;

    appendMockSyncLog({
      id: generateId("sync"),
      owner_user_id: targetCase.owner_user_id ?? "user-1",
      tracked_case_id: targetCase.id,
      provider: "sae",
      connector_mode: input.candidate.connectorMode,
      sync_scope: "case_link",
      status: "success",
      started_at: now,
      finished_at: now,
      items_read: 1,
      new_movements: 0,
      new_notifications: 0,
      new_documents: 0,
      error_message: null,
      raw_meta: {
        stub: true,
        externalCaseId: input.candidate.externalCaseId
      },
      created_at: now
    });

    return resolveQueryResult(
      {
        trackedCase: mapTrackedCase(targetCase),
        candidate: input.candidate,
        persisted: true
      },
      "demo",
      220
    );
  }

  if (!supabaseClient) {
    throw new Error("Supabase no está disponible para guardar el vínculo SAE.");
  }

  const userId = await requireLiveUserId();
  const { data, error } = await supabaseClient
    .from("tracked_cases")
    .select("*")
    .eq("id", input.trackedCaseId)
    .eq("owner_user_id", userId)
    .maybeSingle();

  if (error) {
    throw new Error(`No pudimos cargar el expediente a vincular: ${error.message}`);
  }

  if (!data) {
    throw new Error("El expediente no existe o no es visible para esta sesión.");
  }

  const existingRow = data as TrackedCaseRow;
  const nextMetadata = {
    ...(isRecord(existingRow.metadata) ? existingRow.metadata : {}),
    saeLink: {
      linkedAt: now,
      externalCaseId: input.candidate.externalCaseId,
      matchReason: input.candidate.matchReason,
      connectorMode: input.candidate.connectorMode,
      source:
        input.candidate.connectorMode === "request"
          ? "sae-request-search"
          : input.candidate.connectorMode === "browser"
            ? "sae-browser-search"
            : "stub-search",
      rawPayload: input.candidate.rawPayload
    }
  };

  const { data: updatedData, error: updateError } = await supabaseClient
    .from("tracked_cases")
    .update({
      external_provider: "sae",
      external_case_id: input.candidate.externalCaseId,
      case_number: input.candidate.caseNumber,
      caption: input.candidate.caption,
      court: input.candidate.court ?? existingRow.court,
      jurisdiction: input.candidate.jurisdiction ?? existingRow.jurisdiction,
      metadata: nextMetadata
    })
    .eq("id", input.trackedCaseId)
    .eq("owner_user_id", userId)
    .select("*")
    .single();

  if (updateError) {
    throw new Error(`No pudimos guardar el vínculo SAE: ${updateError.message}`);
  }

  await insertLiveSyncLog({
    owner_user_id: userId,
    tracked_case_id: input.trackedCaseId,
    provider: "sae",
    connector_mode: input.candidate.connectorMode,
    sync_scope: "case_link",
    status: "success",
    started_at: now,
    finished_at: now,
    items_read: 1,
    new_movements: 0,
    new_notifications: 0,
    new_documents: 0,
    error_message: null,
    raw_meta: {
      stub: false,
      externalCaseId: input.candidate.externalCaseId,
      connectorMode: input.candidate.connectorMode
    }
  });

  return {
    trackedCase: mapTrackedCase(updatedData as TrackedCaseRow),
    candidate: input.candidate,
    persisted: true
  };
}
