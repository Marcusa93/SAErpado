export function createConnectorStubError(scope: string) {
  return new Error(
    `[external-sync:${scope}] Stub pendiente. Esta capa está lista para extenderse con integración SAE real.`
  );
}
