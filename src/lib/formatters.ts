const dateFormatter = new Intl.DateTimeFormat("es-AR", {
  dateStyle: "medium",
  timeStyle: "short"
});

const dateOnlyFormatter = new Intl.DateTimeFormat("es-AR", {
  day: "2-digit",
  month: "short",
  year: "numeric"
});

const shortDateFormatter = new Intl.DateTimeFormat("es-AR", {
  day: "2-digit",
  month: "short",
  year: "numeric"
});

const relativeFormatter = new Intl.RelativeTimeFormat("es-AR", {
  numeric: "auto"
});

function isDateOnlyValue(value: string) {
  return /^\d{4}-\d{2}-\d{2}$/.test(value.trim());
}

function parseDateValue(value?: string) {
  if (typeof value !== "string" || !value.trim()) {
    return undefined;
  }

  if (isDateOnlyValue(value)) {
    const [year, month, day] = value.split("-").map((chunk) => Number.parseInt(chunk, 10));

    if (
      !Number.isFinite(year) ||
      !Number.isFinite(month) ||
      !Number.isFinite(day)
    ) {
      return undefined;
    }

    return new Date(year, month - 1, day, 12, 0, 0, 0);
  }

  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? undefined : parsed;
}

export function formatDateTime(value?: string) {
  const parsed = parseDateValue(value);

  if (!parsed) {
    return "Sin registro";
  }

  return typeof value === "string" && isDateOnlyValue(value)
    ? dateOnlyFormatter.format(parsed)
    : dateFormatter.format(parsed);
}

export function formatShortDate(value?: string) {
  const parsed = parseDateValue(value);

  if (!parsed) {
    return "Sin fecha";
  }

  return shortDateFormatter.format(parsed);
}

export function formatRelativeTime(value?: string) {
  const parsed = parseDateValue(value);

  if (!parsed) {
    return "sin actividad";
  }

  const now = Date.now();
  const target = parsed.getTime();
  const hours = Math.round((target - now) / (1000 * 60 * 60));

  if (Math.abs(hours) < 24) {
    return relativeFormatter.format(hours, "hour");
  }

  const days = Math.round(hours / 24);
  return relativeFormatter.format(days, "day");
}

export function formatNumber(value: number) {
  return new Intl.NumberFormat("es-AR").format(value);
}

export function formatFileSize(value?: number) {
  if (!value) {
    return "Sin tamaño";
  }

  const units = ["B", "KB", "MB", "GB"];
  let currentValue = value;
  let unitIndex = 0;

  while (currentValue >= 1024 && unitIndex < units.length - 1) {
    currentValue /= 1024;
    unitIndex += 1;
  }

  return `${currentValue.toFixed(unitIndex === 0 ? 0 : 1)} ${units[unitIndex]}`;
}

export function formatDurationBetween(start?: string, end?: string) {
  if (!start || !end) {
    return "Sin duración";
  }

  const diffMs = new Date(end).getTime() - new Date(start).getTime();

  if (!Number.isFinite(diffMs) || diffMs <= 0) {
    return "Menos de 1 min";
  }

  const totalMinutes = Math.round(diffMs / (1000 * 60));

  if (totalMinutes < 1) {
    return "Menos de 1 min";
  }

  if (totalMinutes < 60) {
    return `${totalMinutes} min`;
  }

  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;

  if (!minutes) {
    return `${hours} h`;
  }

  return `${hours} h ${minutes} min`;
}
