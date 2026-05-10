import type { ConnectorMode } from "../../domain/models/ConnectorMode";
import type { SyncTrackedCaseInput } from "../../domain/models/RawModels";
import { SyncService } from "../../domain/services/SyncService";

export async function syncAllTrackedCases(
  service: SyncService,
  trackedCases: SyncTrackedCaseInput[],
  connectorMode: ConnectorMode
) {
  return Promise.all(
    trackedCases.map((trackedCase) => service.syncTrackedCase(trackedCase, connectorMode))
  );
}
