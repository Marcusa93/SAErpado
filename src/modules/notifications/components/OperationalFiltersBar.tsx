import { Button } from "@/components/ui/button";

import type { OperationalInboxFilter } from "../lib/buildOperationalInbox";

interface OperationalFiltersBarProps {
  value: OperationalInboxFilter;
  onValueChange: (value: OperationalInboxFilter) => void;
  counts: {
    urgent: number;
    important: number;
    informative: number;
  };
  compact?: boolean;
}

const tabs: Array<{
  value: OperationalInboxFilter;
  label: string;
}> = [
  { value: "all", label: "Todos" },
  { value: "urgent", label: "Urgentes" },
  { value: "important", label: "Importantes" },
  { value: "informative", label: "Seguimiento" }
];

export function OperationalFiltersBar({
  value,
  onValueChange,
  counts,
  compact = false
}: OperationalFiltersBarProps) {
  const labelWithCount = (tabValue: OperationalInboxFilter, label: string) => {
    if (tabValue === "all") {
      const total = counts.urgent + counts.important + counts.informative;
      return `${label}${total > 0 ? ` (${total})` : ""}`;
    }

    const tabCount = counts[tabValue];
    return `${label}${tabCount > 0 ? ` (${tabCount})` : ""}`;
  };

  return (
    <div
      className={
        compact
          ? "no-scrollbar flex gap-1.5 overflow-x-auto pb-1"
          : "no-scrollbar flex gap-1.5 overflow-x-auto"
      }
    >
      {tabs.map((tab) => (
        <Button
          key={tab.value}
          variant={value === tab.value ? "secondary" : "ghost"}
          size="sm"
          className="whitespace-nowrap rounded-full px-3 text-xs"
          onClick={() => {
            onValueChange(tab.value);
          }}
        >
          {labelWithCount(tab.value, tab.label)}
        </Button>
      ))}
    </div>
  );
}
