import type { LucideIcon } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";

interface EmptyStateSectionProps {
  icon: LucideIcon;
  title: string;
  description: string;
  actionLabel?: string;
  onAction?: () => void;
  actionDisabled?: boolean;
}

export function EmptyStateSection({
  icon: Icon,
  title,
  description,
  actionLabel,
  onAction,
  actionDisabled = false
}: EmptyStateSectionProps) {
  return (
    <Card>
      <CardContent className="flex flex-col items-center justify-center gap-2.5 py-7 text-center">
        <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-surface-muted text-primary">
          <Icon className="h-5 w-5" />
        </div>
        <div className="space-y-1.5">
          <h3 className="text-base">{title}</h3>
          <p className="max-w-md text-sm leading-5 text-muted">{description}</p>
        </div>
        {actionLabel && onAction ? (
          <Button variant="secondary" size="sm" onClick={onAction} disabled={actionDisabled}>
            {actionLabel}
          </Button>
        ) : null}
      </CardContent>
    </Card>
  );
}
