import { useQuery } from "@tanstack/react-query";

import { useAuth } from "@/app/providers/AuthProvider";
import {
  getOperationalSuggestions,
  type OperationalSuggestionFiltersInput
} from "@/services/api/operational-suggestions";

export function useOperationalSuggestions(
  filters: OperationalSuggestionFiltersInput = {}
) {
  const { loading, isAuthenticated, session } = useAuth();

  return useQuery({
    queryKey: [
      "operational-suggestions",
      isAuthenticated ? session?.user.id ?? "live" : "demo",
      filters
    ],
    queryFn: () => getOperationalSuggestions(filters),
    enabled: !loading
  });
}
