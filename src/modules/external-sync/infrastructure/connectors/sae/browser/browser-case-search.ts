import type { RawCaseSearchResult, SearchCaseInput } from "@/modules/external-sync/domain/models/RawModels";
import type { SessionContext } from "@/modules/external-sync/domain/models/SessionContext";
import { parseCaseSearchResponse } from "../parsers/case-parser";
import { createConnectorStubError } from "../utils/stub-error";

export async function browserCaseSearch(
  _input: SearchCaseInput,
  _session: SessionContext
): Promise<RawCaseSearchResult[]> {
  parseCaseSearchResponse([]);
  throw createConnectorStubError("browser-case-search");
}
