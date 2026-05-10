import { TabsList, TabsTrigger } from "@/components/ui/tabs";
import { cn } from "@/lib/utils";

interface ActivityTabItem {
  value: string;
  label: string;
  count?: number;
}

interface ActivityTabsProps {
  items: ActivityTabItem[];
  className?: string;
}

export function ActivityTabs({ items, className }: ActivityTabsProps) {
  return (
    <TabsList
      className={cn(
        "no-scrollbar flex h-auto w-full flex-wrap gap-1.5 overflow-x-auto rounded-xl border border-border bg-surface-strong p-1.5 sm:flex-nowrap",
        className
      )}
    >
      {items.map((item) => (
        <TabsTrigger
          key={item.value}
          value={item.value}
          className="flex min-h-9 shrink-0 items-center gap-1.5 rounded-lg px-3 py-1.5 text-sm"
        >
          <span>{item.label}</span>
          {typeof item.count === "number" ? (
            <span className="rounded-full bg-surface-muted px-1.5 py-0.5 text-[10px] text-muted">
              {item.count}
            </span>
          ) : null}
        </TabsTrigger>
      ))}
    </TabsList>
  );
}
