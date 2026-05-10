import { ArrowUpRight, Clock3, Sparkles, TriangleAlert } from "lucide-react";
import { Link } from "react-router-dom";

import { PriorityBadge } from "@/components/shared/PriorityBadge";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  describeLatestActivity,
  describeTrackedCaseOperationalAge,
  resolveTrackedCaseOperationalDate
} from "@/lib/legal-date";
import {
  isTrackedCaseArchived,
  isTrackedCaseFollowUpEnabled
} from "@/lib/tracked-case-state";
import type { TrackedCase } from "@/types/domain";

import { TrackedCaseLifecycleMenu } from "./TrackedCaseLifecycleMenu";
import { TrackedCaseOperationalBadges } from "./TrackedCaseOperationalBadges";

interface CaseTableProps {
  cases: TrackedCase[];
  onToggleArchived: (trackedCase: TrackedCase, nextArchived: boolean) => void;
  onToggleFollowUp: (trackedCase: TrackedCase, enabled: boolean) => void;
  onDeleteCase: (trackedCase: TrackedCase) => void;
  pendingArchiveCaseId?: string;
  pendingFollowUpCaseId?: string;
  pendingDeleteCaseId?: string;
  isArchiving?: boolean;
  isTogglingFollowUp?: boolean;
  isDeleting?: boolean;
}

const urgencyRank = {
  critica: 4,
  alta: 3,
  media: 2,
  baja: 1
} as const;

function requiresAttention(trackedCase: TrackedCase) {
  return (
    !isTrackedCaseArchived(trackedCase) &&
    isTrackedCaseFollowUpEnabled(trackedCase) &&
    (
      trackedCase.pendingMovementsCount > 0 ||
      trackedCase.aiBriefOperational?.urgency === "alta" ||
      trackedCase.aiBriefOperational?.urgency === "critica"
    )
  );
}

function hasDateIntegrityAlerts(trackedCase: TrackedCase) {
  return Boolean(trackedCase.dateIntegrityAlerts?.length);
}

export function CaseTable({
  cases,
  onToggleArchived,
  onToggleFollowUp,
  onDeleteCase,
  pendingArchiveCaseId,
  pendingFollowUpCaseId,
  pendingDeleteCaseId,
  isArchiving = false,
  isTogglingFollowUp = false,
  isDeleting = false
}: CaseTableProps) {
  const sortedCases = cases.slice().sort((left, right) => {
    const leftArchived = isTrackedCaseArchived(left);
    const rightArchived = isTrackedCaseArchived(right);

    if (leftArchived !== rightArchived) {
      return leftArchived ? 1 : -1;
    }

    const leftFollowUpEnabled = isTrackedCaseFollowUpEnabled(left);
    const rightFollowUpEnabled = isTrackedCaseFollowUpEnabled(right);

    if (leftFollowUpEnabled !== rightFollowUpEnabled) {
      return leftFollowUpEnabled ? -1 : 1;
    }

    const leftUrgency = left.aiBriefOperational
      ? urgencyRank[left.aiBriefOperational.urgency]
      : urgencyRank[left.priority];
    const rightUrgency = right.aiBriefOperational
      ? urgencyRank[right.aiBriefOperational.urgency]
      : urgencyRank[right.priority];

    if (leftUrgency !== rightUrgency) {
      return rightUrgency - leftUrgency;
    }

    if (left.pendingMovementsCount !== right.pendingMovementsCount) {
      return right.pendingMovementsCount - left.pendingMovementsCount;
    }

    return (
      new Date(resolveTrackedCaseOperationalDate(right) ?? 0).getTime() -
      new Date(resolveTrackedCaseOperationalDate(left) ?? 0).getTime()
    );
  });

  return (
    <div className="space-y-3">
      {sortedCases.map((trackedCase) => {
        const operationalBrief = trackedCase.aiBriefOperational;
        const focusLabel =
          operationalBrief?.focus ??
          trackedCase.latestRelevantMovement?.title ??
          "Sin actuación relevante";
        const impactLabel =
          operationalBrief?.impact ??
          trackedCase.interpretedProceduralStatus ??
          "Sin novedad relevante detectada.";
        const archived = isTrackedCaseArchived(trackedCase);
        const followUpEnabled = isTrackedCaseFollowUpEnabled(trackedCase);
        const nextAction = archived
          ? "Reactivar expediente si vuelve a circulación"
          : !followUpEnabled
            ? "Reanudar seguimiento para volver a sincronizar"
            : operationalBrief?.nextAction ??
              (trackedCase.pendingMovementsCount > 0
                ? "Revisar actuaciones pendientes"
                : "Abrir expediente");

        return (
          <article
            key={trackedCase.id}
            className={`group rounded-xl border px-5 py-5 transition duration-200 ${
              archived
                ? "border-border bg-surface-muted/70"
                : "border-border bg-surface-strong hover:border-border-strong hover:bg-surface"
            }`}
          >
            <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
              <div className="min-w-0 flex-1 space-y-3">
                <div className="flex flex-wrap items-center gap-1.5">
                  <TrackedCaseOperationalBadges trackedCase={trackedCase} />
                  <Badge
                    tone={trackedCase.externalCaseId ? "success" : "warning"}
                    className="px-2 py-0.5 text-[10px]"
                  >
                    {trackedCase.externalCaseId ? "SAE vinculado" : "Sin vínculo SAE"}
                  </Badge>
                  {requiresAttention(trackedCase) ? (
                    <Badge tone="warning" className="px-2 py-0.5 text-[10px]">
                      Requiere atención
                    </Badge>
                  ) : archived ? (
                    <Badge tone="neutral" className="px-2 py-0.5 text-[10px]">
                      Fuera de circulación
                    </Badge>
                  ) : !followUpEnabled ? (
                    <Badge tone="neutral" className="px-2 py-0.5 text-[10px]">
                      Sin seguimiento automático
                    </Badge>
                  ) : (
                    <Badge tone="neutral" className="px-2 py-0.5 text-[10px]">
                      Sin alerta inmediata
                    </Badge>
                  )}
                  {hasDateIntegrityAlerts(trackedCase) ? (
                    <Badge tone="warning" className="px-2 py-0.5 text-[10px]">
                      Fechas a revisar
                    </Badge>
                  ) : null}
                  {trackedCase.pendingMovementsCount > 0 ? (
                    <Badge tone="warning" className="px-2 py-0.5 text-[10px]">
                      {trackedCase.pendingMovementsCount} pendiente
                      {trackedCase.pendingMovementsCount === 1 ? "" : "s"}
                    </Badge>
                  ) : null}
                </div>

                <div className="space-y-1.5">
                  <p className="text-xs font-semibold uppercase tracking-[0.12em] text-muted">
                    {trackedCase.caseNumber}
                  </p>
                  <h3 className="max-w-3xl text-base font-semibold leading-5 text-foreground sm:text-lg">
                    {trackedCase.caption}
                  </h3>
                  <p className="line-clamp-1 text-sm leading-5 text-muted">
                    {[trackedCase.court, trackedCase.jurisdiction].filter(Boolean).join(" · ") ||
                      "Sin tribunal visible"}
                  </p>
                </div>
                <div className="grid gap-2 rounded-lg border border-border/70 bg-background/30 px-3.5 py-3 md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto] md:items-start">
                  <div className="min-w-0 space-y-1">
                    <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-muted">
                      Actuación foco
                    </p>
                    <p className="line-clamp-2 text-sm font-medium leading-5 text-foreground">
                      {focusLabel}
                    </p>
                  </div>

                  <div className="min-w-0 space-y-1">
                    <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-muted">
                      Próximo paso
                    </p>
                    <p className="line-clamp-2 text-sm leading-5 text-muted">
                      <span className="font-medium text-foreground">{nextAction}</span>
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 md:justify-end">
                    <div className="inline-flex items-center gap-1 rounded-full bg-surface-muted px-2.5 py-1 text-[11px] text-muted">
                      <Clock3 className="h-3.5 w-3.5" />
                      {describeTrackedCaseOperationalAge(trackedCase)}
                    </div>
                    <p className="text-xs text-muted md:text-right">
                      {describeLatestActivity(
                        trackedCase.latestRelevantMovement,
                        trackedCase.lastActivityAt
                      )}
                    </p>
                  </div>
                </div>
              </div>

              <div className="flex shrink-0 flex-wrap items-center gap-2 lg:ml-4 lg:w-[14rem] lg:justify-end">
                <PriorityBadge priority={operationalBrief?.urgency ?? trackedCase.priority} />
                <TrackedCaseLifecycleMenu
                  trackedCase={trackedCase}
                  onToggleArchived={(nextArchived) => onToggleArchived(trackedCase, nextArchived)}
                  onToggleFollowUp={(enabled) => onToggleFollowUp(trackedCase, enabled)}
                  onDelete={() => onDeleteCase(trackedCase)}
                  isArchivePending={isArchiving && pendingArchiveCaseId === trackedCase.id}
                  isFollowUpPending={
                    isTogglingFollowUp && pendingFollowUpCaseId === trackedCase.id
                  }
                  isDeletePending={isDeleting && pendingDeleteCaseId === trackedCase.id}
                  showDeleteAction
                  buttonVariant="surface"
                  buttonLabel=""
                />
                <Button asChild size="sm">
                  <Link to={`/expedientes/${trackedCase.id}`}>
                    Abrir expediente
                    <ArrowUpRight className="h-4 w-4" />
                  </Link>
                </Button>
                <div className="hidden lg:flex items-start gap-2 rounded-lg border border-border/70 bg-background/30 px-3 py-2">
                  <TriangleAlert className="mt-0.5 h-3.5 w-3.5 shrink-0 text-warning" />
                  <p className="line-clamp-3 text-xs leading-5 text-muted">{impactLabel}</p>
                </div>
              </div>
            </div>
            <div className="mt-3 flex items-center gap-2 text-sm lg:hidden">
              <Sparkles className="h-4 w-4 text-primary" />
              <p className="line-clamp-2 text-muted">{impactLabel}</p>
            </div>
          </article>
        );
      })}
    </div>
  );
}
