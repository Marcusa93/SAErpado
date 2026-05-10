import type { ExternalConnector } from "@/modules/external-sync/domain/connectors/ExternalConnector";
import type { AuthCredentials } from "@/modules/external-sync/domain/models/AuthCredentials";
import type { GetDocumentsInput, RawCaseDetail, RawCaseSearchResult, RawDocument, RawNotification, SearchCaseInput } from "@/modules/external-sync/domain/models/RawModels";
import type { SessionContext } from "@/modules/external-sync/domain/models/SessionContext";

import { requestAuthenticate } from "./request-auth";
import { requestCaseDetail } from "./request-case-detail";
import { requestCaseSearch } from "./request-case-search";
import { requestDocuments } from "./request-documents";
import { requestNotifications } from "./request-notifications";

export class RequestConnector implements ExternalConnector {
  readonly provider = "sae" as const;
  readonly mode = "request" as const;

  authenticate(credentials: AuthCredentials): Promise<SessionContext> {
    return requestAuthenticate(credentials);
  }

  searchCase(input: SearchCaseInput, session: SessionContext): Promise<RawCaseSearchResult[]> {
    return requestCaseSearch(input, session);
  }

  getCaseDetail(externalCaseId: string, session: SessionContext): Promise<RawCaseDetail> {
    return requestCaseDetail(externalCaseId, session);
  }

  getNotifications(session: SessionContext): Promise<RawNotification[]> {
    return requestNotifications(session);
  }

  getDocuments(input: GetDocumentsInput, session: SessionContext): Promise<RawDocument[]> {
    return requestDocuments(input, session);
  }
}
