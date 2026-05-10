import { Badge } from "@/components/ui/badge";
import { CASE_PRIORITY_LABELS } from "@/lib/constants";
import type { CasePriority } from "@/types/domain";

const toneMap = {
  baja: "neutral",
  media: "primary",
  alta: "warning",
  critica: "destructive"
} as const;

interface PriorityBadgeProps {
  priority: CasePriority;
}

export function PriorityBadge({ priority }: PriorityBadgeProps) {
  return (
    <Badge tone={toneMap[priority]}>
      {CASE_PRIORITY_LABELS[priority]}
    </Badge>
  );
}
