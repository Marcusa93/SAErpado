import path from "node:path";

export function resolveStorageRoot() {
  const configuredDir = process.env.SAE_BROWSER_STORAGE_DIR?.trim();
  return path.resolve(process.cwd(), configuredDir || ".sae-browser");
}

export function sanitizeSessionKey(sessionKey) {
  return sessionKey.replace(/[^a-zA-Z0-9_-]/g, "_");
}
