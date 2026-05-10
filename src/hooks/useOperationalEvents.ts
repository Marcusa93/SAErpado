import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { useAuth } from "@/app/providers/AuthProvider";
import { invalidateBulkSyncQueries } from "@/lib/invalidateBulkSyncQueries";
import {
  convertOperationalEventToTask,
  dismissOperationalEvent,
  getOperationalEventMetrics,
  getOperationalInbox,
  markOperationalEventInReview,
  type OperationalInboxFiltersInput
} from "@/services/api/operational-events";
import type { CreateCaseTaskInput, OperationalEvent } from "@/types/domain";

export function useOperationalEvents(filters: OperationalInboxFiltersInput = {}) {
  const { loading, isAuthenticated, session } = useAuth();

  return useQuery({
    queryKey: [
      "operational-inbox",
      isAuthenticated ? session?.user.id ?? "live" : "demo",
      filters
    ],
    queryFn: () => getOperationalInbox(filters),
    enabled: !loading
  });
}

export function useOperationalEventMetrics(
  filters: Omit<OperationalInboxFiltersInput, "search" | "quickFilter"> = {}
) {
  const { loading, isAuthenticated, session } = useAuth();

  return useQuery({
    queryKey: [
      "operational-inbox-metrics",
      isAuthenticated ? session?.user.id ?? "live" : "demo",
      filters
    ],
    queryFn: () => getOperationalEventMetrics(filters),
    enabled: !loading
  });
}

function useOperationalEventMutation<TVariables, TResult>(
  mutationFn: (variables: TVariables) => Promise<TResult>
) {
  const queryClient = useQueryClient();
  const { isAuthenticated, session } = useAuth();
  const queryScope = isAuthenticated ? session?.user.id ?? "live" : "demo";

  return useMutation({
    mutationFn,
    onSuccess: async () => {
      await invalidateBulkSyncQueries(queryClient, queryScope);
      await queryClient.invalidateQueries({
        queryKey: ["operational-inbox-metrics", queryScope]
      });
    }
  });
}

export function useReviewOperationalEvent() {
  return useOperationalEventMutation(markOperationalEventInReview);
}

export function useDismissOperationalEvent() {
  return useOperationalEventMutation(
    ({ eventId, dismissedReason }: { eventId: string; dismissedReason?: string }) =>
      dismissOperationalEvent(eventId, dismissedReason)
  );
}

export function useConvertOperationalEventToTask() {
  return useOperationalEventMutation(
    ({ event, input }: { event: OperationalEvent; input: CreateCaseTaskInput }) =>
      convertOperationalEventToTask(event, input)
  );
}
