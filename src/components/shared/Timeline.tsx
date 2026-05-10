import { Clock3 } from "lucide-react";
import type { ReactNode } from "react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { formatDateTime } from "@/lib/formatters";

export interface TimelineItem {
  id: string;
  date: string;
  kind: string;
  title: string;
  description?: string;
  badge?: ReactNode;
  meta?: ReactNode;
  actions?: ReactNode;
}

interface TimelineProps {
  items: TimelineItem[];
}

export function Timeline({ items }: TimelineProps) {
  return (
    <div className="space-y-4">
      {items.map((item) => (
        <Card key={item.id}>
          <CardContent className="flex gap-4 pt-6">
            <div className="flex flex-col items-center">
              <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-primary/14 text-primary">
                <Clock3 className="h-5 w-5" />
              </div>
              <div className="mt-3 h-full w-px bg-border" />
            </div>
            <div className="flex-1 space-y-3">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="space-y-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge tone="primary">{item.kind}</Badge>
                    {item.badge}
                  </div>
                  <h4 className="text-xl">{item.title}</h4>
                  <p className="text-sm text-muted">{formatDateTime(item.date)}</p>
                </div>
                {item.actions ?? (
                  <Button variant="ghost" size="sm">
                    Ver detalle
                  </Button>
                )}
              </div>
              {item.description ? (
                <p className="max-w-3xl text-sm leading-6 text-muted">{item.description}</p>
              ) : null}
              {item.meta ? <div className="text-sm text-muted">{item.meta}</div> : null}
            </div>
          </CardContent>
        </Card>
      ))}
    </div>
  );
}
