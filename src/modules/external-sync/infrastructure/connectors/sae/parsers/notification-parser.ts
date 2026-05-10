import type { RawNotification } from "@/modules/external-sync/domain/models/RawModels";

export function parseNotificationsPayload(snapshot: unknown): RawNotification[] {
  if (!Array.isArray(snapshot)) {
    return [];
  }

  return snapshot.map((entry) => {
    const record = entry && typeof entry === "object" ? (entry as Record<string, unknown>) : {};

    return {
      externalId: typeof record.externalId === "string" ? record.externalId : undefined,
      caseNumber: typeof record.caseNumber === "string" ? record.caseNumber : undefined,
      date: typeof record.date === "string" ? record.date : undefined,
      subject: typeof record.subject === "string" ? record.subject : undefined,
      body: typeof record.body === "string" ? record.body : undefined,
      issuingBody: typeof record.issuingBody === "string" ? record.issuingBody : undefined,
      type: typeof record.type === "string" ? record.type : undefined,
      sourceSnapshot: entry
    };
  });
}
