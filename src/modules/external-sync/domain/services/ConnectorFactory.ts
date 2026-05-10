import type { ExternalConnector } from "../connectors/ExternalConnector";
import type { AuthCredentials } from "../models/AuthCredentials";
import type { ConnectorMode } from "../models/ConnectorMode";
import type { GetDocumentsInput, RawCaseDetail, RawCaseSearchResult, RawDocument, RawNotification, SearchCaseInput } from "../models/RawModels";
import type { SessionContext } from "../models/SessionContext";
import { BrowserConnector } from "../../infrastructure/connectors/sae/browser/BrowserConnector";
import { RequestConnector } from "../../infrastructure/connectors/sae/request/RequestConnector";

class AutoConnector implements ExternalConnector {
  readonly provider = "sae" as const;
  readonly mode = "auto" as const;

  constructor(
    private readonly primary: ExternalConnector,
    private readonly fallback: ExternalConnector
  ) {}

  async authenticate(credentials: AuthCredentials): Promise<SessionContext> {
    try {
      return await this.primary.authenticate(credentials);
    } catch {
      return this.fallback.authenticate(credentials);
    }
  }

  async searchCase(input: SearchCaseInput, session: SessionContext): Promise<RawCaseSearchResult[]> {
    try {
      return await this.primary.searchCase(input, session);
    } catch {
      return this.fallback.searchCase(input, session);
    }
  }

  async getCaseDetail(externalCaseId: string, session: SessionContext): Promise<RawCaseDetail> {
    try {
      return await this.primary.getCaseDetail(externalCaseId, session);
    } catch {
      return this.fallback.getCaseDetail(externalCaseId, session);
    }
  }

  async getNotifications(session: SessionContext): Promise<RawNotification[]> {
    try {
      return await this.primary.getNotifications(session);
    } catch {
      return this.fallback.getNotifications(session);
    }
  }

  async getDocuments(input: GetDocumentsInput, session: SessionContext): Promise<RawDocument[]> {
    try {
      return await this.primary.getDocuments(input, session);
    } catch {
      return this.fallback.getDocuments(input, session);
    }
  }

  async logout(session: SessionContext) {
    if (this.primary.logout) {
      await this.primary.logout(session).catch(() => undefined);
    }

    if (this.fallback.logout) {
      await this.fallback.logout(session).catch(() => undefined);
    }
  }
}

export class ConnectorFactory {
  private readonly requestConnector: ExternalConnector;
  private readonly browserConnector: ExternalConnector;

  constructor(connectors?: {
    requestConnector?: ExternalConnector;
    browserConnector?: ExternalConnector;
  }) {
    this.requestConnector = connectors?.requestConnector ?? new RequestConnector();
    this.browserConnector = connectors?.browserConnector ?? new BrowserConnector();
  }

  get(mode: ConnectorMode): ExternalConnector {
    if (mode === "request") {
      return this.requestConnector;
    }

    if (mode === "browser") {
      return this.browserConnector;
    }

    return new AutoConnector(this.requestConnector, this.browserConnector);
  }
}
