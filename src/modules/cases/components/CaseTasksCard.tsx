import { CalendarClock, CircleCheckBig, LoaderCircle } from "lucide-react";

import { PriorityBadge } from "@/components/shared/PriorityBadge";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { formatDateTime } from "@/lib/formatters";
import type { CaseTask } from "@/types/domain";

import { EmptyStateSection } from "./EmptyStateSection";

interface CaseTasksCardProps {
  tasks: CaseTask[];
  variant?: "sidebar" | "full";
}

const taskStatusTone = {
  pendiente: "warning",
  en_progreso: "primary",
  completada: "success",
  cancelada: "destructive"
} as const;

export function CaseTasksCard({
  tasks,
  variant = "sidebar"
}: CaseTasksCardProps) {
  if (!tasks.length) {
    return (
      <EmptyStateSection
        icon={CalendarClock}
        title="Sin tareas abiertas"
        description="Todavía no hay trabajo manual vinculado a este expediente."
      />
    );
  }

  const items = variant === "sidebar" ? tasks.slice(0, 3) : tasks;

  return (
    <Card>
      <CardHeader>
        <CardTitle>Tareas</CardTitle>
        <CardDescription>
          {variant === "sidebar"
            ? "Pendientes visibles sin salir del expediente."
            : "Trabajo manual vinculado a la estrategia del caso."}
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-3">
        {items.map((task) => (
          <article
            key={task.id}
            className="rounded-lg border border-border bg-surface-strong p-4"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="space-y-3">
                <div className="flex flex-wrap gap-2">
                  <PriorityBadge priority={task.priority} />
                  <Badge tone={taskStatusTone[task.status]}>{task.status}</Badge>
                </div>
                <div>
                  <h4 className="text-base">{task.title}</h4>
                  {task.description ? (
                    <p className="mt-2 text-sm leading-6 text-muted">{task.description}</p>
                  ) : null}
                  {task.relatedMovementTitle ? (
                    <p className="mt-2 text-xs text-primary">
                      Vinculada a actuación: {task.relatedMovementTitle}
                    </p>
                  ) : null}
                </div>
              </div>
              <div className="flex shrink-0 items-center gap-2 text-muted">
                {task.status === "completada" ? (
                  <CircleCheckBig className="h-4 w-4" />
                ) : (
                  <LoaderCircle className="h-4 w-4" />
                )}
              </div>
            </div>
            <div className="mt-3 flex flex-wrap gap-2 text-xs text-muted">
              <span className="rounded-full bg-surface-muted px-3 py-1">
                Objetivo {formatDateTime(task.dueAt)}
              </span>
              {task.assignedTo ? (
                <span className="rounded-full bg-surface-muted px-3 py-1">
                  Asignada a {task.assignedTo}
                </span>
              ) : null}
            </div>
          </article>
        ))}
      </CardContent>
    </Card>
  );
}
