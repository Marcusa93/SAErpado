import type { GetDocumentsInput, RawDocument } from "@/modules/external-sync/domain/models/RawModels";
import type { SessionContext } from "@/modules/external-sync/domain/models/SessionContext";
import { parseDocumentsPayload } from "../parsers/document-parser";
import { createConnectorStubError } from "../utils/stub-error";

export async function requestDocuments(
  _input: GetDocumentsInput,
  _session: SessionContext
): Promise<RawDocument[]> {
  parseDocumentsPayload([]);
  throw createConnectorStubError("request-documents");
}
