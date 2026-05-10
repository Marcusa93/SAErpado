import type { GetDocumentsInput, RawDocument } from "@/modules/external-sync/domain/models/RawModels";
import type { SessionContext } from "@/modules/external-sync/domain/models/SessionContext";
import { parseDocumentsPayload } from "../parsers/document-parser";
import { createConnectorStubError } from "../utils/stub-error";

export async function browserDocuments(
  _input: GetDocumentsInput,
  _session: SessionContext
): Promise<RawDocument[]> {
  parseDocumentsPayload([]);
  throw createConnectorStubError("browser-documents");
}
