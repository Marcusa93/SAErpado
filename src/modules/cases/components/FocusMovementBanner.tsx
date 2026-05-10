import { ArrowDownToLine } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import type { TimelineItem } from "@/types/domain";
import { MOVEMENT_TYPE_LABELS, SUGGESTED_WORKFLOW_LABELS } from "@/lib/movement-classification";

interface FocusMovementBannerProps {
  item: TimelineItem;
  onJump?: () => void;
}

export function FocusMovementBanner({
  item,
  onJump
}: FocusMovementBannerProps) {
  return (
    <div className="rounded-xl border border-primary/20 bg-primary/8 px-4 py-3">
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="space-y-2">
          <div className="flex flex-wrap items-center gap-1.5">
            <Badge tone="primary" className="px-2 py-0.5 text-[10px]">
              Foco IA
            </Badge>
            {item.movementType ? (
              <Badge tone="neutral" className="px-2 py-0.5 text-[10px]">
                {MOVEMENT_TYPE_LABELS[item.movementType]}
              </Badge>
            ) : null}
            {item.suggestedWorkflow ? (
              <Badge tone="success" className="px-2 py-0.5 text-[10px]">
                {SUGGESTED_WORKFLOW_LABELS[item.suggestedWorkflow]}
              </Badge>
            ) : null}
          </div>
          <div>
            <h3 className="text-base font-semibold text-foreground">{item.title}</h3>
            <p className="mt-0.5 text-sm leading-5 text-muted">
              Actuación que hoy organiza la lectura operativa del expediente.
            </p>
          </div>
        </div>

        {onJump ? (
          <Button variant="surface" size="sm" className="h-auto min-h-8 px-3 py-1.5 text-xs" onClick={onJump}>
            <ArrowDownToLine className="h-4 w-4" />
            Ir a la actuación foco
          </Button>
        ) : null}
      </div>
    </div>
  );
}
