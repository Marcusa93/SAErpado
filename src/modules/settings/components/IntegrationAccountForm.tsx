import { useEffect, useMemo, useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import {
  Cable,
  Clock3,
  KeyRound,
  Link2,
  Power,
  ShieldCheck,
  ShieldX,
  Wifi
} from "lucide-react";

import { useAuth } from "@/app/providers/AuthProvider";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue
} from "@/components/ui/select";
import { CONNECTOR_MODE_LABELS, INTEGRATION_STATUS_LABELS } from "@/lib/constants";
import { formatDateTime } from "@/lib/formatters";
import {
  disconnectIntegrationAccount,
  saveIntegrationAccount,
  testIntegrationConnection
} from "@/services/api/integrations";
import type { ConnectorMode, IntegrationAccount } from "@/types/domain";

interface IntegrationAccountFormProps {
  account?: IntegrationAccount;
}

type FeedbackTone = "success" | "warning" | "destructive";

const toneMap = {
  active: "success",
  disabled: "warning",
  error: "destructive"
} as const;

function sanitizeVisibleMessage(message?: string | null) {
  if (!message) {
    return undefined;
  }

  if (
    message.includes("BrowserConnector") ||
    message.includes("conector request") ||
    message.includes("SAE_BROWSER") ||
    message.includes("SAE_SEARCH_")
  ) {
    return "La conexión con SAE necesita revisión. Probá nuevamente o revisá la configuración.";
  }

  return message;
}

function invalidateIntegrationQueries(queryClient: ReturnType<typeof useQueryClient>) {
  return Promise.all([
    queryClient.invalidateQueries({ queryKey: ["integration-accounts"] }),
    queryClient.invalidateQueries({ queryKey: ["recent-sync-logs"] }),
    queryClient.invalidateQueries({ queryKey: ["dashboard"] })
  ]);
}

export function IntegrationAccountForm({ account }: IntegrationAccountFormProps) {
  const queryClient = useQueryClient();
  const { isAuthenticated } = useAuth();
  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [username, setUsername] = useState(account?.username ?? "");
  const [secret, setSecret] = useState("");
  const [connectorMode, setConnectorMode] = useState<ConnectorMode>(
    account?.config.connectorMode ?? "auto"
  );
  const [automationEnabled, setAutomationEnabled] = useState(
    account?.config.automationEnabled === true
  );
  const [syncEveryMinutes, setSyncEveryMinutes] = useState(
    String(account?.config.syncEveryMinutes ?? 20)
  );
  const [notificationWindowMinutes, setNotificationWindowMinutes] = useState(
    String(account?.config.notificationWindowMinutes ?? 15)
  );
  const [feedback, setFeedback] = useState<{
    tone: FeedbackTone;
    message: string;
  } | null>(null);

  useEffect(() => {
    setUsername(account?.username ?? "");
    setConnectorMode(account?.config.connectorMode ?? "auto");
    setAutomationEnabled(account?.config.automationEnabled === true);
    setSyncEveryMinutes(String(account?.config.syncEveryMinutes ?? 20));
    setNotificationWindowMinutes(
      String(account?.config.notificationWindowMinutes ?? 15)
    );
  }, [account]);

  const statusLabel = account ? INTEGRATION_STATUS_LABELS[account.status] : "Sin conectar";
  const statusTone = account ? toneMap[account.status] : "warning";
  const canTest = Boolean(account?.hasStoredSecret);
  const cardSummary = useMemo(() => {
    if (!account) {
      return "Todavía no hay credenciales SAE guardadas para este espacio.";
    }

    return sanitizeVisibleMessage(account.lastError) ??
      "La cuenta está lista para vincular expedientes y sincronizar SAE.";
  }, [account]);

  const saveMutation = useMutation({
    mutationFn: saveIntegrationAccount,
    onSuccess: async (savedAccount) => {
      await invalidateIntegrationQueries(queryClient);
      setSecret("");
      setFeedback({
        tone: "success",
        message: `Cuenta ${savedAccount.username} preparada para SAE.`
      });
      setIsDialogOpen(false);
    },
    onError: (error) => {
      setFeedback({
        tone: "destructive",
        message: error instanceof Error ? error.message : "No pudimos guardar la cuenta SAE."
      });
    }
  });

  const testMutation = useMutation({
    mutationFn: () => testIntegrationConnection("sae"),
    onSuccess: async (result) => {
      await invalidateIntegrationQueries(queryClient);
      setFeedback({
        tone: result.status === "success" ? "success" : "warning",
        message: result.message
      });
    },
    onError: (error) => {
      setFeedback({
        tone: "destructive",
        message: error instanceof Error ? error.message : "No pudimos probar la conexión."
      });
    }
  });

  const disconnectMutation = useMutation({
    mutationFn: () => disconnectIntegrationAccount(account?.id),
    onSuccess: async () => {
      await invalidateIntegrationQueries(queryClient);
      setFeedback({
        tone: "warning",
        message: "La integración SAE quedó desconectada."
      });
    },
    onError: (error) => {
      setFeedback({
        tone: "destructive",
        message: error instanceof Error ? error.message : "No pudimos desconectar SAE."
      });
    }
  });

  function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();

    void saveMutation.mutateAsync({
      provider: "sae",
      username,
      secret,
      config: {
        connectorMode,
        automationEnabled,
        syncEveryMinutes: Number(syncEveryMinutes),
        notificationWindowMinutes: Number(notificationWindowMinutes)
      }
    });
  }

  return (
    <Card className="panel-strong overflow-hidden rounded-2xl border-border-strong">
      <CardHeader className="relative overflow-hidden">
        <div className="absolute inset-y-0 right-0 w-56 bg-[radial-gradient(circle_at_top_right,rgba(15,92,166,0.14),transparent_68%)]" />
        <div className="relative flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
            <div className="space-y-3">
              <div className="flex flex-wrap items-center gap-2">
                <Badge tone="primary" className="gap-2">
                  <Cable className="h-3.5 w-3.5" />
                  SAE
                </Badge>
                <Badge tone={statusTone}>{statusLabel}</Badge>
              </div>
              <div>
                <CardTitle>Integración con Portal SAE</CardTitle>
                <CardDescription className="mt-2 max-w-2xl">
                  Configuración de acceso, modo de conexión y automatización básica para trabajar con SAE.
                </CardDescription>
              </div>
            </div>
          <div className="flex flex-wrap gap-3">
            <Dialog open={isDialogOpen} onOpenChange={setIsDialogOpen}>
              <DialogTrigger asChild>
                <Button>
                  <Link2 className="h-4 w-4" />
                  {account ? "Actualizar conexión" : "Conectar"}
                </Button>
              </DialogTrigger>
              <DialogContent className="w-[min(92vw,42rem)]">
                <DialogHeader>
                  <DialogTitle>Configurar cuenta SAE</DialogTitle>
                  <DialogDescription>
                    Guardá la cuenta SAE y elegí cómo querés operar la conexión desde esta app.
                  </DialogDescription>
                </DialogHeader>

                <form className="mt-6 space-y-5" onSubmit={handleSubmit}>
                  <div className="grid gap-5 md:grid-cols-2">
                    <label className="space-y-2">
                      <span className="text-sm font-medium">Usuario SAE</span>
                      <Input
                        placeholder="marco.rossi"
                        value={username}
                        onChange={(event) => {
                          setUsername(event.target.value);
                        }}
                        required
                      />
                    </label>
                    <label className="space-y-2">
                      <span className="text-sm font-medium">Clave / secreto</span>
                      <Input
                        placeholder={account?.hasStoredSecret ? "Actualizá si cambió" : "Credencial de acceso"}
                        type="password"
                        value={secret}
                        onChange={(event) => {
                          setSecret(event.target.value);
                        }}
                        required={!account?.hasStoredSecret}
                      />
                    </label>
                  </div>

                  <div className="grid gap-5 md:grid-cols-3">
                    <div className="space-y-2">
                      <span className="text-sm font-medium">Modo de conector</span>
                      <Select
                        value={connectorMode}
                        onValueChange={(value) => {
                          setConnectorMode(value as ConnectorMode);
                        }}
                      >
                        <SelectTrigger>
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="auto">Auto</SelectItem>
                          <SelectItem value="request">Conexión directa</SelectItem>
                          <SelectItem value="browser">Conector local</SelectItem>
                        </SelectContent>
                      </Select>
                      <p className="text-xs leading-5 text-muted">
                        Si elegís conexión local o automática, ejecutá{" "}
                        <span className="font-mono">npm run sae:browser-worker</span> en este equipo.
                      </p>
                    </div>
                    <label className="space-y-2">
                      <span className="text-sm font-medium">Sync cada</span>
                      <Input
                        min="5"
                        step="5"
                        type="number"
                        value={syncEveryMinutes}
                        onChange={(event) => {
                          setSyncEveryMinutes(event.target.value);
                        }}
                      />
                    </label>
                    <label className="space-y-2">
                      <span className="text-sm font-medium">Ventana alertas</span>
                      <Input
                        min="5"
                        step="5"
                        type="number"
                        value={notificationWindowMinutes}
                        onChange={(event) => {
                          setNotificationWindowMinutes(event.target.value);
                        }}
                      />
                    </label>
                  </div>

                  <div className="rounded-xl border border-border bg-surface-strong p-4">
                    <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
                      <div className="space-y-1">
                        <p className="text-sm font-medium">Automatización de sincronización</p>
                        <p className="text-sm leading-6 text-muted">
                          Si está activa, la app intenta correr la sync masiva SAE de forma periódica mientras esta sesión permanezca abierta y la conexión local esté disponible.
                        </p>
                      </div>
                      <button
                        type="button"
                        role="switch"
                        aria-checked={automationEnabled}
                        onClick={() => {
                          setAutomationEnabled((currentValue) => !currentValue);
                        }}
                        className={`inline-flex min-w-[12rem] items-center justify-between rounded-full border px-4 py-2.5 text-sm font-medium transition ${
                          automationEnabled
                            ? "border-success/40 bg-success/12 text-success"
                            : "border-border bg-surface text-muted"
                        }`}
                      >
                        <span className="inline-flex items-center gap-2">
                          <Power className="h-4 w-4" />
                          {automationEnabled ? "Activa" : "Inactiva"}
                        </span>
                        <span className="inline-flex h-6 w-11 items-center rounded-full bg-background/70 px-1">
                          <span
                            className={`h-4 w-4 rounded-full bg-current transition-transform ${
                              automationEnabled ? "translate-x-5" : "translate-x-0"
                            }`}
                          />
                        </span>
                      </button>
                    </div>
                  </div>

                  <div className="rounded-xl border border-border bg-surface-muted p-4 text-sm text-muted">
                    {isAuthenticated
                      ? "La configuración queda guardada para tu cuenta."
                      : "Podés preparar la conexión ahora y guardar todo al iniciar sesión."}
                  </div>

                  <div className="flex justify-end gap-3">
                    <Button
                      type="button"
                      variant="secondary"
                      onClick={() => {
                        setIsDialogOpen(false);
                      }}
                    >
                      Cancelar
                    </Button>
                    <Button disabled={saveMutation.isPending || !username.trim()}>
                      {saveMutation.isPending ? "Guardando..." : "Guardar conexión"}
                    </Button>
                  </div>
                </form>
              </DialogContent>
            </Dialog>

            <Button
              variant="secondary"
              disabled={!canTest || testMutation.isPending}
              onClick={() => {
                void testMutation.mutateAsync();
              }}
            >
              <Wifi className="h-4 w-4" />
              {testMutation.isPending ? "Probando..." : "Probar conexión"}
            </Button>

            <Button
              variant="outline"
              disabled={!account || disconnectMutation.isPending}
              onClick={() => {
                void disconnectMutation.mutateAsync();
              }}
            >
              <ShieldX className="h-4 w-4" />
              Desconectar
            </Button>
          </div>
        </div>
      </CardHeader>

      <CardContent className="space-y-5">
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
          <div className="rounded-xl border border-border bg-surface-strong p-4">
            <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-muted">
              Usuario configurado
            </p>
            <p className="mt-3 text-base font-medium">
              {account?.username ?? "Sin credenciales"}
            </p>
            <p className="mt-1 text-sm text-muted">Proveedor SAE</p>
          </div>
          <div className="rounded-xl border border-border bg-surface-strong p-4">
            <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-muted">
              Modo de conector
            </p>
            <p className="mt-3 text-base font-medium">
              {CONNECTOR_MODE_LABELS[account?.config.connectorMode ?? "auto"]}
            </p>
            <p className="mt-1 text-sm text-muted">Configuración de acceso SAE</p>
          </div>
          <div className="rounded-xl border border-border bg-surface-strong p-4">
            <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-muted">
              Último login
            </p>
            <p className="mt-3 text-base font-medium">{formatDateTime(account?.lastLoginAt)}</p>
            <p className="mt-1 text-sm text-muted">
              {account?.hasStoredSecret ? "Secreto almacenado" : "Sin secreto guardado"}
            </p>
          </div>
          <div className="rounded-xl border border-border bg-surface-strong p-4">
            <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-muted">
              Última sync
            </p>
            <p className="mt-3 text-base font-medium">{formatDateTime(account?.lastSyncAt)}</p>
            <p className="mt-1 text-sm text-muted">
              {account?.config.automationEnabled
                ? `Automatización activa cada ${account?.config.syncEveryMinutes ?? 20} minutos`
                : `Automatización inactiva · frecuencia configurada ${account?.config.syncEveryMinutes ?? 20} min`}
            </p>
          </div>
        </div>

        <div className="grid gap-4 lg:grid-cols-[1.15fr_0.85fr]">
          <div className="rounded-[26px] border border-border bg-surface-muted p-5">
            <div className="flex items-start gap-3">
              <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-primary/12 text-primary">
                <KeyRound className="h-4 w-4" />
              </div>
              <div className="space-y-1">
                <h3 className="text-lg">Estado operativo</h3>
                <p className="text-sm leading-6 text-muted">{cardSummary}</p>
              </div>
            </div>
          </div>

          <div className="rounded-[26px] border border-border bg-surface-muted p-5">
            <div className="flex items-start gap-3">
              <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-success/12 text-success">
                {account?.config.automationEnabled ? (
                  <Clock3 className="h-4 w-4" />
                ) : (
                  <ShieldCheck className="h-4 w-4" />
                )}
              </div>
              <div className="space-y-1">
                <h3 className="text-lg">Capacidad actual</h3>
                <p className="text-sm leading-6 text-muted">
                  {account?.config.automationEnabled
                    ? "La automatización periódica quedó activa mientras esta app permanezca abierta."
                    : "Ya podés vincular expedientes, importar desde SAE y sincronizar actuaciones."}
                </p>
              </div>
            </div>
          </div>
        </div>

        {feedback ? (
          <div
            className={`rounded-xl border px-4 py-4 text-sm ${
              feedback.tone === "success"
                ? "border-success/30 bg-success/10 text-success"
                : feedback.tone === "warning"
                  ? "border-warning/30 bg-warning/10 text-warning"
                  : "border-destructive/30 bg-destructive/10 text-destructive"
            }`}
          >
            {feedback.message}
          </div>
        ) : null}
      </CardContent>
    </Card>
  );
}
