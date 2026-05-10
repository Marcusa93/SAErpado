import fs from "node:fs/promises";
import { createHash } from "node:crypto";

import { chromium, errors as playwrightErrors } from "playwright-core";

import { BrowserConnectorError } from "./errors.mjs";
import { authenticateBrowserSession } from "./flows/login.mjs";
import { openCaseWithBrowserSession } from "./flows/open-case.mjs";
import { searchCaseWithBrowserSession } from "./flows/search-case.mjs";
import { parseCaseSearchResponse } from "./normalize.mjs";
import { resolveStorageRoot } from "./session/storage.mjs";

const SAE_LOGIN_URL = "https://login.justucuman.gov.ar/login";
const SAE_CONSULTA_URL = "https://consultaexpedientes.justucuman.gov.ar/";
const SAE_API_URL = "https://conexpbe.justucuman.gov.ar/api";
const JSON_ACCEPT_HEADER = "application/json, text/plain, */*";
const DEFAULT_TIMEOUT_MS = 20_000;

function isRecord(value) {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

function unwrapDataArray(payload) {
  if (Array.isArray(payload)) {
    return payload;
  }

  if (isRecord(payload) && Array.isArray(payload.data)) {
    return payload.data;
  }

  return [];
}

function normalizeMyProceeding(entry, index) {
  const externalCaseId = String(entry.procid ?? entry.externalCaseId ?? entry.id ?? `my-proc-${index}`);
  const caseNumber = String(
    entry.number ??
      entry.nro_expediente ??
      entry.caseNumber ??
      `sin-numero-${index}`
  );
  const caption = String(
    entry.cover ??
      entry.caratula ??
      entry.caption ??
      `Expediente SAE ${caseNumber}`
  );

  return {
    externalCaseId,
    caseNumber,
    caption,
    court:
      typeof entry.unit === "string" && entry.unit.trim()
        ? entry.unit.trim()
        : typeof entry.unit_description === "string" && entry.unit_description.trim()
          ? entry.unit_description.trim()
          : undefined,
    jurisdiction:
      typeof entry.jurisdiction === "string" && entry.jurisdiction.trim()
        ? entry.jurisdiction.trim()
        : typeof entry.jurisdiction_description === "string" &&
            entry.jurisdiction_description.trim()
          ? entry.jurisdiction_description.trim()
          : undefined,
    rawPayload: entry
  };
}

function slugifyJurisdiction(value) {
  if (typeof value !== "string" || !value.trim()) {
    return "";
  }

  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

function stripHtmlToText(value) {
  if (typeof value !== "string" || !value.trim()) {
    return "";
  }

  return value
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/p>/gi, "\n")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/\r/g, "")
    .replace(/\n{3,}/g, "\n\n")
    .replace(/[ \t]{2,}/g, " ")
    .trim();
}

function safeText(value) {
  return typeof value === "string" && value.trim() ? value.trim() : undefined;
}

function parseSaeDate(value) {
  if (typeof value !== "string" || !value.trim()) {
    return null;
  }

  const normalized = value.trim();
  const match = normalized.match(
    /^(\d{1,2})\/(\d{1,2})\/(\d{2,4})(?:\s*(?:-|T)?\s*(\d{1,2}):(\d{2})(?::(\d{2}))?)?$/
  );

  if (match) {
    const [, day, month, year, hour, minute = "00", second = "00"] = match;
    const normalizedYear = year.length === 2 ? `20${year}` : year;
    const date = hour
      ? new Date(
          Number(normalizedYear),
          Number(month) - 1,
          Number(day),
          Number(hour),
          Number(minute),
          Number(second),
          0
        )
      : new Date(
          Number(normalizedYear),
          Number(month) - 1,
          Number(day),
          12,
          0,
          0,
          0
        );

    if (Number.isNaN(date.getTime())) {
      return null;
    }

    return date.toISOString();
  }

  if (normalized.includes("/")) {
    return null;
  }

  const isoCandidate = new Date(normalized);
  return Number.isNaN(isoCandidate.getTime()) ? null : isoCandidate.toISOString();
}

function extractEmbeddedSaeDate(value) {
  if (typeof value !== "string" || !value.trim()) {
    return null;
  }

  const match = value.match(
    /(\d{1,2}\/\d{1,2}\/\d{2,4}(?:\s*(?:-|T)?\s*\d{1,2}:\d{2}(?::\d{2})?)?)/
  );
  return match?.[1] ? parseSaeDate(match[1]) : null;
}

function buildHistoryFingerprint(caseNumber, date, title, body) {
  return createHash("sha256")
    .update([caseNumber, date, title, body ?? ""].join("|"))
    .digest("hex");
}

function buildDocumentFingerprint(
  caseNumber,
  relatedMovementFingerprint,
  name,
  externalDocumentId,
  externalUrl
) {
  return createHash("sha256")
    .update(
      [
        caseNumber,
        relatedMovementFingerprint,
        name,
        externalDocumentId ?? "",
        externalUrl ?? ""
      ].join("|")
    )
    .digest("hex");
}

function extractFileExtension(fileName, explicitExtension) {
  if (typeof explicitExtension === "string" && explicitExtension.trim()) {
    return explicitExtension.trim().toLowerCase().replace(/^\./, "");
  }

  if (typeof fileName !== "string" || !fileName.includes(".")) {
    return undefined;
  }

  return fileName.split(".").pop()?.trim().toLowerCase();
}

function inferMimeType(fileName, explicitMimeType, explicitExtension) {
  if (typeof explicitMimeType === "string" && explicitMimeType.trim()) {
    return explicitMimeType.trim().toLowerCase();
  }

  const extension = extractFileExtension(fileName, explicitExtension);

  switch (extension) {
    case "pdf":
      return "application/pdf";
    case "doc":
      return "application/msword";
    case "docx":
      return "application/vnd.openxmlformats-officedocument.wordprocessingml.document";
    case "jpg":
    case "jpeg":
      return "image/jpeg";
    case "png":
      return "image/png";
    default:
      return undefined;
  }
}

function deriveFileNameFromUrl(value) {
  if (typeof value !== "string" || !value.trim()) {
    return undefined;
  }

  try {
    const url = new URL(value, SAE_CONSULTA_URL);
    const segment = url.pathname.split("/").pop();

    return segment ? decodeURIComponent(segment) : undefined;
  } catch {
    return undefined;
  }
}

function inferDocumentType({ name, sourceLabel, movementTitle }) {
  const normalized = [name, sourceLabel, movementTitle].filter(Boolean).join(" ").toLowerCase();

  if (normalized.includes("cédula") || normalized.includes("cedula")) {
    return "cedula";
  }

  if (normalized.includes("sentencia")) {
    return "sentencia";
  }

  if (normalized.includes("audiencia")) {
    return "audiencia";
  }

  if (normalized.includes("pericia") || normalized.includes("pericial")) {
    return "pericia";
  }

  if (normalized.includes("contestacion") || normalized.includes("escrito")) {
    return "escrito";
  }

  if (normalized.includes("traslado")) {
    return "traslado";
  }

  return "documento";
}

function encodeSaeFileName(fileName) {
  return Buffer.from(fileName, "latin1").toString("base64");
}

function resolveAbsoluteUrl(value) {
  if (typeof value !== "string" || !value.trim()) {
    return undefined;
  }

  try {
    return new URL(value, SAE_CONSULTA_URL).toString();
  } catch {
    return undefined;
  }
}

function extractDocumentName(entry) {
  return (
    safeText(entry?.nombre) ??
    safeText(entry?.name) ??
    safeText(entry?.filename) ??
    safeText(entry?.fileName) ??
    safeText(entry?.label) ??
    safeText(entry?.dscr) ??
    deriveFileNameFromUrl(
      safeText(entry?.link) ?? safeText(entry?.url) ?? safeText(entry?.href)
    )
  );
}

function buildDerivedDocumentId(historyId, fileName, explicitId) {
  const normalizedExplicitId = safeText(
    explicitId != null ? String(explicitId) : undefined
  );

  if (normalizedExplicitId) {
    return normalizedExplicitId;
  }

  if (!historyId || !fileName) {
    return undefined;
  }

  return `${historyId}:${encodeSaeFileName(fileName)}`;
}

function normalizeDocumentReference(
  entry,
  story,
  movement,
  proceedingContext,
  sourceLabel
) {
  if (!isRecord(entry)) {
    return null;
  }

  const name = extractDocumentName(entry);

  if (!name) {
    return null;
  }

  const historyId = safeText(story?.histid != null ? String(story.histid) : undefined);
  const externalUrl = resolveAbsoluteUrl(
    safeText(entry.link) ?? safeText(entry.url) ?? safeText(entry.href)
  );
  const fileExtension = extractFileExtension(
    name,
    safeText(entry.extension) ?? safeText(entry.ext)
  );
  const mimeType = inferMimeType(
    name,
    safeText(entry.mimeType) ?? safeText(entry.mime_type),
    fileExtension
  );
  const externalDocumentId = buildDerivedDocumentId(
    historyId,
    name,
    entry.id ?? entry.documentId ?? entry.document_id ?? entry.archivo_id
  );
  const hasBinaryAvailable = Boolean(
    proceedingContext.externalCaseId &&
      proceedingContext.jurisdictionId &&
      historyId &&
      name
  );

  return {
    relatedMovementFingerprint: movement.fingerprint,
    externalDocumentId,
    externalCaseId: proceedingContext.externalCaseId,
    externalUrl,
    name,
    documentType: inferDocumentType({
      name,
      sourceLabel,
      movementTitle: movement.title
    }),
    mimeType,
    fileExtension,
    fileSizeBytes:
      typeof entry.size === "number"
        ? entry.size
        : typeof entry.filesize === "number"
          ? entry.filesize
          : undefined,
    fingerprint: buildDocumentFingerprint(
      proceedingContext.caseNumber,
      movement.fingerprint,
      name,
      externalDocumentId,
      externalUrl
    ),
    hasBinaryAvailable,
    downloadStatus: hasBinaryAvailable ? "available_remote" : "pending",
    sourceLabel,
    rawPayload: {
      sourceLabel,
      historyId,
      proceedingId: proceedingContext.externalCaseId,
      jurisdictionId: proceedingContext.jurisdictionId,
      fileName: name,
      fileTokenBase64: historyId ? encodeSaeFileName(name) : null,
      externalUrl,
      fileExtension,
      mimeType,
      sourceEntry: entry
    }
  };
}

function extractMovementDocuments(story, historyText, movement, proceedingContext) {
  const collections = [
    {
      label: "Adjunto SAE",
      entries: Array.isArray(story?.archivos) ? story.archivos : []
    },
    {
      label: "Adjunto historia SAE",
      entries: Array.isArray(historyText?.history?.archivos) ? historyText.history.archivos : []
    },
    {
      label: "Vínculo SAE",
      entries: Array.isArray(story?.vinculos) ? story.vinculos : []
    },
    {
      label: "Vínculo historia SAE",
      entries: Array.isArray(historyText?.history?.vinculos) ? historyText.history.vinculos : []
    }
  ];

  const seenFingerprints = new Set();
  const documents = [];

  collections.forEach((collection) => {
    collection.entries
      .filter((entry) => isRecord(entry))
      .forEach((entry) => {
        const normalized = normalizeDocumentReference(
          entry,
          story,
          movement,
          proceedingContext,
          collection.label
        );

        if (!normalized || seenFingerprints.has(normalized.fingerprint)) {
          return;
        }

        seenFingerprints.add(normalized.fingerprint);
        documents.push(normalized);
      });
  });

  return documents;
}

function resolveDownloadUrlFromPayload(payload) {
  const candidate =
    typeof payload === "string"
      ? payload
      : isRecord(payload)
        ? safeText(payload.url) ??
          safeText(payload.link) ??
          safeText(payload.href) ??
          safeText(payload.data) ??
          (isRecord(payload.data)
            ? safeText(payload.data.url) ??
              safeText(payload.data.link) ??
              safeText(payload.data.href)
            : undefined)
        : undefined;

  return resolveAbsoluteUrl(candidate);
}

function readContentType(headers) {
  if (!headers || typeof headers !== "object") {
    return undefined;
  }

  return safeText(headers["content-type"] ?? headers["Content-Type"]);
}

function inferMovementType(title) {
  const normalized = title.toLowerCase();

  if (normalized.includes("cédula") || normalized.includes("cedula")) {
    return "cedula";
  }

  if (normalized.includes("sentencia")) {
    return "sentencia";
  }

  if (normalized.includes("prove")) {
    return "proveido";
  }

  if (normalized.includes("decreto")) {
    return "decreto";
  }

  if (normalized.includes("resol")) {
    return "resolucion";
  }

  if (normalized.includes("traslado")) {
    return "traslado";
  }

  return "actuacion";
}

function extractMyProceedings(payload) {
  const root =
    isRecord(payload) && isRecord(payload.data)
      ? payload.data
      : isRecord(payload)
        ? payload
        : {};

  const proceedingsSource = Array.isArray(root.proceedings)
    ? root.proceedings
    : Array.isArray(payload?.proceedings)
      ? payload.proceedings
      : [];

  return proceedingsSource
    .filter((entry) => isRecord(entry))
    .map((entry, index) => normalizeMyProceeding(entry, index));
}

function extractHistoryCollection(payload) {
  const root =
    isRecord(payload) && isRecord(payload.data)
      ? payload.data
      : isRecord(payload)
        ? payload
        : {};

  const stories = Array.isArray(root.stories)
    ? root.stories.filter((entry) => isRecord(entry))
    : [];
  const proceeding = isRecord(root.proceeding) ? root.proceeding : null;

  return {
    stories,
    proceeding
  };
}

function extractHistoryTextPayload(payload) {
  const root =
    isRecord(payload) && isRecord(payload.data)
      ? payload.data
      : isRecord(payload)
        ? payload
        : {};

  return {
    history: isRecord(root.history) ? root.history : null,
    registry: isRecord(root.registry) ? root.registry : null
  };
}

function buildCaseCaption(proceeding, fallbackCaption) {
  const actor = safeText(proceeding?.acto);
  const defendant = safeText(proceeding?.dema);
  const subject = safeText(proceeding?.tipo_proceso);

  if (actor && defendant && subject) {
    return `${actor} C/ ${defendant} S/ ${subject}`;
  }

  return fallbackCaption;
}

function extractProceedingParties(proceeding) {
  const entries = [
    {
      role: "actor",
      name: safeText(proceeding?.acto)
    },
    {
      role: "demandado",
      name: safeText(proceeding?.dema)
    }
  ];

  return entries.filter((entry) => entry.name);
}

function buildHistorySourceUrl(proceedingContext, historyId) {
  const jurisdictionSlug =
    safeText(proceedingContext.jurisdictionSlug) ||
    slugifyJurisdiction(proceedingContext.jurisdictionLabel);
  const caseNumber = safeText(proceedingContext.caseNumber);

  if (!jurisdictionSlug || !caseNumber || !historyId) {
    return undefined;
  }

  return `${SAE_CONSULTA_URL}${jurisdictionSlug}/expediente/${encodeURIComponent(caseNumber)}/historia?v=${encodeURIComponent(String(historyId))}`;
}

function buildHistoryMovement(story, historyText, proceedingContext) {
  const title = safeText(story.dscr) || "Actuación SAE";
  const date =
    parseSaeDate(story.fechaDeposito) ??
    parseSaeDate(story.fecha) ??
    extractEmbeddedSaeDate(story.dscr) ??
    new Date().toISOString();
  const detailText = stripHtmlToText(historyText?.history?.texto);
  const fallbackSummaryParts = [
    safeText(story.fechaDeposito)
      ? `Depositado en casillero virtual el ${story.fechaDeposito}.`
      : null,
    story.firm ? "Actuación firmada digitalmente." : null,
    Array.isArray(historyText?.history?.archivos) && historyText.history.archivos.length > 0
      ? `Adjuntos: ${historyText.history.archivos.length}.`
      : null,
    Array.isArray(historyText?.history?.vinculos) && historyText.history.vinculos.length > 0
      ? `Vínculos: ${historyText.history.vinculos.length}.`
      : null
  ]
    .filter(Boolean)
    .join(" ");

  const body = detailText || fallbackSummaryParts || undefined;

  return {
    externalId: safeText(story.histid != null ? String(story.histid) : undefined),
    date,
    title,
    body,
    movementType: inferMovementType(title),
    fingerprint: buildHistoryFingerprint(
      proceedingContext.caseNumber,
      date,
      title,
      body ?? ""
    ),
    sourceUrl: buildHistorySourceUrl(proceedingContext, story.histid),
    rawPayload: {
      story,
      history: historyText?.history ?? null,
      registry: historyText?.registry ?? null
    }
  };
}

async function parseJsonBody(response, scope, details) {
  const text = await response.text();

  if (!text.trim()) {
    return null;
  }

  try {
    return JSON.parse(text);
  } catch {
    throw new BrowserConnectorError(
      "SAE_BROWSER_PARSE_ERROR",
      scope,
      "SAE respondió algo que no pudimos interpretar como JSON.",
      "El portal devolvió HTML o un payload inesperado después del login browser.",
      response.status,
      details
    );
  }
}

async function performFetch(url, init, errorConfig) {
  try {
    return await fetch(url, init);
  } catch (error) {
    throw new BrowserConnectorError(
      errorConfig.code,
      errorConfig.scope,
      errorConfig.message,
      errorConfig.probableCause,
      502,
      {
        ...(errorConfig.details ?? {}),
        reason: error instanceof Error ? error.message : String(error)
      }
    );
  }
}

function mapJurisdictions(payload) {
  return unwrapDataArray(payload)
    .filter((entry) => isRecord(entry))
    .map((entry) => ({
      id: typeof entry.id === "number" ? entry.id : Number(entry.id),
      description:
        typeof entry.description === "string" ? entry.description : undefined,
      slug: typeof entry.slug === "string" ? entry.slug : undefined
    }))
    .filter((entry) => Number.isFinite(entry.id));
}

function orderJurisdictions(jurisdictions, hint) {
  const normalizedHint = hint?.trim().toLowerCase();

  if (!normalizedHint) {
    return jurisdictions;
  }

  return [...jurisdictions].sort((left, right) => {
    const leftScore =
      Number(left.description?.toLowerCase().includes(normalizedHint) ?? false) * 2 +
      Number(left.slug?.toLowerCase().includes(normalizedHint) ?? false);
    const rightScore =
      Number(right.description?.toLowerCase().includes(normalizedHint) ?? false) * 2 +
      Number(right.slug?.toLowerCase().includes(normalizedHint) ?? false);

    return rightScore - leftScore;
  });
}

async function listAllJurisdictions() {
  const centersResponse = await performFetch(
    `${SAE_API_URL}/centers`,
    {
      headers: {
        Accept: JSON_ACCEPT_HEADER
      }
    },
    {
      code: "SAE_BROWSER_CATALOG_NETWORK",
      scope: "browser-case-search",
      message: "No pudimos leer el catálogo público de centros judiciales.",
      probableCause: "Hubo un problema de red al consultar la API pública de SAE.",
      details: {
        endpoint: "/centers"
      }
    }
  );

  if (!centersResponse.ok) {
    throw new BrowserConnectorError(
      "SAE_BROWSER_CATALOG_UNAVAILABLE",
      "browser-case-search",
      "No pudimos obtener el catálogo de centros judiciales.",
      "SAE no respondió correctamente al catálogo público de centros.",
      centersResponse.status
    );
  }

  const centersPayload = await parseJsonBody(centersResponse, "browser-case-search", {
    endpoint: "/centers"
  });
  const centers = unwrapDataArray(centersPayload)
    .filter((entry) => isRecord(entry))
    .map((entry) => ({
      id: typeof entry.id === "number" ? entry.id : Number(entry.id)
    }))
    .filter((entry) => Number.isFinite(entry.id));

  const jurisdictions = new Map();

  for (const center of centers) {
    const response = await performFetch(
      `${SAE_API_URL}/jurisdictions?center=${center.id}&full=1`,
      {
        headers: {
          Accept: JSON_ACCEPT_HEADER
        }
      },
      {
        code: "SAE_BROWSER_CATALOG_NETWORK",
        scope: "browser-case-search",
        message: "No pudimos leer el catálogo de jurisdicciones de SAE.",
        probableCause: "Hubo un problema de red al consultar las jurisdicciones públicas.",
        details: {
          centerId: center.id,
          endpoint: "/jurisdictions"
        }
      }
    );

    if (!response.ok) {
      continue;
    }

    const payload = await parseJsonBody(response, "browser-case-search", {
      centerId: center.id,
      endpoint: "/jurisdictions"
    });

    mapJurisdictions(payload).forEach((jurisdiction) => {
      jurisdictions.set(jurisdiction.id, jurisdiction);
    });
  }

  return Array.from(jurisdictions.values());
}

function resolveChromeExecutablePath() {
  const configuredPath = process.env.SAE_BROWSER_CHROME_PATH?.trim();

  if (configuredPath) {
    return configuredPath;
  }

  return "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
}

async function findFirstVisibleLocator(page, selectors, config) {
  for (const selector of selectors) {
    const locator = page.locator(selector).first();

    try {
      await locator.waitFor({
        state: "visible",
        timeout: config.timeoutMs
      });
      return locator;
    } catch {
      continue;
    }
  }

  throw new BrowserConnectorError(
    "SAE_BROWSER_SELECTOR_MISSING",
    config.scope,
    config.message,
    config.probableCause,
    500,
    {
      selectors
    }
  );
}

function isInvalidCredentialsText(text) {
  const normalized = text.toLowerCase();
  return (
    normalized.includes("credenciales") ||
    normalized.includes("incorrect") ||
    normalized.includes("inválid") ||
    normalized.includes("invalida") ||
    normalized.includes("invalido")
  );
}

async function readPageText(page) {
  try {
    return await page.locator("body").innerText();
  } catch {
    return "";
  }
}

export class BrowserConnector {
  constructor(options = {}) {
    this.headless = String(process.env.SAE_BROWSER_HEADLESS ?? "true") !== "false";
    this.timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS;
    this.storageRoot = resolveStorageRoot();
  }

  async authenticate(credentials, sessionKey) {
    return authenticateBrowserSession({
      credentials,
      sessionKey,
      storageRoot: this.storageRoot,
      tryReuseSession: (storageStatePath) => this.tryReuseSession(storageStatePath),
      loginWithBrowser: (nextCredentials, storageStatePath) =>
        this.loginWithBrowser(nextCredentials, storageStatePath)
    });
  }

  async searchCase(input, auth) {
    return searchCaseWithBrowserSession({
      input: {
        ...input,
        auth
      },
      authenticate: (credentials, sessionKey) => this.authenticate(credentials, sessionKey),
      closeSession: (session) => this.closeSession(session),
      listAllJurisdictions,
      orderJurisdictions,
      browserFetchJson: (context, url, token, scope) =>
        this.browserFetchJson(context, url, token, scope),
      parseCaseSearchResponse,
      apiUrl: SAE_API_URL
    });
  }

  async openCase(input, auth) {
    return openCaseWithBrowserSession({
      input: {
        ...input,
        auth
      },
      authenticate: (credentials, sessionKey) => this.authenticate(credentials, sessionKey),
      closeSession: (session) => this.closeSession(session),
      browserFetchJson: (context, url, token, scope) =>
        this.browserFetchJson(context, url, token, scope),
      extractHistoryCollection,
      readPageText,
      apiUrl: SAE_API_URL,
      consultaUrl: SAE_CONSULTA_URL
    });
  }

  async importMyProceedings(auth) {
    const session = await this.authenticate(auth.credentials, auth.sessionKey);

    try {
      const response = await this.browserFetchJson(
        session.context,
        `${SAE_API_URL}/user`,
        session.token
      );

      if (response.status === 401 || response.status === 403) {
        throw new BrowserConnectorError(
          "SAE_BROWSER_SESSION_REJECTED",
          "browser-import-my-cases",
          "La sesión generada por navegador no fue aceptada al leer Mis Expedientes.",
          "El token del navegador expiró o SAE rechazó el acceso a /user.",
          response.status
        );
      }

      if (!response.ok) {
        throw new BrowserConnectorError(
          "SAE_BROWSER_UNEXPECTED_PAGE",
          "browser-import-my-cases",
          "SAE respondió con un estado inesperado al leer Mis Expedientes.",
          "El portal no devolvió un payload utilizable desde /user.",
          response.status
        );
      }

      let payload = null;

      if (response.text.trim()) {
        try {
          payload = JSON.parse(response.text);
        } catch {
          throw new BrowserConnectorError(
            "SAE_BROWSER_PARSE_ERROR",
            "browser-import-my-cases",
            "No pudimos interpretar el payload de Mis Expedientes.",
            "El endpoint /user devolvió un formato distinto al esperado.",
            response.status
          );
        }
      }

      const proceedings = extractMyProceedings(payload);

      await session.context.storageState({ path: session.storageStatePath });

      return {
        proceedings,
        meta: {
          connectorMode: "browser",
          reusedSession: session.reusedSession,
          storageStatePath: session.storageStatePath
        }
      };
    } finally {
      await this.closeSession(session);
    }
  }

  async syncCaseDetail(input, auth) {
    const session = await this.authenticate(auth.credentials, auth.sessionKey);

    try {
      const historyUrl = new URL(`${SAE_API_URL}/user/proceedings/history`);
      historyUrl.searchParams.set("jurisdiction", String(input.jurisdictionId));
      historyUrl.searchParams.set("proceeding", String(input.externalCaseId));

      const historyResponse = await this.browserFetchJson(
        session.context,
        historyUrl.toString(),
        session.token,
        "browser-case-detail"
      );

      if (historyResponse.status === 401 || historyResponse.status === 403) {
        throw new BrowserConnectorError(
          "SAE_BROWSER_SESSION_REJECTED",
          "browser-case-detail",
          "La sesión generada por navegador no fue aceptada al leer la historia del expediente.",
          "El token del navegador expiró o SAE rechazó el acceso a /user/proceedings/history.",
          historyResponse.status,
          {
            externalCaseId: input.externalCaseId,
            jurisdictionId: input.jurisdictionId
          }
        );
      }

      if (!historyResponse.ok) {
        throw new BrowserConnectorError(
          "SAE_BROWSER_CASE_HISTORY_ERROR",
          "browser-case-detail",
          "SAE respondió con un estado inesperado al leer la historia del expediente.",
          "El portal no devolvió un payload utilizable para el historial del expediente.",
          historyResponse.status,
          {
            externalCaseId: input.externalCaseId,
            jurisdictionId: input.jurisdictionId
          }
        );
      }

      let historyPayload = null;

      if (historyResponse.text.trim()) {
        try {
          historyPayload = JSON.parse(historyResponse.text);
        } catch {
          throw new BrowserConnectorError(
            "SAE_BROWSER_PARSE_ERROR",
            "browser-case-detail",
            "No pudimos interpretar el payload de historia del expediente.",
            "El endpoint /user/proceedings/history devolvió un formato distinto al esperado.",
            historyResponse.status,
            {
              externalCaseId: input.externalCaseId,
              jurisdictionId: input.jurisdictionId
            }
          );
        }
      }

      const { stories, proceeding } = extractHistoryCollection(historyPayload);

      if (!stories.length) {
        throw new BrowserConnectorError(
          "SAE_BROWSER_CASE_HISTORY_EMPTY",
          "browser-case-detail",
          "SAE respondió, pero no devolvió actuaciones visibles para este expediente.",
          "La consulta autenticada fue válida, pero el expediente todavía no expone historia en el portal o cambió el payload.",
          404,
          {
            externalCaseId: input.externalCaseId,
            jurisdictionId: input.jurisdictionId
          }
        );
      }

      const sortedStories = [...stories].sort((left, right) => {
        const leftTime =
          parseSaeDate(left.fechaDeposito) ??
          parseSaeDate(left.fecha) ??
          extractEmbeddedSaeDate(left.dscr) ??
          "";
        const rightTime =
          parseSaeDate(right.fechaDeposito) ??
          parseSaeDate(right.fecha) ??
          extractEmbeddedSaeDate(right.dscr) ??
          "";

        return new Date(rightTime).getTime() - new Date(leftTime).getTime();
      });

      const detailedStories = await Promise.all(
        sortedStories.slice(0, 5).map(async (story) => {
          const historyTextUrl = new URL(`${SAE_API_URL}/user/proceedings/history/text`);
          historyTextUrl.searchParams.set("jurisdiction", String(input.jurisdictionId));
          historyTextUrl.searchParams.set("proceeding", String(input.externalCaseId));
          historyTextUrl.searchParams.set("history", String(story.histid));

          const textResponse = await this.browserFetchJson(
            session.context,
            historyTextUrl.toString(),
            session.token,
            "browser-case-detail"
          );

          if (!textResponse.ok) {
            return {
              story,
              textPayload: null
            };
          }

          try {
            return {
              story,
              textPayload: extractHistoryTextPayload(JSON.parse(textResponse.text))
            };
          } catch {
            return {
              story,
              textPayload: null
            };
          }
        })
      );

      const historyTextById = new Map(
        detailedStories.map((entry) => [String(entry.story.histid), entry.textPayload])
      );

      const proceedingContext = {
        externalCaseId: input.externalCaseId,
        jurisdictionId: input.jurisdictionId,
        caseNumber: input.caseNumber,
        caption: buildCaseCaption(proceeding, input.caption),
        court:
          safeText(proceeding?.juzgado?.dscr) ??
          safeText(proceeding?.juzgado) ??
          input.court,
        jurisdictionLabel:
          safeText(proceeding?.jurisdiction_description) ??
          safeText(proceeding?.jurisdiction) ??
          input.jurisdiction,
        jurisdictionSlug:
          safeText(proceeding?.jurisdiction_slug) ??
          safeText(input.jurisdictionSlug)
      };

      const syncedItems = sortedStories.map((story) => {
        const historyText = historyTextById.get(String(story.histid));
        const movement = buildHistoryMovement(story, historyText, proceedingContext);

        return {
          movement,
          documents: extractMovementDocuments(
            story,
            historyText,
            movement,
            proceedingContext
          )
        };
      });
      const movements = syncedItems.map((entry) => entry.movement);
      const documents = syncedItems.flatMap((entry) => entry.documents);

      await session.context.storageState({ path: session.storageStatePath });

      return {
        movements,
        documents,
        proceeding: proceeding
          ? {
              caption: proceedingContext.caption,
              court: proceedingContext.court,
              jurisdiction: proceedingContext.jurisdictionLabel,
              subjectMatter: safeText(proceeding?.tipo_proceso),
              proceduralStatus: safeText(proceeding?.ultimo_tramite),
              parties: extractProceedingParties(proceeding),
              rawPayload: proceeding
            }
          : null,
        meta: {
          connectorMode: "browser",
          reusedSession: session.reusedSession,
          storageStatePath: session.storageStatePath,
          latestActivityAt: movements[0]?.date ?? null
        }
      };
    } finally {
      await this.closeSession(session);
    }
  }

  async downloadDocumentByReference(input, auth) {
    const session = await this.authenticate(auth.credentials, auth.sessionKey);

    try {
      const contentTypeHint = inferMimeType(
        input.fileName,
        input.mimeType,
        input.fileExtension
      );
      let binaryResult = null;

      if (
        input.jurisdictionId &&
        input.externalCaseId &&
        input.historyId &&
        input.fileName
      ) {
        const historyFileResponse = await this.browserPostJson(
          session.context,
          `${SAE_API_URL}/user/proceedings/history/file`,
          session.token,
          {
            jurisdiction: String(input.jurisdictionId),
            proceeding: String(input.externalCaseId),
            history: String(input.historyId),
            file: encodeSaeFileName(input.fileName)
          },
          "browser-document"
        );

        if (historyFileResponse.status === 401 || historyFileResponse.status === 403) {
          throw new BrowserConnectorError(
            "SAE_BROWSER_DOCUMENT_SESSION_REJECTED",
            "browser-document",
            "La sesión del navegador no fue aceptada al pedir el adjunto en SAE.",
            "El token expiró o el portal rechazó el acceso al archivo del expediente.",
            historyFileResponse.status,
            {
              documentId: input.documentId,
              historyId: input.historyId
            }
          );
        }

        if (historyFileResponse.ok) {
          const resolvedUrl = resolveDownloadUrlFromPayload(historyFileResponse.payload);

          if (resolvedUrl) {
            binaryResult = await this.browserFetchBinary(
              session.context,
              resolvedUrl,
              session.token,
              "browser-document"
            );
          } else if (
            readContentType(historyFileResponse.headers)?.includes("application/pdf")
          ) {
            binaryResult = {
              ok: true,
              status: historyFileResponse.status,
              headers: historyFileResponse.headers,
              body: historyFileResponse.body
            };
          }
        }
      }

      if (!binaryResult && input.externalUrl) {
        binaryResult = await this.browserFetchBinary(
          session.context,
          input.externalUrl,
          session.token,
          "browser-document"
        );
      }

      if (!binaryResult) {
        throw new BrowserConnectorError(
          "SAE_BROWSER_DOCUMENT_REFERENCE_MISSING",
          "browser-document",
          "No encontramos una referencia utilizable para descargar el documento desde SAE.",
          "El documento no tiene historia/archivo suficiente o el portal cambió la forma de exponer adjuntos.",
          404,
          {
            documentId: input.documentId
          }
        );
      }

      if (binaryResult.status === 401 || binaryResult.status === 403) {
        throw new BrowserConnectorError(
          "SAE_BROWSER_DOCUMENT_SESSION_REJECTED",
          "browser-document",
          "La sesión del navegador no fue aceptada al descargar el archivo desde SAE.",
          "El token expiró o el portal rechazó el acceso al binario.",
          binaryResult.status,
          {
            documentId: input.documentId
          }
        );
      }

      if (!binaryResult.ok) {
        throw new BrowserConnectorError(
          "SAE_BROWSER_DOCUMENT_DOWNLOAD_ERROR",
          "browser-document",
          "SAE respondió con un estado inesperado al descargar el documento.",
          "El archivo ya no está disponible, la sesión expiró o el portal cambió el endpoint de adjuntos.",
          binaryResult.status,
          {
            documentId: input.documentId,
            externalUrl: input.externalUrl ?? null
          }
        );
      }

      const responseContentType = readContentType(binaryResult.headers) ?? contentTypeHint;

      if (!responseContentType) {
        throw new BrowserConnectorError(
          "SAE_BROWSER_DOCUMENT_PARSE_ERROR",
          "browser-document",
          "No pudimos determinar el tipo del archivo descargado desde SAE.",
          "El portal devolvió una respuesta sin content-type reconocible.",
          502,
          {
            documentId: input.documentId
          }
        );
      }

      if (responseContentType.includes("text/html")) {
        throw new BrowserConnectorError(
          "SAE_BROWSER_DOCUMENT_PARSE_ERROR",
          "browser-document",
          "SAE devolvió HTML en lugar del archivo solicitado.",
          "El portal redirigió a una página intermedia o cambió el flujo de descarga del adjunto.",
          502,
          {
            documentId: input.documentId
          }
        );
      }

      return {
        fileName: input.fileName,
        mimeType: responseContentType,
        mode: "remote",
        body: binaryResult.body
      };
    } finally {
      await this.closeSession(session);
    }
  }

  async tryReuseSession(storageStatePath) {
    try {
      await fs.access(storageStatePath);
    } catch {
      return null;
    }

    const { browser, context, page } = await this.launchContext({
      storageStatePath
    });

    try {
      await page.goto(SAE_CONSULTA_URL, {
        waitUntil: "domcontentloaded",
        timeout: this.timeoutMs
      });

      const token = await this.waitForSaeToken(page, context, 8_000).catch(() => null);

      if (!token) {
        await page.close().catch(() => undefined);
        await context.close().catch(() => undefined);
        await browser.close().catch(() => undefined);
        return null;
      }

      const isValid = await this.probeAuthenticatedApi(context, token);

      if (!isValid) {
        await page.close().catch(() => undefined);
        await context.close().catch(() => undefined);
        await browser.close().catch(() => undefined);
        return null;
      }

      return {
        browser,
        context,
        page,
        token
      };
    } catch (error) {
      await page.close().catch(() => undefined);
      await context.close().catch(() => undefined);
      await browser.close().catch(() => undefined);
      throw error;
    }
  }

  async loginWithBrowser(credentials, storageStatePath) {
    const { browser, context, page } = await this.launchContext();

    try {
      await page.goto(SAE_LOGIN_URL, {
        waitUntil: "domcontentloaded",
        timeout: this.timeoutMs
      });

      const usernameField = await findFirstVisibleLocator(page, [
        'input[name="username"]',
        'input[name="user"]',
        'input[type="text"]',
        'input[inputmode="numeric"]'
      ], {
        scope: "browser-auth",
        timeoutMs: 5_000,
        message: "No encontramos el campo de usuario en el login SAE.",
        probableCause: "La pantalla de login cambió y hay que actualizar los selectores."
      });

      const passwordField = await findFirstVisibleLocator(page, [
        'input[name="password"]',
        'input[type="password"]'
      ], {
        scope: "browser-auth",
        timeoutMs: 5_000,
        message: "No encontramos el campo de contraseña en el login SAE.",
        probableCause: "La pantalla de login cambió y hay que actualizar los selectores."
      });

      await usernameField.fill(credentials.username);
      await passwordField.fill(credentials.password);

      const submitButton = await findFirstVisibleLocator(page, [
        'button[type="submit"]',
        'input[type="submit"]',
        'button:has-text("Ingresar")',
        'button:has-text("Iniciar sesión")',
        'button:has-text("Acceder")'
      ], {
        scope: "browser-auth",
        timeoutMs: 5_000,
        message: "No encontramos el botón de acceso en SAE.",
        probableCause: "La pantalla de login cambió y hay que actualizar los selectores."
      });

      await Promise.allSettled([
        page.waitForURL((url) => !url.toString().includes("login.justucuman.gov.ar/login"), {
          timeout: 12_000
        }),
        submitButton.click()
      ]);

      await page.goto(SAE_CONSULTA_URL, {
        waitUntil: "domcontentloaded",
        timeout: this.timeoutMs
      });

      const token = await this.waitForSaeToken(page, context, 15_000).catch(async (error) => {
        const bodyText = await readPageText(page);

        if (
          page.url().includes("login.justucuman.gov.ar") ||
          isInvalidCredentialsText(bodyText)
        ) {
          throw new BrowserConnectorError(
            "SAE_BROWSER_LOGIN_INVALID",
            "browser-auth",
            "SAE no aceptó las credenciales informadas en el login browser.",
            "El navegador volvió al formulario de login o mostró un mensaje de credenciales inválidas.",
            401,
            {
              url: page.url()
            }
          );
        }

        throw error;
      });

      const isValid = await this.probeAuthenticatedApi(context, token);

      if (!isValid) {
        throw new BrowserConnectorError(
          "SAE_BROWSER_UNEXPECTED_PAGE",
          "browser-auth",
          "El navegador llegó a SAE, pero no pudimos confirmar una sesión utilizable.",
          "La autenticación pareció completarse, pero el token no habilitó el endpoint /user.",
          502,
          {
            url: page.url()
          }
        );
      }

      return {
        browser,
        context,
        page,
        token
      };
    } catch (error) {
      await page.close().catch(() => undefined);
      await context.close().catch(() => undefined);
      await browser.close().catch(() => undefined);

      if (error instanceof playwrightErrors.TimeoutError) {
        throw new BrowserConnectorError(
          "SAE_BROWSER_TIMEOUT",
          "browser-auth",
          "El BrowserConnector agotó el tiempo de espera durante el login SAE.",
          "La página tardó demasiado en responder o cambió el flujo esperado de navegación.",
          504
        );
      }

      throw error;
    }
  }

  async launchContext(options = {}) {
    const executablePath = resolveChromeExecutablePath();
    const browser = await chromium.launch({
      executablePath,
      headless: this.headless
    });
    const context = await browser.newContext(
      options.storageStatePath ? { storageState: options.storageStatePath } : undefined
    );
    const page = await context.newPage();

    return {
      browser,
      context,
      page
    };
  }

  async waitForSaeToken(page, context, timeoutMs) {
    const startedAt = Date.now();

    while (Date.now() - startedAt < timeoutMs) {
      const token = await this.readSaeToken(page, context);

      if (token) {
        return token;
      }

      await page.waitForTimeout(400);
    }

    throw new BrowserConnectorError(
      "SAE_BROWSER_TIMEOUT",
      "browser-auth",
      "El BrowserConnector no logró capturar `saeToken` a tiempo.",
      "SAE no materializó la sesión en cookies/localStorage o cambió la post-autenticación.",
      504,
      {
        url: page.url()
      }
    );
  }

  async readSaeToken(page, context) {
    const cookies = await context.cookies().catch(() => []);
    const cookieToken =
      cookies.find((cookie) => cookie.name === "saeToken")?.value?.trim() ?? "";

    if (cookieToken) {
      return cookieToken;
    }

    try {
      const token = await page.evaluate(() => {
        const cookieMatch = document.cookie.match(/(?:^|;\s*)saeToken=([^;]+)/i);

        if (cookieMatch?.[1]) {
          return decodeURIComponent(cookieMatch[1]);
        }

        const localStorageToken =
          window.localStorage.getItem("saeToken") ??
          window.sessionStorage.getItem("saeToken");

        if (localStorageToken && localStorageToken.trim()) {
          return localStorageToken.trim();
        }

        return null;
      });

      return typeof token === "string" && token.trim() ? token.trim() : null;
    } catch {
      return null;
    }
  }

  async probeAuthenticatedApi(context, token) {
    const response = await this.browserFetchJson(
      context,
      `${SAE_API_URL}/user`,
      token,
      "browser-auth"
    );
    return response.ok;
  }

  async browserFetchJson(context, url, token, scope = "browser-case-search") {
    try {
      const response = await context.request.get(url, {
        headers: {
          Accept: JSON_ACCEPT_HEADER,
          Authorization: token ? `Bearer ${token}` : ""
        },
        failOnStatusCode: false
      });

      return {
        ok: response.ok(),
        status: response.status(),
        text: await response.text()
      };
    } catch (error) {
      throw new BrowserConnectorError(
        "SAE_BROWSER_NETWORK",
        scope,
        "No pudimos consultar SAE desde el contexto del navegador.",
        "El worker no logró completar el fetch autenticado desde la página real de SAE.",
        502,
        {
          url,
          reason: error instanceof Error ? error.message : String(error)
        }
      );
    }
  }

  async browserPostJson(context, url, token, payload, scope = "browser-document") {
    try {
      const response = await context.request.post(url, {
        headers: {
          Accept: JSON_ACCEPT_HEADER,
          Authorization: token ? `Bearer ${token}` : "",
          "Content-Type": "application/json"
        },
        data: payload,
        failOnStatusCode: false
      });
      const headers = response.headers();
      const contentType = readContentType(headers) ?? "";

      if (contentType.includes("application/pdf")) {
        return {
          ok: response.ok(),
          status: response.status(),
          headers,
          text: "",
          payload: null,
          body: await response.body()
        };
      }

      const text = await response.text();
      let parsedPayload = null;

      if (text.trim()) {
        try {
          parsedPayload = JSON.parse(text);
        } catch {
          parsedPayload = text.trim();
        }
      }

      return {
        ok: response.ok(),
        status: response.status(),
        headers,
        text,
        payload: parsedPayload,
        body: Buffer.from(text)
      };
    } catch (error) {
      throw new BrowserConnectorError(
        "SAE_BROWSER_NETWORK",
        scope,
        "No pudimos enviar una solicitud autenticada al portal SAE desde el navegador.",
        "El worker no logró completar el POST autenticado al archivo del expediente.",
        502,
        {
          url,
          reason: error instanceof Error ? error.message : String(error)
        }
      );
    }
  }

  async browserFetchBinary(context, url, token, scope = "browser-document") {
    try {
      const response = await context.request.get(url, {
        headers: {
          Accept: "application/pdf, application/octet-stream, */*",
          Authorization: token ? `Bearer ${token}` : ""
        },
        failOnStatusCode: false
      });

      return {
        ok: response.ok(),
        status: response.status(),
        headers: response.headers(),
        body: await response.body()
      };
    } catch (error) {
      throw new BrowserConnectorError(
        "SAE_BROWSER_NETWORK",
        scope,
        "No pudimos descargar el archivo desde SAE usando la sesión del navegador.",
        "El worker no logró completar la descarga autenticada del adjunto.",
        502,
        {
          url,
          reason: error instanceof Error ? error.message : String(error)
        }
      );
    }
  }

  async closeSession(session) {
    await session.page.close().catch(() => undefined);
    await session.context.close().catch(() => undefined);
    await session.browser.close().catch(() => undefined);
  }
}
