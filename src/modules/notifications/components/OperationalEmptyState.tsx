import { ArrowUpRight, Sparkles } from "lucide-react";
import { Link } from "react-router-dom";

import { Button } from "@/components/ui/button";

export function OperationalEmptyState() {
  return (
    <div className="ops-header-shell overflow-hidden rounded-xl border border-border bg-surface-strong px-5 py-8 text-center">
      <div className="mx-auto flex max-w-md flex-col items-center gap-3">
        <div className="flex h-12 w-12 items-center justify-center rounded-lg bg-success/12 text-success shadow-[0_12px_24px_rgba(18,123,85,0.12)]">
          <Sparkles className="h-5 w-5" />
        </div>
        <div className="space-y-1.5">
          <h3 className="text-lg font-semibold text-foreground">No hay novedades relevantes</h3>
          <p className="text-sm leading-6 text-muted">
            La bandeja quedó al día y no hay decisiones operativas pendientes para priorizar ahora.
          </p>
        </div>
        <Button asChild variant="surface" size="sm">
          <Link to="/expedientes">
            <ArrowUpRight className="h-4 w-4" />
            Ver expedientes
          </Link>
        </Button>
      </div>
    </div>
  );
}
