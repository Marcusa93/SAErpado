import type { AuthCredentials } from "../models/AuthCredentials";
import type { GetDocumentsInput, RawCaseDetail, RawCaseSearchResult, RawDocument, RawNotification, SearchCaseInput } from "../models/RawModels";
import type { SessionContext } from "../models/SessionContext";

export interface ExternalConnector {
  readonly provider: "sae";
  readonly mode: "request" | "browser" | "auto";
  authenticate(credentials: AuthCredentials): Promise<SessionContext>;
  searchCase(input: SearchCaseInput, session: SessionContext): Promise<RawCaseSearchResult[]>;
  getCaseDetail(externalCaseId: string, session: SessionContext): Promise<RawCaseDetail>;
  getNotifications(session: SessionContext): Promise<RawNotification[]>;
  getDocuments(input: GetDocumentsInput, session: SessionContext): Promise<RawDocument[]>;
  logout?(session: SessionContext): Promise<void>;
}
