import { PriorityBadge } from "@/components/shared/PriorityBadge";
import { DataTable } from "@/components/shared/DataTable";
import { formatDateTime } from "@/lib/formatters";
import type { CaseTask, TrackedCase } from "@/types/domain";

interface TaskListProps {
  tasks: Array<CaseTask & { trackedCase?: TrackedCase }>;
}

export function TaskList({ tasks }: TaskListProps) {
  return (
    <DataTable
      columns={[
        {
          key: "title",
          header: "Tarea",
          render: (task) => (
            <div>
              <p className="font-medium">{task.title}</p>
              <p className="mt-1 text-xs text-muted">{task.description}</p>
              {task.relatedMovementTitle ? (
                <p className="mt-1 text-xs text-primary">
                  Desde actuación: {task.relatedMovementTitle}
                </p>
              ) : null}
            </div>
          )
        },
        {
          key: "case",
          header: "Expediente",
          render: (task) => (
            <div>
              <p className="font-medium">{task.trackedCase?.caseNumber}</p>
              <p className="text-xs text-muted">{task.trackedCase?.caption}</p>
            </div>
          )
        },
        {
          key: "status",
          header: "Estado",
          render: (task) => task.status
        },
        {
          key: "priority",
          header: "Prioridad",
          render: (task) => <PriorityBadge priority={task.priority} />
        },
        {
          key: "dueAt",
          header: "Fecha objetivo",
          render: (task) => formatDateTime(task.dueAt)
        }
      ]}
      rows={tasks}
      getRowKey={(task) => task.id}
    />
  );
}
