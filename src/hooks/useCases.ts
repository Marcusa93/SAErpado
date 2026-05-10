import { useQuery } from "@tanstack/react-query";

import { useAuth } from "@/app/providers/AuthProvider";
import { getCases, type CaseFiltersInput } from "@/services/api/cases";

export function useCases(filters: CaseFiltersInput = {}) {
  const { loading, isAuthenticated, session } = useAuth();

  return useQuery({
    queryKey: ["cases", isAuthenticated ? session?.user.id ?? "live" : "demo", filters],
    queryFn: () => getCases(filters),
    enabled: !loading
  });
}
