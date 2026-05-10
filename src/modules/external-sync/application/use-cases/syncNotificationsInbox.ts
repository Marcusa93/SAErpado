import type { ConnectorMode } from "../../domain/models/ConnectorMode";
import type { AuthCredentials } from "../../domain/models/AuthCredentials";
import type { ExternalConnector } from "../../domain/connectors/ExternalConnector";
import { NormalizerService } from "../../domain/services/NormalizerService";

export async function syncNotificationsInbox(input: {
  connector: ExternalConnector;
  connectorMode: ConnectorMode;
  credentials: AuthCredentials;
  fallbackCaseNumber: string;
}) {
  const normalizer = new NormalizerService();
  const session = await input.connector.authenticate(input.credentials);

  try {
    const rawNotifications = await input.connector.getNotifications(session);

    return {
      connectorMode: input.connectorMode,
      notifications: await normalizer.normalizeNotifications(
        rawNotifications,
        input.fallbackCaseNumber
      )
    };
  } finally {
    if (input.connector.logout) {
      await input.connector.logout(session).catch(() => undefined);
    }
  }
}
