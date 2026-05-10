import { parseCaseSearchResponse, type RawCaseSearchResult } from "./sae-case-parser.ts";

const SAE_LOGIN_URL = "https://login.justucuman.gov.ar/login";
const SAE_CONSULTA_URL = "https://consultaexpedientes.justucuman.gov.ar/";
const SAE_API_URL = "https://conexpbe.justucuman.gov.ar/api";

const HTML_ACCEPT_HEADER =
  "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8";
const JSON_ACCEPT_HEADER = "application/json, text/plain, */*";

interface SaeCenterRecord {
  id: number;
}

interface SaeJurisdictionRecord {
  id: number;
  description?: string;
  slug?: string;
}

export interface SaeAuthCredentials {
  username: string;
  password: string;
}

export interface SaeSessionContext {
  provider: "sae";
  sessionId: string;
  cookies: string[];
  headers?: Record<string, string>;
  raw?: Record<string, unknown>;
}

export interface SaeCaseSearchInput {
  caseNumber: string;
  jurisdictionHint?: string;
}

export class SaeRequestError extends Error {
  constructor(
    readonly code: string,
    readonly scope: string,
    message: string,
    readonly probableCause: string,
    readonly status?: number,
    readonly details?: Record<string, unknown>
  ) {
    super(message);
    this.name = "SaeRequestError";
  }
}

class CookieJar {
  private readonly cookies = new Map<string, string>();

  storeFromHeaders(headers: Headers) {
    const source = headers as Headers & {
      getSetCookie?: () => string[];
    };
    const setCookieLines =
      typeof source.getSetCookie === "function"
        ? source.getSetCookie()
        : splitSetCookieHeader(headers.get("set-cookie"));

    setCookieLines.forEach((line) => {
      const cookie = line.split(";")[0]?.trim();

      if (!cookie) {
        return;
      }

      const separatorIndex = cookie.indexOf("=");

      if (separatorIndex <= 0) {
        return;
      }

      const name = cookie.slice(0, separatorIndex);
      this.cookies.set(name, cookie);
    });
  }

  toHeader() {
    return Array.from(this.cookies.values()).join("; ");
  }

  toArray() {
    return Array.from(this.cookies.values());
  }

  get(name: string) {
    const cookie = this.cookies.get(name);

    if (!cookie) {
      return undefined;
    }

    const separatorIndex = cookie.indexOf("=");
    return separatorIndex >= 0 ? cookie.slice(separatorIndex + 1) : undefined;
  }
}

function splitSetCookieHeader(headerValue: string | null) {
  if (!headerValue) {
    return [];
  }

  return headerValue.split(/,(?=[^;,\s]+=)/g).map((item) => item.trim());
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

function buildSessionId() {
  return crypto.randomUUID();
}

function extractCsrfToken(html: string) {
  const inputMatch = html.match(/name="_token"\s+value="([^"]+)"/i);

  if (inputMatch?.[1]) {
    return inputMatch[1];
  }

  const metaMatch = html.match(/meta\s+name="csrf-token"\s+content="([^"]+)"/i);
  return metaMatch?.[1];
}

function isRedirectStatus(status: number) {
  return status === 301 || status === 302 || status === 303 || status === 307 || status === 308;
}

async function parseJsonBody<T>(response: Response) {
  const text = await response.text();

  if (!text.trim()) {
    return null;
  }

  try {
    return JSON.parse(text) as T;
  } catch {
    return null;
  }
}

function unwrapDataArray(payload: unknown) {
  if (Array.isArray(payload)) {
    return payload;
  }

  if (isRecord(payload) && Array.isArray(payload.data)) {
    return payload.data;
  }

  return [];
}

async function performFetch(
  url: string,
  init: RequestInit,
  errorConfig: {
    code: string;
    scope: string;
    message: string;
    probableCause: string;
    details?: Record<string, unknown>;
  }
) {
  try {
    return await fetch(url, init);
  } catch (error) {
    throw new SaeRequestError(
      errorConfig.code,
      errorConfig.scope,
      errorConfig.message,
      errorConfig.probableCause,
      undefined,
      {
        ...(errorConfig.details ?? {}),
        reason: error instanceof Error ? error.message : String(error)
      }
    );
  }
}

async function sendRequest(url: string, jar: CookieJar, init: RequestInit) {
  const headers = new Headers(init.headers);
  const cookieHeader = jar.toHeader();

  if (cookieHeader) {
    headers.set("Cookie", cookieHeader);
  }

  const response = await performFetch(
    url,
    {
      ...init,
      headers,
      redirect: "manual"
    },
    {
      code: "SAE_NETWORK",
      scope: "request-auth",
      message: "No pudimos comunicarnos con SAE durante el flujo de autenticación.",
      probableCause: "Hubo un problema de red, DNS o salida HTTP desde la edge function.",
      details: {
        url
      }
    }
  );

  jar.storeFromHeaders(response.headers);
  return response;
}

async function followRedirectChain(response: Response, jar: CookieJar, limit = 5) {
  let currentResponse = response;
  let remainingRedirects = limit;

  while (isRedirectStatus(currentResponse.status)) {
    if (remainingRedirects <= 0) {
      throw new SaeRequestError(
        "SAE_AUTH_REDIRECT_LOOP",
        "request-auth",
        "SAE devolvió demasiadas redirecciones durante el login.",
        "El portal cambió el flujo de autenticación o requiere interacción adicional."
      );
    }

    const location = currentResponse.headers.get("location");

    if (!location) {
      break;
    }

    const nextUrl = new URL(location, SAE_LOGIN_URL).toString();
    currentResponse = await sendRequest(nextUrl, jar, {
      method: "GET",
      headers: {
        Accept: HTML_ACCEPT_HEADER
      }
    });

    remainingRedirects -= 1;
  }

  return currentResponse;
}

function buildApiHeaders(session: SaeSessionContext) {
  const headers = new Headers({
    Accept: JSON_ACCEPT_HEADER
  });

  const cookieHeader = session.cookies.join("; ");

  if (cookieHeader) {
    headers.set("Cookie", cookieHeader);
  }

  if (session.headers?.Authorization) {
    headers.set("Authorization", session.headers.Authorization);
  }

  return headers;
}

async function visitConsultaHome(jar: CookieJar) {
  const response = await sendRequest(SAE_CONSULTA_URL, jar, {
    method: "GET",
    headers: {
      Accept: HTML_ACCEPT_HEADER,
      Referer: SAE_LOGIN_URL
    }
  });

  await followRedirectChain(response, jar);
}

async function probeAuthenticatedApi(session: SaeSessionContext) {
  const response = await performFetch(
    `${SAE_API_URL}/user`,
    {
      method: "GET",
      headers: buildApiHeaders(session)
    },
    {
      code: "SAE_NETWORK",
      scope: "request-auth",
      message: "No pudimos validar la sesión SAE por un problema de red.",
      probableCause: "La edge function no logró llegar al backend de SAE.",
      details: {
        endpoint: "/user"
      }
    }
  );

  if (response.ok) {
    return true;
  }

  throw new SaeRequestError(
    "SAE_AUTH_SESSION_REJECTED",
    "request-auth",
    "No pudimos validar la sesión SAE por request.",
    "El portal no aceptó la sesión compartida. Probablemente haya que pasar a BrowserConnector o capturar un token adicional.",
    response.status
  );
}

function mapJurisdictions(payload: unknown) {
  return unwrapDataArray(payload)
    .filter((entry): entry is Record<string, unknown> => isRecord(entry))
    .map((entry) => ({
      id: typeof entry.id === "number" ? entry.id : Number(entry.id),
      description:
        typeof entry.description === "string" ? entry.description : undefined,
      slug: typeof entry.slug === "string" ? entry.slug : undefined
    }))
    .filter((entry) => Number.isFinite(entry.id)) as SaeJurisdictionRecord[];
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
      code: "SAE_NETWORK",
      scope: "request-case-search",
      message: "No pudimos leer el catálogo público de centros judiciales.",
      probableCause: "Hubo un problema de red al consultar la API pública de SAE.",
      details: {
        endpoint: "/centers"
      }
    }
  );

  if (!centersResponse.ok) {
    throw new SaeRequestError(
      "SAE_CATALOG_UNAVAILABLE",
      "request-case-search",
      "No pudimos obtener el catálogo de centros judiciales.",
      "SAE no respondió al catálogo público de centros.",
      centersResponse.status
    );
  }

  const centersPayload = await parseJsonBody<{ data?: SaeCenterRecord[] }>(centersResponse);
  const centers = unwrapDataArray(centersPayload)
    .filter((entry): entry is Record<string, unknown> => isRecord(entry))
    .map((entry) => ({
      id: typeof entry.id === "number" ? entry.id : Number(entry.id)
    }))
    .filter((entry): entry is SaeCenterRecord => Number.isFinite(entry.id));

  const jurisdictions = new Map<number, SaeJurisdictionRecord>();

  for (const center of centers) {
    const response = await performFetch(
      `${SAE_API_URL}/jurisdictions?center=${center.id}&full=1`,
      {
        headers: {
          Accept: JSON_ACCEPT_HEADER
        }
      },
      {
        code: "SAE_NETWORK",
        scope: "request-case-search",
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

    const payload = await parseJsonBody(response);

    mapJurisdictions(payload).forEach((jurisdiction) => {
      jurisdictions.set(jurisdiction.id, jurisdiction);
    });
  }

  return Array.from(jurisdictions.values());
}

function orderJurisdictions(
  jurisdictions: SaeJurisdictionRecord[],
  hint?: string
) {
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

export async function authenticateWithSae(
  credentials: SaeAuthCredentials
): Promise<SaeSessionContext> {
  const jar = new CookieJar();
  const loginPage = await sendRequest(SAE_LOGIN_URL, jar, {
    method: "GET",
    headers: {
      Accept: HTML_ACCEPT_HEADER
    }
  });
  const loginHtml = await loginPage.text();
  const csrfToken = extractCsrfToken(loginHtml);

  if (!csrfToken) {
    throw new SaeRequestError(
      "SAE_AUTH_CSRF_MISSING",
      "request-auth",
      "No pudimos extraer el token CSRF del login SAE.",
      "El formulario de acceso cambió y hay que actualizar el parser del login."
    );
  }

  const body = new URLSearchParams({
    _token: csrfToken,
    username: credentials.username,
    password: credentials.password
  });

  const loginResponse = await sendRequest(SAE_LOGIN_URL, jar, {
    method: "POST",
    headers: {
      Accept: HTML_ACCEPT_HEADER,
      "Content-Type": "application/x-www-form-urlencoded",
      Origin: "https://login.justucuman.gov.ar",
      Referer: SAE_LOGIN_URL
    },
    body: body.toString()
  });

  const settledResponse = await followRedirectChain(loginResponse, jar);
  const settledHtml = await settledResponse.text();

  if (settledResponse.status >= 400) {
    throw new SaeRequestError(
      "SAE_AUTH_REQUEST_REJECTED",
      "request-auth",
      "SAE rechazó el intento de autenticación.",
      "Las credenciales son inválidas o el portal cambió la forma de login.",
      settledResponse.status
    );
  }

  if (/form-signin/i.test(settledHtml) && /name="password"/i.test(settledHtml)) {
    throw new SaeRequestError(
      "SAE_AUTH_INVALID_CREDENTIALS",
      "request-auth",
      "SAE no aceptó las credenciales informadas.",
      "El portal devolvió nuevamente la pantalla de login."
    );
  }

  await visitConsultaHome(jar);

  const saeToken = jar.get("saeToken");
  const session: SaeSessionContext = {
    provider: "sae",
    sessionId: buildSessionId(),
    cookies: jar.toArray(),
    headers: saeToken ? { Authorization: `Bearer ${saeToken}` } : undefined,
    raw: {
      authMethod: saeToken ? "bearer-cookie" : "shared-session-cookie",
      saeTokenPresent: Boolean(saeToken)
    }
  };

  await probeAuthenticatedApi(session);
  return session;
}

export async function searchCaseByNumberWithSae(
  input: SaeCaseSearchInput,
  session: SaeSessionContext
): Promise<{
  results: RawCaseSearchResult[];
  jurisdictionsScanned: number;
  authenticatedSearchConfirmed: boolean;
}> {
  const caseNumber = input.caseNumber.trim();

  if (!caseNumber) {
    throw new SaeRequestError(
      "SAE_SEARCH_EMPTY_INPUT",
      "request-case-search",
      "Necesitamos un número de expediente para consultar SAE.",
      "La búsqueda mínima real todavía depende del número oficial del expediente."
    );
  }

  const jurisdictions = orderJurisdictions(
    await listAllJurisdictions(),
    input.jurisdictionHint
  );
  const rawMatches: Record<string, unknown>[] = [];
  let authenticatedSearchConfirmed = false;
  let scanned = 0;

  for (const jurisdiction of jurisdictions) {
    scanned += 1;

    const searchUrl = new URL(`${SAE_API_URL}/user/proceedings`);
    searchUrl.searchParams.set("jurisdiction", String(jurisdiction.id));
    searchUrl.searchParams.set("page", "1");
    searchUrl.searchParams.set("unit", "");
    searchUrl.searchParams.set("number", caseNumber);
    searchUrl.searchParams.set("actor", "");
    searchUrl.searchParams.set("accused", "");

    const response = await performFetch(
      searchUrl.toString(),
      {
        method: "GET",
        headers: buildApiHeaders(session)
      },
      {
        code: "SAE_NETWORK",
        scope: "request-case-search",
        message: "No pudimos consultar SAE por un problema de red.",
        probableCause: "La edge function no logró llegar al endpoint autenticado de búsqueda.",
        details: {
          jurisdictionId: jurisdiction.id,
          caseNumber
        }
      }
    );

    if (response.status >= 500 && !authenticatedSearchConfirmed) {
      throw new SaeRequestError(
        "SAE_SEARCH_SESSION_REJECTED",
        "request-case-search",
        "El endpoint autenticado de SAE no respondió correctamente.",
        "La sesión por request no fue aceptada. El siguiente fallback natural es BrowserConnector con Playwright.",
        response.status,
        {
          jurisdictionId: jurisdiction.id,
          caseNumber
        }
      );
    }

    if (!response.ok) {
      continue;
    }

    authenticatedSearchConfirmed = true;

    const payload = await parseJsonBody(response);

    if (payload === null) {
      throw new SaeRequestError(
        "SAE_RESPONSE_PARSE",
        "request-case-search",
        "SAE respondió, pero no pudimos interpretar el payload de búsqueda.",
        "El formato de respuesta cambió o el servidor devolvió HTML donde esperábamos JSON.",
        response.status,
        {
          jurisdictionId: jurisdiction.id,
          caseNumber
        }
      );
    }

    const entries = unwrapDataArray(payload)
      .filter((entry): entry is Record<string, unknown> => isRecord(entry))
      .map((entry) => ({
        ...entry,
        jurisdiction_description: entry.jurisdiction_description ?? jurisdiction.description,
        jurisdiction_slug: entry.jurisdiction_slug ?? jurisdiction.slug,
        searched_jurisdiction_id: jurisdiction.id
      }));

    rawMatches.push(...entries);
  }

  if (!authenticatedSearchConfirmed) {
    throw new SaeRequestError(
      "SAE_SEARCH_UNCONFIRMED_SESSION",
      "request-case-search",
      "No pudimos confirmar una búsqueda autenticada exitosa en SAE.",
      "El login pareció resolverse, pero el endpoint /user/proceedings no devolvió ninguna respuesta utilizable. Esto apunta a sesión rechazada, permisos insuficientes o cambio del backend.",
      undefined,
      {
        caseNumber,
        jurisdictionsScanned: scanned
      }
    );
  }

  return {
    results: parseCaseSearchResponse(rawMatches),
    jurisdictionsScanned: scanned,
    authenticatedSearchConfirmed
  };
}
