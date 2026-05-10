import type { ReactNode } from "react";
import {
  Building2,
  Bot,
  Landmark,
  ListTodo,
  Radar,
  Scale,
  Sparkles,
  StickyNote,
  UserRound
} from "lucide-react";

import { PriorityBadge } from "@/components/shared/PriorityBadge";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { findFocusMovement } from "@/lib/focus-movement";
import { formatDateTime } from "@/lib/formatters";
import { describeLatestActivity } from "@/lib/legal-date";
import type { CaseDetail } from "@/types/domain";

import { CaseAiBriefCard } from "./CaseAiBriefCard";
import { MetadataRow } from "./MetadataRow";
import { OperationalSignalsCompactCard } from "./OperationalSignalsCompactCard";
import { OperationalSuggestionsCard } from "./OperationalSuggestionsCard";

export type CaseWorkspaceTab =
  | "assistant"
  | "ai"
  | "suggestions"
  | "signals"
  | "context";

interface CaseOperationalRailProps {
  trackedCase: CaseDetail;
  assistantPanel?: ReactNode;
  activeTab: CaseWorkspaceTab;
  onActiveTabChange: (tab: CaseWorkspaceTab) => void;
  onOpenTasks?: () => void;
  onAcceptOperationalSuggestion?: (suggestionId: string) => void;
  onDismissOperationalSuggestion?: (suggestionId: string) => void;
  onCreateTaskFromOperationalSuggestion?: (suggestion: CaseDetail["operationalSuggestions"][number]) => void;
  onEditOperationalSuggestion?: (suggestion: CaseDetail["operationalSuggestions"][number]) => void;
  processingSuggestionId?: string;
  onFocusMovement?: (movementId: string) => void;
}

const noteToneMap = {
  estrategia: "primary",
  cliente: "warning",
  operativa: "neutral"
} as const;

const taskStatusTone = {
  pendiente: "warning",
  en_progreso: "primary",
  completada: "success",
  cancelada: "destructive"
} as const;

function resolvePartyIcon(role: string) {
  const normalizedRole = role.toLowerCase();

  if (normalizedRole.includes("actor")) {
    return UserRound;
  }

  if (normalizedRole.includes("demandado")) {
    return Building2;
  }

  if (normalizedRole.includes("letrado")) {
    return Scale;
  }

  return Landmark;
}

function buildWorkspaceSubtitle(input: {
  pendingSuggestionsCount: number;
  pendingSignalsCount: number;
  openTasksCount: number;
}) {
  if (input.pendingSuggestionsCount > 0) {
    return `${input.pendingSuggestionsCount} propuesta${input.pendingSuggestionsCount === 1 ? "" : "s"} pendiente${input.pendingSuggestionsCount === 1 ? "" : "s"} de revisión.`;
  }

  if (input.pendingSignalsCount > 0) {
    return `${input.pendingSignalsCount} señal${input.pendingSignalsCount === 1 ? "" : "es"} activa${input.pendingSignalsCount === 1 ? "" : "s"} para seguir.`;
  }

  if (input.openTasksCount > 0) {
    return `${input.openTasksCount} tarea${input.openTasksCount === 1 ? "" : "s"} abierta${input.openTasksCount === 1 ? "" : "s"} en este expediente.`;
  }

  return "Una sola superficie para leer, decidir y ejecutar dentro del expediente.";
}

function ContextPanel({ trackedCase }: { trackedCase: CaseDetail }) {
  const openTasks = trackedCase.tasks.filter(
    (task) => task.status === "pendiente" || task.status === "en_progreso"
  );

  return (
    <div className="space-y-3">
      <div className="grid gap-2.5 sm:grid-cols-2">
        <MetadataRow label="Materia" value={trackedCase.subjectMatter ?? "Sin dato"} />
        <MetadataRow label="Instancia" value={trackedCase.instanceLevel ?? "Sin dato"} />
        <MetadataRow
          label="Estado oficial"
          value={trackedCase.proceduralStatus ?? "Sin dato"}
        />
        <MetadataRow
          label="Estado interpretado"
          value={trackedCase.interpretedProceduralStatus ?? "Sin interpretación"}
        />
        <MetadataRow
          label="Última actuación"
          value={
            trackedCase.latestRelevantMovement
              ? `${trackedCase.latestRelevantMovement.title} · ${describeLatestActivity(
                  trackedCase.latestRelevantMovement
                ).replace(/^Actuación del\s+/i, "")}`
              : "Sin actuación relevante"
          }
        />
        <MetadataRow
          label="Última sincronización"
          value={formatDateTime(trackedCase.lastSyncedAt)}
        />
      </div>

      {openTasks.length ? (
        <div className="rounded-lg border border-border bg-surface px-3.5 py-3.5">
          <div className="flex items-center justify-between gap-3">
            <p className="text-xs font-semibold uppercase tracking-[0.16em] text-muted">
              Tareas activas
            </p>
            <Badge tone="primary">{openTasks.length}</Badge>
          </div>
          <div className="mt-2.5 space-y-2.5">
            {openTasks.slice(0, 3).map((task) => (
              <article
                key={task.id}
                className="rounded-lg border border-border bg-surface-strong px-3.5 py-3"
              >
                <div className="flex flex-wrap items-center gap-2">
                  <PriorityBadge priority={task.priority} />
                  <Badge tone={taskStatusTone[task.status]}>{task.status}</Badge>
                </div>
                <p className="mt-2 text-sm font-semibold text-foreground">{task.title}</p>
                {task.description ? (
                  <p className="mt-1 text-sm leading-5 text-muted">{task.description}</p>
                ) : null}
              </article>
            ))}
          </div>
        </div>
      ) : null}

      <div className="grid gap-3">
        {trackedCase.parties.length ? (
          <div className="rounded-lg border border-border bg-surface px-3.5 py-3.5">
            <div className="flex items-center justify-between gap-3">
              <p className="text-xs font-semibold uppercase tracking-[0.16em] text-muted">
                Partes principales
              </p>
              <Badge tone="neutral">{trackedCase.parties.length}</Badge>
            </div>
            <div className="mt-2.5 grid gap-2.5">
              {trackedCase.parties.slice(0, 4).map((party) => {
                const Icon = resolvePartyIcon(party.role);

                return (
                  <article
                    key={party.id}
                    className="rounded-lg border border-border bg-surface-strong px-3.5 py-3"
                  >
                    <div className="flex items-start gap-3">
                      <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-surface-muted text-primary">
                        <Icon className="h-4 w-4" />
                      </div>
                      <div className="min-w-0">
                        <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-primary">
                          {party.role}
                        </p>
                        <p className="mt-2 text-sm font-semibold text-foreground">{party.name}</p>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          </div>
        ) : null}

        {trackedCase.internalNotes.length || trackedCase.notes ? (
          <div className="rounded-lg border border-border bg-surface px-3.5 py-3.5">
            <div className="flex items-center justify-between gap-3">
              <p className="text-xs font-semibold uppercase tracking-[0.16em] text-muted">
                Notas y síntesis
              </p>
              <Badge tone="neutral">
                {(trackedCase.internalNotes.length || 0) + (trackedCase.notes ? 1 : 0)}
              </Badge>
            </div>
            <div className="mt-2.5 space-y-2.5">
              {trackedCase.notes ? (
                <article className="rounded-lg border border-border bg-surface-strong px-3.5 py-3">
                  <Badge tone="primary">Síntesis operativa</Badge>
                  <p className="mt-2.5 text-sm leading-5 text-muted">{trackedCase.notes}</p>
                </article>
              ) : null}

              {trackedCase.internalNotes.slice(0, 2).map((note) => (
                <article
                  key={note.id}
                  className="rounded-lg border border-border bg-surface-strong px-3.5 py-3"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <Badge tone={noteToneMap[note.tone]}>{note.tone}</Badge>
                      <h4 className="mt-3 text-sm font-semibold text-foreground">{note.title}</h4>
                    </div>
                    <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-surface-muted text-primary">
                      <StickyNote className="h-4 w-4" />
                    </div>
                  </div>
                  <p className="mt-2.5 text-sm leading-5 text-muted">{note.body}</p>
                  <p className="mt-2.5 text-xs text-muted">
                    {note.author} · {formatDateTime(note.createdAt)}
                  </p>
                </article>
              ))}
            </div>
          </div>
        ) : null}
      </div>
    </div>
  );
}

export function CaseOperationalRail({
  trackedCase,
  assistantPanel,
  activeTab,
  onActiveTabChange,
  onOpenTasks,
  onAcceptOperationalSuggestion,
  onDismissOperationalSuggestion,
  onCreateTaskFromOperationalSuggestion,
  onEditOperationalSuggestion,
  processingSuggestionId,
  onFocusMovement
}: CaseOperationalRailProps) {
  const openTasks = trackedCase.tasks.filter(
    (task) => task.status === "pendiente" || task.status === "en_progreso"
  );
  const nonTaskOperationalEvents = trackedCase.operationalEvents.filter(
    (event) => event.eventType !== "task_suggestion"
  );
  const pendingSuggestionsCount = trackedCase.operationalSuggestions.filter(
    (suggestion) => suggestion.status === "pending_review"
  ).length;
  const pendingSignalsCount = nonTaskOperationalEvents.filter(
    (event) =>
      event.status === "new" || event.status === "in_review" || event.status === "accepted"
  ).length;
  const focusMovementId = trackedCase.aiBrief?.focusMovementTitle
    ? findFocusMovement(trackedCase.movements, trackedCase.aiBrief)?.id
    : undefined;

  return (
    <Card className="panel-strong overflow-hidden border-border-strong">
      <CardHeader className="border-b border-border/70 px-4 py-4">
        <div className="flex flex-col gap-3">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="space-y-1.5">
              <div className="flex flex-wrap gap-1.5">
                <Badge tone="primary" className="px-2 py-0.5 text-[10px]">Panel de trabajo</Badge>
                <Badge tone="neutral" className="px-2 py-0.5 text-[10px]">
                  {trackedCase.pendingMovementsCount} pendientes
                </Badge>
              </div>
              <div>
                <CardTitle className="text-base">Trabajo del expediente</CardTitle>
                <p className="mt-1 text-sm leading-5 text-muted">
                  {buildWorkspaceSubtitle({
                    pendingSuggestionsCount,
                    pendingSignalsCount,
                    openTasksCount: openTasks.length
                  })}
                </p>
              </div>
            </div>

            {openTasks.length && onOpenTasks ? (
              <Button variant="secondary" size="sm" className="h-auto min-h-8 px-3 py-1.5 text-xs" onClick={onOpenTasks}>
                <ListTodo className="h-4 w-4" />
                Ver tareas
              </Button>
            ) : null}
          </div>

          <div className="flex flex-wrap gap-1.5">
            {pendingSuggestionsCount ? (
              <Badge tone="warning" className="px-2 py-0.5 text-[10px]">
                {pendingSuggestionsCount} sugerencias
              </Badge>
            ) : null}
            {pendingSignalsCount ? (
              <Badge tone="warning" className="px-2 py-0.5 text-[10px]">
                {pendingSignalsCount} señales
              </Badge>
            ) : null}
            {openTasks.length ? (
              <Badge tone="primary" className="px-2 py-0.5 text-[10px]">
                {openTasks.length} tareas activas
              </Badge>
            ) : null}
          </div>
        </div>
      </CardHeader>

      <CardContent className="px-4 py-4">
        <Tabs
          value={activeTab}
          onValueChange={(value) => onActiveTabChange(value as CaseWorkspaceTab)}
          className="space-y-3"
        >
          <TabsList className="w-full justify-start gap-1 overflow-x-auto p-1">
            {assistantPanel ? (
              <TabsTrigger value="assistant" className="min-h-9 gap-1.5 px-3 py-1.5 text-xs">
                <Sparkles className="h-3.5 w-3.5" />
                Bogabot
              </TabsTrigger>
            ) : null}
            <TabsTrigger value="ai" className="min-h-9 gap-1.5 px-3 py-1.5 text-xs">
              <Bot className="h-3.5 w-3.5" />
              Lectura
            </TabsTrigger>
            <TabsTrigger value="suggestions" className="min-h-9 gap-1.5 px-3 py-1.5 text-xs">
              <ListTodo className="h-3.5 w-3.5" />
              Sugerencias
            </TabsTrigger>
            <TabsTrigger value="signals" className="min-h-9 gap-1.5 px-3 py-1.5 text-xs">
              <Radar className="h-3.5 w-3.5" />
              Señales
            </TabsTrigger>
            <TabsTrigger value="context" className="min-h-9 gap-1.5 px-3 py-1.5 text-xs">
              <StickyNote className="h-3.5 w-3.5" />
              Contexto
            </TabsTrigger>
          </TabsList>

          {assistantPanel ? (
            <TabsContent value="assistant">
              <div className="space-y-3">{assistantPanel}</div>
            </TabsContent>
          ) : null}

          <TabsContent value="ai">
            <CaseAiBriefCard
              trackedCase={trackedCase}
              focusMovementId={focusMovementId}
              onFocusMovement={onFocusMovement}
            />
          </TabsContent>

          <TabsContent value="suggestions">
            <OperationalSuggestionsCard
              suggestions={trackedCase.operationalSuggestions}
              processingSuggestionId={processingSuggestionId}
              onAcceptSuggestion={onAcceptOperationalSuggestion}
              onDismissSuggestion={onDismissOperationalSuggestion}
              onCreateTaskFromSuggestion={onCreateTaskFromOperationalSuggestion}
              onEditSuggestionAsTask={onEditOperationalSuggestion}
              onFocusMovement={onFocusMovement}
            />
          </TabsContent>

          <TabsContent value="signals">
            <OperationalSignalsCompactCard
              trackedCaseId={trackedCase.id}
              events={nonTaskOperationalEvents}
              onFocusMovement={onFocusMovement}
            />
          </TabsContent>

          <TabsContent value="context">
            <ContextPanel trackedCase={trackedCase} />
          </TabsContent>
        </Tabs>
      </CardContent>
    </Card>
  );
}
