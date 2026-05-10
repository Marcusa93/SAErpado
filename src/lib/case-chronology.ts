import { parseJudicialDateString } from "@/lib/legal-date";

interface ChronologyLike {
  date?: string;
  movementDate?: string;
  detectedAt?: string;
  createdAt?: string;
}

function toTimestamp(value?: string) {
  if (typeof value !== "string" || !value.trim()) {
    return Number.NEGATIVE_INFINITY;
  }

  const normalized = parseJudicialDateString(value) ?? value;
  const timestamp = new Date(normalized).getTime();
  return Number.isNaN(timestamp) ? Number.NEGATIVE_INFINITY : timestamp;
}

function compareTimestampDesc(left?: string, right?: string) {
  return toTimestamp(right) - toTimestamp(left);
}

export function compareChronologyDesc<T extends ChronologyLike>(left: T, right: T) {
  const byPrimaryDate = compareTimestampDesc(
    left.movementDate ?? left.date,
    right.movementDate ?? right.date
  );

  if (byPrimaryDate !== 0) {
    return byPrimaryDate;
  }

  const byDetectedAt = compareTimestampDesc(left.detectedAt, right.detectedAt);

  if (byDetectedAt !== 0) {
    return byDetectedAt;
  }

  return compareTimestampDesc(left.createdAt, right.createdAt);
}

export function sortChronologyDesc<T extends ChronologyLike>(items: T[]) {
  return [...items].sort(compareChronologyDesc);
}

export function getLatestChronologyItem<T extends ChronologyLike>(items: T[]) {
  return sortChronologyDesc(items)[0];
}
