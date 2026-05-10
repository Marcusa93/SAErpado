import { cn } from "@/lib/utils";
import { describeNotificationDate } from "@/lib/legal-date";
import type { CaseNotification, TrackedCase } from "@/types/domain";

interface NotificationListItem extends CaseNotification {
  trackedCase?: TrackedCase;
}

interface NotificationListProps {
  items: NotificationListItem[];
  selectedId?: string;
  onSelect: (notificationId: string) => void;
}

export function NotificationList({
  items,
  selectedId,
  onSelect
}: NotificationListProps) {
  return (
    <div className="space-y-3">
      {items.map((item) => (
        <button
          key={item.id}
          className={cn(
            "panel-surface w-full rounded-xl p-4 text-left transition",
            selectedId === item.id ? "ring-2 ring-primary/25" : "hover:border-border-strong"
          )}
          onClick={() => {
            onSelect(item.id);
          }}
          type="button"
        >
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.18em] text-primary">
                {item.notificationType ?? "Notificación"}
              </p>
              <h3 className="mt-2 text-lg">{item.subject}</h3>
            </div>
            <span className="text-xs text-muted">
              {describeNotificationDate(item.dateInfo, item.notificationDate)}
            </span>
          </div>
          <p className="mt-3 line-clamp-2 text-sm leading-6 text-muted">{item.body}</p>
          <p className="mt-3 text-xs text-muted">
            {item.trackedCase?.caseNumber} · {item.trackedCase?.caption}
          </p>
        </button>
      ))}
    </div>
  );
}
