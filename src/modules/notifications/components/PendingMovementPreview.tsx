import { Link } from "react-router-dom";

import { DetailPanel } from "@/components/shared/DetailPanel";
import { PriorityBadge } from "@/components/shared/PriorityBadge";
import { StatusBadge } from "@/components/shared/StatusBadge";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { formatDateTime, formatRelativeTime } from "@/lib/formatters";
import { MOVEMENT_AUTO_TAG_LABELS } from "@/lib/constants";
import { describeMovementDate } from "@/lib/legal-date";
import type { PendingMovementInboxItem } from "@/types/domain";

interface PendingMovementPreviewProps {
  item?: PendingMovementInboxItem;
  onMarkReviewed?: (movementId: string) => void;
  onMarkCaseReviewed?: (trackedCaseId: string) => void;
  isReviewingMovement?: boolean;
  isReviewingCase?: boolean;
  pendingCountForCase?: number;
}

export function PendingMovementPreview({
  item,
  onMarkReviewed,
  onMarkCaseReviewed,
  isReviewingMovement = false,
  isReviewingCase = false,
  pendingCountForCase = 0
}: PendingMovementPreviewProps) {
  if (!item) {
    return (
      <DetailPanel
        title="Seleccioná una novedad SAE"
        description="La preview te deja revisar rápido la actuación, su expediente y las acciones de triage."
      >
        <p className="text-sm text-muted">
          Elegí una actuación pendiente para marcarla revisada o saltar directo a la ficha del expediente.
        </p>
      </DetailPanel>
    );
  }

  return (
    <DetailPanel
      title={item.title}
      description={`Importada ${formatDateTime(item.detectedAt)} · ${formatRelativeTime(item.detectedAt)}`}
    >
      <div className="space-y-5">
        <div className="flex flex-wrap gap-2">
          <Badge tone={item.isNew ? "primary" : "warning"}>
            {item.isNew ? "Nuevo" : "Pendiente"}
          </Badge>
          {item.autoTags.map((tag) => (
            <Badge key={tag} tone="neutral">
              {MOVEMENT_AUTO_TAG_LABELS[tag]}
            </Badge>
          ))}
          <PriorityBadge priority={item.trackedCase?.priority ?? "media"} />
          <StatusBadge status={item.trackedCase?.internalStatus ?? "activo"} />
        </div>

        <div className="grid gap-3 md:grid-cols-2">
          <div className="rounded-lg border border-border bg-surface-strong p-4">
            <p className="text-xs font-semibold uppercase tracking-[0.16em] text-primary">
              Fecha de actuación
            </p>
            <p className="mt-2 text-sm">{describeMovementDate(item.dateInfo, item.movementDate)}</p>
          </div>
          <div className="rounded-lg border border-border bg-surface-strong p-4">
            <p className="text-xs font-semibold uppercase tracking-[0.16em] text-primary">
              Fecha de importación
            </p>
            <p className="mt-2 text-sm">{formatDateTime(item.detectedAt)}</p>
          </div>
        </div>

        {item.body ? <p className="text-sm leading-7 text-muted">{item.body}</p> : null}

        <div className="rounded-lg border border-border bg-surface-strong p-4">
          <p className="text-xs font-semibold uppercase tracking-[0.16em] text-primary">
            Expediente relacionado
          </p>
          <h4 className="mt-2 text-lg">{item.trackedCase?.caseNumber}</h4>
          <p className="mt-1 text-sm text-muted">{item.trackedCase?.caption}</p>
          <p className="mt-2 text-sm text-muted">
            {item.trackedCase?.court} · {item.trackedCase?.jurisdiction}
          </p>
          <p className="mt-2 text-xs text-muted">
            {pendingCountForCase} pendiente{pendingCountForCase === 1 ? "" : "s"} en este expediente
          </p>
        </div>

        <div className="flex flex-wrap gap-3">
          <Button
            variant="secondary"
            onClick={() => {
              if (item && onMarkReviewed) {
                onMarkReviewed(item.id);
              }
            }}
            disabled={isReviewingMovement}
          >
            {isReviewingMovement ? "Marcando..." : "Marcar revisada"}
          </Button>
          <Button
            variant="secondary"
            onClick={() => {
              if (item.trackedCase && onMarkCaseReviewed) {
                onMarkCaseReviewed(item.trackedCase.id);
              }
            }}
            disabled={!item.trackedCase || isReviewingCase}
          >
            {isReviewingCase ? "Marcando..." : "Marcar todas las de este expediente"}
          </Button>
          {item.trackedCase ? (
            <Button asChild>
              <Link to={`/expedientes/${item.trackedCase.id}`}>Abrir expediente</Link>
            </Button>
          ) : null}
        </div>

        <div className="flex flex-wrap gap-2">
          <span className="rounded-full bg-surface-muted px-3 py-1 text-xs text-muted">
            {item.movementType ?? "acto procesal"}
          </span>
          {item.importSyncLogId ? (
            <span className="rounded-full bg-surface-muted px-3 py-1 text-xs text-muted">
              sync {item.importSyncLogId.slice(0, 8)}
            </span>
          ) : null}
        </div>
      </div>
    </DetailPanel>
  );
}
