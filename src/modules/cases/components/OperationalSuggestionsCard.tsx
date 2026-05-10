import { useState } from "react";
import {
  ArrowUpRight,
  CheckCheck,
  ChevronDown,
  ChevronUp,
  CircleOff,
  FilePenLine,
  ListTodo
} from "lucide-react";

import { PriorityBadge } from "@/components/shared/PriorityBadge";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { formatDateTime } from "@/lib/formatters";
import { formatStandaloneJudicialDate } from "@/lib/legal-date";
import { cn } from "@/lib/utils";
import type { OperationalActionSuggestion } from "@/types/domain";

interface OperationalSuggestionsCardProps {
  suggestions: OperationalActionSuggestion[];
  processingSuggestionId?: string;
  onAcceptSuggestion?: (suggestionId: string) => void;
  onDismissSuggestion?: (suggestionId: string) => void;
  onCreateTaskFromSuggestion?: (suggestion: OperationalActionSuggestion) => void;
  onEditSuggestionAsTask?: (suggestion: OperationalActionSuggestion) => void;
  onFocusMovement?: (movementId: string) => void;
}

const reasonTone = {
  next_step: "primary",
  attention_point: "warning",
  suggested_task: "success"
} as const;

const reasonLabel = {
  next_step: "Próximo paso",
  attention_point: "Atención",
  suggested_task: "Tarea sugerida"
} as const;

const statusLabel = {
  pending_review: "Pendiente",
  accepted: "Aceptada",
  dismissed: "Descartada",
  converted_to_task: "Convertida"
} as const;

const statusTone = {
  pending_review: "warning",
  accepted: "success",
  dismissed: "neutral",
  converted_to_task: "success"
} as const;

function readFocusMovementLabel(suggestion: OperationalActionSuggestion) {
  const value = suggestion.rawPayload.focusMovementTitle;
  return typeof value === "string" && value.trim() ? value.trim() : undefined;
}

function readFocusMovementDate(suggestion: OperationalActionSuggestion) {
  const value = suggestion.rawPayload.focusMovementDate;
  return typeof value === "string" && value.trim() ? value : undefined;
}

function readSuggestionSourceKind(suggestion: OperationalActionSuggestion) {
  const value = suggestion.rawPayload.sourceKind;
  return typeof value === "string" && value.trim() ? value : undefined;
}

export function OperationalSuggestionsCard({
  suggestions,
  processingSuggestionId,
  onAcceptSuggestion,
  onDismissSuggestion,
  onCreateTaskFromSuggestion,
  onEditSuggestionAsTask,
  onFocusMovement
}: OperationalSuggestionsCardProps) {
  const [expandedSuggestionId, setExpandedSuggestionId] = useState<string | null>(null);
  const pendingSuggestions = suggestions.filter((suggestion) => suggestion.status === "pending_review");
  const reviewedSuggestions = suggestions
    .filter(
      (suggestion) =>
        suggestion.status !== "pending_review" &&
        suggestion.rawPayload.systemDisposition !== "superseded_by_latest_sync"
    )
    .slice(0, 3);

  return (
    <Card className="overflow-hidden">
      <CardContent className="space-y-4 pt-5">
        <div className="space-y-2">
          <div className="flex items-start justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <Badge tone="primary">Propuestas operativas</Badge>
              <Badge tone={pendingSuggestions.length ? "warning" : "success"}>
                {pendingSuggestions.length
                  ? `${pendingSuggestions.length} pendientes`
                  : "sin revisión pendiente"}
              </Badge>
            </div>
            {reviewedSuggestions.length ? (
              <Badge tone="neutral">{reviewedSuggestions.length} resueltas recientes</Badge>
            ) : null}
          </div>
          <div>
            <h3 className="text-lg">Revisión humana</h3>
            <p className="text-sm leading-6 text-muted">
              Revisá qué conviene aceptar, editar o convertir en tarea.
            </p>
          </div>
        </div>

        {pendingSuggestions.length ? (
          <div className="space-y-3">
            {pendingSuggestions.map((suggestion) => {
              const isProcessing = processingSuggestionId === suggestion.id;
              const isExpanded = expandedSuggestionId === suggestion.id;
              const focusMovementLabel = readFocusMovementLabel(suggestion);
              const focusMovementDate = readFocusMovementDate(suggestion);
              const sourceKind = readSuggestionSourceKind(suggestion);

              return (
                <article
                  key={suggestion.id}
                  className={cn(
                    "rounded-lg border bg-surface-strong px-4 py-4 transition-all duration-200",
                    isExpanded
                      ? "border-border-strong shadow-[0_18px_36px_rgba(7,19,33,0.08)]"
                      : "border-border"
                  )}
                >
                  <div className="flex flex-col gap-4 xl:flex-row xl:items-start xl:justify-between">
                    <div className="min-w-0 flex-1 space-y-3">
                      <div className="flex flex-wrap gap-2">
                        <Badge tone={reasonTone[suggestion.reason]}>{reasonLabel[suggestion.reason]}</Badge>
                        <PriorityBadge priority={suggestion.priority} />
                        <Badge tone={statusTone[suggestion.status]}>
                          {statusLabel[suggestion.status]}
                        </Badge>
                        {sourceKind === "movement_classification_template" ? (
                          <Badge tone="neutral">Plantilla sugerida</Badge>
                        ) : null}
                      </div>

                      <div className="space-y-2">
                        <h4 className="text-base font-semibold text-foreground">{suggestion.title}</h4>
                        <div className="flex flex-wrap gap-2">
                          {focusMovementLabel ? (
                            <Badge tone="neutral">
                              Origen: {focusMovementLabel}
                            </Badge>
                          ) : null}
                          {suggestion.suggestedFor ? (
                            <Badge tone="neutral">
                              Sugerida para {formatDateTime(suggestion.suggestedFor)}
                            </Badge>
                          ) : null}
                        </div>
                        {suggestion.description ? (
                          <p className="line-clamp-2 text-sm leading-6 text-muted">
                            {suggestion.description}
                          </p>
                        ) : null}
                      </div>
                    </div>

                    <div className="flex flex-wrap gap-2 xl:justify-end">
                      {onCreateTaskFromSuggestion ? (
                        <Button
                          size="sm"
                          variant="primary"
                          disabled={isProcessing}
                          className="min-w-[132px]"
                          onClick={() => {
                            onCreateTaskFromSuggestion(suggestion);
                          }}
                        >
                          <ListTodo className="h-4 w-4" />
                          Crear tarea
                        </Button>
                      ) : null}
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() => {
                          setExpandedSuggestionId((currentValue) =>
                            currentValue === suggestion.id ? null : suggestion.id
                          );
                        }}
                      >
                        {isExpanded ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
                        {isExpanded ? "Ocultar" : "Ver fundamento"}
                      </Button>
                    </div>
                  </div>

                  <div
                    className={cn(
                      "grid overflow-hidden transition-all duration-300",
                      isExpanded ? "mt-4 grid-rows-[1fr] opacity-100" : "grid-rows-[0fr] opacity-0"
                    )}
                  >
                    <div className="min-h-0">
                      <div className="grid gap-3 border-t border-border/70 pt-4 lg:grid-cols-[minmax(0,1fr)_auto]">
                        <div className="space-y-3">
                          <div className="flex flex-wrap gap-2">
                            {focusMovementLabel && focusMovementDate ? (
                              <Badge tone="neutral">
                                {formatStandaloneJudicialDate(focusMovementDate)}
                              </Badge>
                            ) : null}
                            <Badge tone="neutral">{formatDateTime(suggestion.createdAt)}</Badge>
                          </div>
                        </div>

                        <div className="flex flex-wrap gap-2 lg:justify-end">
                          {suggestion.relatedMovementId && onFocusMovement ? (
                            <Button
                              size="sm"
                              variant="surface"
                              disabled={isProcessing}
                              onClick={() => {
                                onFocusMovement(suggestion.relatedMovementId!);
                              }}
                            >
                              <ArrowUpRight className="h-4 w-4" />
                              Ir a la actuación
                            </Button>
                          ) : null}
                          {onEditSuggestionAsTask ? (
                            <Button
                              size="sm"
                              variant="surface"
                              disabled={isProcessing}
                              onClick={() => {
                                onEditSuggestionAsTask(suggestion);
                              }}
                            >
                              <FilePenLine className="h-4 w-4" />
                              Editar antes
                            </Button>
                          ) : null}
                          {onAcceptSuggestion ? (
                            <Button
                              size="sm"
                              variant="success"
                              disabled={isProcessing}
                              onClick={() => {
                                onAcceptSuggestion(suggestion.id);
                              }}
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
                              onClick={() => {
                                onDismissSuggestion(suggestion.id);
                              }}
                            >
                              <CircleOff className="h-4 w-4" />
                              Descartar
                            </Button>
                          ) : null}
                        </div>
                      </div>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        ) : (
          <div className="rounded-lg border border-dashed border-border bg-surface px-4 py-5 text-sm leading-6 text-muted">
            No hay propuestas pendientes para revisar en este expediente.
          </div>
        )}

        {reviewedSuggestions.length ? (
          <div className="space-y-3 border-t border-border/70 pt-4">
            <p className="text-xs font-semibold uppercase tracking-[0.16em] text-muted">
              Resueltas recientemente
            </p>
            <div className="grid gap-3">
              {reviewedSuggestions.map((suggestion) => (
                <article
                  key={suggestion.id}
                  className="rounded-lg border border-border bg-surface px-4 py-3"
                >
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <p className="text-sm font-medium text-foreground">{suggestion.title}</p>
                      <div className="mt-1 flex flex-wrap items-center gap-2">
                        <Badge tone={statusTone[suggestion.status]}>{statusLabel[suggestion.status]}</Badge>
                        <span className="text-xs text-muted">{formatDateTime(suggestion.updatedAt)}</span>
                      </div>
                    </div>
                    <Badge tone="neutral">{reasonLabel[suggestion.reason]}</Badge>
                  </div>
                </article>
              ))}
            </div>
          </div>
        ) : null}
      </CardContent>
    </Card>
  );
}
