import { useEffect, useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Link2, Search, ShieldAlert } from "lucide-react";

import { useAuth } from "@/app/providers/AuthProvider";
import { Badge } from "@/components/ui/badge";
import { Button, type ButtonProps } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { CONNECTOR_MODE_LABELS } from "@/lib/constants";
import { useBrowserWorkerHealth } from "@/hooks/useBrowserWorkerHealth";
import {
  linkTrackedCaseToSae,
  searchSaeCases
} from "@/services/api/integrations";
import type { SaeCaseCandidate, TrackedCase } from "@/types/domain";
import { useIntegrationAccounts } from "@/hooks/useIntegrationAccounts";

interface SaeLinkCaseDialogProps {
  trackedCase: Pick<TrackedCase, "id" | "caseNumber" | "caption" | "externalCaseId">;
  buttonVariant?: ButtonProps["variant"];
  buttonSize?: ButtonProps["size"];
  className?: string;
}

function invalidateCaseQueries(queryClient: ReturnType<typeof useQueryClient>) {
  return Promise.all([
    queryClient.invalidateQueries({ queryKey: ["cases"] }),
    queryClient.invalidateQueries({ queryKey: ["case-detail"] }),
    queryClient.invalidateQueries({ queryKey: ["dashboard"] }),
    queryClient.invalidateQueries({ queryKey: ["recent-sync-logs"] })
  ]);
}

export function SaeLinkCaseDialog({
  trackedCase,
  buttonVariant = "secondary",
  buttonSize = "md",
  className
}: SaeLinkCaseDialogProps) {
  const queryClient = useQueryClient();
  const { isAuthenticated } = useAuth();
  const { data: accounts = [] } = useIntegrationAccounts();
  const { data: browserWorkerHealth } = useBrowserWorkerHealth({ enabled: isAuthenticated });
  const [open, setOpen] = useState(false);
  const [caseNumber, setCaseNumber] = useState(trackedCase.caseNumber);
  const [results, setResults] = useState<SaeCaseCandidate[]>([]);
  const [showRelinkSearch, setShowRelinkSearch] = useState(!trackedCase.externalCaseId);
  const [feedback, setFeedback] = useState<{
    tone: "warning" | "destructive";
    message: string;
  } | null>(null);

  const activeAccount = accounts.find(
    (account) =>
      account.provider === "sae" &&
      account.hasStoredSecret &&
      account.status !== "disabled"
  );
  const browserWorkerOnline = browserWorkerHealth?.online ?? false;
  const workerRequiredForSearch = activeAccount?.config.connectorMode === "browser";

  useEffect(() => {
    if (open) {
      setCaseNumber(trackedCase.caseNumber);
      setFeedback(null);
      setResults([]);
      setShowRelinkSearch(!trackedCase.externalCaseId);
    }
  }, [open, trackedCase.caseNumber, trackedCase.externalCaseId]);

  const searchMutation = useMutation({
    mutationFn: (value: string) =>
      searchSaeCases(
        { caseNumber: value },
        {
          trackedCaseId: trackedCase.id
        }
      ),
    onSuccess: (candidates) => {
      setResults(candidates);
      setFeedback(
        candidates.length
          ? null
          : {
              tone: "warning",
              message: "No encontramos coincidencias para ese número. Revisá el formato e intentá nuevamente."
            }
      );
    },
    onError: (error) => {
      setResults([]);
      setFeedback({
        tone: "destructive",
        message: error instanceof Error ? error.message : "No pudimos consultar SAE."
      });
    }
  });

  const linkMutation = useMutation({
    mutationFn: (candidate: SaeCaseCandidate) =>
      linkTrackedCaseToSae({
        trackedCaseId: trackedCase.id,
        candidate
      }),
    onSuccess: async () => {
      await invalidateCaseQueries(queryClient);
      setOpen(false);
    },
    onError: (error) => {
      setFeedback({
        tone: "destructive",
        message:
          error instanceof Error
            ? error.message
            : "No pudimos guardar el vínculo con SAE."
      });
    }
  });

  function handleSearch(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFeedback(null);
    void searchMutation.mutateAsync(caseNumber);
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button className={className} size={buttonSize} variant={buttonVariant}>
          <Link2 className="h-4 w-4" />
          {trackedCase.externalCaseId ? "Gestionar vínculo SAE" : "Vincular con SAE"}
        </Button>
      </DialogTrigger>
      <DialogContent className="w-[min(92vw,48rem)]">
        <DialogHeader>
          <DialogTitle>Vínculo SAE</DialogTitle>
          <DialogDescription>
            {trackedCase.externalCaseId
              ? "Este expediente ya está vinculado con SAE. Solo necesitás buscar de nuevo si querés reemplazar ese vínculo."
              : "Buscá el expediente en SAE y guardá el vínculo para poder sincronizar actuaciones y documentos después."}
          </DialogDescription>
        </DialogHeader>

        <div className="mt-6 space-y-5">
          <div className="rounded-xl border border-border bg-surface-muted p-4">
            <div className="flex flex-wrap items-center gap-2">
              <Badge tone="primary">{trackedCase.caseNumber}</Badge>
              {trackedCase.externalCaseId ? (
                <Badge tone="success">Vinculado: {trackedCase.externalCaseId}</Badge>
              ) : (
                <Badge tone="warning">Sin vínculo SAE</Badge>
              )}
            </div>
            <p className="mt-3 text-sm leading-6 text-muted">{trackedCase.caption}</p>
          </div>

          {!activeAccount ? (
            <div className="rounded-xl border border-warning/30 bg-warning/10 p-4 text-sm text-warning">
              <div className="flex items-start gap-3">
                <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" />
                <p>
                  Antes de vincular este expediente necesitás una cuenta SAE activa en
                  Configuración &gt; Integraciones.
                </p>
              </div>
            </div>
          ) : null}

          {activeAccount && (activeAccount.config.connectorMode === "browser" || activeAccount.config.connectorMode === "auto") && !browserWorkerOnline ? (
            <div className="rounded-xl border border-warning/30 bg-warning/10 p-4 text-sm text-warning">
              <div className="flex items-start gap-3">
                <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" />
                <p>
                  La conexión local SAE no está disponible.{" "}
                  {activeAccount.config.connectorMode === "browser"
                    ? "Activala para poder buscar en SAE."
                    : "Podés reintentar igual, pero el respaldo local no va a estar disponible."}
                </p>
              </div>
            </div>
          ) : null}

          {trackedCase.externalCaseId && !showRelinkSearch ? (
            <div className="rounded-xl border border-emerald-500/20 bg-emerald-500/8 p-5">
              <div className="space-y-3">
                <div className="flex flex-wrap items-center gap-2">
                  <Badge tone="success">Vínculo activo</Badge>
                  <Badge tone="neutral">SAE {trackedCase.externalCaseId}</Badge>
                </div>
                <p className="text-sm leading-6 text-muted">
                  Ya podés sincronizar actuaciones y documentos desde la ficha del expediente.
                  Solo buscá de nuevo si querés reemplazar este vínculo por otro resultado de SAE.
                </p>
                <div className="flex flex-wrap gap-3">
                  <Button
                    variant="secondary"
                    onClick={() => {
                      setFeedback(null);
                      setResults([]);
                      setShowRelinkSearch(true);
                    }}
                  >
                    <Search className="h-4 w-4" />
                    Buscar otro vínculo
                  </Button>
                </div>
              </div>
            </div>
          ) : (
            <form className="space-y-4" onSubmit={handleSearch}>
              {trackedCase.externalCaseId ? (
                <div className="rounded-[20px] border border-border bg-surface-muted px-4 py-3 text-sm text-muted">
                  Vas a buscar un nuevo resultado para reemplazar el vínculo actual del expediente.
                </div>
              ) : null}
              <label className="space-y-2">
                <span className="text-sm font-medium">Número de expediente a buscar</span>
                <div className="flex gap-3">
                  <Input
                    placeholder="TUC-14523/24"
                    value={caseNumber}
                    onChange={(event) => {
                      setCaseNumber(event.target.value);
                    }}
                    required
                  />
                  <Button
                    disabled={
                      !activeAccount ||
                      searchMutation.isPending ||
                      !caseNumber.trim() ||
                      (workerRequiredForSearch && !browserWorkerOnline)
                    }
                    type="submit"
                  >
                    <Search className="h-4 w-4" />
                    {searchMutation.isPending ? "Buscando..." : "Buscar en SAE"}
                  </Button>
                </div>
              </label>
            </form>
          )}

          {feedback ? (
            <div
              className={`rounded-xl border px-4 py-4 text-sm ${
                feedback.tone === "warning"
                  ? "border-warning/30 bg-warning/10 text-warning"
                  : "border-destructive/30 bg-destructive/10 text-destructive"
              }`}
            >
              {feedback.message}
            </div>
          ) : null}

          <div className="space-y-3">
            {results.map((candidate) => (
              <div
                key={candidate.externalCaseId}
                className="rounded-[26px] border border-border bg-surface-strong p-5"
              >
                <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
                  <div className="space-y-3">
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge tone="success">{candidate.caseNumber}</Badge>
                      <Badge tone="neutral">{candidate.externalCaseId}</Badge>
                      <Badge tone="primary">
                        {CONNECTOR_MODE_LABELS[candidate.connectorMode]}
                      </Badge>
                    </div>
                    <div>
                      <h3 className="text-lg">{candidate.caption}</h3>
                      <p className="mt-1 text-sm text-muted">
                        {candidate.court} · {candidate.jurisdiction}
                      </p>
                    </div>
                    <p className="text-sm text-muted">{candidate.matchReason}</p>
                  </div>

                  <div className="flex shrink-0 flex-col items-stretch gap-3 lg:w-56">
                    <Button
                      disabled={linkMutation.isPending}
                      onClick={() => {
                        void linkMutation.mutateAsync(candidate);
                      }}
                    >
                      <Link2 className="h-4 w-4" />
                      {linkMutation.isPending ? "Vinculando..." : "Vincular este resultado"}
                    </Button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
