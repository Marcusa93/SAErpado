async function sha256(input: string) {
  const encoded = new TextEncoder().encode(input);
  const digest = await crypto.subtle.digest("SHA-256", encoded);

  return Array.from(new Uint8Array(digest))
    .map((value) => value.toString(16).padStart(2, "0"))
    .join("");
}

function buildStableKey(parts: Array<string | undefined>) {
  return parts.map((part) => (part ?? "").trim().toLowerCase()).join("|");
}

export async function buildMovementFingerprint(input: {
  caseNumber: string;
  date: string;
  title: string;
  body?: string;
}) {
  return sha256(buildStableKey([input.caseNumber, input.date, input.title, input.body]));
}

export async function buildNotificationFingerprint(input: {
  caseNumber: string;
  date: string;
  subject: string;
  issuingBody?: string;
}) {
  return sha256(
    buildStableKey([input.caseNumber, input.date, input.subject, input.issuingBody])
  );
}

export async function buildDocumentFingerprint(input: {
  caseNumber: string;
  name: string;
  externalUrl?: string;
}) {
  return sha256(buildStableKey([input.caseNumber, input.name, input.externalUrl]));
}
