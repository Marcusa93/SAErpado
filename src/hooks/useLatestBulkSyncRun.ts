import { useQuery } from "@tanstack/react-query";

import { useAuth } from "@/app/providers/AuthProvider";
import { getLatestBulkSyncRun } from "@/services/api/bulk-sync-runs";

interface UseLatestBulkSyncRunOptions {
  refetchInterval?: number;
}

export function useLatestBulkSyncRun(options: UseLatestBulkSyncRunOptions = {}) {
  const { loading, isAuthenticated, session } = useAuth();
  const queryScope = isAuthenticated ? session?.user.id ?? "live" : "demo";

  return useQuery({
    queryKey: ["bulk-sync-run", "latest", queryScope],
    queryFn: getLatestBulkSyncRun,
    enabled: !loading,
    staleTime: 15_000,
    refetchInterval: options.refetchInterval
  });
}
