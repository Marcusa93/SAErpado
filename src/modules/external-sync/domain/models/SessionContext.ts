export interface SessionContext {
  provider: "sae";
  sessionId: string;
  cookies?: string[];
  headers?: Record<string, string>;
  storageStatePath?: string;
  expiresAt?: string;
  raw?: unknown;
}
