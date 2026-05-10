export interface RawCaseSearchResult {
  externalCaseId: string;
  caseNumber: string;
  caption: string;
  court?: string;
  jurisdiction?: string;
  sourceSnapshot?: unknown;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

function readString(source: Record<string, unknown>, keys: string[]) {
  for (const key of keys) {
    const value = source[key];

    if (typeof value === "string" && value.trim()) {
      return value.trim();
    }
  }

  return undefined;
}

function buildCaption(source: Record<string, unknown>) {
  const directCaption = readString(source, ["caption", "caratula", "cover"]);

  if (directCaption) {
    return directCaption;
  }

  const actor = readString(source, ["acto", "actor"]);
  const accused = readString(source, ["dema", "accused", "demandado"]);
  const process = readString(source, ["tipo_proceso", "processType"]);
  const pieces = [actor, accused ? `c/ ${accused}` : undefined, process ? `s/ ${process}` : undefined]
    .filter(Boolean)
    .join(" ");

  return pieces || "Expediente sin carátula";
}

function readCourt(source: Record<string, unknown>) {
  const nestedCourt = source.juzgado;

  if (isRecord(nestedCourt)) {
    return readString(nestedCourt, ["dscr", "description", "name"]);
  }

  return readString(source, ["court", "unit", "unit_description", "juzgado"]);
}

export function parseCaseSearchResponse(snapshot: unknown): RawCaseSearchResult[] {
  if (!Array.isArray(snapshot)) {
    return [];
  }

  return snapshot
    .filter((entry): entry is Record<string, unknown> => isRecord(entry))
    .map((entry, index) => ({
      externalCaseId: String(
        entry.externalCaseId ??
          entry.procid ??
          entry.id ??
          `unknown-${index}`
      ),
      caseNumber: String(
        entry.caseNumber ??
          entry.nro_expediente ??
          entry.number ??
          entry.numero ??
          `sin-numero-${index}`
      ),
      caption: buildCaption(entry),
      court: readCourt(entry),
      jurisdiction: readString(entry, [
        "jurisdiction_description",
        "jurisdiction",
        "fuero",
        "jurisdiction_slug"
      ]),
      sourceSnapshot: entry
    }));
}
