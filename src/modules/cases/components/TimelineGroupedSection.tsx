import { useEffect, useState } from "react";
import { ChevronDown, ChevronUp, Layers3 } from "lucide-react";
import type { ReactNode } from "react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";

import type { IntelligentTimelineGroupEntry } from "../lib/buildIntelligentTimeline";
import { getTimelineGroupDateLabel } from "../lib/timelineDate";

interface TimelineGroupedSectionProps {
  group: IntelligentTimelineGroupEntry;
  renderItem: (itemId: string, index: number, isLast: boolean) => ReactNode;
  highlightedItemId?: string;
}

export function TimelineGroupedSection({
  group,
  renderItem,
  highlightedItemId
}: TimelineGroupedSectionProps) {
  const [expanded, setExpanded] = useState(() =>
    Boolean(highlightedItemId && group.items.some((item) => item.id === highlightedItemId))
  );

  useEffect(() => {
    if (highlightedItemId && group.items.some((item) => item.id === highlightedItemId)) {
      setExpanded(true);
    }
  }, [group.items, highlightedItemId]);

  return (
    <section className="rounded-xl border border-border bg-surface px-4 py-3">
      <div className="flex flex-col gap-2.5 lg:flex-row lg:items-center lg:justify-between">
        <div className="space-y-1.5">
          <div className="flex flex-wrap items-center gap-1.5">
            <Badge tone="neutral" className="px-2 py-0.5 text-[10px]">
              Administrativas
            </Badge>
            <Badge tone="neutral" className="px-2 py-0.5 text-[10px]">
              {group.count} movimientos
            </Badge>
          </div>
          <div>
            <h4 className="text-sm font-semibold text-foreground">{group.title}</h4>
            <p className="mt-0.5 text-sm leading-5 text-muted">
              {group.summary} · {getTimelineGroupDateLabel(group)}
            </p>
          </div>
        </div>

        <Button
          variant="ghost"
          size="sm"
          className="h-auto min-h-8 px-3 py-1.5 text-xs"
          onClick={() => {
            setExpanded((currentValue) => !currentValue);
          }}
        >
          <Layers3 className="h-4 w-4" />
          {expanded ? "Ocultar detalle" : "Ver detalle"}
          {expanded ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
        </Button>
      </div>

      {expanded ? (
        <div className="mt-3 space-y-3 border-t border-border/70 pt-3">
          {group.items.map((item, index) => renderItem(item.id, index, index === group.items.length - 1))}
        </div>
      ) : null}
    </section>
  );
}
