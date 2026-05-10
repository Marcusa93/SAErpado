import { Activity, DatabaseZap, ShieldCheck } from "lucide-react";

import { useAuth } from "@/app/providers/AuthProvider";
import { Badge } from "@/components/ui/badge";

export function DataModeBadge() {
  const { loading, isAuthenticated } = useAuth();

  if (loading) {
    return (
      <Badge tone="neutral" className="gap-2 px-3 py-1.5">
        <Activity className="h-3.5 w-3.5" />
        Resolviendo sesión
      </Badge>
    );
  }

  if (isAuthenticated) {
    return (
      <Badge tone="success" className="gap-2 px-3 py-1.5">
        <ShieldCheck className="h-3.5 w-3.5" />
        Sesión activa
      </Badge>
    );
  }

  return (
    <Badge tone="warning" className="gap-2 px-3 py-1.5">
      <DatabaseZap className="h-3.5 w-3.5" />
      Vista local
    </Badge>
  );
}
