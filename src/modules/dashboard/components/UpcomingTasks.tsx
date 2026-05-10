import { Link } from "react-router-dom";

import { PriorityBadge } from "@/components/shared/PriorityBadge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { formatDateTime } from "@/lib/formatters";
import type { CaseTask, TrackedCase } from "@/types/domain";

interface UpcomingTasksProps {
  tasks: Array<CaseTask & { trackedCase?: TrackedCase }>;
}

export function UpcomingTasks({ tasks }: UpcomingTasksProps) {
  return (
    <Card className="h-full overflow-hidden border-border-strong">
      <CardHeader className="flex-row items-end justify-between">
        <div>
          <CardTitle>Tareas próximas</CardTitle>
          <CardDescription>Solo lo que ya conviene ejecutar o no perder de vista.</CardDescription>
        </div>
        <Button asChild variant="ghost" size="sm">
          <Link to="/tareas">Ver todo</Link>
        </Button>
      </CardHeader>
      <CardContent className="space-y-3">
        {tasks.map((task) => (
          <div key={task.id} className="rounded-xl border border-border bg-surface-strong px-4 py-3">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <PriorityBadge priority={task.priority} />
                <h4 className="mt-2.5 line-clamp-2 text-sm font-semibold leading-5">{task.title}</h4>
                <p className="mt-1 line-clamp-1 text-sm text-muted">
                  {task.trackedCase?.caseNumber} · {task.trackedCase?.caption}
                </p>
                {task.relatedMovementTitle ? (
                  <p className="mt-1 line-clamp-1 text-xs text-primary">
                    Desde actuación: {task.relatedMovementTitle}
                  </p>
                ) : null}
              </div>
              <p className="text-sm text-muted">{formatDateTime(task.dueAt)}</p>
            </div>
          </div>
        ))}
      </CardContent>
    </Card>
  );
}
