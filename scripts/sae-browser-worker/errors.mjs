export class BrowserConnectorError extends Error {
  constructor(
    code,
    scope,
    message,
    probableCause,
    status = 500,
    details = undefined
  ) {
    super(message);
    this.name = "BrowserConnectorError";
    this.code = code;
    this.scope = scope;
    this.probableCause = probableCause;
    this.status = status;
    this.details = details;
  }
}

export function isBrowserConnectorError(error) {
  return error instanceof BrowserConnectorError;
}

export function normalizeBrowserConnectorError(error, fallbackScope = "browser-worker") {
  if (isBrowserConnectorError(error)) {
    return error;
  }

  return new BrowserConnectorError(
    "SAE_BROWSER_UNHANDLED_ERROR",
    fallbackScope,
    error instanceof Error ? error.message : "Falló el BrowserConnector.",
    "El worker browser encontró un error no clasificado. Revisá el stack local y los logs técnicos.",
    500,
    {
      reason: error instanceof Error ? error.stack ?? error.message : String(error)
    }
  );
}

export function toErrorPayload(error) {
  const normalized = normalizeBrowserConnectorError(error);

  return {
    code: normalized.code,
    error: normalized.message,
    probableCause: normalized.probableCause,
    scope: normalized.scope,
    status: normalized.status,
    details: normalized.details
  };
}
