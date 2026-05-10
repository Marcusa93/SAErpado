import { useQuery } from "@tanstack/react-query";

import { useAuth } from "@/app/providers/AuthProvider";
import { getLatestBulkSyncDigest } from "@/services/api/bulk-sync-digest";

interface UseLatestBulkSyncDigestOptions {
  refetchInterval?: number;
}

export function useLatestBulkSyncDigest(
  options: UseLatestBulkSyncDigestOptions = {}
) {
  const { loading, isAuthenticated, session } = useAuth();
  const queryScope = isAuthenticated ? session?.user.id ?? "live" : "demo";

  return useQuery({
    queryKey: ["bulk-sync-digest", "latest", queryScope],
    queryFn: getLatestBulkSyncDigest,
    enabled: !loading,
    staleTime: 15_000,
    refetchInterval: options.refetchInterval
  });
}
