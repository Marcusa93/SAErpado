import type {
  NormalizedCase,
  NormalizedCaseBundle,
  NormalizedDocument,
  NormalizedMovement,
  NormalizedNotification,
  NormalizedParty
} from "../models/NormalizedModels";
import type { RawCaseDetail, RawDocument, RawNotification } from "../models/RawModels";
import { buildDocumentFingerprint, buildMovementFingerprint, buildNotificationFingerprint } from "../../infrastructure/connectors/sae/utils/fingerprints";
import { normalizeDateString } from "../../infrastructure/connectors/sae/utils/date-normalizers";
import { cleanHtmlToText } from "../../infrastructure/connectors/sae/utils/html-cleaning";

function readString(source: unknown, keys: string[]) {
  if (!source || typeof source !== "object") {
    return undefined;
  }

  const record = source as Record<string, unknown>;

  for (const key of keys) {
    const candidate = record[key];

    if (typeof candidate === "string" && candidate.trim()) {
      return candidate.trim();
    }
  }

  return undefined;
}

function normalizeParty(raw: unknown): NormalizedParty {
  return {
    role: readString(raw, ["role", "tipo", "character"]) ?? "parte",
    name: readString(raw, ["name", "nombre", "label"]) ?? "Parte sin nombre",
    documentId: readString(raw, ["documentId", "document_id", "dni"]),
    rawPayload: raw
  };
}

export class NormalizerService {
  async normalizeCaseDetail(raw: RawCaseDetail): Promise<NormalizedCaseBundle> {
    const caseData: NormalizedCase = {
      externalCaseId: raw.externalCaseId,
      caseNumber: raw.caseNumber,
      caption: cleanHtmlToText(raw.caption),
      court: raw.court ? cleanHtmlToText(raw.court) : undefined,
      jurisdiction: raw.jurisdiction ? cleanHtmlToText(raw.jurisdiction) : undefined,
      parties: (raw.parties ?? []).map(normalizeParty),
      rawPayload: raw.sourceSnapshot ?? raw
    };

    const movements = await Promise.all(
      (raw.movements ?? []).map((movement) => this.normalizeMovement(raw.caseNumber, movement))
    );

    const notifications = await Promise.all(
      (raw.notifications ?? []).map((notification) =>
        this.normalizeNotification(raw.caseNumber, notification)
      )
    );

    const documents = await Promise.all(
      (raw.documents ?? []).map((document) => this.normalizeDocument(raw.caseNumber, document))
    );

    return {
      caseData,
      movements,
      notifications,
      documents
    };
  }

  async normalizeNotifications(
    notifications: RawNotification[],
    fallbackCaseNumber: string
  ) {
    return Promise.all(
      notifications.map((notification) =>
        this.normalizeNotification(
          notification.caseNumber ?? fallbackCaseNumber,
          notification
        )
      )
    );
  }

  async normalizeDocuments(documents: RawDocument[], fallbackCaseNumber: string) {
    return Promise.all(
      documents.map((document) =>
        this.normalizeDocument(document.caseNumber ?? fallbackCaseNumber, document)
      )
    );
  }

  private async normalizeMovement(caseNumber: string, movement: unknown): Promise<NormalizedMovement> {
    const date = normalizeDateString(readString(movement, ["date", "fecha", "movementDate"]));
    const title = cleanHtmlToText(
      readString(movement, ["title", "titulo", "summary"]) ?? "Movimiento sin título"
    );
    const body = cleanHtmlToText(readString(movement, ["body", "texto", "description"]) ?? "");
    const movementType = readString(movement, ["type", "movementType", "kind"]);

    return {
      externalId: readString(movement, ["externalId", "id"]),
      caseNumber,
      date,
      title,
      body: body || undefined,
      movementType,
      source: "sae",
      fingerprint: await buildMovementFingerprint({
        caseNumber,
        date,
        title,
        body
      }),
      rawPayload: movement
    };
  }

  private async normalizeNotification(
    caseNumber: string,
    notification: RawNotification | unknown
  ): Promise<NormalizedNotification> {
    const date = normalizeDateString(readString(notification, ["date", "fecha", "notificationDate"]));
    const subject = cleanHtmlToText(
      readString(notification, ["subject", "asunto", "title"]) ?? "Notificación sin asunto"
    );
    const body = cleanHtmlToText(readString(notification, ["body", "texto", "description"]) ?? "");
    const issuingBody = cleanHtmlToText(readString(notification, ["issuingBody", "organ", "tribunal"]) ?? "");

    return {
      externalId: readString(notification, ["externalId", "id"]),
      caseNumber,
      date,
      subject,
      body: body || undefined,
      notificationType: readString(notification, ["type", "notificationType"]),
      issuingBody: issuingBody || undefined,
      source: "sae",
      fingerprint: await buildNotificationFingerprint({
        caseNumber,
        date,
        subject,
        issuingBody
      }),
      rawPayload: notification
    };
  }

  private async normalizeDocument(caseNumber: string, document: RawDocument | unknown): Promise<NormalizedDocument> {
    const name = cleanHtmlToText(readString(document, ["name", "nombre", "title"]) ?? "Documento sin nombre");
    const externalUrl = readString(document, ["externalUrl", "url", "href"]);

    return {
      externalId: readString(document, ["externalId", "id"]),
      caseNumber,
      relatedMovementExternalId: readString(document, ["movementExternalId", "relatedMovementId"]),
      name,
      mimeType: readString(document, ["mimeType", "mime_type"]),
      externalUrl,
      fingerprint: await buildDocumentFingerprint({
        caseNumber,
        name,
        externalUrl
      }),
      rawPayload: document
    };
  }
}
