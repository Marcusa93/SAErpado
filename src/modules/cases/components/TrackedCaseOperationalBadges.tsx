import { Badge } from "@/components/ui/badge";
import {
  isTrackedCaseArchived,
  isTrackedCaseFollowUpEnabled
} from "@/lib/tracked-case-state";
import type { TrackedCase } from "@/types/domain";

interface TrackedCaseOperationalBadgesProps {
  trackedCase: Pick<TrackedCase, "internalStatus" | "followUpEnabled">;
  showActiveBadge?: boolean;
  showArchivedBadge?: boolean;
}

export function TrackedCaseOperationalBadges({
  trackedCase,
  showActiveBadge = false,
  showArchivedBadge = true
}: TrackedCaseOperationalBadgesProps) {
  const archived = isTrackedCaseArchived(trackedCase);
  const followUpEnabled = isTrackedCaseFollowUpEnabled(trackedCase);

  return (
    <>
      {showArchivedBadge && archived ? <Badge tone="neutral">Archivado</Badge> : null}
      {!followUpEnabled ? <Badge tone="warning">Seguimiento detenido</Badge> : null}
      {showActiveBadge && !archived ? <Badge tone="success">Activo</Badge> : null}
    </>
  );
}
