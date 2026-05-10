import { useQuery } from "@tanstack/react-query";

import { useAuth } from "@/app/providers/AuthProvider";
import { getCaseDetail } from "@/services/api/cases";

export function useCaseDetail(caseId?: string) {
  const { loading, isAuthenticated, session } = useAuth();

  return useQuery({
    queryKey: ["case-detail", isAuthenticated ? session?.user.id ?? "live" : "demo", caseId],
    queryFn: () => getCaseDetail(caseId as string),
    enabled: !loading && Boolean(caseId)
  });
}
