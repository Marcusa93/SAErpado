import { useQuery } from "@tanstack/react-query";

import { useAuth } from "@/app/providers/AuthProvider";
import { getDashboardSnapshot } from "@/services/api/dashboard";

export function useDashboard() {
  const { loading, isAuthenticated, session } = useAuth();

  return useQuery({
    queryKey: ["dashboard", isAuthenticated ? session?.user.id ?? "live" : "demo"],
    queryFn: getDashboardSnapshot,
    enabled: !loading
  });
}
