// Placeholder deliberado: esto solo ofusca el secreto para desarrollo.
// En producción debería reemplazarse por un edge function o un vault externo.
export function encodeIntegrationSecret(secret: string) {
  const bytes = new TextEncoder().encode(secret);
  let binary = "";

  bytes.forEach((byte) => {
    binary += String.fromCharCode(byte);
  });

  return btoa(binary);
}

export function decodeIntegrationSecret(secret: string) {
  const binary = atob(secret);
  const bytes = Uint8Array.from(binary, (char) => char.charCodeAt(0));

  return new TextDecoder().decode(bytes);
}

export function hasStoredIntegrationSecret(value?: string | null) {
  return Boolean(value && value.trim().length > 0);
}
