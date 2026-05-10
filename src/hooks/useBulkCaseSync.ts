import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";

import { useAuth } from "@/app/providers/AuthProvider";
import { invalidateBulkSyncQueries } from "@/lib/invalidateBulkSyncQueries";
import { runBulkSyncTrackedCases } from "@/services/api/bulk-sync-runs";
import type { BulkCaseSyncProgress, BulkCaseSyncResult } from "@/types/domain";

const initialProgress: BulkCaseSyncProgress = {
  totalCases: 0,
  processedCases: 0,
  successfulCases: 0,
  failedCases: 0,
  casesWithNews: 0,
  totalMovementsRead: 0,
  totalNewMovements: 0,
  totalDuplicateMovements: 0
};

export function useBulkCaseSync() {
  const queryClient = useQueryClient();
  const { isAuthenticated, session } = useAuth();
  const queryScope = isAuthenticated ? session?.user.id ?? "live" : "demo";
  const [progress, setProgress] = useState<BulkCaseSyncProgress>(initialProgress);
  const [result, setResult] = useState<BulkCaseSyncResult | null>(null);

  const mutation = useMutation({
    mutationFn: () =>
      runBulkSyncTrackedCases({
        triggerType: "manual",
        onProgress(nextProgress) {
          setProgress(nextProgress);
        }
      }),
    onMutate: () => {
      setResult(null);
      setProgress(initialProgress);
    },
    onSuccess: async ({ result: nextResult }) => {
      setResult(nextResult);
      setProgress({
        totalCases: nextResult.totalCases,
        processedCases: nextResult.processedCases,
        successfulCases: nextResult.successfulCases,
        failedCases: nextResult.failedCases,
        casesWithNews: nextResult.casesWithNews,
        totalMovementsRead: nextResult.totalMovementsRead,
        totalNewMovements: nextResult.totalNewMovements,
        totalDuplicateMovements: nextResult.totalDuplicateMovements
      });

      await invalidateBulkSyncQueries(queryClient, queryScope);
    },
    onError: () => {
      setProgress(initialProgress);
    }
  });

  return {
    progress,
    result,
    isPending: mutation.isPending,
    error: mutation.error,
    run: () => mutation.mutateAsync(),
    reset() {
      setResult(null);
      setProgress(initialProgress);
      mutation.reset();
    }
  };
}
