import type { TrackedCase } from "@/types/domain";

export type CaseVisibilityFilter = "active" | "archived" | "all";

export function isTrackedCaseArchived(trackedCase: Pick<TrackedCase, "internalStatus">) {
  return trackedCase.internalStatus === "archivado";
}

export function isTrackedCaseFollowUpEnabled(
  trackedCase: Pick<TrackedCase, "followUpEnabled">
) {
  return trackedCase.followUpEnabled !== false;
}

export function isTrackedCaseVisibleInOperationalViews(
  trackedCase: Pick<TrackedCase, "internalStatus" | "followUpEnabled">
) {
  return !isTrackedCaseArchived(trackedCase) && isTrackedCaseFollowUpEnabled(trackedCase);
}

export function matchesTrackedCaseVisibility(
  trackedCase: Pick<TrackedCase, "internalStatus">,
  visibility: CaseVisibilityFilter | undefined
) {
  if (!visibility || visibility === "all") {
    return true;
  }

  return visibility === "archived"
    ? isTrackedCaseArchived(trackedCase)
    : !isTrackedCaseArchived(trackedCase);
}

export function getTrackedCaseSyncBlockedReason(
  trackedCase: Pick<TrackedCase, "internalStatus" | "followUpEnabled">
) {
  if (isTrackedCaseArchived(trackedCase)) {
    return "Este expediente está archivado. Reactivalo para volver a sincronizarlo.";
  }

  if (!isTrackedCaseFollowUpEnabled(trackedCase)) {
    return "El seguimiento está detenido. Reanudalo para volver a generar sync y señales.";
  }

  return undefined;
}

