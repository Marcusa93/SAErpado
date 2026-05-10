import { useQuery } from "@tanstack/react-query";

import { useAuth } from "@/app/providers/AuthProvider";
import { getIntegrationAccounts } from "@/services/api/integrations";

export function useIntegrationAccounts() {
  const { loading, isAuthenticated, session } = useAuth();

  return useQuery({
    queryKey: [
      "integration-accounts",
      isAuthenticated ? session?.user.id ?? "live" : "demo"
    ],
    queryFn: getIntegrationAccounts,
    enabled: !loading
  });
}
