import type { ExternalConnector } from "../connectors/ExternalConnector";
import type { AuthCredentials } from "../models/AuthCredentials";
import type { ConnectorMode } from "../models/ConnectorMode";
import type { DeduplicatedCaseBundle, NormalizedCaseBundle } from "../models/NormalizedModels";
import type { SyncTrackedCaseInput } from "../models/RawModels";
import { DeduplicationService } from "./DeduplicationService";
import type { SyncLogService } from "./SyncLogService";
import { NormalizerService } from "./NormalizerService";

export interface CredentialsService {
  get(provider: "sae"): Promise<AuthCredentials>;
}

export interface FingerprintRepository {
  getFingerprints(trackedCaseId: string): Promise<{
    movements: string[];
    notifications: string[];
    documents: string[];
  }>;
}

export interface PersistenceService {
  upsertCaseSync(input: {
    trackedCaseId: string;
    normalized: NormalizedCaseBundle;
    deduplicated: DeduplicatedCaseBundle;
  }): Promise<{
    newMovements: number;
    newNotifications: number;
    newDocuments: number;
  }>;
}

export interface AlertEngine {
  process(input: {
    trackedCaseId: string;
    newMovements: DeduplicatedCaseBundle["newMovements"];
    newNotifications: DeduplicatedCaseBundle["newNotifications"];
  }): Promise<void>;
}

export interface SyncServiceDependencies {
  connector: ExternalConnector;
  credentialsService: CredentialsService;
  fingerprintRepository: FingerprintRepository;
  persistenceService: PersistenceService;
  alertEngine: AlertEngine;
  syncLogService: SyncLogService;
  normalizer?: NormalizerService;
  deduplicator?: DeduplicationService;
}

export class SyncService {
  private readonly normalizer: NormalizerService;
  private readonly deduplicator: DeduplicationService;

  constructor(private readonly dependencies: SyncServiceDependencies) {
    this.normalizer = dependencies.normalizer ?? new NormalizerService();
    this.deduplicator = dependencies.deduplicator ?? new DeduplicationService();
  }

  async syncTrackedCase(input: SyncTrackedCaseInput, connectorMode: ConnectorMode) {
    const startedAt = new Date().toISOString();

    await this.dependencies.syncLogService.record({
      trackedCaseId: input.trackedCaseId,
      provider: "sae",
      connectorMode,
      syncScope: "tracked_case",
      status: "started",
      startedAt
    });

    const credentials = await this.dependencies.credentialsService.get("sae");
    const session = await this.dependencies.connector.authenticate(credentials);

    try {
      const rawCase = await this.dependencies.connector.getCaseDetail(
        input.externalCaseId ?? input.caseNumber,
        session
      );

      const normalized = await this.normalizer.normalizeCaseDetail(rawCase);
      const fingerprints = await this.dependencies.fingerprintRepository.getFingerprints(
        input.trackedCaseId
      );

      const deduplicated = this.deduplicator.deduplicate(normalized, fingerprints);
      const persistenceResult = await this.dependencies.persistenceService.upsertCaseSync({
        trackedCaseId: input.trackedCaseId,
        normalized,
        deduplicated
      });

      await this.dependencies.alertEngine.process({
        trackedCaseId: input.trackedCaseId,
        newMovements: deduplicated.newMovements,
        newNotifications: deduplicated.newNotifications
      });

      await this.dependencies.syncLogService.record({
        trackedCaseId: input.trackedCaseId,
        provider: "sae",
        connectorMode,
        syncScope: "tracked_case",
        status: "success",
        startedAt,
        finishedAt: new Date().toISOString(),
        itemsRead:
          normalized.movements.length +
          normalized.notifications.length +
          normalized.documents.length,
        newMovements: persistenceResult.newMovements,
        newNotifications: persistenceResult.newNotifications,
        newDocuments: persistenceResult.newDocuments
      });

      return {
        normalized,
        deduplicated,
        persistenceResult
      };
    } catch (error) {
      await this.dependencies.syncLogService.record({
        trackedCaseId: input.trackedCaseId,
        provider: "sae",
        connectorMode,
        syncScope: "tracked_case",
        status: "failed",
        startedAt,
        finishedAt: new Date().toISOString(),
        errorMessage: error instanceof Error ? error.message : "Error desconocido"
      });

      throw error;
    } finally {
      if (this.dependencies.connector.logout) {
        await this.dependencies.connector.logout(session).catch(() => undefined);
      }
    }
  }
}
