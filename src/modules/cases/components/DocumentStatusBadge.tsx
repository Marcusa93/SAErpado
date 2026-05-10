import { Badge } from "@/components/ui/badge";
import type { CaseDocument } from "@/types/domain";

const STATUS_LABELS: Record<CaseDocument["downloadStatus"], string> = {
  pending: "Pendiente",
  available_remote: "Remoto",
  cached: "Cacheado",
  error: "Error"
};

const STATUS_TONES: Record<
  CaseDocument["downloadStatus"],
  "neutral" | "primary" | "success" | "warning" | "destructive"
> = {
  pending: "warning",
  available_remote: "primary",
  cached: "success",
  error: "destructive"
};

interface DocumentStatusBadgeProps {
  status: CaseDocument["downloadStatus"];
}

export function DocumentStatusBadge({ status }: DocumentStatusBadgeProps) {
  return <Badge tone={STATUS_TONES[status]}>{STATUS_LABELS[status]}</Badge>;
}
