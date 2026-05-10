import { isTrackedCaseVisibleInOperationalViews } from "@/lib/tracked-case-state";
import {
  describeLatestActivity,
  describeMovementDate,
  resolveTrackedCaseOperationalDate
} from "@/lib/legal-date";
import { formatRelativeTime } from "@/lib/formatters";
import type {
  OperationalActionSuggestion,
  OperationalInboxCategory,
  OperationalInboxItem,
  OperationalInboxUrgency,
  OperationalEventInboxItem,
  TrackedCase
} from "@/types/domain";

import {
  readOperationalEventClassification,
  resolveOperationalEventMovementId
} from "./operationalEventUi";

interface BuildOperationalInboxInput {
  events: OperationalEventInboxItem[];
  suggestions: OperationalActionSuggestion[];
  cases: TrackedCase[];
}

export type OperationalInboxFilter = "all" | OperationalInboxCategory;

export interface OperationalInboxGroups {
  today: OperationalInboxItem[];
  last48h: OperationalInboxItem[];
  older: OperationalInboxItem[];
}

const urgencyRank: Record<OperationalInboxUrgency, number> = {
  critical: 0,
  high: 1,
  medium: 2,
  low: 3
};

const casePriorityRank = {
  critica: 0,
  alta: 1,
  media: 2,
  baja: 3
} as const;

const representativeEventRank = {
  task_suggestion: 0,
  ai_attention: 1,
  important_movement: 2,
  new_document: 3,
  new_movement: 4,
  state_change: 5
} as const;

function normalizeText(value: string | undefined) {
  if (typeof value !== "string" || !value.trim()) {
    return "";
  }

  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

function readTemplateKeyFromRecord(record: Record<string, unknown> | undefined) {
  if (!record || typeof record !== "object" || Array.isArray(record)) {
    return undefined;
  }

  return typeof record.templateKey === "string" && record.templateKey.trim()
    ? record.templateKey.trim()
    : undefined;
}

function deriveSummaryFromEvent(event: OperationalEventInboxItem) {
  const classification = readOperationalEventClassification(event.metadata);

  if (typeof event.summary === "string" && event.summary.trim()) {
    return event.summary.trim();
  }

  if (
    typeof event.metadata.operationalImpact === "string" &&
    event.metadata.operationalImpact.trim()
  ) {
    return event.metadata.operationalImpact.trim();
  }

  switch (classification.movementType) {
    case "traslado":
    case "intimacion":
      return "Se detectó una actuación que puede requerir respuesta procesal.";
    case "sentencia":
      return "Ingresó una resolución con impacto directo sobre la estrategia del expediente.";
    case "planilla":
    case "liquidacion":
      return "Se incorporó una planilla o liquidación que conviene controlar.";
    case "prueba":
      return "Entró prueba nueva y puede modificar la lectura del caso.";
    case "decreto":
    case "providencia":
      return "Ingresó un proveído que conviene revisar dentro del contexto del expediente.";
    default:
      return "Entró una novedad operativa y conviene revisarla.";
  }
}

function deriveSummaryFromEventAndCase(
  event: OperationalEventInboxItem,
  trackedCase: TrackedCase
) {
  switch (trackedCase.caseOperationalState?.nextStep.type) {
    case "responder_traslado":
      return "Puede requerir respuesta procesal.";
    case "revisar_sentencia":
      return "Conviene revisar el impacto de la resolución.";
    case "validar_planilla":
      return "Impacta en liquidación.";
    case "revisar_prueba":
      return "Conviene revisar la prueba incorporada.";
    case "controlar_cumplimiento":
      return "Conviene verificar plazo.";
    case "revisar_documento":
      return "Hay contexto documental para revisar.";
    case "evaluar_impulso":
      return "No hubo una novedad reciente concluyente y conviene evaluar impulso.";
    case "seguimiento":
      return "No aporta una decisión inmediata y conviene seguir el expediente.";
    default:
      break;
  }

  if (
    typeof trackedCase.aiBriefOperational?.impact === "string" &&
    trackedCase.aiBriefOperational.impact.trim()
  ) {
    return trackedCase.aiBriefOperational.impact.trim();
  }

  if (
    typeof event.metadata.operationalImpact === "string" &&
    event.metadata.operationalImpact.trim()
  ) {
    return event.metadata.operationalImpact.trim();
  }

  return deriveSummaryFromEvent(event);
}

function deriveNextStepFromEvent(event: OperationalEventInboxItem, trackedCase: TrackedCase) {
  const classification = readOperationalEventClassification(event.metadata);

  if (
    typeof trackedCase.caseOperationalState?.nextStep.label === "string" &&
    trackedCase.caseOperationalState.nextStep.label.trim()
  ) {
    return trackedCase.caseOperationalState.nextStep.label.trim();
  }

  if (
    typeof event.metadata.operationalNextAction === "string" &&
    event.metadata.operationalNextAction.trim()
  ) {
    return event.metadata.operationalNextAction.trim();
  }

  if (typeof event.suggestedAction === "string" && event.suggestedAction.trim()) {
    return event.suggestedAction.trim();
  }

  if (
    typeof trackedCase.aiBriefOperational?.nextAction === "string" &&
    trackedCase.aiBriefOperational.nextAction.trim()
  ) {
    return trackedCase.aiBriefOperational.nextAction.trim();
  }

  if (typeof trackedCase.aiBrief?.nextStep === "string" && trackedCase.aiBrief.nextStep.trim()) {
    return trackedCase.aiBrief.nextStep.trim();
  }

  switch (classification.movementType) {
    case "traslado":
      return "Revisar traslado y preparar respuesta";
    case "intimacion":
      return "Controlar intimación y preparar cumplimiento";
    case "sentencia":
      return "Revisar sentencia y definir estrategia";
    case "planilla":
    case "liquidacion":
      return "Validar planilla presentada";
    case "prueba":
      return "Revisar prueba incorporada";
    case "embargo":
    case "ejecucion":
      return "Controlar medida y definir reacción";
    case "decreto":
    case "providencia":
      return "Revisar proveído y validar impacto";
    default:
      return "Seguir expediente y validar criterio";
  }
}

function mapPriorityToInboxUrgency(value: string | undefined): OperationalInboxUrgency {
  switch (value) {
    case "critica":
      return "critical";
    case "alta":
      return "high";
    case "media":
      return "medium";
    case "baja":
    default:
      return "low";
  }
}

function resolveMovementMinimumUrgency(event: OperationalEventInboxItem): OperationalInboxUrgency {
  const classification = readOperationalEventClassification(event.metadata);

  switch (classification.movementType) {
    case "sentencia":
    case "traslado":
    case "intimacion":
      return "high";
    case "planilla":
    case "liquidacion":
    case "embargo":
    case "audiencia":
    case "prueba":
    case "decreto":
    case "providencia":
      return "medium";
    default:
      return "low";
  }
}

function deriveUrgency(
  event: OperationalEventInboxItem,
  suggestion: OperationalActionSuggestion | undefined,
  trackedCase: TrackedCase
): OperationalInboxUrgency {
  const candidates = [
    mapPriorityToInboxUrgency(trackedCase.caseOperationalState?.nextStep.urgency),
    mapPriorityToInboxUrgency(suggestion?.priority),
    mapPriorityToInboxUrgency(trackedCase.aiBriefOperational?.urgency),
    mapPriorityToInboxUrgency(trackedCase.aiBrief?.urgency),
    mapPriorityToInboxUrgency(event.urgency),
    resolveMovementMinimumUrgency(event)
  ];

  return candidates.sort((left, right) => urgencyRank[left] - urgencyRank[right])[0] ?? "low";
}

function deriveCategory(urgency: OperationalInboxUrgency): OperationalInboxCategory {
  if (urgency === "critical") {
    return "urgent";
  }

  if (urgency === "high") {
    return "important";
  }

  return "informative";
}

function sortSuggestions(
  left: OperationalActionSuggestion,
  right: OperationalActionSuggestion
) {
  const statusRank = {
    converted_to_task: 0,
    accepted: 1,
    pending_review: 2,
    dismissed: 3
  } as const;
  const statusOrder = statusRank[left.status] - statusRank[right.status];

  if (statusOrder !== 0) {
    return statusOrder;
  }

  const priorityOrder = casePriorityRank[left.priority] - casePriorityRank[right.priority];

  if (priorityOrder !== 0) {
    return priorityOrder;
  }

  return new Date(right.createdAt).getTime() - new Date(left.createdAt).getTime();
}

function shouldPreferTrackedCaseFocusMovement(
  event: OperationalEventInboxItem,
  trackedCase: TrackedCase
) {
  if (!trackedCase.latestRelevantMovement) {
    return false;
  }

  const eventMovementId = resolveOperationalEventMovementId(event);
  const operationalMovementId =
    trackedCase.caseOperationalState?.nextStep.sourceMovementId ??
    trackedCase.caseOperationalState?.focusMovementId;

  if (!eventMovementId) {
    return true;
  }

  if (operationalMovementId && operationalMovementId !== eventMovementId) {
    return true;
  }

  return (
    trackedCase.caseOperationalState?.nextStep.type === "evaluar_impulso" ||
    trackedCase.caseOperationalState?.nextStep.type === "seguimiento"
  );
}

function findMatchingSuggestion(
  event: OperationalEventInboxItem,
  suggestions: OperationalActionSuggestion[],
  trackedCase: TrackedCase
) {
  const eventTemplateKey = readTemplateKeyFromRecord(event.metadata);
  const eventTitle = normalizeText(event.title);
  const eventMovementId = resolveOperationalEventMovementId(event);
  const operationalMovementId =
    trackedCase.caseOperationalState?.nextStep.sourceMovementId ??
    trackedCase.caseOperationalState?.focusMovementId;
  const eventFingerprint =
    typeof event.metadata.taskTemplateFingerprint === "string"
      ? event.metadata.taskTemplateFingerprint
      : undefined;

  if (operationalMovementId && eventMovementId && operationalMovementId !== eventMovementId) {
    return undefined;
  }

  return suggestions
    .filter((suggestion) => suggestion.trackedCaseId === event.trackedCaseId)
    .filter((suggestion) => suggestion.status !== "dismissed")
    .filter((suggestion) => {
      const sameMovement =
        (suggestion.relatedMovementId ?? null) === (eventMovementId ?? null);
      const suggestionTemplateKey = readTemplateKeyFromRecord(suggestion.rawPayload);
      const sameTemplate =
        Boolean(eventTemplateKey) &&
        Boolean(suggestionTemplateKey) &&
        eventTemplateKey === suggestionTemplateKey;
      const sameTitle = normalizeText(suggestion.title) === eventTitle;
      const sameFingerprint =
        typeof eventFingerprint === "string" && eventFingerprint === suggestion.fingerprint;
      const sameMovementForAi =
        sameMovement &&
        (event.eventType === "ai_attention" || event.eventType === "task_suggestion");

      return (
        sameFingerprint ||
        (sameMovement && sameTemplate) ||
        (sameMovement && sameTitle) ||
        sameMovementForAi
      );
    })
    .sort(sortSuggestions)[0];
}

function resolveMovementTitle(event: OperationalEventInboxItem, trackedCase: TrackedCase) {
  if (shouldPreferTrackedCaseFocusMovement(event, trackedCase)) {
    return trackedCase.latestRelevantMovement?.title ?? event.title;
  }

  if (event.relatedMovement?.title?.trim()) {
    return event.relatedMovement.title.trim();
  }

  if (trackedCase.latestRelevantMovement?.title?.trim()) {
    return trackedCase.latestRelevantMovement.title.trim();
  }

  if (
    typeof event.metadata.operationalFocus === "string" &&
    event.metadata.operationalFocus.trim()
  ) {
    return event.metadata.operationalFocus.trim();
  }

  return event.title;
}

function resolveInboxMovementId(
  event: OperationalEventInboxItem,
  trackedCase: TrackedCase
) {
  if (shouldPreferTrackedCaseFocusMovement(event, trackedCase)) {
    return (
      trackedCase.caseOperationalState?.nextStep.sourceMovementId ??
      trackedCase.caseOperationalState?.focusMovementId ??
      resolveOperationalEventMovementId(event)
    );
  }

  return resolveOperationalEventMovementId(event);
}

function resolveMovementDate(event: OperationalEventInboxItem, trackedCase: TrackedCase) {
  if (shouldPreferTrackedCaseFocusMovement(event, trackedCase)) {
    return (
      trackedCase.latestRelevantMovement?.date ??
      resolveTrackedCaseOperationalDate(trackedCase) ??
      event.detectedAt
    );
  }

  return (
    event.relatedMovement?.dateInfo?.value ??
    event.relatedMovement?.movementDate ??
    trackedCase.latestRelevantMovement?.dateInfo?.value ??
    trackedCase.latestRelevantMovement?.date ??
    (typeof event.metadata.focusMovementDate === "string"
      ? event.metadata.focusMovementDate
      : undefined) ??
    event.detectedAt
  );
}

function resolveMovementDateLabel(event: OperationalEventInboxItem, trackedCase: TrackedCase) {
  if (shouldPreferTrackedCaseFocusMovement(event, trackedCase)) {
    return describeLatestActivity(trackedCase.latestRelevantMovement, trackedCase.lastActivityAt);
  }

  if (event.relatedMovement) {
    return describeMovementDate(
      event.relatedMovement.dateInfo,
      event.relatedMovement.movementDate
    );
  }

  if (trackedCase.latestRelevantMovement) {
    return describeLatestActivity(
      trackedCase.latestRelevantMovement,
      trackedCase.lastActivityAt
    );
  }

  return `Detectado ${formatRelativeTime(event.detectedAt ?? event.createdAt)}`;
}

export function mapEventToInboxItem(
  event: OperationalEventInboxItem,
  suggestions: OperationalActionSuggestion[],
  cases: TrackedCase[]
): OperationalInboxItem | null {
  const trackedCase = cases.find((caseItem) => caseItem.id === event.trackedCaseId);

  if (!trackedCase || !isTrackedCaseVisibleInOperationalViews(trackedCase)) {
    return null;
  }

  const suggestion = findMatchingSuggestion(event, suggestions, trackedCase);
  const nextStep = deriveNextStepFromEvent(event, trackedCase);
  const summary = deriveSummaryFromEventAndCase(event, trackedCase);
  const urgency = deriveUrgency(event, suggestion, trackedCase);
  const category = deriveCategory(urgency);
  const createdAt = event.detectedAt ?? event.createdAt;
  const movementDate = resolveMovementDate(event, trackedCase);
  const movementId = resolveInboxMovementId(event, trackedCase);

  return {
    id: event.id,
    caseId: trackedCase.id,
    caseTitle: `${trackedCase.caseNumber} - ${trackedCase.caption}`,
    movementId,
    movementTitle: resolveMovementTitle(event, trackedCase),
    movementDate,
    movementDateLabel: resolveMovementDateLabel(event, trackedCase),
    summary,
    nextStep,
    urgency,
    category,
    hasDocuments:
      event.eventType === "new_document" ||
      event.sourceType === "document" ||
      event.sourceDocumentId !== undefined ||
      event.metadata.hasDocuments === true,
    hasTask: Boolean(suggestion?.acceptedTaskId || event.convertedTaskId),
    createdAt,
    createdAtLabel: formatRelativeTime(createdAt),
    sourceEvent: event,
    sourceCase: trackedCase,
    sourceSuggestion: suggestion
  };
}

export function sortByPriorityAndDate(left: OperationalInboxItem, right: OperationalInboxItem) {
  if (urgencyRank[left.urgency] !== urgencyRank[right.urgency]) {
    return urgencyRank[left.urgency] - urgencyRank[right.urgency];
  }

  if (
    representativeEventRank[left.sourceEvent.eventType] !==
    representativeEventRank[right.sourceEvent.eventType]
  ) {
    return (
      representativeEventRank[left.sourceEvent.eventType] -
      representativeEventRank[right.sourceEvent.eventType]
    );
  }

  if (left.hasTask !== right.hasTask) {
    return left.hasTask ? -1 : 1;
  }

  if (Boolean(left.sourceSuggestion) !== Boolean(right.sourceSuggestion)) {
    return left.sourceSuggestion ? -1 : 1;
  }

  return new Date(right.createdAt).getTime() - new Date(left.createdAt).getTime();
}

function buildDecisionFingerprint(item: OperationalInboxItem) {
  const stateMovementId =
    item.sourceCase.caseOperationalState?.nextStep.sourceMovementId ??
    item.sourceCase.caseOperationalState?.focusMovementId ??
    item.movementId ??
    item.movementTitle;

  return normalizeText(
    [item.caseId, stateMovementId, item.nextStep, item.urgency, item.category].join(" | ")
  );
}

function chooseRepresentativeInboxItem(
  current: OperationalInboxItem | undefined,
  candidate: OperationalInboxItem
) {
  if (!current) {
    return candidate;
  }

  return sortByPriorityAndDate(candidate, current) < 0 ? candidate : current;
}

export function buildOperationalInbox({
  events,
  suggestions,
  cases
}: BuildOperationalInboxInput): OperationalInboxItem[] {
  const items = events
    .map((event) => mapEventToInboxItem(event, suggestions, cases))
    .filter((item): item is OperationalInboxItem => item !== null)
    .sort(sortByPriorityAndDate);

  const grouped = new Map<string, OperationalInboxItem>();

  for (const item of items) {
    const fingerprint = buildDecisionFingerprint(item);
    grouped.set(fingerprint, chooseRepresentativeInboxItem(grouped.get(fingerprint), item));
  }

  return [...grouped.values()].sort(sortByPriorityAndDate);
}

export function filterOperationalInboxItems(
  items: OperationalInboxItem[],
  filter: OperationalInboxFilter
) {
  if (filter === "all") {
    return items;
  }

  return items.filter((item) => item.category === filter);
}

function isToday(value: string) {
  const target = new Date(value);

  if (Number.isNaN(target.getTime())) {
    return false;
  }

  const today = new Date();
  return (
    target.getFullYear() === today.getFullYear() &&
    target.getMonth() === today.getMonth() &&
    target.getDate() === today.getDate()
  );
}

function isLast48h(value: string) {
  const targetMs = new Date(value).getTime();

  if (Number.isNaN(targetMs)) {
    return false;
  }

  return !isToday(value) && targetMs >= Date.now() - 48 * 60 * 60 * 1000;
}

export function groupInboxItems(items: OperationalInboxItem[]): OperationalInboxGroups {
  return {
    today: items.filter((item) => isToday(item.createdAt)),
    last48h: items.filter((item) => isLast48h(item.createdAt)),
    older: items.filter((item) => !isToday(item.createdAt) && !isLast48h(item.createdAt))
  };
}

export function countInboxCategories(items: OperationalInboxItem[]) {
  return items.reduce(
    (accumulator, item) => {
      accumulator[item.category] += 1;
      return accumulator;
    },
    {
      urgent: 0,
      important: 0,
      informative: 0
    }
  );
}
