import { getSupabaseSession } from "@/services/api/client";
import type {
  CaseDocumentBinaryResult,
  ConnectorMode,
  RefreshCaseFromSaeResult,
  GenerateLegalDraftInput,
  LegalDraftResult,
  SaeCaseCandidate,
  SaeOpenedCase,
  SaeImportTrackedCasesResult,
  SyncCaseDetailResult
} from "@/types/domain";

interface SearchBrowserCasesInput {
  caseNumber: string;
  trackedCaseId?: string;
  jurisdictionHint?: string;
}

interface BrowserWorkerSearchResponse {
  candidates: SaeCaseCandidate[];
  meta?: {
    connectorMode: ConnectorMode;
    authenticatedSearchConfirmed?: boolean;
    jurisdictionsScanned?: number;
    reusedSession?: boolean;
    logId?: string | null;
  };
}

interface BrowserWorkerImportResponse extends SaeImportTrackedCasesResult {}
interface BrowserWorkerOpenCaseResponse {
  case: SaeOpenedCase;
  meta?: {
    connectorMode: ConnectorMode;
    reusedSession?: boolean;
    openCaseUrl?: string;
    attemptedOpenCaseUrl?: string;
    navigationMode?: string;
    storyCount?: number;
    logId?: string | null;
  };
}

interface BrowserWorkerSyncCaseDetailResponse extends SyncCaseDetailResult {}
interface BrowserWorkerRefreshCaseResponse extends RefreshCaseFromSaeResult {}
interface BrowserWorkerLegalDraftResponse extends LegalDraftResult {}

interface SyncTrackedCaseDetailOptions {
  bulkSyncRunId?: string;
}

export interface BrowserWorkerHealthStatus {
  online: boolean;
  connector: "browser";
  url: string;
  checkedAt: string;
  port?: number;
  status: "ok" | "offline";
  message: string;
}

interface BrowserWorkerErrorPayload {
  code?: string;
  error?: string;
  probableCause?: string;
  scope?: string;
  status?: number;
}

export class BrowserWorkerConnectorError extends Error {
  constructor(
    readonly code: string,
    readonly probableCause: string,
    readonly scope: string,
    readonly status?: number
  ) {
    super(buildUserFacingBrowserWorkerMessage(code, scope));
    this.name = "BrowserWorkerConnectorError";
  }
}

function buildUserFacingBrowserWorkerMessage(code: string, scope: string) {
  if (code === "SAE_BROWSER_WORKER_UNAVAILABLE") {
    return "La conexión local con SAE no está disponible.";
  }

  if (code === "SAE_BROWSER_NO_SESSION") {
    return "Iniciá sesión para usar la conexión con SAE.";
  }

  if (scope.includes("browser-case-detail")) {
    if (code === "SAE_BROWSER_CASE_LOCATOR_MISSING") {
      return "Este expediente todavía no tiene un vínculo SAE válido para sincronizar.";
    }

    if (code === "SAE_BROWSER_SESSION_REJECTED") {
      return "La sesión de SAE no fue aceptada. Reintentá la sincronización.";
    }

    if (code === "SAE_BROWSER_CASE_HISTORY_EMPTY") {
      return "SAE no devolvió actuaciones visibles para este expediente.";
    }

    if (code === "SAE_BROWSER_CASE_HISTORY_ERROR") {
      return "No pudimos leer la historia del expediente en SAE.";
    }

    if (code === "SAE_BROWSER_PARSE_ERROR") {
      return "SAE respondió en un formato inesperado al leer este expediente.";
    }

    return "No pudimos sincronizar el expediente con SAE.";
  }

  if (scope.includes("browser-case-refresh")) {
    if (code === "SAE_BROWSER_CASE_LOCATOR_MISSING") {
      return "Este expediente todavía no tiene un vínculo SAE válido para actualizarse desde SAE.";
    }

    if (code === "SAE_BROWSER_TRACKED_CASE_REQUIRED") {
      return "Necesitamos identificar el expediente para actualizarlo desde SAE.";
    }

    return "No pudimos actualizar el expediente desde SAE.";
  }

  if (scope.includes("browser-open-case")) {
    if (code === "SAE_BROWSER_OPEN_CASE_INPUT_REQUIRED") {
      return "Faltan datos mínimos para abrir el expediente en SAE.";
    }

    if (code === "SAE_BROWSER_OPEN_CASE_NOT_FOUND") {
      return "No encontramos una vista utilizable de este expediente en SAE.";
    }

    if (code === "SAE_BROWSER_SESSION_REJECTED") {
      return "La sesión de SAE no fue aceptada al abrir el expediente.";
    }

    if (code === "SAE_BROWSER_OPEN_CASE_ERROR") {
      return "SAE no devolvió un detalle utilizable del expediente.";
    }

    if (code === "SAE_BROWSER_PARSE_ERROR") {
      return "SAE respondió en un formato inesperado al abrir este expediente.";
    }

    return "No pudimos abrir el expediente en SAE.";
  }

  if (scope.includes("browser-import-my-cases")) {
    if (code === "SAE_BROWSER_SESSION_REJECTED") {
      return "La sesión de SAE no fue aceptada al importar tus expedientes.";
    }

    if (code === "SAE_BROWSER_UNEXPECTED_PAGE") {
      return "SAE no devolvió una respuesta utilizable al leer tus expedientes.";
    }

    if (code === "SAE_BROWSER_PARSE_ERROR") {
      return "SAE respondió en un formato inesperado al importar tus expedientes.";
    }

    return "No pudimos importar expedientes desde SAE.";
  }

  if (scope.includes("browser-document")) {
    if (code === "SAE_BROWSER_DOCUMENT_NOT_FOUND") {
      return "No encontramos este documento en el expediente.";
    }

    if (
      code === "SAE_BROWSER_DOCUMENT_SESSION_REJECTED" ||
      code === "SAE_BROWSER_SESSION_REJECTED"
    ) {
      return "La sesión de SAE venció o ya no permite abrir este documento.";
    }

    if (code === "SAE_BROWSER_DOCUMENT_REFERENCE_MISSING") {
      return "El adjunto no tiene una referencia válida para abrirse en este momento.";
    }

    if (code === "SAE_BROWSER_DOCUMENT_DOWNLOAD_ERROR") {
      return "No pudimos descargar el documento desde SAE.";
    }

    if (code === "SAE_BROWSER_DOCUMENT_PARSE_ERROR") {
      return "El archivo respondió en un formato que no pudimos abrir.";
    }

    return "No pudimos abrir el documento solicitado.";
  }

  if (scope.includes("legal-draft")) {
    return "No pudimos generar el borrador en este momento.";
  }

  return "No pudimos completar la operación con SAE.";
}

function inferLegalDraftModeFromAction(
  action: unknown
): LegalDraftResult["mode"] {
  if (action === "automatico_operativo") {
    return "automatic";
  }

  if (action === "escrito_por_intencion") {
    return "intent";
  }

  return "manual";
}

export function getBrowserConnectorUrl() {
  const configuredUrl = import.meta.env.VITE_SAE_BROWSER_CONNECTOR_URL;
  return configuredUrl?.trim() || "http://127.0.0.1:4318";
}

function buildErrorFromPayload(
  payload: BrowserWorkerErrorPayload | null,
  responseStatus?: number
) {
  return new BrowserWorkerConnectorError(
    payload?.code ?? "SAE_BROWSER_WORKER_ERROR",
    payload?.probableCause ??
      "Revisá que el worker local esté corriendo y que pueda acceder tanto a Supabase como al portal SAE.",
    payload?.scope ?? "browser-worker",
    payload?.status ?? responseStatus
  );
}

export function isBrowserWorkerConnectorError(
  error: unknown
): error is BrowserWorkerConnectorError {
  return error instanceof BrowserWorkerConnectorError;
}

export async function getBrowserWorkerHealth(): Promise<BrowserWorkerHealthStatus> {
  const url = getBrowserConnectorUrl();

  try {
    const response = await fetch(`${url}/health`, {
      method: "GET"
    });

    if (!response.ok) {
      return {
        online: false,
        connector: "browser",
        url,
        checkedAt: new Date().toISOString(),
        status: "offline",
        message: "El worker respondió con un estado inesperado."
      };
    }

    const payload = (await response.json()) as {
      status?: string;
      connector?: string;
      port?: number;
    };

    return {
      online: true,
      connector: "browser",
      url,
      checkedAt: new Date().toISOString(),
      port: typeof payload.port === "number" ? payload.port : undefined,
      status: "ok",
      message: "Conexión SAE disponible."
    };
  } catch {
    return {
      online: false,
      connector: "browser",
      url,
      checkedAt: new Date().toISOString(),
      status: "offline",
      message: "La conexión SAE no responde."
    };
  }
}

export async function searchSaeCasesViaBrowserWorker(
  input: SearchBrowserCasesInput
) {
  const session = await getSupabaseSession();

  if (!session) {
    throw new BrowserWorkerConnectorError(
      "SAE_BROWSER_NO_SESSION",
      "El worker browser necesita un usuario autenticado para leer integration_accounts y escribir logs bajo RLS.",
      "browser-worker/auth",
      401
    );
  }

  const endpoint = `${getBrowserConnectorUrl()}/sae/search-case`;
  let response: Response;

  try {
    response = await fetch(endpoint, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${session.access_token}`
      },
      body: JSON.stringify({
        caseNumber: input.caseNumber,
        trackedCaseId: input.trackedCaseId,
        jurisdictionHint: input.jurisdictionHint ?? ""
      })
    });
  } catch {
    throw new BrowserWorkerConnectorError(
      "SAE_BROWSER_WORKER_UNAVAILABLE",
      "Levantá el worker local con `npm run sae:browser-worker` y verificá `VITE_SAE_BROWSER_CONNECTOR_URL`.",
      "browser-worker/network"
    );
  }

  let payload: BrowserWorkerSearchResponse | BrowserWorkerErrorPayload | null = null;

  try {
    payload = (await response.json()) as
      | BrowserWorkerSearchResponse
      | BrowserWorkerErrorPayload;
  } catch {
    payload = null;
  }

  if (!response.ok) {
    throw buildErrorFromPayload(
      payload && !("candidates" in payload) ? payload : null,
      response.status
    );
  }

  if (!payload || !("candidates" in payload) || !Array.isArray(payload.candidates)) {
    throw new BrowserWorkerConnectorError(
      "SAE_BROWSER_BAD_RESPONSE",
      "El worker respondió, pero no devolvió candidatos normalizados en un formato válido.",
      "browser-worker/response",
      response.status
    );
  }

  return payload;
}

export async function importTrackedCasesViaBrowserWorker() {
  const session = await getSupabaseSession();

  if (!session) {
    throw new BrowserWorkerConnectorError(
      "SAE_BROWSER_NO_SESSION",
      "El worker browser necesita un usuario autenticado para leer integration_accounts y escribir logs bajo RLS.",
      "browser-worker/auth",
      401
    );
  }

  const endpoint = `${getBrowserConnectorUrl()}/sae/import-my-cases`;
  let response: Response;

  try {
    response = await fetch(endpoint, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${session.access_token}`
      }
    });
  } catch {
    throw new BrowserWorkerConnectorError(
      "SAE_BROWSER_WORKER_UNAVAILABLE",
      "Levantá el worker local con `npm run sae:browser-worker` y verificá `VITE_SAE_BROWSER_CONNECTOR_URL`.",
      "browser-worker/network"
    );
  }

  let payload: BrowserWorkerImportResponse | BrowserWorkerErrorPayload | null = null;

  try {
    payload = (await response.json()) as
      | BrowserWorkerImportResponse
      | BrowserWorkerErrorPayload;
  } catch {
    payload = null;
  }

  if (!response.ok) {
    throw buildErrorFromPayload(
      payload && !("cases" in payload) ? payload : null,
      response.status
    );
  }

  if (
    !payload ||
    !("cases" in payload) ||
    !Array.isArray(payload.cases) ||
    typeof payload.importedCount !== "number" ||
    typeof payload.updatedCount !== "number"
  ) {
    throw new BrowserWorkerConnectorError(
      "SAE_BROWSER_BAD_RESPONSE",
      "El worker respondió, pero no devolvió un resumen válido de importación.",
      "browser-worker/response",
      response.status
    );
  }

  return payload;
}

export async function openSaeCaseViaBrowserWorker(input: {
  trackedCaseId?: string;
  caseNumber?: string;
  externalCaseId?: string;
  jurisdictionId?: number;
  jurisdictionSlug?: string;
  caption?: string;
  court?: string;
  jurisdiction?: string;
}) {
  const session = await getSupabaseSession();

  if (!session) {
    throw new BrowserWorkerConnectorError(
      "SAE_BROWSER_NO_SESSION",
      "El worker browser necesita un usuario autenticado para abrir expedientes bajo RLS.",
      "browser-worker/auth",
      401
    );
  }

  const endpoint = `${getBrowserConnectorUrl()}/sae/open-case`;
  let response: Response;

  try {
    response = await fetch(endpoint, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${session.access_token}`
      },
      body: JSON.stringify(input)
    });
  } catch {
    throw new BrowserWorkerConnectorError(
      "SAE_BROWSER_WORKER_UNAVAILABLE",
      "Levantá el worker local con `npm run sae:browser-worker` y verificá `VITE_SAE_BROWSER_CONNECTOR_URL`.",
      "browser-worker/network"
    );
  }

  let payload: BrowserWorkerOpenCaseResponse | BrowserWorkerErrorPayload | null = null;

  try {
    payload = (await response.json()) as
      | BrowserWorkerOpenCaseResponse
      | BrowserWorkerErrorPayload;
  } catch {
    payload = null;
  }

  if (!response.ok) {
    throw buildErrorFromPayload(
      payload && !("case" in payload) ? payload : null,
      response.status
    );
  }

  if (!payload || !("case" in payload) || typeof payload.case?.caseNumber !== "string") {
    throw new BrowserWorkerConnectorError(
      "SAE_BROWSER_BAD_RESPONSE",
      "El worker respondió, pero no devolvió un detalle mínimo válido del expediente.",
      "browser-worker/response",
      response.status
    );
  }

  return payload;
}

export async function syncTrackedCaseDetailViaBrowserWorker(
  trackedCaseId: string,
  options: SyncTrackedCaseDetailOptions = {}
) {
  const session = await getSupabaseSession();

  if (!session) {
    throw new BrowserWorkerConnectorError(
      "SAE_BROWSER_NO_SESSION",
      "El worker browser necesita un usuario autenticado para leer integration_accounts y escribir logs bajo RLS.",
      "browser-worker/auth",
      401
    );
  }

  const endpoint = `${getBrowserConnectorUrl()}/sae/sync-case-detail`;
  let response: Response;

  try {
    response = await fetch(endpoint, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${session.access_token}`
      },
      body: JSON.stringify({
        trackedCaseId,
        bulkSyncRunId: options.bulkSyncRunId
      })
    });
  } catch {
    throw new BrowserWorkerConnectorError(
      "SAE_BROWSER_WORKER_UNAVAILABLE",
      "Levantá el worker local con `npm run sae:browser-worker` y verificá `VITE_SAE_BROWSER_CONNECTOR_URL`.",
      "browser-worker/network"
    );
  }

  let payload: BrowserWorkerSyncCaseDetailResponse | BrowserWorkerErrorPayload | null = null;

  try {
    payload = (await response.json()) as
      | BrowserWorkerSyncCaseDetailResponse
      | BrowserWorkerErrorPayload;
  } catch {
    payload = null;
  }

  if (!response.ok) {
    throw buildErrorFromPayload(
      payload && !("trackedCaseId" in payload) ? payload : null,
      response.status
    );
  }

  if (
    !payload ||
    !("trackedCaseId" in payload) ||
    typeof payload.trackedCaseId !== "string" ||
    typeof payload.movementsRead !== "number" ||
    typeof payload.newMovements !== "number" ||
    typeof payload.duplicateMovements !== "number" ||
    typeof payload.newDocuments !== "number" ||
    typeof payload.duplicateDocuments !== "number"
  ) {
    throw new BrowserWorkerConnectorError(
      "SAE_BROWSER_BAD_RESPONSE",
      "El worker respondió, pero no devolvió un resumen válido de sincronización del expediente.",
      "browser-worker/response",
      response.status
    );
  }

  return payload;
}

export async function refreshTrackedCaseViaBrowserWorker(
  trackedCaseId: string
): Promise<RefreshCaseFromSaeResult> {
  const session = await getSupabaseSession();

  if (!session) {
    throw new BrowserWorkerConnectorError(
      "SAE_BROWSER_NO_SESSION",
      "El worker browser necesita un usuario autenticado para refrescar el expediente bajo RLS.",
      "browser-worker/auth",
      401
    );
  }

  const endpoint = `${getBrowserConnectorUrl()}/sae/refresh-case-detail`;
  let response: Response;

  try {
    response = await fetch(endpoint, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${session.access_token}`
      },
      body: JSON.stringify({
        trackedCaseId
      })
    });
  } catch {
    throw new BrowserWorkerConnectorError(
      "SAE_BROWSER_WORKER_UNAVAILABLE",
      "Levantá el worker local con `npm run sae:browser-worker` y verificá `VITE_SAE_BROWSER_CONNECTOR_URL`.",
      "browser-worker/network"
    );
  }

  let payload: BrowserWorkerRefreshCaseResponse | BrowserWorkerErrorPayload | null = null;

  try {
    payload = (await response.json()) as
      | BrowserWorkerRefreshCaseResponse
      | BrowserWorkerErrorPayload;
  } catch {
    payload = null;
  }

  if (!response.ok) {
    throw buildErrorFromPayload(
      payload && !("trackedCaseId" in payload) ? payload : null,
      response.status
    );
  }

  if (
    !payload ||
    !("trackedCaseId" in payload) ||
    typeof payload.trackedCaseId !== "string" ||
    typeof payload.movementsRead !== "number" ||
    typeof payload.newMovements !== "number" ||
    typeof payload.duplicateMovements !== "number" ||
    typeof payload.newParties !== "number" ||
    !Array.isArray(payload.updatedFields)
  ) {
    throw new BrowserWorkerConnectorError(
      "SAE_BROWSER_BAD_RESPONSE",
      "El worker respondió, pero no devolvió un resumen válido de actualización desde SAE.",
      "browser-worker/response",
      response.status
    );
  }

  return payload;
}

export async function getCaseDocumentBinaryViaBrowserWorker(
  trackedCaseId: string,
  documentId: string
): Promise<CaseDocumentBinaryResult> {
  const session = await getSupabaseSession();

  if (!session) {
    throw new BrowserWorkerConnectorError(
      "SAE_BROWSER_NO_SESSION",
      "El worker browser necesita un usuario autenticado para abrir adjuntos bajo RLS.",
      "browser-worker/auth",
      401
    );
  }

  const endpoint = `${getBrowserConnectorUrl()}/documents/content`;
  let response: Response;

  try {
    response = await fetch(endpoint, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${session.access_token}`
      },
      body: JSON.stringify({
        trackedCaseId,
        documentId
      })
    });
  } catch {
    throw new BrowserWorkerConnectorError(
      "SAE_BROWSER_WORKER_UNAVAILABLE",
      "Levantá el worker local con `npm run sae:browser-worker` y verificá `VITE_SAE_BROWSER_CONNECTOR_URL`.",
      "browser-worker/network"
    );
  }

  if (!response.ok) {
    let payload: BrowserWorkerErrorPayload | null = null;

    try {
      payload = (await response.json()) as BrowserWorkerErrorPayload;
    } catch {
      payload = null;
    }

    throw buildErrorFromPayload(payload, response.status);
  }

  const blob = await response.blob();
  const fileNameHeader = response.headers.get("X-SAE-File-Name");

  return {
    documentId,
    fileName: fileNameHeader ? decodeURIComponent(fileNameHeader) : `${documentId}.pdf`,
    mimeType: response.headers.get("Content-Type") ?? blob.type ?? "application/pdf",
    mode: response.headers.get("X-SAE-Document-Mode") === "cached" ? "cached" : "remote",
    blob
  };
}

export async function generateLegalDraftViaBrowserWorker(
  input: GenerateLegalDraftInput
) {
  const session = await getSupabaseSession();

  if (!session) {
    throw new BrowserWorkerConnectorError(
      "SAE_BROWSER_NO_SESSION",
      "El worker browser necesita un usuario autenticado para leer el expediente y generar el borrador bajo RLS.",
      "browser-worker/auth",
      401
    );
  }

  const endpoint = `${getBrowserConnectorUrl()}/ai/generate-legal-draft`;
  let response: Response;

  try {
    response = await fetch(endpoint, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${session.access_token}`
      },
      body: JSON.stringify(input)
    });
  } catch {
    throw new BrowserWorkerConnectorError(
      "SAE_BROWSER_WORKER_UNAVAILABLE",
      "Levantá el worker local con `npm run sae:browser-worker` y verificá `VITE_SAE_BROWSER_CONNECTOR_URL`.",
      "browser-worker/network"
    );
  }

  let payload: BrowserWorkerLegalDraftResponse | BrowserWorkerErrorPayload | null = null;

  try {
    payload = (await response.json()) as
      | BrowserWorkerLegalDraftResponse
      | BrowserWorkerErrorPayload;
  } catch {
    payload = null;
  }

  if (!response.ok) {
    throw buildErrorFromPayload(
      payload && !("draft" in payload) ? payload : null,
      response.status
    );
  }

  if (
    !payload ||
    !("draft" in payload) ||
    typeof payload.draft !== "string" ||
    !("action" in payload) ||
    !("title" in payload) ||
    !("generatedAt" in payload) ||
    !("contextUsed" in payload) ||
    !Array.isArray(payload.contextUsed)
  ) {
    throw new BrowserWorkerConnectorError(
      "SAE_BROWSER_BAD_RESPONSE",
      "El worker respondió, pero no devolvió un borrador jurídico en un formato válido.",
      "browser-worker/response",
      response.status
    );
  }

  return {
    ...payload,
    mode:
      "mode" in payload &&
      (payload.mode === "automatic" || payload.mode === "intent" || payload.mode === "manual")
        ? payload.mode
        : inferLegalDraftModeFromAction(payload.action),
    intent: "intent" in payload && typeof payload.intent === "string" ? payload.intent : undefined
  };
}
