import { BrowserConnectorError } from "../errors.mjs";

export async function searchCaseWithBrowserSession({
  input,
  authenticate,
  closeSession,
  listAllJurisdictions,
  orderJurisdictions,
  browserFetchJson,
  parseCaseSearchResponse,
  apiUrl
}) {
  const caseNumber = input.caseNumber?.trim();

  if (!caseNumber) {
    throw new BrowserConnectorError(
      "SAE_BROWSER_SEARCH_EMPTY_INPUT",
      "browser-case-search",
      "Necesitamos un número de expediente para consultar SAE por browser.",
      "La búsqueda mínima actual sigue dependiendo del número oficial del expediente.",
      400
    );
  }

  const session = await authenticate(input.auth.credentials, input.auth.sessionKey);
  const jurisdictions = orderJurisdictions(
    await listAllJurisdictions(),
    input.jurisdictionHint
  );
  const rawMatches = [];
  let authenticatedSearchConfirmed = false;
  let jurisdictionsScanned = 0;
  const statusCounts = new Map();

  try {
    for (const jurisdiction of jurisdictions) {
      jurisdictionsScanned += 1;

      const searchUrl = new URL(`${apiUrl}/user/proceedings`);
      searchUrl.searchParams.set("jurisdiction", String(jurisdiction.id));
      searchUrl.searchParams.set("page", "1");
      searchUrl.searchParams.set("unit", "");
      searchUrl.searchParams.set("number", caseNumber);
      searchUrl.searchParams.set("actor", "");
      searchUrl.searchParams.set("accused", "");

      const response = await browserFetchJson(
        session.context,
        searchUrl.toString(),
        session.token
      );
      statusCounts.set(response.status, (statusCounts.get(response.status) ?? 0) + 1);

      if (response.status === 401 || response.status === 403) {
        throw new BrowserConnectorError(
          "SAE_BROWSER_SESSION_REJECTED",
          "browser-case-search",
          "La sesión generada por navegador no fue aceptada al consultar expedientes.",
          "El token del navegador expiró, no se materializó correctamente o SAE cambió el mecanismo de autorización.",
          response.status,
          {
            caseNumber,
            jurisdictionId: jurisdiction.id
          }
        );
      }

      if (response.status < 500) {
        authenticatedSearchConfirmed = true;
      }

      if (!response.ok) {
        continue;
      }

      let payload = null;

      if (response.text.trim()) {
        try {
          payload = JSON.parse(response.text);
        } catch {
          throw new BrowserConnectorError(
            "SAE_BROWSER_PARSE_ERROR",
            "browser-case-search",
            "SAE respondió, pero no pudimos interpretar el payload de búsqueda del navegador.",
            "El endpoint devolvió HTML o un formato inesperado dentro de la sesión browser.",
            response.status,
            {
              caseNumber,
              jurisdictionId: jurisdiction.id
            }
          );
        }
      }

      const entries = (Array.isArray(payload?.data) ? payload.data : Array.isArray(payload) ? payload : [])
        .filter((entry) => entry && typeof entry === "object")
        .map((entry) => ({
          ...entry,
          jurisdiction_description:
            entry.jurisdiction_description ?? jurisdiction.description,
          jurisdiction_slug: entry.jurisdiction_slug ?? jurisdiction.slug,
          searched_jurisdiction_id: jurisdiction.id
        }));

      rawMatches.push(...entries);
    }

    if (!authenticatedSearchConfirmed) {
      throw new BrowserConnectorError(
        "SAE_BROWSER_SEARCH_UNCONFIRMED_SESSION",
        "browser-case-search",
        "No pudimos confirmar una búsqueda autenticada exitosa en SAE desde navegador.",
        "El login del navegador pareció resolverse, pero /user/proceedings no devolvió ninguna respuesta utilizable.",
        502,
        {
          caseNumber,
          jurisdictionsScanned,
          statusCounts: Object.fromEntries(statusCounts)
        }
      );
    }

    await session.context.storageState({ path: session.storageStatePath });

    return {
      results: parseCaseSearchResponse(rawMatches),
      meta: {
        connectorMode: "browser",
        jurisdictionsScanned,
        authenticatedSearchConfirmed,
        reusedSession: session.reusedSession,
        storageStatePath: session.storageStatePath,
        statusCounts: Object.fromEntries(statusCounts)
      }
    };
  } finally {
    await closeSession(session);
  }
}
