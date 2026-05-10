import { PriorityBadge } from "@/components/shared/PriorityBadge";
import { StatusBadge } from "@/components/shared/StatusBadge";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { formatDateTime } from "@/lib/formatters";
import { describeLatestActivity } from "@/lib/legal-date";
import type { CaseDetail } from "@/types/domain";

import { MetadataRow } from "./MetadataRow";

interface CaseOverviewCardProps {
  trackedCase: CaseDetail;
}

export function CaseOverviewCard({ trackedCase }: CaseOverviewCardProps) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>Overview</CardTitle>
        <CardDescription>Lectura rápida de estado, prioridad y contexto procesal.</CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="flex flex-wrap gap-2">
          <StatusBadge status={trackedCase.internalStatus} />
          <PriorityBadge priority={trackedCase.priority} />
          {trackedCase.tags.map((tag) => (
            <Badge key={tag} tone="neutral">
              {tag}
            </Badge>
          ))}
        </div>
        <dl className="grid gap-3">
          <MetadataRow label="Materia" value={trackedCase.subjectMatter ?? "Sin dato"} />
          <MetadataRow label="Instancia" value={trackedCase.instanceLevel ?? "Sin dato"} />
          <MetadataRow
            label="Estado oficial"
            value={trackedCase.proceduralStatus ?? "Sin dato"}
          />
          <MetadataRow
            label="Estado interpretado"
            value={trackedCase.interpretedProceduralStatus ?? "Sin interpretación"}
          />
          <MetadataRow
            label="Última actuación relevante"
            value={
              trackedCase.latestRelevantMovement
                ? `${trackedCase.latestRelevantMovement.title} · ${describeLatestActivity(
                    trackedCase.latestRelevantMovement
                  ).replace(/^Actuación del\s+/i, "")}`
                : "Sin actuación relevante"
            }
          />
          <MetadataRow label="Seguimiento desde" value={formatDateTime(trackedCase.trackedSince)} />
          <MetadataRow
            label="Última revisión"
            value={formatDateTime(trackedCase.lastReviewedAt)}
          />
        </dl>
      </CardContent>
    </Card>
  );
}
