import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import type { CaseTask } from "@/types/domain";

interface TaskBoardProps {
  tasks: CaseTask[];
}

export function TaskBoard({ tasks }: TaskBoardProps) {
  const buckets = {
    pendiente: tasks.filter((task) => task.status === "pendiente").length,
    en_progreso: tasks.filter((task) => task.status === "en_progreso").length,
    completada: tasks.filter((task) => task.status === "completada").length
  };

  return (
    <div className="grid gap-4 md:grid-cols-3">
      {Object.entries(buckets).map(([key, value]) => (
        <Card key={key}>
          <CardHeader>
            <CardTitle>{key.replace("_", " ")}</CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-4xl font-semibold">{value}</p>
          </CardContent>
        </Card>
      ))}
    </div>
  );
}
