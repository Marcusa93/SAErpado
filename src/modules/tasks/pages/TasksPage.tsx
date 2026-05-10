import { ListTodo } from "lucide-react";

import { useAuth } from "@/app/providers/AuthProvider";
import { EmptyState } from "@/components/shared/EmptyState";
import { useTasks } from "@/hooks/useTasks";

import { TaskBoard } from "../components/TaskBoard";
import { TaskFilters } from "../components/TaskFilters";
import { TaskList } from "../components/TaskList";

export function TasksPage() {
  const { isAuthenticated } = useAuth();
  const { data: tasks = [], isLoading } = useTasks();

  return (
    <div className="space-y-6">
      <TaskFilters summary={`${tasks.length} tareas activas vinculadas a expedientes en seguimiento.`} />
      {isLoading ? (
        <EmptyState
          icon={ListTodo}
          title="Cargando tareas"
          description="Preparando los pendientes operativos de esta sesión."
        />
      ) : tasks.length ? (
        <>
          <TaskBoard tasks={tasks} />
          <TaskList tasks={tasks} />
        </>
      ) : (
        <EmptyState
          icon={ListTodo}
          title="No hay tareas para mostrar"
          description={
            isAuthenticated
              ? "Cuando crees tareas desde expedientes o actuaciones, van a aparecer acá."
              : "Iniciá sesión o creá tareas para empezar a trabajar desde esta vista."
          }
        />
      )}
    </div>
  );
}
