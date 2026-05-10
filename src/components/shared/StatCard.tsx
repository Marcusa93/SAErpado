import type { LucideIcon } from "lucide-react";

import { Card, CardContent } from "@/components/ui/card";
import { cn } from "@/lib/utils";

interface StatCardProps {
  label: string;
  value: string | number;
  hint: string;
  icon: LucideIcon;
  accent?: "primary" | "accent" | "warning" | "destructive";
}

const accentClasses = {
  primary: "bg-primary/14 text-primary",
  accent: "bg-accent/14 text-accent",
  warning: "bg-warning/14 text-warning",
  destructive: "bg-destructive/14 text-destructive"
} as const;

export function StatCard({
  label,
  value,
  hint,
  icon: Icon,
  accent = "primary"
}: StatCardProps) {
  return (
    <Card className="h-full overflow-hidden">
      <CardContent className="flex h-full flex-col justify-between gap-6 pt-6">
        <div className="flex items-start justify-between gap-4">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-muted">
              {label}
            </p>
            <p className="mt-3 text-4xl font-semibold tracking-tight">{value}</p>
          </div>
          <div
            className={cn(
              "flex h-12 w-12 items-center justify-center rounded-lg",
              accentClasses[accent]
            )}
          >
            <Icon className="h-5 w-5" />
          </div>
        </div>
        <div className="border-t border-border pt-4">
          <p className="text-sm leading-6 text-muted">{hint}</p>
        </div>
      </CardContent>
    </Card>
  );
}
