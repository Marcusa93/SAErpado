import { AlertTriangle, ArrowLeft, RefreshCcw } from "lucide-react";
import { isRouteErrorResponse, useRouteError } from "react-router-dom";

import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";

function describeRouteError(error: unknown) {
  if (isRouteErrorResponse(error)) {
    return {
      title: error.status === 404 ? "No encontramos esta vista" : "No pudimos abrir esta vista",
      description:
        typeof error.data === "string" && error.data.trim()
          ? error.data
          : error.status === 404
            ? "La ruta que intentaste abrir no está disponible en esta sesión."
            : "La app encontró un problema al cargar esta pantalla.",
      technical: `${error.status} ${error.statusText}`.trim()
    };
  }

  if (error instanceof Error) {
    return {
      title: "No pudimos cargar esta pantalla",
      description:
        "La app encontró un problema inesperado. Podés volver o recargar para retomar el trabajo.",
      technical: error.message
    };
  }

  return {
    title: "No pudimos cargar esta pantalla",
    description:
      "La app encontró un problema inesperado. Podés volver o recargar para retomar el trabajo.",
    technical: undefined
  };
}

export function RouteErrorPage() {
  const routeError = useRouteError();
  const errorState = describeRouteError(routeError);

  return (
    <div className="mx-auto flex min-h-[52vh] w-full max-w-3xl items-center justify-center px-4 py-10 sm:px-6">
      <Card className="brand-frame w-full overflow-hidden">
        <CardContent className="space-y-6 px-6 py-8 sm:px-8 sm:py-9">
          <div className="flex items-start gap-4">
            <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-lg bg-destructive/12 text-destructive shadow-[0_14px_30px_rgba(152,39,39,0.14)]">
              <AlertTriangle className="h-6 w-6" />
            </div>
            <div className="space-y-2">
              <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-destructive">
                Pantalla no disponible
              </p>
              <h1 className="text-2xl font-semibold tracking-tight text-foreground">
                {errorState.title}
              </h1>
              <p className="max-w-xl text-sm leading-6 text-muted">
                {errorState.description}
              </p>
            </div>
          </div>

          {import.meta.env.DEV && errorState.technical ? (
            <div className="rounded-[20px] border border-border bg-surface px-4 py-3 text-xs leading-6 text-muted">
              {errorState.technical}
            </div>
          ) : null}

          <div className="flex flex-wrap gap-3">
            <Button
              variant="secondary"
              onClick={() => {
                window.history.back();
              }}
            >
              <ArrowLeft className="h-4 w-4" />
              Volver
            </Button>
            <Button
              variant="primary"
              onClick={() => {
                window.location.reload();
              }}
            >
              <RefreshCcw className="h-4 w-4" />
              Recargar
            </Button>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
