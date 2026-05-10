import { useQuery } from "@tanstack/react-query";

import { useAuth } from "@/app/providers/AuthProvider";
import { getTasks } from "@/services/api/tasks";

export function useTasks() {
  const { loading, isAuthenticated, session } = useAuth();

  return useQuery({
    queryKey: ["tasks", isAuthenticated ? session?.user.id ?? "live" : "demo"],
    queryFn: getTasks,
    enabled: !loading
  });
}
