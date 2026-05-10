import { ArrowRight, Bot, CheckCheck, CircleOff } from "lucide-react";
import { Link } from "react-router-dom";

import { PriorityBadge } from "@/components/shared/PriorityBadge";
import { EmptyState } from "@/components/shared/EmptyState";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { formatDateTime } from "@/lib/formatters";
import type { OperationalActionSuggestionInboxItem } from "@/types/domain";

interface PendingOperationalSuggestionsCardProps {
  suggestions: OperationalActionSuggestionInboxItem[];
  processingSuggestionId?: string;
  onAcceptSuggestion?: (suggestionId: string) => void;
  onDismissSuggestion?: (suggestionId: string) => void;
}

function readFocusMovementLabel(suggestion: OperationalActionSuggestionInboxItem) {
  const value = suggestion.rawPayload.focusMovementTitle;
  return typeof value === "string" && value.trim() ? value.trim() : null;
}

const reasonLabel = {
  next_step: "Próximo paso",
  attention_point: "Atención",
  suggested_task: "Tarea sugerida"
} as const;

export function PendingOperationalSuggestionsCard({
  suggestions,
  processingSuggestionId,
  onAcceptSuggestion,
  onDismissSuggestion
}: PendingOperationalSuggestionsCardProps) {
  if (!suggestions.length) {
    return (
      <EmptyState
        icon={Bot}
        title="Sin propuestas pendientes"
        description="Cuando la IA detecte un próximo paso o una tarea sugerida, van a aparecer acá para revisión humana."
      />
    );
  }

  return (
    <Card className="h-full overflow-hidden">
      <CardHeader className="flex-row items-end justify-between">
        <div>
          <CardTitle>Propuestas IA pendientes</CardTitle>
          <CardDescription>
            Cola rápida de revisión antes de convertir una sugerencia en tarea real.
          </CardDescription>
        </div>
        <Button asChild variant="ghost" size="sm">
          <Link to="/operativa">
            Ir a novedades
            <ArrowRight className="h-4 w-4" />
          </Link>
        </Button>
      </CardHeader>

      <CardContent className="space-y-4">
        {suggestions.map((suggestion) => {
          const isProcessing = processingSuggestionId === suggestion.id;

          return (
            <article
              key={suggestion.id}
              className="rounded-xl border border-primary/15 bg-primary/5 p-4"
            >
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="space-y-3">
                  <div className="flex flex-wrap gap-2">
                    <Badge tone="primary">{reasonLabel[suggestion.reason]}</Badge>
                    <PriorityBadge priority={suggestion.priority} />
                  </div>
                  <div>
                    <h4 className="text-base font-semibold text-foreground">{suggestion.title}</h4>
                    <p className="mt-1 text-sm text-muted">
                      {suggestion.trackedCase?.caseNumber} · {suggestion.trackedCase?.caption}
                    </p>
                    {suggestion.description ? (
                      <p className="mt-2 text-sm leading-6 text-muted">{suggestion.description}</p>
                    ) : null}
                    {readFocusMovementLabel(suggestion) ? (
                      <p className="text-xs text-primary">
                        Última actuación: {readFocusMovementLabel(suggestion)}
                      </p>
                    ) : null}
                  </div>
                </div>
                <p className="text-xs text-muted">{formatDateTime(suggestion.createdAt)}</p>
              </div>

              <div className="mt-4 flex flex-wrap gap-2">
                {suggestion.trackedCase ? (
                  <Button asChild size="sm" variant="surface">
                    <Link to={`/expedientes/${suggestion.trackedCase.id}`}>Revisar expediente</Link>
                  </Button>
                ) : null}
                {onAcceptSuggestion ? (
                  <Button
                    size="sm"
                    variant="success"
                    disabled={isProcessing}
                    onClick={() => onAcceptSuggestion(suggestion.id)}
                  >
                    <CheckCheck className="h-4 w-4" />
                    Aceptar
                  </Button>
                ) : null}
                {onDismissSuggestion ? (
                  <Button
                    size="sm"
                    variant="ghost"
                    className="text-muted hover:text-destructive"
                    disabled={isProcessing}
                    onClick={() => onDismissSuggestion(suggestion.id)}
                  >
                    <CircleOff className="h-4 w-4" />
                    Descartar
                  </Button>
                ) : null}
              </div>
            </article>
          );
        })}
      </CardContent>
    </Card>
  );
}
