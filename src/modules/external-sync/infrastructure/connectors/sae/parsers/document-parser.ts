import type { RawDocument } from "@/modules/external-sync/domain/models/RawModels";

export function parseDocumentsPayload(snapshot: unknown): RawDocument[] {
  if (!Array.isArray(snapshot)) {
    return [];
  }

  return snapshot.map((entry) => {
    const record = entry && typeof entry === "object" ? (entry as Record<string, unknown>) : {};

    return {
      externalId: typeof record.externalId === "string" ? record.externalId : undefined,
      caseNumber: typeof record.caseNumber === "string" ? record.caseNumber : undefined,
      name: typeof record.name === "string" ? record.name : undefined,
      documentType: typeof record.documentType === "string" ? record.documentType : undefined,
      mimeType: typeof record.mimeType === "string" ? record.mimeType : undefined,
      externalUrl: typeof record.externalUrl === "string" ? record.externalUrl : undefined,
      sourceSnapshot: entry
    };
  });
}
