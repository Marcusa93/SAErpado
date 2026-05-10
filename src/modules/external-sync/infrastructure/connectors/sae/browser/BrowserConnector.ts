import type { ExternalConnector } from "@/modules/external-sync/domain/connectors/ExternalConnector";
import type { AuthCredentials } from "@/modules/external-sync/domain/models/AuthCredentials";
import type { GetDocumentsInput, RawCaseDetail, RawCaseSearchResult, RawDocument, RawNotification, SearchCaseInput } from "@/modules/external-sync/domain/models/RawModels";
import type { SessionContext } from "@/modules/external-sync/domain/models/SessionContext";

import { browserAuthenticate } from "./browser-auth";
import { browserCaseDetail } from "./browser-case-detail";
import { browserCaseSearch } from "./browser-case-search";
import { browserDocuments } from "./browser-documents";
import { browserNotifications } from "./browser-notifications";

export class BrowserConnector implements ExternalConnector {
  readonly provider = "sae" as const;
  readonly mode = "browser" as const;

  authenticate(credentials: AuthCredentials): Promise<SessionContext> {
    return browserAuthenticate(credentials);
  }

  searchCase(input: SearchCaseInput, session: SessionContext): Promise<RawCaseSearchResult[]> {
    return browserCaseSearch(input, session);
  }

  getCaseDetail(externalCaseId: string, session: SessionContext): Promise<RawCaseDetail> {
    return browserCaseDetail(externalCaseId, session);
  }

  getNotifications(session: SessionContext): Promise<RawNotification[]> {
    return browserNotifications(session);
  }

  getDocuments(input: GetDocumentsInput, session: SessionContext): Promise<RawDocument[]> {
    return browserDocuments(input, session);
  }
}
