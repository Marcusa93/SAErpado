import { cn } from "@/lib/utils";
import { formatDateTime, formatRelativeTime } from "@/lib/formatters";
import { Badge } from "@/components/ui/badge";
import { PriorityBadge } from "@/components/shared/PriorityBadge";
import { StatusBadge } from "@/components/shared/StatusBadge";
import { MOVEMENT_AUTO_TAG_LABELS } from "@/lib/constants";
import { describeMovementDate } from "@/lib/legal-date";
import type { PendingMovementInboxItem } from "@/types/domain";

interface PendingMovementListProps {
  items: PendingMovementInboxItem[];
  selectedId?: string;
  onSelect: (movementId: string) => void;
}

export function PendingMovementList({
  items,
  selectedId,
  onSelect
}: PendingMovementListProps) {
  return (
    <div className="space-y-3">
      {items.map((item) => (
        <button
          key={item.id}
          className={cn(
            "panel-surface w-full rounded-xl p-4 text-left transition",
            selectedId === item.id ? "ring-2 ring-warning/30" : "hover:border-border-strong"
          )}
          onClick={() => {
            onSelect(item.id);
          }}
          type="button"
        >
          <div className="flex items-start justify-between gap-3">
            <div className="space-y-3">
              <div className="flex flex-wrap items-center gap-2">
                <Badge tone={item.isNew ? "primary" : "warning"}>
                  {item.isNew ? "Nuevo" : "Pendiente"}
                </Badge>
                <PriorityBadge priority={item.trackedCase?.priority ?? "media"} />
                <StatusBadge status={item.trackedCase?.internalStatus ?? "activo"} />
              </div>
              <div>
                <h3 className="text-lg">{item.title}</h3>
                <p className="mt-1 text-sm text-muted">
                  {item.trackedCase?.caseNumber} · {item.trackedCase?.caption}
                </p>
                <p className="mt-1 text-xs text-muted">
                  {item.trackedCase?.court ?? "Sin tribunal"}
                </p>
              </div>
            </div>
            <div className="text-right text-xs text-muted">
              <p>Importada {formatDateTime(item.detectedAt)}</p>
              <p className="mt-1">{formatRelativeTime(item.detectedAt)}</p>
            </div>
          </div>

          {item.body ? (
            <p className="mt-3 line-clamp-2 text-sm leading-6 text-muted">{item.body}</p>
          ) : null}

          <div className="mt-4 flex flex-wrap gap-2 text-xs text-muted">
            {item.autoTags.map((tag) => (
              <span key={tag} className="rounded-full bg-primary/10 px-3 py-1 text-primary">
                {MOVEMENT_AUTO_TAG_LABELS[tag]}
              </span>
            ))}
            <span className="rounded-full bg-surface-muted px-3 py-1">
              {describeMovementDate(item.dateInfo, item.movementDate)}
            </span>
            <span className="rounded-full bg-surface-muted px-3 py-1">
              {item.movementType ?? "acto procesal"}
            </span>
            {item.importSyncLogId ? (
              <span className="rounded-full bg-surface-muted px-3 py-1">con trazabilidad</span>
            ) : null}
          </div>
        </button>
      ))}
    </div>
  );
}
