import { useQuery } from "@tanstack/react-query";

import { useAuth } from "@/app/providers/AuthProvider";
import {
  getNotifications,
  type NotificationFiltersInput
} from "@/services/api/notifications";

export function useNotifications(filters: NotificationFiltersInput = {}) {
  const { loading, isAuthenticated, session } = useAuth();

  return useQuery({
    queryKey: [
      "notifications",
      isAuthenticated ? session?.user.id ?? "live" : "demo",
      filters
    ],
    queryFn: () => getNotifications(filters),
    enabled: !loading
  });
}
