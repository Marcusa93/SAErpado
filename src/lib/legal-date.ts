import { formatDateTime, formatRelativeTime } from "@/lib/formatters";
import type {
  CaseLegalDateInfo,
  CaseLegalDatePrecision,
  CaseLegalDateSource,
  CaseLatestActivity,
  CaseMovement,
  CaseNotification,
  TrackedCase
} from "@/types/domain";

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

const ARGENTINE_DATE_PATTERN =
  /^(\d{1,2})\/(\d{1,2})\/(\d{2,4})(?:\s*(?:-|T)?\s*(\d{1,2}):(\d{2})(?::(\d{2}))?)?$/;

const ISO_DATE_ONLY_PATTERN = /^\d{4}-\d{2}-\d{2}$/;
const ISO_LIKE_PATTERN =
  /^\d{4}-\d{2}-\d{2}(?:[T\s]\d{2}:\d{2}(?::\d{2}(?:\.\d{1,3})?)?(?:Z|[+-]\d{2}:?\d{2})?)?$/i;

interface ParseJudicialDateOptions {
  preserveDateOnly?: boolean;
}

interface BuildLegalDateInfoInput {
  storedValue?: string;
  rawValue?: string;
  embeddedValue?: string;
  primarySource: Extract<CaseLegalDateSource, "movement_date" | "notification_date">;
  detectedAt?: string;
  createdAt?: string;
}

export function isDateOnlyJudicialValue(value: string) {
  return ISO_DATE_ONLY_PATTERN.test(value.trim());
}

function readRawValue(value: unknown) {
  return typeof value === "string" && value.trim() ? value.trim() : undefined;
}

function hasOnlyZeroTime(
  hour?: string,
  minute?: string,
  second?: string
) {
  return hour === "00" && (minute ?? "00") === "00" && (second ?? "00") === "00";
}

function isZeroTimePlaceholder(raw: string) {
  const normalized = raw.trim();
  const argentineMatch = normalized.match(ARGENTINE_DATE_PATTERN);

  if (argentineMatch) {
    const [, , , , hour, minute = "00", second = "00"] = argentineMatch;
    return Boolean(hour) && hasOnlyZeroTime(hour, minute, second);
  }

  if (!ISO_LIKE_PATTERN.test(normalized) || ISO_DATE_ONLY_PATTERN.test(normalized)) {
    return false;
  }

  const parsed = new Date(normalized);

  if (Number.isNaN(parsed.getTime())) {
    return false;
  }

  return (
    parsed.getHours() === 0 &&
    parsed.getMinutes() === 0 &&
    parsed.getSeconds() === 0 &&
    parsed.getMilliseconds() === 0
  );
}

export function inferJudicialDatePrecision(value: unknown): CaseLegalDatePrecision {
  const raw = readRawValue(value);

  if (!raw) {
    return "datetime";
  }

  if (ARGENTINE_DATE_PATTERN.test(raw)) {
    return raw.includes(":") && !isZeroTimePlaceholder(raw) ? "datetime" : "date";
  }

  if (ISO_DATE_ONLY_PATTERN.test(raw)) {
    return "date";
  }

  if (isZeroTimePlaceholder(raw)) {
    return "date";
  }

  return /T\d{2}:\d{2}|\s\d{2}:\d{2}/.test(raw) ? "datetime" : "date";
}

export function parseJudicialDateString(
  value: unknown,
  options: ParseJudicialDateOptions = {}
) {
  const normalized = readRawValue(value);

  if (!normalized) {
    return undefined;
  }

  const argentineMatch = normalized.match(ARGENTINE_DATE_PATTERN);

  if (argentineMatch) {
    const [, day, month, year, hour, minute = "00", second = "00"] = argentineMatch;
    const normalizedYear = year.length === 2 ? `20${year}` : year;
    const yyyy = normalizedYear.padStart(4, "0");
    const mm = month.padStart(2, "0");
    const dd = day.padStart(2, "0");

    if (!hour || (options.preserveDateOnly && hasOnlyZeroTime(hour, minute, second))) {
      return options.preserveDateOnly
        ? `${yyyy}-${mm}-${dd}`
        : new Date(Number(yyyy), Number(mm) - 1, Number(dd), 12, 0, 0, 0).toISOString();
    }

    const date = new Date(
      Number(yyyy),
      Number(mm) - 1,
      Number(dd),
      Number(hour),
      Number(minute),
      Number(second),
      0
    );

    return Number.isNaN(date.getTime()) ? undefined : date.toISOString();
  }

  if (ISO_DATE_ONLY_PATTERN.test(normalized)) {
    return options.preserveDateOnly
      ? normalized
      : new Date(
          Number(normalized.slice(0, 4)),
          Number(normalized.slice(5, 7)) - 1,
          Number(normalized.slice(8, 10)),
          12,
          0,
          0,
          0
        ).toISOString();
  }

  if (!ISO_LIKE_PATTERN.test(normalized)) {
    return undefined;
  }

  const parsed = new Date(normalized);

  if (Number.isNaN(parsed.getTime())) {
    return undefined;
  }

  if (options.preserveDateOnly && isZeroTimePlaceholder(normalized)) {
    return parsed.toISOString().slice(0, 10);
  }

  return parsed.toISOString();
}

function normalizeComparableJudicialDate(value?: string) {
  if (!value) {
    return undefined;
  }

  return parseJudicialDateString(value, { preserveDateOnly: true }) ?? value.trim();
}

function extractComparableDay(value?: string) {
  const normalized = normalizeComparableJudicialDate(value);

  if (!normalized) {
    return undefined;
  }

  if (ISO_DATE_ONLY_PATTERN.test(normalized)) {
    return normalized;
  }

  const parsed = parseJudicialDateString(normalized);

  if (!parsed) {
    return undefined;
  }

  return parsed.slice(0, 10);
}

export function judicialDatesMatch(left?: string, right?: string) {
  if (!left || !right) {
    return left === right;
  }

  const leftComparable = normalizeComparableJudicialDate(left);
  const rightComparable = normalizeComparableJudicialDate(right);

  if (!leftComparable || !rightComparable) {
    return false;
  }

  if (leftComparable === rightComparable) {
    return true;
  }

  const leftDay = extractComparableDay(leftComparable);
  const rightDay = extractComparableDay(rightComparable);

  if (!leftDay || !rightDay) {
    return false;
  }

  return leftDay === rightDay;
}

export function readRawMovementDateCandidate(rawPayload: unknown) {
  if (!isRecord(rawPayload)) {
    return undefined;
  }

  const story = isRecord(rawPayload.story) ? rawPayload.story : undefined;
  const openCaseMovement = isRecord(rawPayload.openCaseMovement) ? rawPayload.openCaseMovement : undefined;

  return [
    story?.fechaDeposito,
    story?.fecha,
    rawPayload.fechaDeposito,
    rawPayload.fecha,
    rawPayload.date,
    readEmbeddedJudicialDateCandidate(openCaseMovement?.body),
    readEmbeddedJudicialDateCandidate(openCaseMovement?.title)
  ].find((candidate): candidate is string => typeof candidate === "string" && candidate.trim().length > 0);
}

export function readRawNotificationDateCandidate(rawPayload: unknown) {
  if (!isRecord(rawPayload)) {
    return undefined;
  }

  const notification = isRecord(rawPayload.notification) ? rawPayload.notification : undefined;

  return [
    notification?.fechaNotificacion,
    notification?.fecha,
    rawPayload.notificationDate,
    rawPayload.fechaNotificacion,
    rawPayload.fecha,
    rawPayload.date
  ].find((candidate): candidate is string => typeof candidate === "string" && candidate.trim().length > 0);
}

export function readEmbeddedJudicialDateCandidate(value: unknown) {
  if (typeof value !== "string" || !value.trim()) {
    return undefined;
  }

  const match = value.match(
    /(\d{1,2}\/\d{1,2}\/\d{2,4}(?:\s*(?:-|T)?\s*\d{1,2}:\d{2}(?::\d{2})?)?)/
  );
  return match?.[1]?.trim();
}

export function buildLegalDateInfo({
  storedValue,
  rawValue,
  embeddedValue,
  primarySource,
  detectedAt,
  createdAt
}: BuildLegalDateInfoInput): CaseLegalDateInfo {
  const normalizedStored = parseJudicialDateString(storedValue, { preserveDateOnly: true });
  const normalizedRaw = parseJudicialDateString(rawValue, { preserveDateOnly: true });
  const normalizedEmbedded = parseJudicialDateString(embeddedValue, { preserveDateOnly: true });

  if (normalizedRaw) {
    return {
      value: normalizedRaw,
      source:
        normalizedStored && judicialDatesMatch(normalizedStored, normalizedRaw)
          ? primarySource
          : "raw_payload",
      precision: inferJudicialDatePrecision(rawValue),
      rawValue,
      wasRecovered:
        Boolean(normalizedStored) && !judicialDatesMatch(normalizedStored, normalizedRaw),
      isFallback: false
    };
  }

  if (normalizedEmbedded) {
    return {
      value: normalizedEmbedded,
      source: "title_embedded",
      precision: inferJudicialDatePrecision(embeddedValue),
      rawValue: embeddedValue,
      wasRecovered:
        Boolean(normalizedStored) && !judicialDatesMatch(normalizedStored, normalizedEmbedded),
      isFallback: false
    };
  }

  if (normalizedStored) {
    return {
      value: normalizedStored,
      source: primarySource,
      precision: inferJudicialDatePrecision(storedValue),
      rawValue: storedValue,
      wasRecovered: false,
      isFallback: false
    };
  }

  if (detectedAt) {
    return {
      value: detectedAt,
      source: "detected_at",
      precision: "datetime",
      rawValue,
      isFallback: true
    };
  }

  if (createdAt) {
    return {
      value: createdAt,
      source: "created_at",
      precision: "datetime",
      rawValue,
      isFallback: true
    };
  }

  return {
    value: new Date().toISOString(),
    source: "created_at",
    precision: "datetime",
    rawValue,
    isFallback: true
  };
}

export function buildMovementDateInfo(
  movement: Pick<CaseMovement, "movementDate" | "title" | "rawPayload" | "detectedAt" | "createdAt">
) {
  return buildLegalDateInfo({
    storedValue: movement.movementDate,
    rawValue: readRawMovementDateCandidate(movement.rawPayload),
    embeddedValue: readEmbeddedJudicialDateCandidate(movement.title),
    primarySource: "movement_date",
    detectedAt: movement.detectedAt,
    createdAt: movement.createdAt
  });
}

export function buildNotificationDateInfo(
  notification: Pick<CaseNotification, "notificationDate" | "rawPayload" | "detectedAt" | "createdAt">
) {
  return buildLegalDateInfo({
    storedValue: notification.notificationDate,
    rawValue: readRawNotificationDateCandidate(notification.rawPayload),
    primarySource: "notification_date",
    detectedAt: notification.detectedAt,
    createdAt: notification.createdAt
  });
}

export function formatLegalDateValue(dateInfo?: Pick<CaseLegalDateInfo, "value" | "precision">) {
  if (!dateInfo?.value) {
    return "Sin fecha";
  }

  if (dateInfo.precision === "date") {
    const normalized = parseJudicialDateString(dateInfo.value) ?? dateInfo.value;
    const dateOnlyValue =
      normalized.length >= 10 ? normalized.slice(0, 10) : dateInfo.value;
    return formatDateTime(dateOnlyValue);
  }

  return formatDateTime(dateInfo.value);
}

export function formatStandaloneJudicialDate(value?: string) {
  if (!value) {
    return "Sin fecha";
  }

  const normalized = parseJudicialDateString(value, { preserveDateOnly: true });

  if (!normalized) {
    return formatDateTime(value);
  }

  return formatLegalDateValue({
    value: normalized,
    precision: inferJudicialDatePrecision(value)
  });
}

export function describeMovementDate(
  dateInfo?: CaseLegalDateInfo,
  fallbackDate?: string
) {
  if (dateInfo?.value) {
    const formatted = formatLegalDateValue(dateInfo);

    switch (dateInfo.source) {
      case "movement_date":
      case "raw_payload":
      case "title_embedded":
        return `Actuación del ${formatted}`;
      case "detected_at":
        return `Fecha de actuación no informada · detectado ${formatted}`;
      case "created_at":
        return `Fecha de actuación no informada · registrado ${formatted}`;
      default:
        return formatted;
    }
  }

  return fallbackDate ? `Actuación del ${formatDateTime(fallbackDate)}` : "Sin fecha de actuación";
}

export function describeNotificationDate(
  dateInfo?: CaseLegalDateInfo,
  fallbackDate?: string
) {
  if (dateInfo?.value) {
    const formatted = formatLegalDateValue(dateInfo);

    switch (dateInfo.source) {
      case "notification_date":
      case "raw_payload":
      case "title_embedded":
        return `Notificación del ${formatted}`;
      case "detected_at":
        return `Fecha de notificación no informada · detectada ${formatted}`;
      case "created_at":
        return `Fecha de notificación no informada · registrada ${formatted}`;
      default:
        return formatted;
    }
  }

  return fallbackDate ? `Notificación del ${formatDateTime(fallbackDate)}` : "Sin fecha de notificación";
}

export function describeLatestActivity(
  latestRelevantMovement?: Pick<CaseLatestActivity, "date" | "dateInfo">,
  lastActivityAt?: string
) {
  if (latestRelevantMovement?.dateInfo) {
    return describeMovementDate(latestRelevantMovement.dateInfo, latestRelevantMovement.date);
  }

  if (latestRelevantMovement?.date) {
    return `Actuación del ${formatDateTime(latestRelevantMovement.date)}`;
  }

  if (lastActivityAt) {
    return `Último registro ${formatDateTime(lastActivityAt)}`;
  }

  return "Sin fecha de actuación visible";
}

export function resolveTrackedCaseOperationalDate(trackedCase: Pick<TrackedCase, "latestRelevantMovement" | "lastActivityAt">) {
  return trackedCase.latestRelevantMovement?.date ?? trackedCase.lastActivityAt;
}

export function describeTrackedCaseOperationalAge(
  trackedCase: Pick<TrackedCase, "latestRelevantMovement" | "lastActivityAt">
) {
  const value = resolveTrackedCaseOperationalDate(trackedCase);
  return value ? formatRelativeTime(value) : "sin actividad";
}
