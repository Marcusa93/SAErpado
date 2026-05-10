import { BrowserConnectorError } from "../errors.mjs";
import { parseCaseDetail, prepareCaseDetailView } from "../parsers/case-parser.mjs";

function isCaseNotFoundText(text) {
  const normalized = String(text ?? "").toLowerCase();
  return normalized.includes("not found") || normalized.includes("no se encontraron resultados");
}

export async function openCaseWithBrowserSession({
  input,
  authenticate,
  closeSession,
  browserFetchJson,
  extractHistoryCollection,
  readPageText,
  apiUrl,
  consultaUrl
}) {
  const session = await authenticate(input.auth.credentials, input.auth.sessionKey);

  try {
    const attemptedOpenCaseUrl = new URL(
      `trabajo/expediente/${encodeURIComponent(input.caseNumber)}/historia`,
      consultaUrl
    ).toString();
    let openCaseUrl = attemptedOpenCaseUrl;
    let navigationMode = "direct-case-url";

    await session.page.goto(attemptedOpenCaseUrl, {
      waitUntil: "domcontentloaded",
      timeout: 25_000
    });
    await session.page.waitForTimeout(1_500);

    let bodyText = await readPageText(session.page);

    if (isCaseNotFoundText(bodyText)) {
      await session.page.goto(consultaUrl, {
        waitUntil: "domcontentloaded",
        timeout: 25_000
      });
      await session.page.waitForTimeout(1_500);
      bodyText = await readPageText(session.page);
      openCaseUrl = session.page.url();
      navigationMode = "root-fallback";
    }

    await prepareCaseDetailView(session.page);
    bodyText = await readPageText(session.page);

    const historyUrl = new URL(`${apiUrl}/user/proceedings/history`);
    historyUrl.searchParams.set("jurisdiction", String(input.jurisdictionId));
    historyUrl.searchParams.set("proceeding", String(input.externalCaseId));

    const historyResponse = await browserFetchJson(
      session.context,
      historyUrl.toString(),
      session.token,
      "browser-open-case"
    );

    if (historyResponse.status === 401 || historyResponse.status === 403) {
      throw new BrowserConnectorError(
        "SAE_BROWSER_SESSION_REJECTED",
        "browser-open-case",
        "La sesión generada por navegador no fue aceptada al abrir el expediente.",
        "El token del navegador expiró o SAE rechazó el acceso al detalle del expediente.",
        historyResponse.status,
        {
          externalCaseId: input.externalCaseId,
          jurisdictionId: input.jurisdictionId,
          openCaseUrl,
          attemptedOpenCaseUrl,
          navigationMode
        }
      );
    }

    if (!historyResponse.ok) {
      throw new BrowserConnectorError(
        "SAE_BROWSER_OPEN_CASE_ERROR",
        "browser-open-case",
        "SAE respondió con un estado inesperado al abrir el expediente.",
        "El portal no devolvió un payload utilizable para el detalle mínimo del expediente.",
        historyResponse.status,
        {
          externalCaseId: input.externalCaseId,
          jurisdictionId: input.jurisdictionId,
          openCaseUrl,
          attemptedOpenCaseUrl,
          navigationMode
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
          "browser-open-case",
          "No pudimos interpretar el payload del detalle del expediente.",
          "El endpoint /user/proceedings/history devolvió un formato distinto al esperado.",
          historyResponse.status,
          {
            externalCaseId: input.externalCaseId,
            jurisdictionId: input.jurisdictionId,
            openCaseUrl,
            attemptedOpenCaseUrl,
            navigationMode
          }
        );
      }
    }

    const { stories, proceeding } = extractHistoryCollection(historyPayload);

    if (!stories.length) {
      throw new BrowserConnectorError(
        "SAE_BROWSER_CASE_HISTORY_EMPTY",
        "browser-open-case",
        "SAE respondió, pero no devolvió actuaciones visibles para este expediente.",
        "La consulta autenticada fue válida, pero el expediente todavía no expone historia en el portal o cambió el payload.",
        404,
        {
          externalCaseId: input.externalCaseId,
          jurisdictionId: input.jurisdictionId,
          openCaseUrl,
          attemptedOpenCaseUrl,
          navigationMode
        }
      );
    }

    await session.context.storageState({ path: session.storageStatePath });

    return {
      case: await parseCaseDetail(session.page, {
        input,
        proceeding,
        stories,
        bodyText
      }),
      meta: {
        connectorMode: "browser",
        reusedSession: session.reusedSession,
        storageStatePath: session.storageStatePath,
        openCaseUrl,
        attemptedOpenCaseUrl,
        navigationMode,
        storyCount: stories.length
      }
    };
  } finally {
    await closeSession(session);
  }
}
