import type { AuthCredentials } from "@/modules/external-sync/domain/models/AuthCredentials";
import type { SessionContext } from "@/modules/external-sync/domain/models/SessionContext";
import { requestAuthenticate as requestAuthenticateRuntime } from "./request-runtime";

export function requestAuthenticate(
  credentials: AuthCredentials
): Promise<SessionContext> {
  return requestAuthenticateRuntime(credentials);
}
