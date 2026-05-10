import { compareChronologyDesc } from "@/lib/case-chronology";
import { parseJudicialDateString } from "@/lib/legal-date";
import { MOVEMENT_AUTO_TAG_LABELS } from "@/lib/constants";
import { matchesFocusMovement } from "@/lib/focus-movement";
import { classifyMovementForOperations } from "@/lib/movement-classification";
import type {
  CaseAiBrief,
  CaseDocument,
  CaseMovement,
  CaseNotification,
  CaseMovementType,
  TimelineDisplayDateSource,
  TimelineItem
} from "@/types/domain";

export type IntelligentTimelineFilter =
  | "all"
  | "relevant"
  | "with_documents"
  | "ai_focus"
  | "administrative";

export interface IntelligentTimelineItemEntry {
  entryType: "item";
  id: string;
  date: string;
  displayDate?: string;
  displayDateSource?: TimelineDisplayDateSource;
  movementDate?: string;
  detectedAt?: string;
  createdAt?: string;
  item: TimelineItem;
}

export interface IntelligentTimelineGroupEntry {
  entryType: "group";
  id: string;
  title: string;
  summary: string;
  count: number;
  date: string;
  displayDate?: string;
  displayDateSource?: TimelineDisplayDateSource;
  movementDate?: string;
  detectedAt?: string;
  createdAt?: string;
  items: TimelineItem[];
}

export type IntelligentTimelineEntry =
  | IntelligentTimelineItemEntry
  | IntelligentTimelineGroupEntry;

interface IntelligentTimelineResult {
  entries: IntelligentTimelineEntry[];
  focusItemId?: string;
}

const HIGH_RELEVANCE_TYPES = new Set<CaseMovementType>([
  "sentencia",
  "traslado",
  "intimacion",
  "planilla",
  "liquidacion",
  "embargo",
  "audiencia",
  "prueba"
]);

const CONDITIONAL_RELEVANCE_TYPES = new Set<CaseMovementType>([
  "oficio",
  "informe",
  "escrito_parte",
  "decreto",
  "providencia",
  "cedula",
  "ejecucion"
]);

const ADMINISTRATIVE_PATTERNS = [
  /\bcargo(?: digital)?\b/,
  /\bpase\b/,
  /\bpasa a despacho\b/,
  /\bradicaci[oó]n\b/,
  /\bacta de sorteo\b/,
  /\bsorteo\b/,
  /\brecepci[oó]n\b/,
  /\bse recibe\b/,
  /\bremisi[oó]n\b/,
  /\bconstancia\b/,
  /\bse agrega cargo\b/,
  /\bagreguese cargo\b/
];

const OPERATIONAL_TERMS = [
  "traslado",
  "sentencia",
  "interlocutorio",
  "resolucion",
  "resolución",
  "intimacion",
  "intimación",
  "audiencia",
  "planilla",
  "liquidacion",
  "liquidación",
  "embargo",
  "ejecucion",
  "ejecución",
  "prueba",
  "pericia",
  "documental",
  "testimonial",
  "plazo",
  "contestar",
  "respuesta",
  "responder",
  "observaciones",
  "impugna",
  "apel",
  "cedula",
  "cédula",
  "notifiquese",
  "notifíquese",
  "oficio",
  "informe",
  "acompaña",
  "acompania",
  "acompañ",
  "escrito",
  "contestacion",
  "contestación",
  "contesta",
  "provea",
  "proveido",
  "proveído"
];

function normalizeText(value: string | undefined) {
  if (typeof value !== "string") {
    return "";
  }

  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();
}

function includesAny(text: string, terms: string[]) {
  return terms.some((term) => text.includes(term));
}

function buildMovementSearchText(
  movement: Pick<CaseMovement, "title" | "body" | "movementType">
) {
  return normalizeText(
    [movement.movementType, movement.title, movement.body].filter(Boolean).join(" ")
  );
}

function isClearlyAdministrative(
  movement: Pick<CaseMovement, "title" | "body" | "movementType">
) {
  const text = buildMovementSearchText(movement);

  if (!text) {
    return false;
  }

  const hasAdministrativePattern = ADMINISTRATIVE_PATTERNS.some((pattern) =>
    pattern.test(text)
  );

  if (!hasAdministrativePattern) {
    return false;
  }

  return !includesAny(text, OPERATIONAL_TERMS);
}

function hasOperationalCue(
  movement: Pick<CaseMovement, "title" | "body" | "movementType">,
  movementType: CaseMovementType
) {
  const text = buildMovementSearchText(movement);

  if (HIGH_RELEVANCE_TYPES.has(movementType)) {
    return true;
  }

  return includesAny(text, OPERATIONAL_TERMS);
}

function getMovementWeight(input: {
  movementType: CaseMovementType;
  hasDocuments: boolean;
  notificationsCount: number;
  isAiFocus: boolean;
  movement: CaseMovement;
}): TimelineItem["relevanceWeight"] {
  const {
    movementType,
    hasDocuments,
    notificationsCount,
    isAiFocus,
    movement
  } = input;

  if (isAiFocus) {
    return "focus";
  }

  if (HIGH_RELEVANCE_TYPES.has(movementType)) {
    return "high";
  }

  const clearlyAdministrative = isClearlyAdministrative(movement);
  const operationalCue = hasOperationalCue(movement, movementType);
  const hasRelatedAttention = hasDocuments || notificationsCount > 0;

  if (CONDITIONAL_RELEVANCE_TYPES.has(movementType)) {
    if (clearlyAdministrative && !hasRelatedAttention && !operationalCue) {
      return "low";
    }

    if (hasRelatedAttention || operationalCue) {
      return "high";
    }

    return "medium";
  }

  if (clearlyAdministrative && !hasRelatedAttention && !operationalCue) {
    return "low";
  }

  if (hasRelatedAttention || operationalCue) {
    return "medium";
  }

  return "low";
}

function getHighlightLevel(
  relevanceWeight: TimelineItem["relevanceWeight"],
  isPendingReview: boolean
): TimelineItem["highlightLevel"] {
  if (relevanceWeight === "focus") {
    return "hero";
  }

  if (relevanceWeight === "high") {
    return isPendingReview ? "new" : "standard";
  }

  if (relevanceWeight === "medium") {
    return "compact";
  }

  return "compressed";
}

function getDayKey(value: string | undefined) {
  if (!value) {
    return "sin-fecha";
  }

  const parsed = new Date(parseJudicialDateString(value) ?? value);

  if (Number.isNaN(parsed.getTime())) {
    return value.slice(0, 10);
  }

  return parsed.toISOString().slice(0, 10);
}

function resolveChronologyDate(movement: Pick<CaseMovement, "movementDate" | "detectedAt" | "createdAt">) {
  return movement.movementDate ?? movement.detectedAt ?? movement.createdAt;
}

function resolveMovementDisplayDate(
  movement: Pick<CaseMovement, "movementDate" | "detectedAt" | "createdAt" | "dateInfo">
): {
  displayDate?: string;
  displayDateSource?: TimelineDisplayDateSource;
} {
  if (movement.dateInfo?.value) {
    return {
      displayDate: movement.dateInfo.value,
      displayDateSource: movement.dateInfo.source
    };
  }

  if (movement.detectedAt) {
    return {
      displayDate: movement.detectedAt,
      displayDateSource: "detected_at"
    };
  }

  if (movement.createdAt) {
    return {
      displayDate: movement.createdAt,
      displayDateSource: "created_at"
    };
  }

  return {};
}

function toItemEntry(item: TimelineItem): IntelligentTimelineItemEntry {
  return {
    entryType: "item",
    id: item.id,
    date: item.date,
    displayDate: item.displayDate,
    displayDateSource: item.displayDateSource,
    movementDate: item.movementDate,
    detectedAt: item.detectedAt,
    createdAt: item.createdAt,
    item
  };
}

function collapseAdministrativeItems(items: TimelineItem[]) {
  const entries: IntelligentTimelineEntry[] = [];
  let buffer: TimelineItem[] = [];

  function flushBuffer() {
    if (!buffer.length) {
      return;
    }

    if (buffer.length === 1) {
      entries.push(toItemEntry(buffer[0]));
      buffer = [];
      return;
    }

    const latestItem = buffer[0];
    entries.push({
      entryType: "group",
      id: `admin-group-${latestItem.id}`,
      title: `${buffer.length} movimientos administrativos`,
      summary:
        "Bloque comprimido para no esconder lo importante detrás de cargos, pases o constancias de trámite.",
      count: buffer.length,
      date: latestItem.date,
      displayDate: latestItem.displayDate,
      displayDateSource: latestItem.displayDateSource,
      movementDate: latestItem.movementDate,
      detectedAt: latestItem.detectedAt,
      createdAt: latestItem.createdAt,
      items: [...buffer]
    });
    buffer = [];
  }

  for (const item of items) {
    const canGroup =
      item.kind === "movement" &&
      item.relevanceWeight === "low" &&
      !item.hasDocuments &&
      !item.isAiFocus &&
      !item.notificationsCount;

    if (!canGroup) {
      flushBuffer();
      entries.push(toItemEntry(item));
      continue;
    }

    const latestBuffered = buffer[buffer.length - 1];

    if (
      latestBuffered &&
      getDayKey(latestBuffered.movementDate ?? latestBuffered.date) !==
        getDayKey(item.movementDate ?? item.date)
    ) {
      flushBuffer();
    }

    buffer.push(item);
  }

  flushBuffer();
  return entries;
}

function entryMatchesFilter(
  entry: IntelligentTimelineEntry,
  filter: IntelligentTimelineFilter
) {
  const items = entry.entryType === "group" ? entry.items : [entry.item];

  switch (filter) {
    case "relevant":
      return items.some(
        (item) =>
          (item.kind === "movement" && item.relevanceWeight !== "low") ||
          (item.kind === "notification" && item.isPendingReview)
      );
    case "with_documents":
      return items.some((item) => item.hasDocuments || item.kind === "document");
    case "ai_focus":
      return items.some((item) => item.isAiFocus);
    case "administrative":
      return items.every((item) => item.kind === "movement" && item.relevanceWeight === "low");
    case "all":
    default:
      return true;
  }
}

export function buildIntelligentTimeline(
  movements: CaseMovement[],
  aiBrief: CaseAiBrief | undefined,
  documents: CaseDocument[],
  notifications: Pick<CaseNotification, "relatedMovementId">[] = []
): IntelligentTimelineResult & {
  getEntriesForFilter: (filter: IntelligentTimelineFilter) => IntelligentTimelineEntry[];
} {
  const documentsByMovementId = documents.reduce<Map<string, CaseDocument[]>>((groups, document) => {
    if (!document.relatedMovementId) {
      return groups;
    }

    const currentValue = groups.get(document.relatedMovementId) ?? [];
    currentValue.push(document);
    groups.set(document.relatedMovementId, currentValue);
    return groups;
  }, new Map());

  const notificationsByMovementId = notifications.reduce<Map<string, number>>((groups, notification) => {
    if (!notification.relatedMovementId) {
      return groups;
    }

    groups.set(
      notification.relatedMovementId,
      (groups.get(notification.relatedMovementId) ?? 0) + 1
    );
    return groups;
  }, new Map());

  const movementItems = [...movements]
    .sort(compareChronologyDesc)
    .map((movement) => {
      const movementDocuments = documentsByMovementId.get(movement.id) ?? [];
      const notificationsCount = notificationsByMovementId.get(movement.id) ?? 0;
      const isAiFocus = matchesFocusMovement(movement, aiBrief);
      const classification = classifyMovementForOperations(
        {
          title: movement.title,
          body: movement.body,
          movementType: movement.movementType
        },
        aiBrief
      );
      const relevanceWeight = getMovementWeight({
        movementType: classification.movementType,
        hasDocuments: movementDocuments.length > 0,
        notificationsCount,
        isAiFocus,
        movement,
      });
      const { displayDate, displayDateSource } = resolveMovementDisplayDate(movement);

      return {
        id: movement.id,
        kind: "movement" as const,
        date: resolveChronologyDate(movement),
        displayDate,
        displayDateSource,
        movementDate: movement.movementDate,
        detectedAt: movement.detectedAt,
        createdAt: movement.createdAt,
        title: movement.title,
        summary: movement.body,
        badgeLabel: movement.isReviewed ? "revisada" : "pendiente",
        tags: movement.autoTags.map((tag) => MOVEMENT_AUTO_TAG_LABELS[tag]),
        meta: [
          movementDocuments.length > 0
            ? `${movementDocuments.length} adjunto${movementDocuments.length === 1 ? "" : "s"}`
            : "sin adjuntos",
          notificationsCount > 0
            ? `${notificationsCount} notificación${notificationsCount === 1 ? "" : "es"}`
            : null,
          movement.sourceUrl ? "con referencia externa" : null
        ].filter((entry): entry is string => Boolean(entry)),
        movementType: classification.movementType,
        movementIntent: classification.movementIntent,
        suggestedWorkflow: classification.suggestedWorkflow,
        hasDocuments: movementDocuments.length > 0,
        documentsCount: movementDocuments.length,
        notificationsCount,
        isAiFocus,
        relevanceWeight,
        isPendingReview: !movement.isReviewed,
        highlightLevel: getHighlightLevel(relevanceWeight, !movement.isReviewed),
        actions: []
      } satisfies TimelineItem;
    });

  const entries = collapseAdministrativeItems(movementItems);
  const focusItemId = movementItems.find((item) => item.isAiFocus)?.id;

  return {
    entries,
    focusItemId,
    getEntriesForFilter: (filter) => entries.filter((entry) => entryMatchesFilter(entry, filter))
  };
}
