import { compareChronologyDesc } from "@/lib/case-chronology";
import { findFocusMovement } from "@/lib/focus-movement";
import { formatFileSize } from "@/lib/formatters";
import type { CaseAiBrief, CaseDocument, CaseMovement, CaseNotification, TimelineItem } from "@/types/domain";

import type {
  IntelligentTimelineEntry,
  IntelligentTimelineFilter,
  IntelligentTimelineItemEntry
} from "./buildIntelligentTimeline";
import { buildIntelligentTimeline } from "./buildIntelligentTimeline";

interface TimelineSource {
  movements: CaseMovement[];
  notifications: CaseNotification[];
  documents: CaseDocument[];
  aiBrief?: CaseAiBrief;
}

export interface CaseTimelineViewModel {
  itemsByFilter: Record<IntelligentTimelineFilter, IntelligentTimelineEntry[]>;
  focusItem?: TimelineItem;
  documentsByMovementId: Map<string, CaseDocument[]>;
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

export function buildCaseTimelineViewModel(source: TimelineSource): CaseTimelineViewModel {
  const movementsById = new Map(source.movements.map((movement) => [movement.id, movement]));
  const documentsByMovementId = source.documents.reduce<Map<string, CaseDocument[]>>(
    (groups, document) => {
      if (!document.relatedMovementId) {
        return groups;
      }

      const currentValue = groups.get(document.relatedMovementId) ?? [];
      currentValue.push(document);
      groups.set(document.relatedMovementId, currentValue);
      return groups;
    },
    new Map()
  );
  const notificationsById = new Map(
    source.notifications.map((notification) => [notification.id, notification])
  );

  const intelligentTimeline = buildIntelligentTimeline(
    source.movements,
    source.aiBrief,
    source.documents,
    source.notifications
  );

  const notificationEntries: IntelligentTimelineItemEntry[] = source.notifications
    .filter(
      (notification) =>
        !notification.relatedMovementId || !movementsById.has(notification.relatedMovementId)
    )
    .map((notification) =>
      toItemEntry({
        id: notification.id,
        kind: "notification",
        date: notification.notificationDate ?? notification.detectedAt ?? notification.createdAt,
        displayDate: notification.dateInfo?.value ?? notification.notificationDate,
        displayDateSource: notification.dateInfo?.source,
        detectedAt: notification.detectedAt,
        createdAt: notification.createdAt,
        title: notification.subject,
        summary: notification.body,
        badgeLabel: notification.isReviewed ? "revisada" : "pendiente",
        isPendingReview: !notification.isReviewed,
        highlightLevel: notification.isReviewed ? "compact" : "new",
        meta: [
          notification.notificationType ?? "notificación",
          notification.issuingBody ?? "órgano sin dato",
          notification.alertStatus
        ].filter((entry): entry is string => Boolean(entry))
      })
    )
    .sort(compareChronologyDesc);

  const orphanDocumentEntries: IntelligentTimelineItemEntry[] = source.documents
    .filter((document) => !document.relatedMovementId)
    .map((document) =>
      toItemEntry({
        id: document.id,
        kind: "document",
        date: document.detectedAt ?? document.createdAt,
        displayDate: document.detectedAt ?? document.createdAt,
        displayDateSource: document.detectedAt ? "detected_at" : "created_at",
        detectedAt: document.detectedAt,
        createdAt: document.createdAt,
        title: document.name,
        badgeLabel: document.downloadStatus,
        detail: document.externalUrl ?? document.storagePath,
        hasDocuments: true,
        documentsCount: 1,
        highlightLevel: "compact",
        meta: [
          document.documentType ?? "documento",
          document.mimeType ?? "sin mime",
          formatFileSize(document.fileSizeBytes),
          document.relatedNotificationId
            ? `notificación: ${
                notificationsById.get(document.relatedNotificationId)?.subject ??
                "asociada"
              }`
            : null
        ].filter((entry): entry is string => Boolean(entry))
      })
    )
    .sort(compareChronologyDesc);

  const movementEntries = intelligentTimeline.entries;
  const relevantEntries = intelligentTimeline.getEntriesForFilter("relevant");
  const documentEntries = intelligentTimeline.getEntriesForFilter("with_documents");
  const aiFocusEntries = intelligentTimeline.getEntriesForFilter("ai_focus");
  const administrativeEntries = intelligentTimeline.getEntriesForFilter("administrative");

  const itemsByFilter = {
    all: [...movementEntries, ...notificationEntries, ...orphanDocumentEntries].sort(
      compareChronologyDesc
    ),
    relevant: [
      ...relevantEntries,
      ...notificationEntries.filter((entry) => entry.item.isPendingReview)
    ].sort(compareChronologyDesc),
    with_documents: [...documentEntries, ...orphanDocumentEntries].sort(compareChronologyDesc),
    ai_focus: aiFocusEntries,
    administrative: administrativeEntries
  } satisfies Record<IntelligentTimelineFilter, IntelligentTimelineEntry[]>;

  const focusMovement = findFocusMovement(source.movements, source.aiBrief);
  const focusEntry = movementEntries.find(
    (entry) =>
      entry.entryType === "item" &&
      entry.item.id === (focusMovement?.id ?? intelligentTimeline.focusItemId)
  );

  return {
    itemsByFilter,
    focusItem: focusEntry?.entryType === "item" ? focusEntry.item : undefined,
    documentsByMovementId
  };
}
