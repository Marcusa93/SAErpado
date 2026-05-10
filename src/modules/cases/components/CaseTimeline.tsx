import { useEffect, useMemo, useState } from "react";
import type { ReactNode } from "react";
import { ChevronDown, ChevronUp, FileStack, FolderSearch } from "lucide-react";

import { Tabs, TabsContent } from "@/components/ui/tabs";
import { Button } from "@/components/ui/button";
import type { CaseDetail, CaseDocument, TimelineItem } from "@/types/domain";

import type {
  IntelligentTimelineEntry,
  IntelligentTimelineFilter
} from "../lib/buildIntelligentTimeline";
import { buildCaseTimelineViewModel } from "../lib/buildCaseTimelineViewModel";

import { ActivityTabs } from "./ActivityTabs";
import { EmptyStateSection } from "./EmptyStateSection";
import { FocusMovementBanner } from "./FocusMovementBanner";
import { MovementDocumentsList } from "./MovementDocumentsList";
import { TimelineGroupedSection } from "./TimelineGroupedSection";
import { TimelineItemCard } from "./TimelineItemCard";

interface CaseTimelineProps {
  trackedCase: CaseDetail;
  onSync?: () => void;
  isSyncing?: boolean;
  onReviewMovement?: (movementId: string) => void;
  onCreateTaskFromMovement?: (movementId: string) => void;
  reviewingMovementIds?: string[];
  onPreviewDocument?: (document: CaseDocument) => void;
  onDownloadDocument?: (document: CaseDocument) => void;
  onOpenDocumentInNewTab?: (document: CaseDocument) => void;
  openingDocumentId?: string;
  downloadingDocumentId?: string;
  openingInNewTabDocumentId?: string;
  documentPreviewDisabled?: boolean;
  highlightedItemId?: string;
}

const TIMELINE_FILTERS: Array<{
  value: IntelligentTimelineFilter;
  label: string;
}> = [
  { value: "relevant", label: "Claves" },
  { value: "all", label: "Historia" },
  { value: "with_documents", label: "Docs" },
  { value: "ai_focus", label: "Foco IA" },
  { value: "administrative", label: "Admin" }
];

const COLLAPSIBLE_FILTER_LIMITS: Partial<Record<IntelligentTimelineFilter, number>> = {
  all: 4,
  relevant: 4
};

function countEntries(entries: IntelligentTimelineEntry[]) {
  return entries.reduce(
    (total, entry) => total + (entry.entryType === "group" ? entry.count : 1),
    0
  );
}

function renderEntries(
  entries: IntelligentTimelineEntry[],
  renderEntry: (
    entry: IntelligentTimelineEntry,
    index: number,
    entries: IntelligentTimelineEntry[]
  ) => ReactNode
) {
  return entries.map((entry, index, currentEntries) => renderEntry(entry, index, currentEntries));
}

export function CaseTimeline({
  trackedCase,
  onSync,
  isSyncing = false,
  onReviewMovement,
  onCreateTaskFromMovement,
  reviewingMovementIds = [],
  onPreviewDocument,
  onDownloadDocument,
  onOpenDocumentInNewTab,
  openingDocumentId,
  downloadingDocumentId,
  openingInNewTabDocumentId,
  documentPreviewDisabled = false,
  highlightedItemId
}: CaseTimelineProps) {
  const [activeFilter, setActiveFilter] = useState<IntelligentTimelineFilter>("relevant");
  const [expandedFilters, setExpandedFilters] = useState<
    Partial<Record<IntelligentTimelineFilter, boolean>>
  >({});

  const { itemsByFilter, focusItem, documentsByMovementId } = useMemo(() => {
    const movementsById = new Map(trackedCase.movements.map((movement) => [movement.id, movement]));
    const notificationsByMovementId = trackedCase.notifications.reduce<Map<string, number>>(
      (groups, notification) => {
        if (!notification.relatedMovementId) {
          return groups;
        }

        groups.set(
          notification.relatedMovementId,
          (groups.get(notification.relatedMovementId) ?? 0) + 1
        );
        return groups;
      },
      new Map()
    );
    const baseViewModel = buildCaseTimelineViewModel(trackedCase);

    const buildMovementActions = (movementId: string): NonNullable<TimelineItem["actions"]> => {
      const movement = movementsById.get(movementId);

      if (!movement) {
        return [];
      }

      const movementDocuments = baseViewModel.documentsByMovementId.get(movement.id) ?? [];
      const movementActions: NonNullable<TimelineItem["actions"]> = movement.isReviewed
        ? []
        : [
            {
              id: `${movement.id}-review`,
              label: reviewingMovementIds.includes(movement.id)
                ? "Marcando..."
                : "Marcar revisada",
              onClick: onReviewMovement ? () => onReviewMovement(movement.id) : undefined,
              disabled: reviewingMovementIds.includes(movement.id) || !onReviewMovement,
              tone: "success"
            }
          ];

      const previewableMovementDocument = movementDocuments.find(
        (document) => document.hasBinaryAvailable || Boolean(document.storagePath)
      );

      if (previewableMovementDocument && onPreviewDocument) {
        movementActions.unshift({
          id: `${movement.id}-preview-document`,
          label:
            movementDocuments.length > 1
              ? `Ver ${movementDocuments.length} PDF`
              : "Ver PDF",
          onClick: () => onPreviewDocument(previewableMovementDocument),
          disabled:
            documentPreviewDisabled || openingDocumentId === previewableMovementDocument.id,
          tone: "primary"
        });
      }

      if (onCreateTaskFromMovement) {
        movementActions.push({
          id: `${movement.id}-task`,
          label: "Crear tarea",
          onClick: () => onCreateTaskFromMovement(movement.id),
          tone: "primary"
        });
      }

      return movementActions;
    };

    const decorateMovementItem = (item: TimelineItem): TimelineItem => ({
      ...item,
      meta: [
        ...item.meta,
        item.kind === "movement" && !item.notificationsCount && notificationsByMovementId.get(item.id)
          ? `${notificationsByMovementId.get(item.id)} notificación${
              notificationsByMovementId.get(item.id) === 1 ? "" : "es"
            } asociada${notificationsByMovementId.get(item.id) === 1 ? "" : "s"}`
          : null
      ].filter((entry): entry is string => Boolean(entry)),
      notificationsCount:
        item.kind === "movement"
          ? item.notificationsCount ?? notificationsByMovementId.get(item.id) ?? 0
          : item.notificationsCount,
      actions: item.kind === "movement" ? buildMovementActions(item.id) : item.actions
    });

    const decorateEntry = (entry: IntelligentTimelineEntry): IntelligentTimelineEntry => {
      if (entry.entryType === "group") {
        return {
          ...entry,
          items: entry.items.map(decorateMovementItem)
        };
      }

      return {
        ...entry,
        item: decorateMovementItem(entry.item)
      };
    };

    return {
      itemsByFilter: Object.fromEntries(
        Object.entries(baseViewModel.itemsByFilter).map(([filter, entries]) => [
          filter,
          entries.map(decorateEntry)
        ])
      ) as Record<IntelligentTimelineFilter, IntelligentTimelineEntry[]>,
      focusItem: baseViewModel.focusItem
        ? decorateMovementItem(baseViewModel.focusItem)
        : undefined,
      documentsByMovementId: baseViewModel.documentsByMovementId
    };
  }, [
    trackedCase,
    reviewingMovementIds,
    onReviewMovement,
    onCreateTaskFromMovement,
    onPreviewDocument,
    documentPreviewDisabled,
    openingDocumentId
  ]);

  useEffect(() => {
    if (activeFilter === "relevant" && itemsByFilter.relevant.length === 0) {
      setActiveFilter("all");
    }
  }, [activeFilter, itemsByFilter.relevant.length]);

  useEffect(() => {
    setExpandedFilters({});
  }, [trackedCase.id]);

  const renderEntry = (
    entry: IntelligentTimelineEntry,
    index: number,
    entries: IntelligentTimelineEntry[]
  ) => {
    if (entry.entryType === "group") {
      return (
        <TimelineGroupedSection
          key={entry.id}
          group={entry}
          highlightedItemId={highlightedItemId}
          renderItem={(itemId, _nestedIndex, isLast) => {
            const item = entry.items.find((groupItem) => groupItem.id === itemId);

            if (!item) {
              return null;
            }

            return (
              <TimelineItemCard
                key={item.id}
                item={item}
                isLast={isLast}
                isHighlighted={highlightedItemId === item.id}
                footer={
                  item.kind === "movement"
                    ? (
                        <MovementDocumentsList
                          documents={documentsByMovementId.get(item.id) ?? []}
                          onPreviewDocument={onPreviewDocument}
                          onDownloadDocument={onDownloadDocument}
                          onOpenDocumentInNewTab={onOpenDocumentInNewTab}
                          openingDocumentId={openingDocumentId}
                          downloadingDocumentId={downloadingDocumentId}
                          openingInNewTabDocumentId={openingInNewTabDocumentId}
                          disabled={documentPreviewDisabled}
                        />
                      )
                    : undefined
                }
              />
            );
          }}
        />
      );
    }

    return (
      <TimelineItemCard
        key={entry.id}
        item={entry.item}
        isLast={index === entries.length - 1}
        isHighlighted={highlightedItemId === entry.item.id}
        footer={
          entry.item.kind === "movement"
            ? (
                <MovementDocumentsList
                  documents={documentsByMovementId.get(entry.item.id) ?? []}
                  onPreviewDocument={onPreviewDocument}
                  onDownloadDocument={onDownloadDocument}
                  onOpenDocumentInNewTab={onOpenDocumentInNewTab}
                  openingDocumentId={openingDocumentId}
                  downloadingDocumentId={downloadingDocumentId}
                  openingInNewTabDocumentId={openingInNewTabDocumentId}
                  disabled={documentPreviewDisabled}
                />
              )
            : undefined
        }
      />
    );
  };

  const emptyStateByFilter: Record<
    IntelligentTimelineFilter,
    {
      icon: typeof FolderSearch;
      title: string;
      description: string;
    }
  > = {
    all: {
      icon: FolderSearch,
      title: "Sin actividad registrada",
      description: "Todavía no hay actividad sincronizada para este expediente."
    },
    relevant: {
      icon: FolderSearch,
      title: "Sin actuaciones relevantes",
      description: "No se detectaron movimientos con peso operativo en esta historia."
    },
    with_documents: {
      icon: FileStack,
      title: "Sin documentos vinculados",
      description: "Los movimientos con adjuntos o documentos huérfanos aparecerán acá."
    },
    ai_focus: {
      icon: FolderSearch,
      title: "Sin foco IA detectado",
      description: "Todavía no hay una actuación destacada por la lectura operativa."
    },
    administrative: {
      icon: FolderSearch,
      title: "Sin bloque administrativo",
      description: "No hay ruido administrativo suficiente como para compactarlo."
    }
  };

  return (
    <Tabs
      value={activeFilter}
      onValueChange={(value) => setActiveFilter(value as IntelligentTimelineFilter)}
      className="space-y-4"
    >
      <div className="rounded-lg border border-border bg-surface-strong px-4 py-3">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-muted">
              Lectura asistida
            </p>
            <p className="mt-0.5 text-sm leading-5 text-muted">
              Entrás viendo primero las actuaciones con peso operativo; el resto queda disponible como historial.
            </p>
          </div>
          <div className="flex flex-wrap gap-1.5 text-xs">
            <span className="rounded-full bg-surface px-2.5 py-1 text-muted">
              {countEntries(itemsByFilter.relevant)} claves
            </span>
            <span className="rounded-full bg-surface px-2.5 py-1 text-muted">
              {countEntries(itemsByFilter.with_documents)} con docs
            </span>
            <span className="rounded-full bg-surface px-2.5 py-1 text-muted">
              {countEntries(itemsByFilter.administrative)} admin
            </span>
          </div>
        </div>
      </div>

      <ActivityTabs
        items={TIMELINE_FILTERS.map((filter) => ({
          value: filter.value,
          label: filter.label,
          count: countEntries(itemsByFilter[filter.value])
        }))}
      />

      {focusItem && activeFilter !== "administrative" ? (
        <FocusMovementBanner
          item={focusItem}
          onJump={() => {
            document
              .getElementById(`timeline-item-${focusItem.id}`)
              ?.scrollIntoView({ behavior: "smooth", block: "center" });
          }}
        />
      ) : null}

      {TIMELINE_FILTERS.map((filter) => (
        <TabsContent key={filter.value} value={filter.value} className="animate-fade">
          {itemsByFilter[filter.value].length ? (() => {
            const previewLimit = COLLAPSIBLE_FILTER_LIMITS[filter.value];
            const isExpanded = expandedFilters[filter.value] === true;
            const prioritizedEntries = previewLimit
              ? itemsByFilter[filter.value].slice(0, previewLimit)
              : itemsByFilter[filter.value];
            const remainingEntries = previewLimit
              ? itemsByFilter[filter.value].slice(previewLimit)
              : [];
            const visibleEntries = previewLimit
              ? isExpanded
                ? itemsByFilter[filter.value]
                : prioritizedEntries
              : itemsByFilter[filter.value];
            const hiddenEntriesCount = Math.max(
              itemsByFilter[filter.value].length - visibleEntries.length,
              0
            );

            return (
            <div className="space-y-3">
              {previewLimit ? (
                <div className="space-y-3">
                  <div className="flex items-center justify-between gap-3">
                    <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-muted">
                      Prioritario ahora
                    </p>
                    <span className="text-xs text-muted">
                      {prioritizedEntries.length} bloque{prioritizedEntries.length === 1 ? "" : "s"}
                    </span>
                  </div>
                  <div className="space-y-3">
                    {renderEntries(prioritizedEntries, renderEntry)}
                  </div>
                </div>
              ) : (
                renderEntries(visibleEntries, renderEntry)
              )}
              {hiddenEntriesCount > 0 ? (
                <div className="rounded-lg border border-border bg-surface-strong px-4 py-3">
                  <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
                    <div>
                      <p className="text-sm font-semibold text-foreground">
                        {hiddenEntriesCount} bloque{hiddenEntriesCount === 1 ? "" : "s"} anterior{hiddenEntriesCount === 1 ? "" : "es"}
                      </p>
                      <p className="mt-0.5 text-sm leading-5 text-muted">
                        Mostramos primero lo más relevante y reciente para que el expediente arranque más claro.
                      </p>
                    </div>
                    <Button
                      variant="surface"
                      size="sm"
                      className="h-auto min-h-8 px-3 py-1.5 text-xs"
                      onClick={() => {
                        setExpandedFilters((currentValue) => ({
                          ...currentValue,
                          [filter.value]: true
                        }));
                      }}
                    >
                      <ChevronDown className="h-4 w-4" />
                      Ver actividad anterior
                    </Button>
                  </div>
                </div>
              ) : null}
              {previewLimit && isExpanded && remainingEntries.length > 0 ? (
                <div className="space-y-3">
                  <div className="flex items-center justify-between gap-3 border-t border-border/70 pt-3">
                    <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-muted">
                      Historial completo
                    </p>
                    <Button
                      variant="ghost"
                      size="sm"
                      className="h-auto min-h-8 px-2.5 py-1.5 text-xs"
                      onClick={() => {
                        setExpandedFilters((currentValue) => ({
                          ...currentValue,
                          [filter.value]: false
                        }));
                      }}
                    >
                      <ChevronUp className="h-4 w-4" />
                      Mostrar solo lo prioritario
                    </Button>
                  </div>
                  <div className="space-y-3">
                    {renderEntries(remainingEntries, renderEntry)}
                  </div>
                </div>
              ) : null}
            </div>
            );
          })() : (
            <EmptyStateSection
              icon={emptyStateByFilter[filter.value].icon}
              title={emptyStateByFilter[filter.value].title}
              description={emptyStateByFilter[filter.value].description}
              actionLabel={filter.value === "all" && onSync ? "Sincronizar actuaciones" : undefined}
              onAction={filter.value === "all" ? onSync : undefined}
              actionDisabled={isSyncing}
            />
          )}
        </TabsContent>
      ))}
    </Tabs>
  );
}
