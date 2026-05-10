import { useQuery } from "@tanstack/react-query";

import { getBrowserWorkerHealth } from "@/services/api/browser-connector";

interface UseBrowserWorkerHealthOptions {
  enabled?: boolean;
}

export function useBrowserWorkerHealth(options: UseBrowserWorkerHealthOptions = {}) {
  return useQuery({
    queryKey: ["browser-worker-health"],
    queryFn: getBrowserWorkerHealth,
    staleTime: 5_000,
    refetchInterval: 15_000,
    refetchOnWindowFocus: true,
    enabled: options.enabled ?? true
  });
}
