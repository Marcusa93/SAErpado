import type { ConnectorMode } from "../models/ConnectorMode";

export interface SyncLogRecordInput {
  trackedCaseId?: string;
  provider: "sae";
  connectorMode: ConnectorMode;
  syncScope: string;
  status: "started" | "success" | "partial" | "failed";
  startedAt: string;
  finishedAt?: string;
  itemsRead?: number;
  newMovements?: number;
  newNotifications?: number;
  newDocuments?: number;
  errorMessage?: string;
  rawMeta?: Record<string, unknown>;
}

export interface SyncLogRepository {
  record(entry: SyncLogRecordInput): Promise<void>;
}

export class SyncLogService {
  constructor(private readonly repository: SyncLogRepository) {}

  async record(entry: SyncLogRecordInput) {
    await this.repository.record(entry);
  }
}
