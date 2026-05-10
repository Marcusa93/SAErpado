export interface SearchCaseInput {
  caseNumber?: string;
  caption?: string;
  court?: string;
  jurisdiction?: string;
}

export interface SyncTrackedCaseInput {
  trackedCaseId: string;
  externalCaseId?: string;
  caseNumber: string;
}

export interface GetDocumentsInput {
  externalCaseId: string;
  movementExternalId?: string;
}

export interface RawCaseSearchResult {
  externalCaseId: string;
  caseNumber: string;
  caption: string;
  court?: string;
  jurisdiction?: string;
  sourceSnapshot?: unknown;
}

export interface RawNotification {
  externalId?: string;
  caseNumber?: string;
  date?: string;
  subject?: string;
  body?: string;
  issuingBody?: string;
  type?: string;
  sourceSnapshot?: unknown;
}

export interface RawDocument {
  externalId?: string;
  caseNumber?: string;
  name?: string;
  documentType?: string;
  mimeType?: string;
  externalUrl?: string;
  sourceSnapshot?: unknown;
}

export interface RawCaseDetail {
  externalCaseId: string;
  caseNumber: string;
  caption: string;
  court?: string;
  jurisdiction?: string;
  parties?: unknown[];
  movements?: unknown[];
  notifications?: unknown[];
  documents?: unknown[];
  fetchedAt: string;
  sourceSnapshot?: unknown;
}
