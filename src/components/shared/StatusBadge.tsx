import { Badge } from "@/components/ui/badge";
import { CASE_STATUS_LABELS } from "@/lib/constants";
import type { CaseInternalStatus } from "@/types/domain";

const toneMap = {
  activo: "success",
  en_seguimiento: "primary",
  pendiente_revision: "warning",
  cerrado: "neutral",
  archivado: "neutral"
} as const;

interface StatusBadgeProps {
  status: CaseInternalStatus;
}

export function StatusBadge({ status }: StatusBadgeProps) {
  return (
    <Badge tone={toneMap[status]}>
      {CASE_STATUS_LABELS[status]}
    </Badge>
  );
}
