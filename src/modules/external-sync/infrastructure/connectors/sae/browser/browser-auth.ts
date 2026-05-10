import type { AuthCredentials } from "@/modules/external-sync/domain/models/AuthCredentials";
import type { SessionContext } from "@/modules/external-sync/domain/models/SessionContext";
import { createConnectorStubError } from "../utils/stub-error";

export async function browserAuthenticate(
  _credentials: AuthCredentials
): Promise<SessionContext> {
  throw createConnectorStubError("browser-auth");
}
