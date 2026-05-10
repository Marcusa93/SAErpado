import {
  CheckCheck,
  Ellipsis,
  FilePlus2,
  FileText,
  LoaderCircle,
  Link2,
  RefreshCcw,
  WandSparkles
} from "lucide-react";

import { PriorityBadge } from "@/components/shared/PriorityBadge";
import { StatusBadge } from "@/components/shared/StatusBadge";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger
} from "@/components/ui/dropdown-menu";
import { findFocusMovement } from "@/lib/focus-movement";
import { describeLatestActivity } from "@/lib/legal-date";
import { formatRelativeTime } from "@/lib/formatters";
import {
  classifyMovementForOperations,
  MOVEMENT_INTENT_LABELS,
  MOVEMENT_TYPE_LABELS,
  SUGGESTED_WORKFLOW_LABELS
} from "@/lib/movement-classification";
import { getTrackedCaseSyncBlockedReason } from "@/lib/tracked-case-state";
import type { CaseDetail } from "@/types/domain";

import { SaeLinkCaseDialog } from "./SaeLinkCaseDialog";
import { TrackedCaseLifecycleMenu } from "./TrackedCaseLifecycleMenu";
import { TrackedCaseOperationalBadges } from "./TrackedCaseOperationalBadges";

interface CaseDetailHeaderProps {
  trackedCase: CaseDetail;
  onRefreshFromSae?: () => void;
  onDeepSync?: () => void;
  onMarkAllReviewed?: () => void;
  onCreateTask?: () => void;
  onOpenDrafting?: () => void;
  onToggleArchived?: (nextArchived: boolean) => void;
  onToggleFollowUp?: (enabled: boolean) => void;
  onDeleteCase?: () => void;
  isRefreshingFromSae?: boolean;
  isDeepSyncing?: boolean;
  isReviewingAll?: boolean;
  isWorkerOnline?: boolean;
  isArchivePending?: boolean;
  isFollowUpPending?: boolean;
  isDeletePending?: boolean;
}

export function CaseDetailHeader({
  trackedCase,
  onRefreshFromSae,
  onDeepSync,
  onMarkAllReviewed,
  onCreateTask,
  onOpenDrafting,
  onToggleArchived,
  onToggleFollowUp,
  onDeleteCase,
  isRefreshingFromSae = false,
  isDeepSyncing = false,
  isReviewingAll = false,
  isWorkerOnline = true,
  isArchivePending = false,
  isFollowUpPending = false,
  isDeletePending = false
}: CaseDetailHeaderProps) {
  const pendingMovements = trackedCase.movements.filter((movement) => !movement.isReviewed).length;
  const openTasks = trackedCase.tasks.filter(
    (task) => task.status !== "completada" && task.status !== "cancelada"
  ).length;
  const operationalBrief = trackedCase.aiBriefOperational;
  const operationalState = trackedCase.caseOperationalState;
  const syncBlockedReason = getTrackedCaseSyncBlockedReason(trackedCase);
  const canRefreshFromSae =
    Boolean(trackedCase.externalCaseId) && Boolean(onRefreshFromSae) && !syncBlockedReason;
  const canDeepSync =
    Boolean(trackedCase.externalCaseId) && Boolean(onDeepSync) && !syncBlockedReason;
  const latestMovementDateLabel = describeLatestActivity(
    trackedCase.latestRelevantMovement,
    trackedCase.lastActivityAt
  );
  const fallbackFocusMovement = findFocusMovement(trackedCase.movements, trackedCase.aiBrief);
  const sourceMovementId =
    operationalState?.nextStep.sourceMovementId ?? operationalState?.focusMovementId;
  const sourceMovement = sourceMovementId
    ? trackedCase.movements.find((movement) => movement.id === sourceMovementId)
    : fallbackFocusMovement;
  const sourceClassification = sourceMovement
    ? classifyMovementForOperations(
        {
          title: sourceMovement.title,
          body: sourceMovement.body,
          movementType: sourceMovement.movementType
        },
        trackedCase.aiBrief
      )
    : operationalBrief
      ? {
          movementType: operationalBrief.movementType,
          movementCategory: operationalBrief.movementCategory,
          movementIntent: operationalBrief.movementIntent,
          suggestedWorkflow: operationalBrief.suggestedWorkflow
        }
      : undefined;
  const focusTitle =
    sourceMovement?.title ??
    operationalBrief?.focus ??
    trackedCase.latestRelevantMovement?.title ??
    "Sin foco disponible";
  const focusImpact =
    operationalState?.nextStep.type === "evaluar_impulso"
      ? "No hay actividad reciente y conviene revisar si corresponde impulsar."
      : operationalState?.nextStep.type === "seguimiento"
        ? "Las señales disponibles requieren seguimiento manual antes de abrir una acción definitiva."
        : operationalBrief?.impact ?? "Sin impacto resumido";
  const nextStepLabel =
    operationalState?.nextStep.label ??
    operationalBrief?.nextAction ??
    trackedCase.interpretedProceduralStatus ??
    "Sin próximo paso sugerido";

  return (
    <Card className="panel-strong animate-rise overflow-hidden border-border-strong">
      <CardContent className="space-y-5 px-5 py-5">
        <div className="flex flex-col gap-4 xl:flex-row xl:items-start xl:justify-between">
          <div className="min-w-0 max-w-4xl space-y-4">
            <div className="flex flex-wrap items-center gap-1.5">
              <Badge tone="primary" className="px-2 py-0.5 text-[10px]">{trackedCase.caseNumber}</Badge>
              <StatusBadge status={trackedCase.internalStatus} />
              <TrackedCaseOperationalBadges trackedCase={trackedCase} showArchivedBadge={false} />
              <Badge
                tone={trackedCase.externalCaseId ? "success" : "warning"}
                className="px-2 py-0.5 text-[10px]"
              >
                {trackedCase.externalCaseId ? "SAE vinculado" : "Sin vínculo SAE"}
              </Badge>
              <PriorityBadge priority={operationalBrief?.urgency ?? trackedCase.priority} />
              {trackedCase.externalCaseId ? (
                <Badge
                  tone={isWorkerOnline ? "success" : "warning"}
                  className="px-2 py-0.5 text-[10px]"
                >
                  {isWorkerOnline ? "SAE disponible" : "SAE inactivo"}
                </Badge>
              ) : null}
              {trackedCase.dateIntegrityAlerts?.length ? (
                <Badge tone="warning" className="px-2 py-0.5 text-[10px]">Fechas a revisar</Badge>
              ) : null}
              {pendingMovements > 0 ? (
                <Badge tone="warning" className="px-2 py-0.5 text-[10px]">Requiere revisión</Badge>
              ) : null}
            </div>
            <div className="space-y-2">
              <h1 className="max-w-4xl text-[1.35rem] font-semibold leading-tight sm:text-[1.6rem]">
                {trackedCase.caption}
              </h1>
              <p className="text-sm leading-5 text-muted">
                {trackedCase.court} · {trackedCase.jurisdiction}
              </p>
            </div>
            <div className="grid gap-2 md:grid-cols-3">
              <div className="rounded-lg border border-border bg-surface-strong px-3.5 py-3">
                <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-muted">
                  Última actuación
                </p>
                <p className="mt-1.5 line-clamp-2 text-sm font-semibold leading-5">
                  {trackedCase.latestRelevantMovement?.title ?? "Sin actuación relevante"}
                </p>
                <p className="mt-1 text-xs leading-4 text-muted">{latestMovementDateLabel}</p>
              </div>
              <div className="rounded-lg border border-border bg-surface-strong px-3.5 py-3">
                <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-muted">
                  Foco operativo
                </p>
                <p className="mt-1.5 line-clamp-2 text-sm font-semibold leading-5">
                  {focusTitle}
                </p>
                {sourceClassification ? (
                  <div className="mt-1.5 flex flex-wrap gap-1.5">
                    <Badge tone="neutral" className="px-2 py-0.5 text-[10px]">
                      {MOVEMENT_TYPE_LABELS[sourceClassification.movementType]}
                    </Badge>
                    <Badge tone="warning" className="px-2 py-0.5 text-[10px]">
                      {MOVEMENT_INTENT_LABELS[sourceClassification.movementIntent]}
                    </Badge>
                  </div>
                ) : null}
                <p className="mt-1 line-clamp-2 text-xs leading-4 text-muted">{focusImpact}</p>
              </div>
              <div className="rounded-lg border border-border bg-surface-strong px-3.5 py-3">
                <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-muted">
                  Próximo paso
                </p>
                <p className="mt-1.5 line-clamp-2 text-sm font-semibold leading-5">
                  {nextStepLabel}
                </p>
                {sourceClassification ? (
                  <div className="mt-1.5">
                    <Badge tone="success" className="px-2 py-0.5 text-[10px]">
                      Workflow: {SUGGESTED_WORKFLOW_LABELS[sourceClassification.suggestedWorkflow]}
                    </Badge>
                  </div>
                ) : null}
                <p className="mt-1 text-xs leading-4 text-muted">
                  Sync SAE {formatRelativeTime(trackedCase.lastSyncedAt)} · {pendingMovements} pendiente
                  {pendingMovements === 1 ? "" : "s"} · {openTasks} tarea{openTasks === 1 ? "" : "s"}
                </p>
              </div>
            </div>
          </div>

          <div className="flex shrink-0 flex-wrap items-center gap-2 xl:max-w-sm xl:justify-end">
            <Button
              onClick={onRefreshFromSae}
              disabled={!canRefreshFromSae || isRefreshingFromSae}
              size="sm"
              className="w-full min-w-[170px] shadow-[0_14px_28px_rgba(9,25,46,0.18)] sm:w-auto"
              title={
                !trackedCase.externalCaseId
                  ? "Primero vinculá o importá este expediente desde SAE."
                  : syncBlockedReason
                    ? syncBlockedReason
                  : !isWorkerOnline
                    ? "Activá la conexión local con `npm run sae:browser-worker`."
                    : undefined
              }
            >
              {isRefreshingFromSae ? (
                <LoaderCircle className="h-4 w-4 animate-spin" />
              ) : (
                <RefreshCcw className="h-4 w-4" />
              )}
              {isRefreshingFromSae ? "Actualizando..." : "Actualizar SAE"}
            </Button>
            <div className="hidden xl:block">
              <SaeLinkCaseDialog trackedCase={trackedCase} buttonVariant="surface" buttonSize="sm" />
            </div>
            <Button
              variant="surface"
              size="sm"
              onClick={onOpenDrafting}
              className="hidden lg:inline-flex"
            >
              <WandSparkles className="h-4 w-4" />
              Abrir Bogabot
            </Button>
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="ghost" size="sm">
                  <Ellipsis className="h-4 w-4" />
                  Más
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                <DropdownMenuItem>
                  <Link2 className="h-4 w-4" />
                  Revisar vínculo SAE
                </DropdownMenuItem>
                <DropdownMenuItem onSelect={onOpenDrafting}>
                  <FileText className="h-4 w-4" />
                  Abrir Bogabot
                </DropdownMenuItem>
                <DropdownMenuItem onSelect={onCreateTask}>
                  <FilePlus2 className="h-4 w-4" />
                  Agregar tarea
                </DropdownMenuItem>
                <DropdownMenuItem
                  onSelect={onMarkAllReviewed}
                  disabled={!onMarkAllReviewed || pendingMovements === 0 || isReviewingAll}
                >
                  <CheckCheck className={`h-4 w-4 ${isReviewingAll ? "animate-spin" : ""}`} />
                  {isReviewingAll ? "Marcando..." : "Cerrar triage"}
                </DropdownMenuItem>
                <DropdownMenuItem
                  onSelect={onDeepSync}
                  disabled={!canDeepSync || isDeepSyncing}
                >
                  <RefreshCcw className={`h-4 w-4 ${isDeepSyncing ? "animate-spin" : ""}`} />
                  {isDeepSyncing ? "Sincronizando historia..." : "Sincronización profunda"}
                </DropdownMenuItem>
                <DropdownMenuItem>Exportar resumen del expediente</DropdownMenuItem>
                <DropdownMenuItem>Marcar como favorito</DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
            <TrackedCaseLifecycleMenu
              trackedCase={trackedCase}
              onToggleArchived={(nextArchived) => {
                onToggleArchived?.(nextArchived);
              }}
              onToggleFollowUp={(enabled) => {
                onToggleFollowUp?.(enabled);
              }}
              onDelete={onDeleteCase}
              isArchivePending={isArchivePending}
              isFollowUpPending={isFollowUpPending}
              isDeletePending={isDeletePending}
              showDeleteAction={Boolean(onDeleteCase)}
              buttonVariant="surface"
              buttonLabel="Gestionar"
              buttonSize="sm"
            />
          </div>
        </div>
      </CardContent>
    </Card>
  );
}
