import { Suspense, lazy, useEffect, useRef, useState } from "react";
import {
  AlertTriangle,
  ArrowUpRight,
  CheckCircle2,
  ClipboardList,
  FileSearch,
  FileText,
  FileUp,
  RefreshCcw,
  WifiOff
} from "lucide-react";
import { Link, useNavigate, useParams, useSearchParams } from "react-router-dom";
import { useMutation, useQueryClient } from "@tanstack/react-query";

import { useAuth } from "@/app/providers/AuthProvider";
import { EmptyState } from "@/components/shared/EmptyState";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsContent } from "@/components/ui/tabs";
import { useBrowserWorkerHealth } from "@/hooks/useBrowserWorkerHealth";
import { useCaseDetail } from "@/hooks/useCaseDetail";
import { useDocumentPreview } from "@/hooks/useDocumentPreview";
import { findFocusMovement } from "@/lib/focus-movement";
import { invalidateBulkSyncQueries } from "@/lib/invalidateBulkSyncQueries";
import { formatDateTime } from "@/lib/formatters";
import {
  generateTaskTemplateFromMovementClassification,
  readTaskTemplateSuggestion
} from "@/lib/task-template-suggestions";
import { getTrackedCaseSyncBlockedReason } from "@/lib/tracked-case-state";
import {
  archiveTrackedCase,
  createCaseTask,
  deleteTrackedCasePermanently,
  markCaseMovementsReviewed,
  markMovementReviewed,
  refreshCaseFromSaeBrowser,
  restoreTrackedCase,
  setTrackedCaseFollowUpEnabled,
  syncCaseDetail
} from "@/services/api/cases";
import {
  acceptOperationalSuggestion,
  convertOperationalSuggestionToTask,
  dismissOperationalSuggestion
} from "@/services/api/operational-suggestions";
import type {
  CaseDetail,
  CaseDocument,
  CasePriority,
  OperationalActionSuggestion
} from "@/types/domain";

import { ActivityTabs } from "../components/ActivityTabs";
import { CaseChangeSummaryStrip } from "../components/CaseChangeSummaryStrip";
import { CaseDateIntegrityNotice } from "../components/CaseDateIntegrityNotice";
import { CaseDetailHeader } from "../components/CaseDetailHeader";
import { ExecutionPanel, type ExecutionAction } from "../components/ExecutionPanel";
import { CaseLegalAssistantPanel } from "../components/CaseLegalAssistantPanel";
import { CaseOperationalRail, type CaseWorkspaceTab } from "../components/CaseOperationalRail";
import { CaseOperationalStateCard } from "../components/CaseOperationalStateCard";
import { CaseTasksCard } from "../components/CaseTasksCard";
import { CaseTimeline } from "../components/CaseTimeline";
import { CreateTaskDialog } from "../components/CreateTaskDialog";
import { DocumentList } from "../components/DocumentList";
import { buildExecutionPlan } from "../lib/buildExecutionPlan";

const DocumentPreviewDrawer = lazy(() =>
  import("../components/DocumentPreviewDrawer").then((module) => ({
    default: module.DocumentPreviewDrawer
  }))
);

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

function isTaskOpen(status: string) {
  return status === "pendiente" || status === "en_progreso";
}

function resolveSourceEventEntryPoint(input: {
  eventType: CaseDetail["operationalEvents"][number]["eventType"];
  sourceType: CaseDetail["operationalEvents"][number]["sourceType"];
  aiGenerated: boolean;
}) {
  if (input.eventType === "task_suggestion") {
    return {
      activePanel: "activity" as const,
      workspaceTab: "suggestions" as const,
      emphasis: "Abrimos sugerencias para que revises o conviertas la propuesta operativa."
    };
  }

  if (input.eventType === "ai_attention" || input.sourceType === "ai" || input.aiGenerated) {
    return {
      activePanel: "activity" as const,
      workspaceTab: "ai" as const,
      emphasis: "Abrimos la lectura IA vinculada a esta decisión para que no pierdas el criterio."
    };
  }

  if (input.eventType === "new_document" || input.sourceType === "document") {
    return {
      activePanel: "documents" as const,
      workspaceTab: "signals" as const,
      emphasis: "Abrimos documentos y dejamos visible la señal vinculada para revisar el adjunto en contexto."
    };
  }

  return {
    activePanel: "activity" as const,
    workspaceTab: "signals" as const,
    emphasis: "Abrimos señales y resaltamos la actuación foco para que continúes desde la decisión de origen."
  };
}

export function CaseDetailPage() {
  const { caseId } = useParams();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { isAuthenticated, session } = useAuth();
  const queryClient = useQueryClient();
  const { data, isLoading, isError } = useCaseDetail(caseId);
  const {
    data: browserWorkerHealth,
    refetch: refetchBrowserWorkerHealth,
    isFetching: isCheckingBrowserWorker
  } = useBrowserWorkerHealth({ enabled: isAuthenticated });
  const [activePanel, setActivePanel] = useState("activity");
  const [workspaceTab, setWorkspaceTab] = useState<CaseWorkspaceTab>("assistant");
  const draftingPanelRef = useRef<HTMLDivElement | null>(null);
  const [taskDialogOpen, setTaskDialogOpen] = useState(false);
  const [selectedMovementForTaskId, setSelectedMovementForTaskId] = useState<string>();
  const [selectedSuggestionForTaskId, setSelectedSuggestionForTaskId] = useState<string>();
  const [taskDraftPreset, setTaskDraftPreset] = useState<{
    title?: string;
    description?: string;
    priority?: CasePriority;
    dueAt?: string;
    metadata?: Record<string, unknown>;
  } | null>(null);
  const queryScope = isAuthenticated ? session?.user.id ?? "live" : "demo";
  const [syncFeedback, setSyncFeedback] = useState<{
    tone: "success" | "warning" | "error";
    message: string;
    actionHref?: string;
    actionLabel?: string;
  } | null>(null);
  const [reviewingMovementIds, setReviewingMovementIds] = useState<string[]>([]);
  const [highlightedMovementId, setHighlightedMovementId] = useState<string>();
  const documentPreview = useDocumentPreview();
  const focusMovementFromQuery =
    searchParams.get("highlightMovementId") ||
    searchParams.get("focusMovementId") ||
    undefined;
  const sourceEventIdFromQuery = searchParams.get("sourceEventId") || undefined;
  const hasAppliedQueryFocusRef = useRef<string | undefined>(undefined);
  const hasAppliedQueryWorkspaceRef = useRef<string | undefined>(undefined);
  const highlightResetTimeoutRef = useRef<number | null>(null);

  const refreshFieldLabels: Record<string, string> = {
    caption: "carátula",
    court: "juzgado",
    jurisdiction: "jurisdicción",
    subjectMatter: "materia",
    instanceLevel: "instancia",
    proceduralStatus: "estado procesal"
  };

  const refreshMutation = useMutation({
    mutationFn: (trackedCaseId: string) => refreshCaseFromSaeBrowser(trackedCaseId),
    onSuccess: async (result) => {
      const newOperationalEvents = result.newOperationalEvents ?? 0;
      const fieldSummary = result.updatedFields.length
        ? ` Se actualizó ${result.updatedFields
            .map((field) => refreshFieldLabels[field] ?? field)
            .join(", ")}.`
        : "";
      const movementSummary =
        result.newMovements > 0
          ? ` ${result.newMovements} movimiento${result.newMovements === 1 ? "" : "s"} nuevo${result.newMovements === 1 ? "" : "s"}.`
          : "";
      const aiSummary =
        result.aiStatus === "generated"
          ? result.aiBriefOperational?.nextAction
            ? ` IA actualizada: ${result.aiBriefOperational.nextAction}.`
            : " IA actualizada."
          : result.aiStatus === "error"
            ? " IA pendiente."
            : "";
      const eventSummary =
        newOperationalEvents > 0
          ? ` ${newOperationalEvents} señal${newOperationalEvents === 1 ? "" : "es"} nueva${newOperationalEvents === 1 ? "" : "s"} en bandeja.`
          : "";

      setSyncFeedback({
        tone:
          result.aiStatus === "error"
            ? "warning"
            : result.changesDetected
              ? "success"
              : "warning",
        message: result.changesDetected
          ? `Expediente actualizado desde SAE.${fieldSummary}${movementSummary}${aiSummary}${eventSummary}`
          : `No hubo cambios visibles.${aiSummary}${eventSummary}`,
        actionHref:
          newOperationalEvents > 0 && caseId
            ? `/operativa?trackedCaseId=${caseId}`
            : undefined,
        actionLabel: newOperationalEvents > 0 ? "Ver en bandeja" : undefined
      });

      await invalidateBulkSyncQueries(queryClient, queryScope);
    },
    onError: (error) => {
      setSyncFeedback({
        tone: "error",
        message:
          error instanceof Error
            ? error.message
            : "No pudimos actualizar el expediente desde SAE."
      });
    }
  });

  const deepSyncMutation = useMutation({
    mutationFn: (trackedCaseId: string) => syncCaseDetail(trackedCaseId),
    onSuccess: async (result) => {
      const newOperationalEvents = result.newOperationalEvents ?? 0;
      const documentSummary =
        result.newDocuments > 0
          ? ` ${result.newDocuments} adjunto${result.newDocuments === 1 ? "" : "s"} nuevo${result.newDocuments === 1 ? "" : "s"}.`
          : result.duplicateDocuments > 0
            ? ` ${result.duplicateDocuments} adjunto${result.duplicateDocuments === 1 ? "" : "s"} ya estaba${result.duplicateDocuments === 1 ? "" : "n"} registrado${result.duplicateDocuments === 1 ? "" : "s"}.`
            : "";
      const aiSummary = result.aiBriefOperational?.nextAction
        ? ` IA actualizada: ${result.aiBriefOperational.nextAction}.`
        : result.aiStatus === "error"
          ? " IA pendiente."
          : "";
      const eventSummary =
        newOperationalEvents > 0
          ? ` ${newOperationalEvents} señal${newOperationalEvents === 1 ? "" : "es"} nueva${newOperationalEvents === 1 ? "" : "s"} en bandeja.`
          : "";

      setSyncFeedback({
        tone:
          result.aiStatus === "error"
            ? "warning"
            : result.newMovements > 0
              ? "success"
              : "warning",
        message:
          result.aiStatus === "error"
            ? `${result.newMovements} actuaciones nuevas sincronizadas.${documentSummary}${eventSummary} La lectura IA quedó pendiente.`
            : result.newMovements > 0
              ? `${result.newMovements} actuaciones nuevas sincronizadas.${documentSummary}${aiSummary}${eventSummary}`
              : `La historia quedó al día. ${result.duplicateMovements} actuaciones ya estaban registradas.${documentSummary}${aiSummary}${eventSummary}`,
        actionHref:
          newOperationalEvents > 0 && caseId
            ? `/operativa?trackedCaseId=${caseId}`
            : undefined,
        actionLabel: newOperationalEvents > 0 ? "Ver en bandeja" : undefined
      });

      await invalidateBulkSyncQueries(queryClient, queryScope);
    },
    onError: (error) => {
      setSyncFeedback({
        tone: "error",
        message:
          error instanceof Error
            ? error.message
            : "No pudimos sincronizar actuaciones desde SAE."
      });
    }
  });

  const reviewMovementMutation = useMutation({
    mutationFn: (movementId: string) => markMovementReviewed(movementId),
    onMutate: (movementId) => {
      setReviewingMovementIds((currentValue) => [...currentValue, movementId]);
    },
    onSuccess: async (result) => {
      setSyncFeedback({
        tone: "success",
        message:
          result.updatedCount > 0
            ? "La actuación quedó marcada como revisada."
            : "La actuación ya estaba marcada como revisada."
      });
      await invalidateBulkSyncQueries(queryClient, queryScope);
    },
    onError: (error) => {
      setSyncFeedback({
        tone: "error",
        message:
          error instanceof Error
            ? error.message
            : "No pudimos actualizar el estado de revisión."
      });
    },
    onSettled: (_data, _error, movementId) => {
      setReviewingMovementIds((currentValue) =>
        currentValue.filter((entry) => entry !== movementId)
      );
    }
  });

  const reviewAllMutation = useMutation({
    mutationFn: (trackedCaseId: string) => markCaseMovementsReviewed(trackedCaseId),
    onSuccess: async (result) => {
      setSyncFeedback({
        tone: "success",
        message:
          result.updatedCount > 0
            ? `${result.updatedCount} actuaciones quedaron marcadas como revisadas.`
            : "No había actuaciones pendientes de revisión en este expediente."
      });
      await invalidateBulkSyncQueries(queryClient, queryScope);
    },
    onError: (error) => {
      setSyncFeedback({
        tone: "error",
        message:
          error instanceof Error
            ? error.message
            : "No pudimos marcar las actuaciones como revisadas."
      });
    }
  });

  const createTaskMutation = useMutation({
    mutationFn: async (payload: {
      input: Parameters<typeof createCaseTask>[0];
      suggestion?: OperationalActionSuggestion;
    }) => {
      if (payload.suggestion) {
        return convertOperationalSuggestionToTask(payload.suggestion, payload.input);
      }

      return {
        task: await createCaseTask(payload.input)
      };
    },
    onSuccess: async (result) => {
      setSyncFeedback({
        tone: "success",
        message: result.task.relatedMovementId
          ? "La tarea quedó creada y vinculada a la actuación seleccionada."
          : selectedSuggestionForTaskId
            ? "La propuesta quedó convertida en tarea y salió de revisión."
            : "La tarea quedó creada para este expediente."
      });
      setTaskDialogOpen(false);
      setSelectedMovementForTaskId(undefined);
      setSelectedSuggestionForTaskId(undefined);
      setTaskDraftPreset(null);
      setActivePanel("tasks");
      await invalidateBulkSyncQueries(queryClient, queryScope);
    },
    onError: (error) => {
      setSyncFeedback({
        tone: "error",
        message:
          error instanceof Error
            ? error.message
            : "No pudimos crear la tarea operativa."
      });
    }
  });

  const acceptSuggestionMutation = useMutation({
    mutationFn: acceptOperationalSuggestion,
    onSuccess: async () => {
      setSyncFeedback({
        tone: "success",
        message: "La propuesta quedó aceptada para seguimiento interno."
      });
      await invalidateBulkSyncQueries(queryClient, queryScope);
    },
    onError: (error) => {
      setSyncFeedback({
        tone: "error",
        message:
          error instanceof Error
            ? error.message
            : "No pudimos aceptar la propuesta operativa."
      });
    }
  });

  const dismissSuggestionMutation = useMutation({
    mutationFn: dismissOperationalSuggestion,
    onSuccess: async () => {
      setSyncFeedback({
        tone: "warning",
        message: "La propuesta quedó descartada."
      });
      await invalidateBulkSyncQueries(queryClient, queryScope);
    },
    onError: (error) => {
      setSyncFeedback({
        tone: "error",
        message:
          error instanceof Error
            ? error.message
            : "No pudimos descartar la propuesta operativa."
      });
    }
  });
  const archiveCaseMutation = useMutation({
    mutationFn: (nextArchived: boolean) =>
      nextArchived ? archiveTrackedCase(caseId as string) : restoreTrackedCase(caseId as string),
    onSuccess: async (result, nextArchived) => {
      setSyncFeedback({
        tone: nextArchived ? "warning" : "success",
        message: nextArchived
          ? `${result.caseNumber} salió de la circulación operativa.`
          : `${result.caseNumber} volvió a la circulación operativa.`
      });
      await invalidateBulkSyncQueries(queryClient, queryScope);
    },
    onError: (error) => {
      setSyncFeedback({
        tone: "error",
        message:
          error instanceof Error
            ? error.message
            : "No pudimos actualizar el estado operativo del expediente."
      });
    }
  });

  const followUpMutation = useMutation({
    mutationFn: (enabled: boolean) =>
      setTrackedCaseFollowUpEnabled(caseId as string, enabled),
    onSuccess: async (result, enabled) => {
      setSyncFeedback({
        tone: enabled ? "success" : "warning",
        message: enabled
          ? `${result.caseNumber} volvió a participar de sync y señales operativas.`
          : `${result.caseNumber} quedó con seguimiento detenido.`
      });
      await invalidateBulkSyncQueries(queryClient, queryScope);
    },
    onError: (error) => {
      setSyncFeedback({
        tone: "error",
        message:
          error instanceof Error
            ? error.message
            : "No pudimos actualizar el seguimiento del expediente."
      });
    }
  });
  const deleteCaseMutation = useMutation({
    mutationFn: () => deleteTrackedCasePermanently(caseId as string),
    onSuccess: async (result) => {
      await invalidateBulkSyncQueries(queryClient, queryScope);

      navigate("/expedientes", {
        replace: true,
        state: {
          feedback: {
            tone: result.storageCleanupFailedCount > 0 ? "warning" : "success",
            message:
              result.storageCleanupFailedCount > 0
                ? `${result.caseNumber} se eliminó, pero quedaron ${result.storageCleanupFailedCount} archivo${result.storageCleanupFailedCount === 1 ? "" : "s"} cacheado${result.storageCleanupFailedCount === 1 ? "" : "s"} pendiente${result.storageCleanupFailedCount === 1 ? "" : "s"} de limpieza.`
                : "Expediente eliminado definitivamente."
          }
        }
      });
    },
    onError: (error) => {
      setSyncFeedback({
        tone: "error",
        message:
          error instanceof Error
            ? error.message
            : "No pudimos eliminar definitivamente el expediente."
      });
    }
  });

  function buildSuggestionTaskDraftPreset(suggestion: OperationalActionSuggestion) {
    const template = readTaskTemplateSuggestion(suggestion.rawPayload.taskTemplate);
    const templateKey =
      template?.templateKey ??
      (typeof suggestion.rawPayload.templateKey === "string" ? suggestion.rawPayload.templateKey : undefined);
    const sourceKind =
      typeof suggestion.rawPayload.sourceKind === "string"
        ? suggestion.rawPayload.sourceKind
        : "operational_suggestion";

    return {
      title: template?.title ?? suggestion.title,
      description: template?.description ?? suggestion.description,
      priority: template?.priority ?? suggestion.priority,
      dueAt: template?.suggestedDueAt ?? suggestion.suggestedFor,
      metadata: {
        source: "operational-suggestion",
        sourceKind,
        suggestionId: suggestion.id,
        templateKey,
        ...(template?.metadata ?? {})
      }
    };
  }

  function buildCaseOperationalTaskTemplate(trackedCase: CaseDetail) {
    const state = trackedCase.caseOperationalState;

    if (
      !state ||
      state.nextStep.type === "evaluar_impulso" ||
      state.nextStep.type === "seguimiento"
    ) {
      return undefined;
    }

    const sourceMovement = state.nextStep.sourceMovementId
      ? trackedCase.movements.find((movement) => movement.id === state.nextStep.sourceMovementId)
      : undefined;
    const [template] = generateTaskTemplateFromMovementClassification({
      latestMovement: sourceMovement
        ? {
            id: sourceMovement.id,
            title: sourceMovement.title,
            body: sourceMovement.body,
            movementType: sourceMovement.movementType,
            movementDate: sourceMovement.movementDate
          }
        : undefined,
      aiBrief: trackedCase.aiBrief,
      aiBriefOperational: trackedCase.aiBriefOperational,
      trackedCase,
      relatedMovementId: state.nextStep.sourceMovementId
    });

    return template;
  }

  function buildCaseOperationalTaskDraftPreset(trackedCase: CaseDetail) {
    const state = trackedCase.caseOperationalState;

    if (!state) {
      return null;
    }

    const template = buildCaseOperationalTaskTemplate(trackedCase);

    return {
      title: template?.title ?? state.nextStep.label,
      description: template?.description ?? state.nextStep.reason,
      priority: template?.priority ?? state.nextStep.urgency,
      dueAt: template?.suggestedDueAt ?? undefined,
      metadata: {
        source: "case-operational-state",
        sourceKind: "case_operational_state",
        nextStepType: state.nextStep.type,
        currentPhase: state.currentPhase,
        currentNeed: state.currentNeed,
        focusMovementId: state.focusMovementId ?? null,
        sourceMovementId: state.nextStep.sourceMovementId ?? null,
        templateKey: template?.templateKey ?? null,
        reason: state.nextStep.reason,
        ...(template?.metadata ?? {})
      }
    };
  }

  function withCaseDocumentAction(
    action: (input: { trackedCaseId: string; document: CaseDocument }) => Promise<void>
  ) {
    return (document: CaseDocument) => {
      if (!caseId) {
        return;
      }

      void action({
        trackedCaseId: caseId,
        document
      });
    };
  }

  function focusMovement(movementId: string, options: { highlight?: boolean } = {}) {
    setActivePanel("activity");
    const shouldHighlight = options.highlight ?? true;

    if (shouldHighlight) {
      setHighlightedMovementId(movementId);

      if (highlightResetTimeoutRef.current) {
        window.clearTimeout(highlightResetTimeoutRef.current);
      }

      highlightResetTimeoutRef.current = window.setTimeout(() => {
        setHighlightedMovementId((currentValue) =>
          currentValue === movementId ? undefined : currentValue
        );
      }, 4200);
    }

    window.setTimeout(() => {
      const element = document.getElementById(`timeline-item-${movementId}`);

      if (!element) {
        return;
      }

      element.scrollIntoView({
        behavior: "smooth",
        block: "center"
      });
    }, 160);
  }

  useEffect(() => {
    return () => {
      if (highlightResetTimeoutRef.current) {
        window.clearTimeout(highlightResetTimeoutRef.current);
      }
    };
  }, []);

  useEffect(() => {
    if (!focusMovementFromQuery || !data || hasAppliedQueryFocusRef.current === focusMovementFromQuery) {
      return;
    }

    if (!data.movements.some((movement) => movement.id === focusMovementFromQuery)) {
      return;
    }

    hasAppliedQueryFocusRef.current = focusMovementFromQuery;
    focusMovement(focusMovementFromQuery, { highlight: true });
  }, [data, focusMovementFromQuery]);

  useEffect(() => {
    if (!data || !sourceEventIdFromQuery || hasAppliedQueryWorkspaceRef.current === sourceEventIdFromQuery) {
      return;
    }

    const sourceEvent = data.operationalEvents.find((event) => event.id === sourceEventIdFromQuery);

    if (!sourceEvent) {
      return;
    }

    hasAppliedQueryWorkspaceRef.current = sourceEventIdFromQuery;
    const entryPoint = resolveSourceEventEntryPoint({
      eventType: sourceEvent.eventType,
      sourceType: sourceEvent.sourceType,
      aiGenerated: sourceEvent.aiGenerated
    });

    setActivePanel(entryPoint.activePanel);
    setWorkspaceTab(entryPoint.workspaceTab);
  }, [data, sourceEventIdFromQuery]);

  if (isLoading) {
    return (
      <div className="space-y-6">
        <Skeleton className="h-48 rounded-[32px]" />
        <div className="grid gap-6 xl:grid-cols-[1.45fr_0.8fr]">
          <Skeleton className="h-[48rem] rounded-[32px]" />
          <div className="space-y-6">
            <Skeleton className="h-56 rounded-[32px]" />
            <Skeleton className="h-64 rounded-[32px]" />
            <Skeleton className="h-64 rounded-[32px]" />
          </div>
        </div>
      </div>
    );
  }

  if (isError || !data) {
    return (
      <EmptyState
        icon={FileSearch}
        title="No encontramos este expediente"
        description={
          isAuthenticated
            ? "No está disponible en tu espacio o no tenés acceso en esta sesión."
            : "Iniciá sesión o volvé a la lista para continuar."
        }
      />
    );
  }

  const browserWorkerOnline = browserWorkerHealth?.online ?? false;
  const syncBlockedReason = getTrackedCaseSyncBlockedReason(data);
  const canRefreshCase =
    Boolean(caseId) && browserWorkerOnline && Boolean(data.externalCaseId);
  const canDeepSyncCase =
    Boolean(caseId) && browserWorkerOnline && Boolean(data.externalCaseId);
  const activePreviewDocument = documentPreview.activeDocument;
  const activePreviewMovement = activePreviewDocument?.relatedMovementId
    ? data.movements.find((movement) => movement.id === activePreviewDocument.relatedMovementId) ?? null
    : null;
  const previewDocumentGroup = activePreviewDocument
    ? data.documents.filter((document) =>
        activePreviewDocument.relatedMovementId
          ? document.relatedMovementId === activePreviewDocument.relatedMovementId
          : true
      )
    : [];
  const previewDocumentIndex = activePreviewDocument
    ? previewDocumentGroup.findIndex((document) => document.id === activePreviewDocument.id)
    : -1;
  const selectedMovementForTask = selectedMovementForTaskId
    ? data.movements.find((movement) => movement.id === selectedMovementForTaskId)
    : undefined;
  const selectedSuggestionForTask = selectedSuggestionForTaskId
    ? data.operationalSuggestions.find((suggestion) => suggestion.id === selectedSuggestionForTaskId)
    : undefined;
  const operationalStateTaskTemplate = buildCaseOperationalTaskTemplate(data);
  const operationalStateSourceMovementId =
    data.caseOperationalState?.nextStep.sourceMovementId ?? data.caseOperationalState?.focusMovementId;
  const operationalStateSourceMovement = operationalStateSourceMovementId
    ? data.movements.find((movement) => movement.id === operationalStateSourceMovementId)
    : undefined;
  const operationalStateDocuments = operationalStateSourceMovementId
    ? data.documents.filter((document) => document.relatedMovementId === operationalStateSourceMovementId)
    : [];
  const operationalStatePrimaryDocument = operationalStateDocuments[0];
  const operationalStateRelatedTask =
    data.caseOperationalState
      ? data.tasks.find((task) => {
          if (!isTaskOpen(task.status)) {
            return false;
          }

          if (
            operationalStateSourceMovementId &&
            task.relatedMovementId === operationalStateSourceMovementId
          ) {
            return true;
          }

          if (
            operationalStateTaskTemplate?.templateKey &&
            typeof task.metadata.templateKey === "string" &&
            task.metadata.templateKey === operationalStateTaskTemplate.templateKey
          ) {
            return true;
          }

          return (
            normalizeText(task.title) === normalizeText(operationalStateTaskTemplate?.title)
          );
        })
      : undefined;
  const executionPlan = data.caseOperationalState
    ? buildExecutionPlan({
        nextStepType: data.caseOperationalState.nextStep.type,
        movementTitle: operationalStateSourceMovement?.title,
        hasDocuments: operationalStateDocuments.length > 0,
        hasTemplate: Boolean(operationalStateTaskTemplate?.templateKey)
      })
    : null;
  const executionActions: ExecutionAction[] = [];

  if (operationalStateRelatedTask) {
    executionActions.push({
      label: "Ver tarea",
      icon: ClipboardList,
      onClick: () => {
        setActivePanel("tasks");
      }
    });
  } else {
    executionActions.push({
      label: "Crear tarea",
      icon: ClipboardList,
      variant: "primary",
      onClick: () => {
        setSelectedMovementForTaskId(operationalStateSourceMovementId);
        setSelectedSuggestionForTaskId(undefined);
        setTaskDraftPreset(buildCaseOperationalTaskDraftPreset(data));
        setTaskDialogOpen(true);
      }
    });
  }

  if (operationalStateSourceMovementId) {
    executionActions.push({
      label: "Ver actuación",
      icon: ArrowUpRight,
      variant: "surface",
      onClick: () => {
        focusMovement(operationalStateSourceMovementId);
      }
    });
  }

  if (operationalStatePrimaryDocument) {
    executionActions.push({
      label: "Abrir PDF",
      icon: FileText,
      variant: "surface",
      onClick: () => {
        if (!caseId) {
          return;
        }

        void documentPreview.openPreview({
          trackedCaseId: caseId,
          document: operationalStatePrimaryDocument
        });
      }
    });
  }

  if (operationalStateTaskTemplate) {
    executionActions.push({
      label: "Abrir borrador",
      icon: FileUp,
      variant: "outline",
      onClick: () => {
        setSyncFeedback({
          tone: "warning",
          message:
            "La plantilla del estudio todavía no abre un borrador documental real. Dejamos visible Bogabot para seguir redactando con el expediente."
        });
        setWorkspaceTab("assistant");
        draftingPanelRef.current?.scrollIntoView({
          behavior: "smooth",
          block: "start"
        });
      }
    });
  }
  const sourceEvent = sourceEventIdFromQuery
    ? data.operationalEvents.find((event) => event.id === sourceEventIdFromQuery)
    : undefined;
  const sourceEventEntryPoint = sourceEvent
    ? resolveSourceEventEntryPoint({
        eventType: sourceEvent.eventType,
        sourceType: sourceEvent.sourceType,
        aiGenerated: sourceEvent.aiGenerated
      })
    : undefined;

  return (
    <div className="space-y-5">
      <CaseDetailHeader
        trackedCase={data}
        onRefreshFromSae={
          canRefreshCase && caseId ? () => refreshMutation.mutate(caseId) : undefined
        }
        onDeepSync={
          canDeepSyncCase && caseId ? () => deepSyncMutation.mutate(caseId) : undefined
        }
        onMarkAllReviewed={caseId ? () => reviewAllMutation.mutate(caseId) : undefined}
        onCreateTask={() => {
          setSelectedMovementForTaskId(undefined);
          setSelectedSuggestionForTaskId(undefined);
          setTaskDraftPreset(null);
          setTaskDialogOpen(true);
        }}
        onOpenDrafting={() => {
          setWorkspaceTab("assistant");
          draftingPanelRef.current?.scrollIntoView({
            behavior: "smooth",
            block: "start"
          });
        }}
        isRefreshingFromSae={refreshMutation.isPending}
        isDeepSyncing={deepSyncMutation.isPending}
        isReviewingAll={reviewAllMutation.isPending}
        isWorkerOnline={browserWorkerOnline}
        onToggleArchived={(nextArchived) => {
          archiveCaseMutation.mutate(nextArchived);
        }}
        onToggleFollowUp={(enabled) => {
          followUpMutation.mutate(enabled);
        }}
        onDeleteCase={caseId ? () => deleteCaseMutation.mutate() : undefined}
        isArchivePending={archiveCaseMutation.isPending}
        isFollowUpPending={followUpMutation.isPending}
        isDeletePending={deleteCaseMutation.isPending}
      />
      {data.internalStatus === "archivado" ? (
        <div className="rounded-xl border border-warning/30 bg-warning/10 px-5 py-4 text-sm text-warning">
          <p className="font-medium text-foreground">Expediente archivado</p>
          <p className="mt-1 leading-6">
            Está fuera del radar operativo: no aparece en dashboard, bandeja ni radar IA mientras permanezca archivado.
          </p>
        </div>
      ) : data.followUpEnabled === false ? (
        <div className="rounded-xl border border-border bg-surface-strong px-5 py-4 text-sm text-muted">
          <p className="font-medium text-foreground">Seguimiento detenido</p>
          <p className="mt-1 leading-6">
            El expediente sigue visible, pero no participa de sync SAE ni genera señales automáticas hasta que lo reanudes.
          </p>
        </div>
      ) : null}
      {isAuthenticated && data.externalCaseId && !browserWorkerOnline && !syncBlockedReason ? (
        <div className="panel-surface animate-fade rounded-xl border border-warning/30 bg-warning/10 px-5 py-4 text-sm text-warning">
          <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
            <div className="flex items-start gap-3">
              <WifiOff className="mt-0.5 h-4 w-4 shrink-0" />
              <div>
                <p className="font-medium text-foreground">Sincronización SAE no disponible</p>
                <p className="mt-1 leading-6 text-warning">
                  Este expediente ya está vinculado a SAE, pero la conexión local no está disponible.
                  Para actualizar o sincronizar ejecutá <span className="font-mono">npm run sae:browser-worker</span>.
                </p>
              </div>
            </div>
            <Button
              variant="secondary"
              onClick={() => {
                void refetchBrowserWorkerHealth();
              }}
              disabled={isCheckingBrowserWorker}
            >
              <RefreshCcw className={`h-4 w-4 ${isCheckingBrowserWorker ? "animate-spin" : ""}`} />
              {isCheckingBrowserWorker ? "Revisando..." : "Reintentar"}
            </Button>
          </div>
        </div>
      ) : null}
      {syncFeedback ? (
        <div
          className={`rounded-xl border px-5 py-4 text-sm ${
            syncFeedback.tone === "success"
              ? "border-success/25 bg-success/10 text-success"
            : syncFeedback.tone === "warning"
                ? "border-warning/25 bg-warning/10 text-warning"
                : "border-destructive/40 bg-destructive/10 text-destructive"
          }`}
        >
          <div className="flex items-start gap-3">
            {syncFeedback.tone === "success" ? (
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
            ) : (
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
            )}
            <div className="flex-1">
              <p className="leading-6">{syncFeedback.message}</p>
              {syncFeedback.actionHref && syncFeedback.actionLabel ? (
                <Button asChild size="sm" variant="surface" className="mt-3">
                  <Link to={syncFeedback.actionHref}>{syncFeedback.actionLabel}</Link>
                </Button>
              ) : null}
            </div>
          </div>
        </div>
      ) : null}
      {sourceEvent ? (
        <div className="rounded-xl border border-primary/20 bg-primary/8 px-5 py-4 text-sm text-foreground">
          <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-primary">
                Señal abierta desde bandeja operativa
              </p>
              <p className="mt-1 leading-6">
                {sourceEvent.title}
                {sourceEvent.relatedMovementId ? " · se resaltó la actuación foco en el timeline." : ""}
              </p>
              {sourceEventEntryPoint ? (
                <p className="mt-1 text-xs text-primary">
                  {sourceEventEntryPoint.emphasis}
                </p>
              ) : null}
            </div>
            <Button asChild size="sm" variant="surface">
              <Link to={`/operativa?trackedCaseId=${data.id}`}>Volver a la bandeja</Link>
            </Button>
          </div>
        </div>
      ) : null}
      {data.dateIntegrityAlerts?.length ? (
        <CaseDateIntegrityNotice alerts={data.dateIntegrityAlerts} />
      ) : null}
      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(22rem,25rem)] 2xl:grid-cols-[minmax(0,1.14fr)_minmax(27rem,31rem)]">
        <section className="min-w-0 space-y-5 animate-fade">
          <CaseOperationalStateCard
            trackedCase={data}
            taskTemplate={operationalStateTaskTemplate}
            onCreateTask={() => {
              setSelectedMovementForTaskId(
                data.caseOperationalState?.nextStep.sourceMovementId ??
                  data.caseOperationalState?.focusMovementId
              );
              setSelectedSuggestionForTaskId(undefined);
              setTaskDraftPreset(buildCaseOperationalTaskDraftPreset(data));
              setTaskDialogOpen(true);
            }}
            onFocusMovement={focusMovement}
            onOpenDocument={(document) => {
              if (!caseId) {
                return;
              }

              void documentPreview.openPreview({
                trackedCaseId: caseId,
                document
              });
            }}
            onOpenRelatedTask={() => {
              setActivePanel("tasks");
            }}
            onOpenTemplate={() => {
              setSyncFeedback({
                tone: "warning",
                message:
                  "La plantilla del estudio todavía no abre un borrador documental real. Dejamos visible Bogabot para seguir redactando con el expediente."
              });
              setWorkspaceTab("assistant");
              draftingPanelRef.current?.scrollIntoView({
                behavior: "smooth",
                block: "start"
              });
            }}
            documentPreviewDisabled={!browserWorkerOnline && isAuthenticated}
          />
          {data.caseOperationalState && executionPlan ? (
            <ExecutionPanel
              eyebrow="Modo ejecución"
              title={executionPlan.title}
              description={executionPlan.description}
              checklist={executionPlan.checklist}
              actions={executionActions}
            />
          ) : null}
          <Tabs value={activePanel} onValueChange={setActivePanel} className="space-y-4">
            <ActivityTabs
              items={[
                {
                  value: "activity",
                  label: "Actividad",
                  count:
                    data.movements.length +
                    data.notifications.length +
                    data.documents.length
                },
                {
                  value: "documents",
                  label: "Documentos",
                  count: data.documents.length
                },
                { value: "tasks", label: "Tareas", count: data.tasks.length },
                { value: "overview", label: "Trazabilidad" }
              ]}
            />

            <TabsContent value="activity" className="space-y-4">
              <CaseChangeSummaryStrip
                trackedCase={data}
                onFocusMovement={
                  data.aiBrief?.focusMovementTitle
                    ? () => {
                        const movementMatch = findFocusMovement(data.movements, data.aiBrief);

                        if (movementMatch) {
                          focusMovement(movementMatch.id, { highlight: true });
                        }
                      }
                    : undefined
                }
              />
              <Card className="overflow-hidden">
                <CardHeader className="space-y-1.5 px-4 py-4">
                  <CardTitle className="text-base">Timeline unificado</CardTitle>
                  <CardDescription className="leading-5">
                    Movimientos, notificaciones y documentos ordenados para decidir y actuar sin salir del expediente.
                  </CardDescription>
                </CardHeader>
                <CardContent className="px-4 pb-4 pt-0">
                  <CaseTimeline
                    trackedCase={data}
                    onSync={
                      canDeepSyncCase && caseId
                        ? () => deepSyncMutation.mutate(caseId)
                        : undefined
                    }
                    isSyncing={deepSyncMutation.isPending}
                    onReviewMovement={(movementId) => {
                      reviewMovementMutation.mutate(movementId);
                    }}
                    onCreateTaskFromMovement={(movementId) => {
                      setSelectedMovementForTaskId(movementId);
                      setSelectedSuggestionForTaskId(undefined);
                      setTaskDraftPreset(null);
                      setTaskDialogOpen(true);
                    }}
                    reviewingMovementIds={reviewingMovementIds}
                    onPreviewDocument={withCaseDocumentAction(documentPreview.openPreview)}
                    onDownloadDocument={withCaseDocumentAction(documentPreview.downloadDocument)}
                    onOpenDocumentInNewTab={withCaseDocumentAction(documentPreview.openInNewTab)}
                    openingDocumentId={documentPreview.openingDocumentId}
                    downloadingDocumentId={documentPreview.downloadingDocumentId}
                    openingInNewTabDocumentId={documentPreview.openingInNewTabDocumentId}
                    documentPreviewDisabled={!browserWorkerOnline && isAuthenticated}
                    highlightedItemId={highlightedMovementId}
                  />
                </CardContent>
              </Card>
            </TabsContent>

            <TabsContent value="documents" className="space-y-4">
              <DocumentList
                documents={data.documents}
                movements={data.movements}
                onPreviewDocument={withCaseDocumentAction(documentPreview.openPreview)}
                onDownloadDocument={withCaseDocumentAction(documentPreview.downloadDocument)}
                onOpenDocumentInNewTab={withCaseDocumentAction(documentPreview.openInNewTab)}
                openingDocumentId={documentPreview.openingDocumentId}
                downloadingDocumentId={documentPreview.downloadingDocumentId}
                openingInNewTabDocumentId={documentPreview.openingInNewTabDocumentId}
                previewDisabled={!browserWorkerOnline && isAuthenticated}
              />
            </TabsContent>

            <TabsContent value="tasks" className="space-y-4">
              <CaseTasksCard tasks={data.tasks} variant="full" />
            </TabsContent>

            <TabsContent value="overview" className="space-y-6">
              <Card>
                <CardHeader>
                  <CardTitle>Trazabilidad técnica</CardTitle>
                  <CardDescription>
                    Historial reciente del subsistema de sync para este expediente.
                  </CardDescription>
                </CardHeader>
                <CardContent className="space-y-3">
                  {data.syncLogs.map((log) => (
                    <div
                      key={log.id}
                      className="rounded-lg border border-border bg-surface-strong p-4"
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div>
                          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-primary">
                            {log.connectorMode}
                          </p>
                          <h4 className="mt-2 text-base">{log.syncScope}</h4>
                        </div>
                        <p className="text-xs text-muted">{formatDateTime(log.startedAt)}</p>
                      </div>
                      <p className="mt-3 text-sm text-muted">
                        Estado {log.status} · {log.itemsRead} actuaciones leídas · {log.newMovements} nuevas ·{" "}
                        {typeof log.rawMeta.duplicateMovements === "number"
                          ? `${log.rawMeta.duplicateMovements} duplicadas`
                          : "sin dato de duplicados"}
                      </p>
                      {log.errorMessage ? (
                        <p className="mt-2 text-sm text-destructive">{log.errorMessage}</p>
                      ) : null}
                    </div>
                  ))}
                </CardContent>
              </Card>
            </TabsContent>
          </Tabs>
        </section>
        <aside
          ref={draftingPanelRef}
          className="scroll-soft animate-fade lg:sticky lg:top-24 lg:max-h-[calc(100vh-7rem)] lg:overflow-y-auto lg:pr-1"
        >
          <CaseOperationalRail
            trackedCase={data}
            assistantPanel={
              <CaseLegalAssistantPanel
                trackedCase={data}
                isAuthenticated={isAuthenticated}
                isWorkerOnline={browserWorkerOnline}
                compact
              />
            }
            activeTab={workspaceTab}
            onActiveTabChange={setWorkspaceTab}
            onOpenTasks={() => {
              setActivePanel("tasks");
            }}
            onFocusMovement={focusMovement}
            onAcceptOperationalSuggestion={(suggestionId) => {
              setWorkspaceTab("suggestions");
              acceptSuggestionMutation.mutate(suggestionId);
            }}
            onDismissOperationalSuggestion={(suggestionId) => {
              setWorkspaceTab("suggestions");
              dismissSuggestionMutation.mutate(suggestionId);
            }}
            onCreateTaskFromOperationalSuggestion={(suggestion) => {
              setWorkspaceTab("suggestions");
              setSelectedMovementForTaskId(suggestion.relatedMovementId);
              setSelectedSuggestionForTaskId(suggestion.id);
              setTaskDraftPreset(buildSuggestionTaskDraftPreset(suggestion));
              setTaskDialogOpen(true);
            }}
            onEditOperationalSuggestion={(suggestion) => {
              setWorkspaceTab("suggestions");
              setSelectedMovementForTaskId(suggestion.relatedMovementId);
              setSelectedSuggestionForTaskId(suggestion.id);
              setTaskDraftPreset(buildSuggestionTaskDraftPreset(suggestion));
              setTaskDialogOpen(true);
            }}
            processingSuggestionId={
              acceptSuggestionMutation.isPending
                ? acceptSuggestionMutation.variables
                : dismissSuggestionMutation.isPending
                  ? dismissSuggestionMutation.variables
                  : createTaskMutation.isPending && selectedSuggestionForTaskId
                    ? selectedSuggestionForTaskId
                    : undefined
            }
          />
        </aside>
      </div>
      <CreateTaskDialog
        open={taskDialogOpen}
        onOpenChange={(open) => {
          setTaskDialogOpen(open);

          if (!open) {
            setSelectedMovementForTaskId(undefined);
            setSelectedSuggestionForTaskId(undefined);
            setTaskDraftPreset(null);
          }
        }}
        trackedCase={data}
        movement={selectedMovementForTask}
        relatedMovementId={selectedSuggestionForTask?.relatedMovementId ?? selectedMovementForTaskId}
        initialValues={taskDraftPreset ?? undefined}
        isSubmitting={createTaskMutation.isPending}
        onSubmit={async (input) => {
          await createTaskMutation.mutateAsync({
            input,
            suggestion: selectedSuggestionForTask
          });
        }}
      />
      {documentPreview.isOpen ? (
        <Suspense fallback={null}>
          <DocumentPreviewDrawer
            open={documentPreview.isOpen}
            onOpenChange={(open) => {
              if (!open) {
                documentPreview.closePreview();
              }
            }}
            document={activePreviewDocument}
            relatedMovement={activePreviewMovement}
            preview={documentPreview.preview}
            isLoading={documentPreview.isLoading}
            error={documentPreview.error instanceof Error ? documentPreview.error : null}
            onRetry={() => {
              void documentPreview.retryPreview();
            }}
            onDownload={
              activePreviewDocument && caseId
                ? () => {
                    void documentPreview.downloadDocument({
                      trackedCaseId: caseId,
                      document: activePreviewDocument
                    });
                  }
                : undefined
            }
            onOpenInNewTab={
              activePreviewDocument && caseId
                ? () => {
                    void documentPreview.openInNewTab({
                      trackedCaseId: caseId,
                      document: activePreviewDocument
                    });
                  }
                : undefined
            }
            onPrevious={
              caseId && previewDocumentIndex > 0
                ? () => {
                    void documentPreview.openPreview({
                      trackedCaseId: caseId,
                      document: previewDocumentGroup[previewDocumentIndex - 1]
                    });
                  }
                : undefined
            }
            onNext={
              caseId &&
              previewDocumentIndex >= 0 &&
              previewDocumentIndex < previewDocumentGroup.length - 1
                ? () => {
                    void documentPreview.openPreview({
                      trackedCaseId: caseId,
                      document: previewDocumentGroup[previewDocumentIndex + 1]
                    });
                  }
                : undefined
            }
            canGoPrevious={previewDocumentIndex > 0}
            canGoNext={
              previewDocumentIndex >= 0 && previewDocumentIndex < previewDocumentGroup.length - 1
            }
            currentIndex={previewDocumentIndex >= 0 ? previewDocumentIndex : undefined}
            totalDocuments={previewDocumentGroup.length || undefined}
          />
        </Suspense>
      ) : null}
    </div>
  );
}
