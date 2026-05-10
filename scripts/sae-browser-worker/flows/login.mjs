import fs from "node:fs/promises";
import path from "node:path";

import { sanitizeSessionKey } from "../session/storage.mjs";

export async function authenticateBrowserSession({
  credentials,
  sessionKey,
  storageRoot,
  tryReuseSession,
  loginWithBrowser
}) {
  const storageStatePath = path.join(
    storageRoot,
    `${sanitizeSessionKey(sessionKey)}-sae.json`
  );

  await fs.mkdir(storageRoot, { recursive: true });

  const reused = await tryReuseSession(storageStatePath);

  if (reused) {
    return {
      ...reused,
      storageStatePath,
      reusedSession: true
    };
  }

  return {
    ...(await loginWithBrowser(credentials, storageStatePath)),
    storageStatePath,
    reusedSession: false
  };
}
