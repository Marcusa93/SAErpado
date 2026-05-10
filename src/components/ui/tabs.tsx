import * as TabsPrimitive from "@radix-ui/react-tabs";

import { cn } from "@/lib/utils";

export const Tabs = TabsPrimitive.Root;

export function TabsList({
  className,
  ...props
}: TabsPrimitive.TabsListProps) {
  return (
    <TabsPrimitive.List
      className={cn(
        "no-scrollbar inline-flex max-w-full rounded-lg border border-border bg-surface-muted/90 p-1.5 shadow-[inset_0_1px_0_rgba(255,255,255,0.35)]",
        className
      )}
      {...props}
    />
  );
}

export function TabsTrigger({
  className,
  ...props
}: TabsPrimitive.TabsTriggerProps) {
  return (
    <TabsPrimitive.Trigger
      className={cn(
        "focus-ring rounded-lg px-4 py-2.5 text-sm font-medium text-muted transition-all duration-200 hover:text-foreground data-[state=active]:-translate-y-0.5 data-[state=active]:bg-surface-strong data-[state=active]:text-foreground data-[state=active]:shadow-[0_10px_24px_rgba(7,19,33,0.08)]",
        className
      )}
      {...props}
    />
  );
}

export function TabsContent({
  className,
  ...props
}: TabsPrimitive.TabsContentProps) {
  return <TabsPrimitive.Content className={cn("outline-none", className)} {...props} />;
}
