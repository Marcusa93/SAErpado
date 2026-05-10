import { useMemo, useState } from "react";
import { useMutation } from "@tanstack/react-query";
import {
  Bot,
  Copy,
  FileSearch,
  FileText,
  Sparkles,
  WandSparkles,
  WifiOff
} from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import { formatDateTime } from "@/lib/formatters";
import { cn } from "@/lib/utils";
import { generateLegalDraft } from "@/services/api/legal-drafts";
import type {
  CaseDetail,
  GenerateLegalDraftInput,
  LegalDraftAction,
  LegalDraftMode,
  LegalDraftRefinementAction,
  LegalDraftResult,
  TaskTemplateKey
} from "@/types/domain";

const supportActions: Array<{
  value: LegalDraftAction;
  label: string;
  description: string;
  icon: typeof FileText;
}> = [
  {
    value: "resumir_expediente",
    label: "Resumen interno",
    description: "Sintetiza el caso para lectura rápida antes de trabajar.",
    icon: FileText
  },
  {
    value: "explicar_ultima_actuacion",
    label: "Explicar actuación foco",
    description: "Aclara la última novedad con lenguaje jurídico claro.",
    icon: FileSearch
  }
];

const refinementOptions: Array<{
  value: LegalDraftRefinementAction;
  label: string;
}> = [
  { value: "mas_formal", label: "Más formal" },
  { value: "mas_breve", label: "Más breve" },
  { value: "agregar_fundamentos", label: "Fundamentos" },
  { value: "reescribir", label: "Reescribir" }
];

const intentExamples = [
  "Solicito nueva fecha de audiencia",
  "Pido pronto despacho",
  "Acompaño documentación respaldatoria",
  "Solicito se tenga presente"
];

const templateHintLabels: Record<TaskTemplateKey, string> = {
  traslado_revisar_responder: "Contestación de traslado base",
  intimacion_controlar_cumplimiento: "Escrito de control de intimación",
  planilla_validar_calculo: "Observaciones sobre planilla",
  sentencia_revisar_impacto: "Minuta de revisión de sentencia",
  prueba_revisar_incorporacion: "Control de prueba incorporada",
  embargo_controlar_medida: "Escrito de control de embargo",
  audiencia_preparar_seguimiento: "Presentación vinculada a audiencia",
  oficio_informe_verificar_cumplimiento: "Control de oficio o informe",
  actuacion_revisar_contexto: "Escrito operativo general"
};

interface CaseLegalAssistantPanelProps {
  trackedCase: CaseDetail;
  isAuthenticated: boolean;
  isWorkerOnline: boolean;
  compact?: boolean;
}

function resolveAutomaticButtonLabel(type?: string) {
  switch (type) {
    case "responder_traslado":
      return "Generar contestación base";
    case "evaluar_impulso":
      return "Generar impulso base";
    case "controlar_cumplimiento":
      return "Generar escrito operativo";
    case "revisar_sentencia":
      return "Generar minuta jurídica";
    default:
      return "Generar borrador automático";
  }
}

function resolveFallbackDraftInput(
  trackedCase: CaseDetail,
  mode: LegalDraftMode,
  intentText: string
): GenerateLegalDraftInput {
  if (mode === "intent") {
    return {
      caseId: trackedCase.id,
      action: "escrito_por_intencion",
      mode: "intent",
      intent: intentText.trim()
    };
  }

  return {
    caseId: trackedCase.id,
    action: "automatico_operativo",
    mode: "automatic"
  };
}

export function CaseLegalAssistantPanel({
  trackedCase,
  isAuthenticated,
  isWorkerOnline,
  compact = false
}: CaseLegalAssistantPanelProps) {
  const [draftMode, setDraftMode] = useState<LegalDraftMode>("automatic");
  const [intentText, setIntentText] = useState("");
  const [draftText, setDraftText] = useState("");
  const [draftResult, setDraftResult] = useState<LegalDraftResult | null>(null);
  const [feedback, setFeedback] = useState<{
    tone: "neutral" | "warning" | "error" | "success";
    message: string;
  } | null>(null);
  const hasDraft = Boolean(draftText.trim());

  const insight = useMemo(() => {
    const pendingMovements = trackedCase.movements.filter((movement) => !movement.isReviewed).length;
    const openTasks = trackedCase.tasks.filter(
      (task) => task.status === "pendiente" || task.status === "en_progreso"
    ).length;
    const state = trackedCase.caseOperationalState;
    const focusMovement =
      trackedCase.movements.find((movement) => movement.id === state?.focusMovementId) ??
      trackedCase.movements[0];
    const templateLabel =
      state?.suggestedTemplateKey ? templateHintLabels[state.suggestedTemplateKey] : undefined;

    return {
      pendingMovements,
      openTasks,
      latestMovement: trackedCase.movements[0],
      focusMovement,
      state,
      templateLabel
    };
  }, [trackedCase]);

  const generateMutation = useMutation({
    mutationFn: (input: GenerateLegalDraftInput) => generateLegalDraft(input),
    onSuccess: (result) => {
      setDraftResult(result);
      setDraftText(result.draft);
      if (result.mode === "intent" && result.intent) {
        setIntentText(result.intent);
      }
      setFeedback({
        tone: "success",
        message: result.message
      });
    },
    onError: (error) => {
      setFeedback({
        tone: "error",
        message:
          error instanceof Error
            ? error.message
            : "No pudimos generar el borrador jurídico contextual."
      });
    }
  });

  function runGeneration(input: GenerateLegalDraftInput, message: string) {
    setFeedback({
      tone: "neutral",
      message
    });
    generateMutation.mutate(input);
  }

  function runAutomaticGeneration() {
    runGeneration(
      {
        caseId: trackedCase.id,
        action: "automatico_operativo",
        mode: "automatic"
      },
      "Bogabot está armando un borrador automático según el estado operativo del expediente..."
    );
  }

  function runIntentGeneration() {
    const normalizedIntent = intentText.trim();

    if (!normalizedIntent) {
      setFeedback({
        tone: "warning",
        message: "Escribí una intención concreta para que Bogabot pueda redactar."
      });
      return;
    }

    runGeneration(
      {
        caseId: trackedCase.id,
        action: "escrito_por_intencion",
        mode: "intent",
        intent: normalizedIntent
      },
      "Bogabot está redactando a partir de tu intención y del contexto real del expediente..."
    );
  }

  function runSupportGeneration(action: LegalDraftAction, label: string) {
    runGeneration(
      {
        caseId: trackedCase.id,
        action,
        mode: "manual"
      },
      `Bogabot está generando ${label.toLowerCase()} con el contexto del expediente...`
    );
  }

  function runRefinement(refinement: LegalDraftRefinementAction) {
    if (!draftText.trim()) {
      return;
    }

    const baseInput = draftResult
      ? {
          caseId: trackedCase.id,
          action: draftResult.action,
          mode: draftResult.mode,
          intent: draftResult.intent,
          currentDraft: draftText,
          refinement
        }
      : {
          ...resolveFallbackDraftInput(trackedCase, draftMode, intentText),
          currentDraft: draftText,
          refinement
        };

    setFeedback({
      tone: "neutral",
      message: "Bogabot está reescribiendo el borrador con el mismo contexto del expediente..."
    });
    generateMutation.mutate(baseInput);
  }

  async function handleCopyDraft() {
    if (!draftText.trim()) {
      return;
    }

    try {
      await navigator.clipboard.writeText(draftText);
      setFeedback({
        tone: "success",
        message: "El borrador quedó copiado al portapapeles."
      });
    } catch {
      setFeedback({
        tone: "warning",
        message: "No pudimos copiar el borrador automáticamente."
      });
    }
  }

  if (!isAuthenticated) {
    return (
      <Card>
        <CardHeader>
          <CardTitle>Bogabot</CardTitle>
          <CardDescription>Necesita una sesión activa para leer el expediente.</CardDescription>
        </CardHeader>
        <CardContent>
          <p className="text-sm leading-6 text-muted">
            Iniciá sesión para redactar con el contexto real del expediente.
          </p>
        </CardContent>
      </Card>
    );
  }

  if (!isWorkerOnline) {
    return (
      <Card>
        <CardHeader>
          <CardTitle>Bogabot</CardTitle>
          <CardDescription>Usa la conexión SAE local para resolver contexto y documentos.</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="rounded-lg border border-warning/25 bg-warning/8 p-4 text-sm text-warning">
            <div className="flex items-start gap-3">
              <WifiOff className="mt-0.5 h-4 w-4 shrink-0" />
              <p className="leading-6">
                La conexión SAE no está disponible. Ejecutá{" "}
                <span className="font-mono">npm run sae:browser-worker</span> para usar Bogabot.
              </p>
            </div>
          </div>
        </CardContent>
      </Card>
    );
  }

  return (
    <Card className="panel-strong animate-rise overflow-hidden border-border-strong">
      <CardHeader className="border-b border-border/70 px-4 py-4">
        <div className="flex items-start justify-between gap-3">
          <div className="space-y-1.5">
            <div className="flex flex-wrap gap-1.5">
              <Badge tone="primary" className="px-2 py-0.5 text-[10px]">Bogabot</Badge>
              <Badge tone="neutral" className="px-2 py-0.5 text-[10px]">Expediente vivo</Badge>
            </div>
            <CardTitle className={compact ? "text-base" : undefined}>
              {compact ? "Bogabot" : "Redacción jurídica asistida"}
            </CardTitle>
            {!compact ? (
              <CardDescription>
                Dos carriles claros: generar desde el estado operativo o redactar a partir de tu intención.
              </CardDescription>
            ) : null}
          </div>
          <Button
            variant="outline"
            size="sm"
            onClick={handleCopyDraft}
            disabled={!draftText.trim()}
            className="h-auto min-h-8 shrink-0 whitespace-nowrap px-3 py-1.5 text-xs"
          >
            <Copy className="h-4 w-4" />
            Copiar
          </Button>
        </div>
      </CardHeader>

      <CardContent className="space-y-4 px-4 py-4">
        <div className="rounded-lg border border-border bg-surface-strong p-3.5">
          <div className="flex flex-col gap-3 xl:flex-row xl:items-start xl:justify-between">
            <div className="space-y-2">
              <div>
                <p className="text-xs font-semibold uppercase tracking-[0.16em] text-primary">
                  Base de redacción
                </p>
                <h4 className="mt-1.5 text-base font-semibold leading-5 text-foreground">
                  {insight.state?.nextStep?.label ?? "Ordenar el próximo paso del expediente"}
                </h4>
                {!compact ? (
                  <p className="mt-1.5 text-sm leading-5 text-muted">
                    Bogabot usa la decisión actual del expediente como punto de partida y la convierte en texto editable.
                  </p>
                ) : null}
              </div>
            </div>

            <div className="grid gap-1.5 text-xs text-muted sm:grid-cols-2 xl:min-w-[220px] xl:grid-cols-1">
              {insight.focusMovement ? (
                <span className="rounded-full bg-surface-muted px-2.5 py-1">
                  {insight.focusMovement.title}
                </span>
              ) : null}
              {insight.templateLabel ? (
                <span className="rounded-full bg-surface-muted px-2.5 py-1">
                  Plantilla: {insight.templateLabel}
                </span>
              ) : null}
            </div>
          </div>
        </div>

        <Tabs
          value={draftMode}
          onValueChange={(value) => setDraftMode(value as LegalDraftMode)}
          className="space-y-3"
        >
          <TabsList className="gap-1 p-1">
            <TabsTrigger value="automatic" className="min-h-9 px-3 py-1.5 text-xs">Automático</TabsTrigger>
            <TabsTrigger value="intent" className="min-h-9 px-3 py-1.5 text-xs">Por intención</TabsTrigger>
          </TabsList>

          <TabsContent value="automatic" className="space-y-3">
            <div className="rounded-lg border border-border bg-surface-strong p-3.5">
              <div className="flex flex-col gap-3">
                <div className="space-y-2">
                  <div className="flex items-center gap-2 text-primary">
                    <Bot className="h-4 w-4" />
                    <p className="text-sm font-semibold">Redacción desde la decisión actual</p>
                  </div>
                  {!compact ? (
                    <p className="text-sm leading-5 text-muted">
                      Genera un borrador inicial usando el próximo paso ya definido en el expediente.
                    </p>
                  ) : null}
                </div>

                <div className="flex justify-end">
                  <Button
                    onClick={runAutomaticGeneration}
                    disabled={generateMutation.isPending}
                    className="h-auto min-h-10 w-full max-w-full whitespace-normal px-4 py-2.5 text-center leading-5 sm:w-auto sm:max-w-[14rem]"
                  >
                    <Sparkles className="h-4 w-4" />
                    {generateMutation.isPending
                      ? "Generando..."
                      : resolveAutomaticButtonLabel(insight.state?.nextStep?.type)}
                  </Button>
                </div>
              </div>
            </div>
          </TabsContent>

          <TabsContent value="intent" className="space-y-3">
            <div className="rounded-lg border border-border bg-surface-strong p-3.5">
              <div className="space-y-3">
                <div className="space-y-1.5">
                  <p className="text-sm font-semibold text-foreground">Decile a Bogabot qué querés pedir</p>
                  {!compact ? (
                    <p className="text-sm leading-5 text-muted">
                      Ejemplo: <span className="font-medium">solicito nueva fecha de audiencia</span>.
                      Bogabot toma esa intención, la cruza con el expediente y la convierte en un
                      escrito formal y editable.
                    </p>
                  ) : null}
                </div>

                <Textarea
                  value={intentText}
                  onChange={(event) => setIntentText(event.target.value)}
                  placeholder="Escribí la intención del escrito que querés generar."
                  className={cn("resize-y bg-surface", compact ? "min-h-[5.5rem]" : "min-h-[7rem]")}
                />

                <div className="flex flex-wrap gap-1.5">
                  {(compact ? intentExamples.slice(0, 3) : intentExamples).map((example) => (
                    <button
                      key={example}
                      type="button"
                      className="rounded-full border border-border bg-surface px-3 py-1.5 text-xs text-muted transition hover:border-primary/30 hover:text-foreground"
                      onClick={() => setIntentText(example)}
                      disabled={generateMutation.isPending}
                    >
                      {example}
                    </button>
                  ))}
                </div>

                <div className="flex justify-end">
                  <Button
                    onClick={runIntentGeneration}
                    disabled={generateMutation.isPending}
                    className="h-auto min-h-10 w-full max-w-full whitespace-normal px-4 py-2.5 text-center leading-5 sm:w-auto"
                  >
                    <Sparkles className="h-4 w-4" />
                    {generateMutation.isPending ? "Redactando..." : "Redactar desde intención"}
                  </Button>
                </div>
              </div>
            </div>
          </TabsContent>
        </Tabs>

        <details className="rounded-lg border border-border bg-surface-strong p-3.5" open={!compact}>
          <summary className="cursor-pointer text-sm font-semibold text-foreground">
            Lectura rápida
          </summary>
          <div className="mt-2.5 flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <p className="text-sm leading-5 text-muted">
                Utilidades puntuales para orientarte sin abrir un borrador completo.
              </p>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {supportActions.map((action) => {
                const Icon = action.icon;
                return (
                  <Button
                    key={action.value}
                    variant="secondary"
                    size="sm"
                    onClick={() => runSupportGeneration(action.value, action.label)}
                    disabled={generateMutation.isPending}
                    className="h-auto min-h-8 whitespace-normal px-3 py-1.5 text-left text-xs leading-5 sm:text-center"
                  >
                    <Icon className="h-4 w-4" />
                    {action.label}
                  </Button>
                );
              })}
            </div>
          </div>
        </details>

        {feedback ? (
          <div
            className={cn(
              "rounded-lg border px-3.5 py-3 text-sm leading-5",
              feedback.tone === "error"
                ? "border-destructive/25 bg-destructive/8 text-destructive"
                : feedback.tone === "success"
                  ? "border-success/20 bg-success/10 text-success"
                  : feedback.tone === "warning"
                    ? "border-warning/25 bg-warning/8 text-warning"
                    : "border-border bg-surface-strong text-muted"
            )}
          >
            {feedback.message}
          </div>
        ) : null}

        {hasDraft ? (
          <>
            <div className="space-y-2.5">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <h4 className="text-sm font-semibold text-foreground">
                    {draftResult?.title ?? "Borrador editable"}
                  </h4>
                  <p className="mt-1 text-xs text-muted">
                    Revisalo y ajustalo antes de usarlo fuera del sistema.
                  </p>
                </div>
                {draftResult?.generatedAt ? (
                  <p className="text-xs text-muted">{formatDateTime(draftResult.generatedAt)}</p>
                ) : null}
              </div>
              <div className="overflow-hidden rounded-lg border border-border bg-surface shadow-[inset_0_1px_0_rgba(255,255,255,0.4)]">
                <div className="flex items-center justify-between border-b border-border/80 px-3.5 py-2.5">
                  <div className="flex flex-wrap gap-1.5">
                    <Badge tone="primary" className="px-2 py-0.5 text-[10px]">
                      {draftResult?.mode === "intent"
                        ? "Por intención"
                        : draftResult?.mode === "automatic"
                          ? "Automático"
                          : "Manual"}
                    </Badge>
                    {draftResult?.generatedAt ? (
                      <Badge tone="success" className="px-2 py-0.5 text-[10px]">
                        listo para editar
                      </Badge>
                    ) : null}
                  </div>
                  <p className="text-xs text-muted">{draftText.trim().length} caracteres</p>
                </div>
                <Textarea
                  value={draftText}
                  onChange={(event) => setDraftText(event.target.value)}
                  placeholder="Elegí un carril y generá un borrador contextual del expediente."
                  className={cn(
                    "resize-y rounded-none border-0 bg-transparent px-3.5 py-3.5 text-[15px] leading-6 shadow-none focus:border-0 focus:ring-0",
                    compact ? "min-h-[12rem]" : "min-h-[22rem]"
                  )}
                />
              </div>
            </div>

            <div className="space-y-2.5">
              <div className="flex items-center gap-2">
                <WandSparkles className="h-4 w-4 text-primary" />
                <h4 className="text-sm font-semibold text-foreground">Ajustes rápidos</h4>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {refinementOptions.map((option) => (
                  <Button
                    key={option.value}
                    variant="secondary"
                    size="sm"
                    disabled={generateMutation.isPending || !draftText.trim()}
                    onClick={() => runRefinement(option.value)}
                    className="h-auto min-h-8 px-3 py-1.5 text-xs"
                  >
                    {option.label}
                  </Button>
                ))}
              </div>
            </div>

            <details className="rounded-lg border border-border bg-surface-strong p-3.5" open={!compact}>
              <summary className="cursor-pointer text-sm font-semibold text-foreground">
                Contexto usado
              </summary>
              {draftResult?.contextUsed?.length ? (
                <div className="mt-3 space-y-2.5">
                  {draftResult.contextUsed.map((section) => (
                    <div key={section.id} className="rounded-lg bg-surface px-3.5 py-3">
                      <p className="text-sm font-semibold text-foreground">{section.title}</p>
                      <ul className="mt-2 space-y-1.5 text-sm leading-5 text-muted">
                        {section.items.map((item) => (
                          <li key={item}>{item}</li>
                        ))}
                      </ul>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="mt-2.5 text-sm leading-5 text-muted">
                  Cuando generes el borrador, acá vas a ver exactamente qué datos del expediente usó
                  Bogabot.
                </p>
              )}
            </details>
          </>
        ) : (
          <div className="rounded-lg border border-dashed border-border bg-surface-strong/80 px-3.5 py-3 text-sm text-muted">
            <p className="font-medium text-foreground">Todavía no hay borrador generado</p>
            <p className="mt-1 leading-5">
              Elegí un carril y generá un primer texto. El editor aparece cuando Bogabot ya tiene
              una base real para redactar.
            </p>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
