export function decodeIntegrationSecret(secret: string) {
  const binary = atob(secret);
  const bytes = Uint8Array.from(binary, (char) => char.charCodeAt(0));

  return new TextDecoder().decode(bytes);
}
