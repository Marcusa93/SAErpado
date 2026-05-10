import type {
  RawCaseSearchResult,
  SearchCaseInput
} from "@/modules/external-sync/domain/models/RawModels";
import type { SessionContext } from "@/modules/external-sync/domain/models/SessionContext";
import { requestCaseSearch as requestCaseSearchRuntime } from "./request-runtime";

export function requestCaseSearch(
  input: SearchCaseInput,
  session: SessionContext
): Promise<RawCaseSearchResult[]> {
  return requestCaseSearchRuntime(input, session);
}
