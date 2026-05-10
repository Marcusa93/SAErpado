import type { RawCaseDetail } from "@/modules/external-sync/domain/models/RawModels";
import type { SessionContext } from "@/modules/external-sync/domain/models/SessionContext";
import { parseCaseDetailPayload } from "../parsers/case-parser";
import { createConnectorStubError } from "../utils/stub-error";

export async function browserCaseDetail(
  _externalCaseId: string,
  _session: SessionContext
): Promise<RawCaseDetail> {
  parseCaseDetailPayload({});
  throw createConnectorStubError("browser-case-detail");
}
