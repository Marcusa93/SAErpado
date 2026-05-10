import type { QueryClient } from "@tanstack/react-query";

export function invalidateBulkSyncQueries(queryClient: QueryClient, queryScope: string) {
  return Promise.all([
    queryClient.invalidateQueries({ queryKey: ["cases"] }),
    queryClient.invalidateQueries({ queryKey: ["case-detail"] }),
    queryClient.invalidateQueries({ queryKey: ["dashboard", queryScope] }),
    queryClient.invalidateQueries({ queryKey: ["inactive-cases", queryScope] }),
    queryClient.invalidateQueries({ queryKey: ["tasks", queryScope] }),
    queryClient.invalidateQueries({ queryKey: ["recent-sync-logs"] }),
    queryClient.invalidateQueries({ queryKey: ["pending-movements-inbox"] }),
    queryClient.invalidateQueries({ queryKey: ["operational-inbox"] }),
    queryClient.invalidateQueries({ queryKey: ["integration-accounts", queryScope] }),
    queryClient.invalidateQueries({ queryKey: ["bulk-sync-run", "latest", queryScope] }),
    queryClient.invalidateQueries({ queryKey: ["bulk-sync-digest", "latest", queryScope] })
  ]);
}
