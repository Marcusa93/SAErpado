import { Link } from "react-router-dom";

import { DetailPanel } from "@/components/shared/DetailPanel";
import { PriorityBadge } from "@/components/shared/PriorityBadge";
import { StatusBadge } from "@/components/shared/StatusBadge";
import { Button } from "@/components/ui/button";
import { describeNotificationDate } from "@/lib/legal-date";
import type { CaseNotification, TrackedCase } from "@/types/domain";

interface NotificationPreviewProps {
  item?: CaseNotification & { trackedCase?: TrackedCase };
}

export function NotificationPreview({ item }: NotificationPreviewProps) {
  if (!item) {
    return (
      <DetailPanel
        title="Seleccioná una novedad"
        description="La preview muestra el contenido, el expediente y las acciones rápidas."
      >
        <p className="text-sm text-muted">Elegí una notificación de la lista para empezar el triage.</p>
      </DetailPanel>
    );
  }

  return (
    <DetailPanel
      title={item.subject}
      description={describeNotificationDate(item.dateInfo, item.notificationDate)}
    >
      <div className="space-y-4">
        <div className="flex flex-wrap gap-2">
          <StatusBadge status={item.trackedCase?.internalStatus ?? "activo"} />
          <PriorityBadge priority={item.trackedCase?.priority ?? "media"} />
        </div>
        <p className="text-sm leading-7 text-muted">{item.body}</p>
        <div className="rounded-lg border border-border bg-surface-strong p-4">
          <p className="text-xs font-semibold uppercase tracking-[0.16em] text-primary">
            Expediente relacionado
          </p>
          <h4 className="mt-2 text-lg">{item.trackedCase?.caseNumber}</h4>
          <p className="mt-1 text-sm text-muted">{item.trackedCase?.caption}</p>
        </div>
        <div className="flex flex-wrap gap-3">
          <Button variant="secondary">Marcar revisada</Button>
          <Button variant="secondary">Crear tarea</Button>
          {item.trackedCase ? (
            <Button asChild>
              <Link to={`/expedientes/${item.trackedCase.id}`}>Ir al expediente</Link>
            </Button>
          ) : null}
        </div>
      </div>
    </DetailPanel>
  );
}
