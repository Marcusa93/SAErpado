import { useState } from "react";
import {
  ArrowUpRight,
  Bot,
  ChevronDown,
  ChevronUp,
  Radar,
  Sparkles
} from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { formatDateTime } from "@/lib/formatters";
import {
  MOVEMENT_INTENT_LABELS,
  MOVEMENT_TYPE_LABELS,
  SUGGESTED_WORKFLOW_LABELS
} from "@/lib/movement-classification";
import { cn } from "@/lib/utils";
import type { CaseDetail } from "@/types/domain";

interface CaseAiBriefCardProps {
  trackedCase: CaseDetail;
  focusMovementId?: string;
  onFocusMovement?: (movementId: string) => void;
}

export function CaseAiBriefCard({
  trackedCase,
  focusMovementId,
  onFocusMovement
}: CaseAiBriefCardProps) {
  const [isExpanded, setIsExpanded] = useState(false);
  const brief = trackedCase.aiBrief;
  const operationalBrief = trackedCase.aiBriefOperational;
  const contextualMovements = Math.max(brief?.sourceCount ? brief.sourceCount - 1 : 0, 0);

  if (!brief || !operationalBrief) {
    return (
      <Card className="overflow-hidden border-border-strong">
        <CardContent className="flex items-start gap-4 pt-5">
          <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-lg bg-surface-muted text-primary">
            <Bot className="h-5 w-5" />
          </div>
          <div className="space-y-2">
            <div className="flex flex-wrap items-center gap-2">
              <Badge tone="primary">Lectura</Badge>
              <Badge tone="neutral">Pendiente</Badge>
            </div>
            <h3 className="text-lg">Todavía no hay lectura disponible</h3>
            <p className="text-sm leading-6 text-muted">
              La próxima actualización desde SAE va a dejar una lectura asistida de la actuación
              foco y su impacto.
            </p>
          </div>
        </CardContent>
      </Card>
    );
  }

  return (
    <Card className="overflow-hidden border-border-strong">
      <CardContent className="space-y-4 pt-5">
        <div className="flex items-start justify-between gap-4">
          <div className="min-w-0 space-y-3">
            <div className="flex flex-wrap items-center gap-2">
              <Badge tone="primary">Lectura</Badge>
              <Badge tone="neutral">Criterio asistido</Badge>
              {brief.focusMovementHasDocuments ? (
                <Badge tone="success">Actuación con adjuntos</Badge>
              ) : null}
            </div>

            <div className="space-y-2">
              <p className="text-xs font-semibold uppercase tracking-[0.18em] text-muted">
                Cómo está leyendo el expediente
              </p>
              <h3 className="text-xl leading-tight">{operationalBrief.headline}</h3>
              <div className="flex flex-wrap gap-2">
                <Badge tone="neutral">{MOVEMENT_TYPE_LABELS[operationalBrief.movementType]}</Badge>
                <Badge tone="warning">
                  {MOVEMENT_INTENT_LABELS[operationalBrief.movementIntent]}
                </Badge>
                <Badge tone="success">
                  {SUGGESTED_WORKFLOW_LABELS[operationalBrief.suggestedWorkflow]}
                </Badge>
              </div>
            </div>

            <div className="grid gap-3 lg:grid-cols-[minmax(0,1fr)_minmax(0,0.95fr)]">
              <div className="rounded-[20px] border border-primary/18 bg-primary/6 px-4 py-3">
                <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-primary">
                  Actuación foco
                </p>
                <p className="mt-2 text-sm font-semibold text-foreground">
                  {operationalBrief.focus}
                </p>
                <p className="mt-2 line-clamp-2 text-sm text-muted">{brief.summary}</p>
              </div>

              <div className="flex flex-col gap-2 lg:min-w-[15rem]">
                <div className="rounded-[20px] border border-border bg-surface-strong px-4 py-3">
                  <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-muted">
                    Qué detecta la lectura
                  </p>
                  <p className="mt-2 text-sm font-medium text-foreground">
                    {operationalBrief.impact}
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  {focusMovementId && onFocusMovement ? (
                    <Button
                      variant="surface"
                      size="sm"
                      onClick={() => {
                        onFocusMovement(focusMovementId);
                      }}
                    >
                      <ArrowUpRight className="h-4 w-4" />
                      Ir a la actuación
                    </Button>
                  ) : null}
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => {
                      setIsExpanded((currentValue) => !currentValue);
                    }}
                  >
                    {isExpanded ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
                    {isExpanded ? "Ocultar contexto" : "Ver fundamento"}
                  </Button>
                </div>
              </div>
            </div>
          </div>

          <div className="hidden h-12 w-12 shrink-0 items-center justify-center rounded-lg bg-primary/12 text-primary lg:flex">
            <Sparkles className="h-5 w-5" />
          </div>
        </div>

        <div className="flex flex-wrap gap-2">
          <Badge tone="neutral">Actualizado {formatDateTime(brief.generatedAt)}</Badge>
          <Badge tone="neutral">
            {contextualMovements > 0 ? `${contextualMovements} contexto` : "foco puro"}
          </Badge>
          <Badge tone="neutral">
            {brief.documentCount} documento{brief.documentCount === 1 ? "" : "s"}
          </Badge>
        </div>

        <div
          className={cn(
            "grid overflow-hidden transition-all duration-300",
            isExpanded ? "grid-rows-[1fr] opacity-100" : "grid-rows-[0fr] opacity-0"
          )}
        >
          <div className="min-h-0">
            <div className="grid gap-3 border-t border-border/70 pt-4 md:grid-cols-2">
              <article className="rounded-[20px] border border-border bg-surface-strong p-4">
                <div className="flex items-center gap-3">
                  <div className="flex h-10 w-10 items-center justify-center rounded-[14px] bg-primary/10 text-primary">
                    <Radar className="h-4 w-4" />
                  </div>
                  <div>
                    <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-muted">
                      Fundamento
                    </p>
                    <p className="mt-2 text-sm leading-6 text-foreground">{brief.whyItMatters}</p>
                  </div>
                </div>
              </article>

              <article className="rounded-[20px] border border-border bg-surface-strong p-4">
                <div className="flex items-center gap-3">
                  <div className="flex h-10 w-10 items-center justify-center rounded-[14px] bg-success/12 text-success">
                    <Bot className="h-4 w-4" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-muted">
                      Atención
                    </p>
                    <div className="mt-2 flex flex-wrap gap-2">
                      {brief.attentionPoints.length ? (
                        brief.attentionPoints.map((point) => (
                          <Badge key={point} tone="warning" className="max-w-full truncate">
                            {point}
                          </Badge>
                        ))
                      ) : (
                        <Badge tone="success">Sin alertas adicionales</Badge>
                      )}
                    </div>
                  </div>
                </div>
              </article>
            </div>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}
