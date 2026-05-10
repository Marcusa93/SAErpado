import type { RawNotification } from "@/modules/external-sync/domain/models/RawModels";
import type { SessionContext } from "@/modules/external-sync/domain/models/SessionContext";
import { parseNotificationsPayload } from "../parsers/notification-parser";
import { createConnectorStubError } from "../utils/stub-error";

export async function requestNotifications(
  _session: SessionContext
): Promise<RawNotification[]> {
  parseNotificationsPayload([]);
  throw createConnectorStubError("request-notifications");
}
