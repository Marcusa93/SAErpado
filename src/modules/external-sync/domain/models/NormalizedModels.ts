export interface NormalizedParty {
  role: string;
  name: string;
  documentId?: string;
  rawPayload: unknown;
}

export interface NormalizedCase {
  externalCaseId: string;
  caseNumber: string;
  caption: string;
  court?: string;
  jurisdiction?: string;
  parties: NormalizedParty[];
  rawPayload: unknown;
}

export interface NormalizedMovement {
  externalId?: string;
  caseNumber: string;
  date: string;
  title: string;
  body?: string;
  movementType?: string;
  source: "sae";
  fingerprint: string;
  rawPayload: unknown;
}

export interface NormalizedNotification {
  externalId?: string;
  caseNumber: string;
  date: string;
  subject: string;
  body?: string;
  notificationType?: string;
  issuingBody?: string;
  source: "sae";
  fingerprint: string;
  rawPayload: unknown;
}

export interface NormalizedDocument {
  externalId?: string;
  caseNumber: string;
  relatedMovementExternalId?: string;
  name: string;
  mimeType?: string;
  externalUrl?: string;
  fingerprint: string;
  rawPayload: unknown;
}

export interface NormalizedCaseBundle {
  caseData: NormalizedCase;
  movements: NormalizedMovement[];
  notifications: NormalizedNotification[];
  documents: NormalizedDocument[];
}

export interface DeduplicatedCaseBundle {
  caseData: NormalizedCase;
  newMovements: NormalizedMovement[];
  duplicateMovements: NormalizedMovement[];
  newNotifications: NormalizedNotification[];
  duplicateNotifications: NormalizedNotification[];
  newDocuments: NormalizedDocument[];
  duplicateDocuments: NormalizedDocument[];
}
