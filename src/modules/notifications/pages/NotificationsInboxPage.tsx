import { ChevronDown, ChevronUp } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Link, useSearchParams } from "react-router-dom";

import { useAuth } from "@/app/providers/AuthProvider";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { useOperationalInbox } from "@/hooks/useOperationalInbox";
import {
  useConvertOperationalEventToTask,
  useDismissOperationalEvent,
  useReviewOperationalEvent
} from "@/hooks/useOperationalEvents";
import { readTaskTemplateSuggestion } from "@/lib/task-template-suggestions";
import { markUserReviewStateSeen } from "@/services/api/review-state";

import { CreateTaskDialog } from "@/modules/cases/components/CreateTaskDialog";
import { OperationalEmptyState } from "../components/OperationalEmptyState";
import { OperationalDecisionSummaryStrip } from "../components/OperationalDecisionSummaryStrip";
import { OperationalEventCard } from "../components/OperationalEventCard";
import { OperationalEventDrawer } from "../components/OperationalEventDrawer";
import { OperationalFiltersBar } from "../components/OperationalFiltersBar";
import { OperationalInboxHeader } from "../components/OperationalInboxHeader";
import { resolveOperationalEventMovementId } from "../lib/operationalEventUi";
import {
  countInboxCategories,
  filterOperationalInboxItems,
  groupInboxItems,
  type OperationalInboxFilter
} from "../lib/buildOperationalInbox";

function mapInboxUrgencyToTaskPriority(urgency: "critical" | "high" | "medium" | "low") {
  if (urgency === "critical") {
    return "critica" as const;
  }

  if (urgency === "high") {
    return "alta" as const;
  }

  if (urgency === "medium") {
    return "media" as const;
  }

  return "baja" as const;
}

function useIsCompactInbox() {
  const [isCompact, setIsCompact] = useState(false);

  useEffect(() => {
    if (typeof window === "undefined") {
      return;
    }

    const media = window.matchMedia("(max-width: 767px)");
    const handleChange = () => {
      setIsCompact(media.matches);
    };

    handleChange();

    if (typeof media.addEventListener === "function") {
      media.addEventListener("change", handleChange);
      return () => media.removeEventListener("change", handleChange);
    }

    media.addListener(handleChange);
    return () => media.removeListener(handleChange);
  }, []);

  return isCompact;
}

export function NotificationsInboxPage() {
  const [searchParams] = useSearchParams();
  const linkedTrackedCaseId = searchParams.get("trackedCaseId") || undefined;
  const linkedRunId = searchParams.get("runId") || undefined;
  const linkedFocusEventId = searchParams.get("focusEventId") || undefined;
  const linkedDetectedWindow =
    searchParams.get("imported") === "today" ? "today" : undefined;
  const linkedSearch = searchParams.get("q") || undefined;
  const linkedQuickFilter = useMemo<
    "all" | "new" | "urgent" | "ai" | "unreviewed" | "with_suggestion"
  >(() => {
    const rawValue = searchParams.get("quick");

    return rawValue === "new" ||
      rawValue === "urgent" ||
      rawValue === "ai" ||
      rawValue === "unreviewed" ||
      rawValue === "with_action" ||
      rawValue === "with_suggestion"
      ? rawValue === "with_action"
        ? "with_suggestion"
        : rawValue
      : "all";
  }, [searchParams]);
  const { isAuthenticated, session } = useAuth();
  const queryClient = useQueryClient();
  const queryScope = isAuthenticated ? session?.user.id ?? "live" : "demo";
  const hasMarkedSeenRef = useRef(false);
  const hasAutoOpenedRef = useRef<string | undefined>(undefined);
  const isCompact = useIsCompactInbox();
  const [decisionFilter, setDecisionFilter] = useState<OperationalInboxFilter>(() =>
    linkedQuickFilter === "urgent" ? "urgent" : "all"
  );
  const [olderExpanded, setOlderExpanded] = useState(false);
  const [detailEventId, setDetailEventId] = useState<string>();
  const [taskEventId, setTaskEventId] = useState<string>();
  const [taskDialogOpen, setTaskDialogOpen] = useState(false);
  const [taskFeedback, setTaskFeedback] = useState<{
    tone: "success" | "warning" | "error";
    message: string;
  } | null>(null);
  const quickFilterLabelMap = {
    new: "nuevas",
    urgent: "urgentes",
    ai: "IA",
    unreviewed: "sin revisar",
    with_suggestion: "con tarea sugerida"
  } as const;

  const activePresetLabel = useMemo(() => {
    const labels: string[] = [];

    if (linkedTrackedCaseId) {
      labels.push("expediente específico");
    }

    if (linkedRunId) {
      labels.push("corrida SAE");
    }

    if (linkedDetectedWindow === "today") {
      labels.push("detectadas hoy");
    }

    if (linkedQuickFilter !== "all") {
      labels.push(quickFilterLabelMap[linkedQuickFilter]);
    }

    return labels.length ? labels.join(" · ") : null;
  }, [linkedDetectedWindow, linkedQuickFilter, linkedRunId, linkedTrackedCaseId]);

  const { data: inboxItems, isLoading } = useOperationalInbox({
    search: linkedSearch,
    quickFilter: linkedQuickFilter,
    trackedCaseId: linkedTrackedCaseId,
    detectedWindow: linkedDetectedWindow,
    runId: linkedRunId
  });

  useEffect(() => {
    setDecisionFilter(linkedQuickFilter === "urgent" ? "urgent" : "all");
  }, [linkedQuickFilter]);

  useEffect(() => {
    if (!isAuthenticated || isLoading || hasMarkedSeenRef.current) {
      return;
    }

    hasMarkedSeenRef.current = true;

    void markUserReviewStateSeen()
      .then(async () => {
        await Promise.all([
          queryClient.invalidateQueries({
            queryKey: ["dashboard", queryScope]
          }),
          queryClient.invalidateQueries({
            queryKey: ["operational-inbox"]
          })
        ]);
      })
      .catch((error) => {
        console.warn("[operational-inbox] no pudimos registrar la revisión", error);
      });
  }, [isAuthenticated, isLoading, queryClient, queryScope]);

  const reviewMutation = useReviewOperationalEvent();
  const dismissMutation = useDismissOperationalEvent();
  const createTaskMutation = useConvertOperationalEventToTask();

  useEffect(() => {
    if (!reviewMutation.isSuccess) {
      return;
    }

    setTaskFeedback({
      tone: "success",
      message: "La señal quedó marcada para revisión."
    });
  }, [reviewMutation.isSuccess]);

  useEffect(() => {
    if (!dismissMutation.isSuccess) {
      return;
    }

    setTaskFeedback({
      tone: "warning",
      message: "La señal quedó descartada."
    });
  }, [dismissMutation.isSuccess]);

  useEffect(() => {
    if (!createTaskMutation.isSuccess) {
      return;
    }

    setTaskDialogOpen(false);
    setTaskFeedback({
      tone: "success",
      message: "La señal quedó convertida en tarea."
    });
  }, [createTaskMutation.isSuccess]);

  useEffect(() => {
    if (!reviewMutation.error) {
      return;
    }

    setTaskFeedback({
      tone: "error",
      message:
        reviewMutation.error instanceof Error
          ? reviewMutation.error.message
          : "No pudimos actualizar el estado de la señal."
    });
  }, [reviewMutation.error]);

  useEffect(() => {
    if (!dismissMutation.error) {
      return;
    }

    setTaskFeedback({
      tone: "error",
      message:
        dismissMutation.error instanceof Error
          ? dismissMutation.error.message
          : "No pudimos descartar la señal."
    });
  }, [dismissMutation.error]);

  useEffect(() => {
    if (!createTaskMutation.error) {
      return;
    }

    setTaskFeedback({
      tone: "error",
      message:
        createTaskMutation.error instanceof Error
          ? createTaskMutation.error.message
          : "No pudimos convertir la señal en tarea."
    });
  }, [createTaskMutation.error]);

  const decisionCounts = useMemo(
    () => countInboxCategories(inboxItems ?? []),
    [inboxItems]
  );
  const filteredItems = useMemo(
    () => filterOperationalInboxItems(inboxItems ?? [], decisionFilter),
    [decisionFilter, inboxItems]
  );
  const groupedItems = useMemo(() => groupInboxItems(filteredItems), [filteredItems]);
  const sections = useMemo(
    () =>
      [
        { key: "today" as const, title: "Hoy", items: groupedItems.today },
        { key: "last48h" as const, title: "Últimas 48 hs", items: groupedItems.last48h },
        { key: "older" as const, title: "Anteriores", items: groupedItems.older }
      ].filter((section) => section.items.length > 0),
    [groupedItems]
  );
  const visibleDecisionCount = sections.reduce(
    (currentValue, section) => currentValue + section.items.length,
    0
  );
  const decisionTotal =
    decisionCounts.urgent + decisionCounts.important + decisionCounts.informative;
  const headline =
    decisionFilter === "urgent"
      ? visibleDecisionCount
        ? `Mostrando ${visibleDecisionCount} urgente${visibleDecisionCount === 1 ? "" : "s"}`
        : "No hay urgentes"
      : decisionFilter === "important"
        ? visibleDecisionCount
          ? `Mostrando ${visibleDecisionCount} importante${visibleDecisionCount === 1 ? "" : "s"}`
          : "No hay importantes"
        : decisionFilter === "informative"
          ? visibleDecisionCount
            ? `Mostrando ${visibleDecisionCount} informativa${visibleDecisionCount === 1 ? "" : "s"}`
            : "No hay informativas"
          : decisionTotal
            ? `Hoy tenés ${decisionTotal} ${decisionTotal === 1 ? "decisión pendiente" : "decisiones pendientes"}`
            : "No hay novedades relevantes";
  const insight =
    decisionFilter === "all"
      ? decisionCounts.urgent
        ? `${decisionCounts.urgent} urgente${decisionCounts.urgent === 1 ? "" : "s"} para resolver primero.`
        : decisionCounts.important
          ? `${decisionCounts.important} frente${decisionCounts.important === 1 ? "" : "s"} importante${decisionCounts.important === 1 ? "" : "s"} para atender hoy.`
          : decisionCounts.informative
            ? `${decisionCounts.informative} señal${decisionCounts.informative === 1 ? "" : "es"} informativa${decisionCounts.informative === 1 ? "" : "s"} para seguimiento.`
        : "La bandeja operativa está al día."
      : "Cada ítem ya resume qué pasó, qué significa y qué conviene hacer ahora.";
  const detailItem = filteredItems.find((item) => item.id === detailEventId) ??
    (inboxItems ?? []).find((item) => item.id === detailEventId);
  const taskItem = filteredItems.find((item) => item.id === taskEventId) ??
    (inboxItems ?? []).find((item) => item.id === taskEventId);
  const taskEvent = taskItem?.sourceEvent;
  const taskSuggestion = taskItem?.sourceSuggestion;
  const selectedEventTaskTemplate = taskEvent
    ? readTaskTemplateSuggestion(taskEvent.metadata.taskTemplate)
    : undefined;

  useEffect(() => {
    if (!sections.some((section) => section.key === "older")) {
      setOlderExpanded(false);
    }
  }, [sections]);

  useEffect(() => {
    if (!(inboxItems ?? []).length) {
      setDetailEventId(undefined);
      setTaskEventId(undefined);
      hasAutoOpenedRef.current = undefined;
      return;
    }

    if (detailEventId && !(inboxItems ?? []).some((item) => item.id === detailEventId)) {
      setDetailEventId(undefined);
    }

    if (taskEventId && !(inboxItems ?? []).some((item) => item.id === taskEventId)) {
      setTaskEventId(undefined);
    }
  }, [detailEventId, inboxItems, taskEventId]);

  useEffect(() => {
    const items = inboxItems ?? [];

    if (!items.length) {
      return;
    }

    const autoOpenKey = linkedFocusEventId
      ? `focus:${linkedFocusEventId}`
      : linkedTrackedCaseId
        ? `case:${linkedTrackedCaseId}`
        : undefined;

    if (!autoOpenKey || hasAutoOpenedRef.current === autoOpenKey || detailEventId) {
      return;
    }

    if (linkedFocusEventId) {
      const matchedItem = items.find((entry) => entry.id === linkedFocusEventId);

      if (matchedItem) {
        hasAutoOpenedRef.current = autoOpenKey;
        setDetailEventId(matchedItem.id);
      }
      return;
    }

    if (linkedTrackedCaseId) {
      const caseItems = items.filter((entry) => entry.caseId === linkedTrackedCaseId);

      if (caseItems.length > 0 && caseItems.length <= 3) {
        hasAutoOpenedRef.current = autoOpenKey;
        setDetailEventId(caseItems[0].id);
      }
    }
  }, [detailEventId, inboxItems, linkedFocusEventId, linkedTrackedCaseId]);

  function openEventDetail(eventId: string) {
    setDetailEventId(eventId);
  }

  function openTaskDialog(eventId: string) {
    setTaskEventId(eventId);
    setTaskDialogOpen(true);
  }

  return (
    <div className="ops-shell space-y-4 pb-8 sm:space-y-5">
      <OperationalInboxHeader
        headline={headline}
        insight={insight}
        compact={isCompact}
      />

      <OperationalDecisionSummaryStrip
        value={decisionFilter}
        onValueChange={setDecisionFilter}
        counts={decisionCounts}
        compact={isCompact}
      />

      <OperationalFiltersBar
        value={decisionFilter}
        onValueChange={setDecisionFilter}
        counts={decisionCounts}
        compact={isCompact}
      />

      {activePresetLabel ? (
        <div className="ops-sticky-shell flex flex-col gap-2.5 rounded-lg px-4 py-3 text-sm text-foreground lg:flex-row lg:items-center lg:justify-between">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-primary">
              Filtro rápido activo
            </p>
            <p className="mt-1 text-sm text-muted">
              Estás viendo señales prefiltradas por {activePresetLabel}.
            </p>
            {linkedFocusEventId ? (
              <p className="mt-1 text-xs text-primary">
                Abrimos directamente la decisión vinculada al cambio que elegiste en el dashboard.
              </p>
            ) : linkedTrackedCaseId ? (
              <p className="mt-1 text-xs text-primary">
                La bandeja quedó enfocada en un solo expediente para que resuelvas sin ruido.
              </p>
            ) : null}
          </div>
          <Button asChild size="sm" variant="secondary">
            <Link to="/operativa">Limpiar filtro rápido</Link>
          </Button>
        </div>
      ) : null}

      {taskFeedback ? (
        <div
          className={`rounded-lg border px-4 py-3 text-sm ${
            taskFeedback.tone === "success"
              ? "border-emerald-500/25 bg-emerald-500/10 text-emerald-200"
              : taskFeedback.tone === "warning"
                ? "border-warning/30 bg-warning/10 text-warning"
                : "border-destructive/30 bg-destructive/10 text-destructive"
          }`}
        >
          {taskFeedback.message}
        </div>
      ) : null}

      {isLoading ? (
        <div className="space-y-2.5">
          {Array.from({ length: isCompact ? 4 : 6 }).map((_, index) => (
            <div
              key={`operational-list-skeleton-${index}`}
              className="rounded-lg border border-border bg-surface-strong px-4 py-3.5"
            >
              <div className="space-y-3">
                <div className="flex items-center justify-between gap-3">
                  <div className="flex gap-2">
                    <Skeleton className="h-6 w-16 rounded-full" />
                    <Skeleton className="h-6 w-10 rounded-full" />
                  </div>
                  <Skeleton className="h-4 w-16 rounded-full" />
                </div>
                <Skeleton className="h-4 w-[68%]" />
                <Skeleton className="h-6 w-[78%]" />
                <Skeleton className="h-4 w-[72%]" />
                <div className="flex gap-2 pt-1">
                  <Skeleton className="h-9 w-28 rounded-lg" />
                  <Skeleton className="h-9 w-24 rounded-lg" />
                </div>
              </div>
            </div>
          ))}
        </div>
      ) : sections.length ? (
        <div className="space-y-5">
          {sections.map((section) => {
            const isOlderSection = section.key === "older";
            const showSectionItems = !isOlderSection || olderExpanded;
            const sectionTitle =
              section.key === "today"
                ? "Resolver hoy"
                : section.key === "last48h"
                  ? "A revisar"
                  : "Seguimiento";

            return (
              <section key={section.key} className="space-y-2.5">
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2">
                    <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-muted">
                      {sectionTitle}
                    </p>
                    <span className="rounded-full border border-border bg-surface-strong px-2 py-0.5 text-[11px] font-medium text-muted">
                      {section.items.length}
                    </span>
                  </div>
                  {isOlderSection ? (
                    <Button
                      variant="ghost"
                      size="sm"
                      className="px-2.5"
                      onClick={() => {
                        setOlderExpanded((currentValue) => !currentValue);
                      }}
                    >
                      {olderExpanded ? (
                        <ChevronUp className="h-4 w-4" />
                      ) : (
                        <ChevronDown className="h-4 w-4" />
                      )}
                      {olderExpanded ? "Ocultar" : "Ver anteriores"}
                    </Button>
                  ) : null}
                </div>

                {showSectionItems ? (
                  <div className="space-y-2.5">
                    {section.items.map((item) => {
                      const event = item.sourceEvent;
                      const isProcessing =
                        (reviewMutation.isPending && reviewMutation.variables === event.id) ||
                        (dismissMutation.isPending &&
                          dismissMutation.variables?.eventId === event.id) ||
                          (createTaskMutation.isPending &&
                          createTaskMutation.variables?.event.id === event.id);

                      return (
                        <OperationalEventCard
                          key={event.id}
                          item={item}
                          expanded={false}
                          compact={isCompact}
                          highlighted={detailItem?.id === item.id}
                          disabled={isProcessing || createTaskMutation.isPending}
                          onToggle={() => {
                            openEventDetail(event.id);
                          }}
                          onReview={(selectedEvent) => {
                            reviewMutation.mutate(selectedEvent.id);
                          }}
                          onCreateTask={(selectedEvent) => {
                            openTaskDialog(selectedEvent.id);
                          }}
                          onDismiss={(selectedEvent) => {
                            dismissMutation.mutate({ eventId: selectedEvent.id });
                          }}
                        />
                      );
                    })}
                  </div>
                ) : null}
              </section>
            );
          })}
        </div>
      ) : (
        <OperationalEmptyState />
      )}

      <OperationalEventDrawer
        open={Boolean(detailItem)}
        onOpenChange={(open) => {
          if (!open) {
            setDetailEventId(undefined);
          }
        }}
        item={detailItem}
        disabled={
          reviewMutation.isPending ||
          dismissMutation.isPending ||
          createTaskMutation.isPending
        }
        onReview={(event) => {
          reviewMutation.mutate(event.id);
        }}
        onCreateTask={(event) => {
          openTaskDialog(event.id);
        }}
        onDismiss={(event) => {
          dismissMutation.mutate({ eventId: event.id });
        }}
      />

      {taskItem?.sourceCase && taskEvent ? (
        <CreateTaskDialog
          open={taskDialogOpen}
          onOpenChange={(open) => {
            setTaskDialogOpen(open);

            if (!open) {
              setTaskEventId(undefined);
            }
          }}
          trackedCase={taskItem.sourceCase}
          movement={
            taskEvent.relatedMovement?.id &&
            taskEvent.relatedMovement.id === taskItem.movementId
              ? taskEvent.relatedMovement
              : undefined
          }
          relatedMovementId={taskItem.movementId ?? resolveOperationalEventMovementId(taskEvent)}
          initialValues={{
            title:
              selectedEventTaskTemplate?.title ??
              taskSuggestion?.title ??
              taskItem.nextStep ??
              taskEvent.title,
            description:
              selectedEventTaskTemplate?.description ??
              taskSuggestion?.description ??
              taskEvent.suggestedAction ??
              taskEvent.whyItMatters ??
              taskItem.summary ??
              taskEvent.summary,
            priority:
              selectedEventTaskTemplate?.priority ??
              taskSuggestion?.priority ??
              mapInboxUrgencyToTaskPriority(taskItem.urgency),
            dueAt: selectedEventTaskTemplate?.suggestedDueAt ?? undefined,
            metadata: {
              source: taskSuggestion ? "operational-suggestion" : "operational-event",
              sourceKind:
                typeof taskEvent.metadata.sourceKind === "string"
                  ? taskEvent.metadata.sourceKind
                  : taskSuggestion
                    ? "operational_suggestion"
                    : "operational_event",
              eventId: taskEvent.id,
              suggestionId: taskSuggestion?.id,
              templateKey:
                selectedEventTaskTemplate?.templateKey ??
                (typeof taskSuggestion?.rawPayload?.templateKey === "string"
                  ? taskSuggestion.rawPayload.templateKey
                  : undefined) ??
                (typeof taskEvent.metadata.templateKey === "string"
                  ? taskEvent.metadata.templateKey
                  : undefined),
              ...(selectedEventTaskTemplate?.metadata ?? {})
            }
          }}
          isSubmitting={createTaskMutation.isPending}
          onSubmit={async (input) => {
            await createTaskMutation.mutateAsync({
              event: taskEvent,
              input
            });
          }}
        />
      ) : null}
    </div>
  );
}
