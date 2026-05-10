import { useQueryClient } from "@tanstack/react-query";
import { useEffect, useMemo, useRef, type ReactNode } from "react";

import { useAuth } from "@/app/providers/AuthProvider";
import { useIntegrationAccounts } from "@/hooks/useIntegrationAccounts";
import { useLatestBulkSyncRun } from "@/hooks/useLatestBulkSyncRun";
import { invalidateBulkSyncQueries } from "@/lib/invalidateBulkSyncQueries";
import { runBulkSyncTrackedCases } from "@/services/api/bulk-sync-runs";

const SCHEDULER_TICK_MS = 60_000;
const MIN_SYNC_FREQUENCY_MINUTES = 5;

interface BulkSyncAutomationProviderProps {
  children: ReactNode;
}

function resolveFrequencyMinutes(value: unknown) {
  if (typeof value !== "number" || !Number.isFinite(value)) {
    return 20;
  }

  return Math.max(MIN_SYNC_FREQUENCY_MINUTES, Math.round(value));
}

export function BulkSyncAutomationProvider({
  children
}: BulkSyncAutomationProviderProps) {
  const queryClient = useQueryClient();
  const { loading, isAuthenticated, session } = useAuth();
  const { data: accounts = [] } = useIntegrationAccounts();
  const { data: latestRun } = useLatestBulkSyncRun({ refetchInterval: 30_000 });
  const isRunningRef = useRef(false);

  const activeAccount = useMemo(
    () =>
      accounts.find(
        (account) =>
          account.provider === "sae" &&
          account.hasStoredSecret &&
          account.status !== "disabled"
      ) ?? null,
    [accounts]
  );
  const queryScope = isAuthenticated ? session?.user.id ?? "live" : "demo";
  const automationEnabled = activeAccount?.config.automationEnabled === true;
  const syncEveryMinutes = resolveFrequencyMinutes(activeAccount?.config.syncEveryMinutes);

  useEffect(() => {
    if (loading || !isAuthenticated || !automationEnabled) {
      return;
    }

    let isDisposed = false;

    async function maybeRunScheduledSync() {
      if (isDisposed || isRunningRef.current) {
        return;
      }

      const lastReference =
        latestRun?.finishedAt ??
        latestRun?.startedAt ??
        activeAccount?.lastSyncAt ??
        null;

      if (lastReference) {
        const elapsedMs = Date.now() - new Date(lastReference).getTime();

        if (elapsedMs < syncEveryMinutes * 60 * 1000) {
          return;
        }
      }

      isRunningRef.current = true;

      try {
        await runBulkSyncTrackedCases({ triggerType: "scheduled" });
      } catch (error) {
        if (error instanceof Error) {
          console.warn(`[sae:bulk-sync:scheduler] ${error.message}`);
        }
      } finally {
        await invalidateBulkSyncQueries(queryClient, queryScope);
        isRunningRef.current = false;
      }
    }

    void maybeRunScheduledSync();
    const intervalId = window.setInterval(() => {
      void maybeRunScheduledSync();
    }, SCHEDULER_TICK_MS);

    return () => {
      isDisposed = true;
      window.clearInterval(intervalId);
    };
  }, [
    activeAccount?.lastSyncAt,
    automationEnabled,
    isAuthenticated,
    latestRun?.finishedAt,
    latestRun?.startedAt,
    loading,
    queryClient,
    queryScope,
    syncEveryMinutes
  ]);

  return <>{children}</>;
}
