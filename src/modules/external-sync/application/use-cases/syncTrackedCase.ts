import type { ConnectorMode } from "../../domain/models/ConnectorMode";
import type { SyncTrackedCaseInput } from "../../domain/models/RawModels";
import { SyncService } from "../../domain/services/SyncService";

export async function syncTrackedCase(
  service: SyncService,
  input: SyncTrackedCaseInput,
  connectorMode: ConnectorMode
) {
  return service.syncTrackedCase(input, connectorMode);
}
