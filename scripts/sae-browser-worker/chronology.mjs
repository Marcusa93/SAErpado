function toTimestamp(value) {
  if (typeof value !== "string" || !value.trim()) {
    return Number.NEGATIVE_INFINITY;
  }

  const timestamp = new Date(value).getTime();
  return Number.isNaN(timestamp) ? Number.NEGATIVE_INFINITY : timestamp;
}

function compareTimestampDesc(left, right) {
  return toTimestamp(right) - toTimestamp(left);
}

export function compareChronologyDesc(left, right) {
  const byPrimaryDate = compareTimestampDesc(
    left?.movementDate ?? left?.date,
    right?.movementDate ?? right?.date
  );

  if (byPrimaryDate !== 0) {
    return byPrimaryDate;
  }

  const byDetectedAt = compareTimestampDesc(left?.detectedAt, right?.detectedAt);

  if (byDetectedAt !== 0) {
    return byDetectedAt;
  }

  return compareTimestampDesc(left?.createdAt, right?.createdAt);
}

export function sortChronologyDesc(items = []) {
  return [...items].sort(compareChronologyDesc);
}

export function getLatestChronologyItem(items = []) {
  return sortChronologyDesc(items)[0];
}
