export function normalizeDateString(value?: string) {
  if (!value) {
    return new Date().toISOString();
  }

  const normalized = value.trim();
  const match = normalized.match(
    /^(\d{1,2})\/(\d{1,2})\/(\d{2,4})(?:\s+(\d{1,2}):(\d{2})(?::(\d{2}))?)?$/
  );

  if (match) {
    const [, day, month, year, hour, minute = "00", second = "00"] = match;
    const normalizedYear = year.length === 2 ? `20${year}` : year;
    const date = hour
      ? new Date(
          Number(normalizedYear),
          Number(month) - 1,
          Number(day),
          Number(hour),
          Number(minute),
          Number(second),
          0
        )
      : new Date(
          Number(normalizedYear),
          Number(month) - 1,
          Number(day),
          12,
          0,
          0,
          0
        );

    return Number.isNaN(date.getTime()) ? new Date().toISOString() : date.toISOString();
  }

  const parsed = Date.parse(normalized);

  if (!Number.isNaN(parsed)) {
    return new Date(parsed).toISOString();
  }

  return new Date().toISOString();
}
