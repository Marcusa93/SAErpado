import { useMemo } from "react";

import { buildOperationalInbox } from "@/modules/notifications/lib/buildOperationalInbox";

import { useCases } from "./useCases";
import { useOperationalEvents } from "./useOperationalEvents";
import { useOperationalSuggestions } from "./useOperationalSuggestions";

interface UseOperationalInboxFilters {
  search?: string;
  quickFilter?:
    | "all"
    | "new"
    | "urgent"
    | "ai"
    | "unreviewed"
    | "with_suggestion"
    | "with_action";
  trackedCaseId?: string;
  detectedWindow?: "today" | "24h" | "72h" | "7d";
  runId?: string;
}

export function useOperationalInbox(filters: UseOperationalInboxFilters = {}) {
  const eventsQuery = useOperationalEvents(filters);
  const suggestionsQuery = useOperationalSuggestions({
    trackedCaseId: filters.trackedCaseId,
    runId: filters.runId
  });
  const casesQuery = useCases();

  const items = useMemo(
    () =>
      buildOperationalInbox({
        events: eventsQuery.data?.events ?? [],
        suggestions: suggestionsQuery.data ?? [],
        cases: casesQuery.data ?? []
      }),
    [casesQuery.data, eventsQuery.data?.events, suggestionsQuery.data]
  );

  return {
    data: items,
    events: eventsQuery.data?.events ?? [],
    suggestions: suggestionsQuery.data ?? [],
    cases: casesQuery.data ?? [],
    isLoading:
      eventsQuery.isLoading || suggestionsQuery.isLoading || casesQuery.isLoading,
    isFetching:
      eventsQuery.isFetching || suggestionsQuery.isFetching || casesQuery.isFetching
  };
}
