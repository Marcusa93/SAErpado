import { useQuery } from "@tanstack/react-query";

import { useAuth } from "@/app/providers/AuthProvider";
import {
  getPendingMovementsInbox,
  type PendingMovementsInboxFiltersInput
} from "@/services/api/review-queue";

export function usePendingMovementsInbox(
  filters: PendingMovementsInboxFiltersInput = {}
) {
  const { loading, isAuthenticated, session } = useAuth();

  return useQuery({
    queryKey: [
      "pending-movements-inbox",
      isAuthenticated ? session?.user.id ?? "live" : "demo",
      filters
    ],
    queryFn: () => getPendingMovementsInbox(filters),
    enabled: !loading
  });
}
