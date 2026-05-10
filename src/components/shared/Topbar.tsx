import {
  Bell,
  LogOut,
  Settings,
  UserRound
} from "lucide-react";
import { useLocation } from "react-router-dom";

import { useAuth } from "@/app/providers/AuthProvider";
import { AuthAccessDialog } from "@/components/shared/AuthAccessDialog";
import { BrowserConnectorStatusBadge } from "@/components/shared/BrowserConnectorStatusBadge";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger
} from "@/components/ui/dropdown-menu";
import { initialsFromName } from "@/lib/utils";

const routeMeta = [
  {
    path: "/dashboard",
    title: "Dashboard",
    description: "Resumen ejecutivo del estado procesal y operativo."
  },
  {
    path: "/expedientes",
    title: "Expedientes",
    description: "Seguimiento integral con filtros, prioridades y sincronización."
  },
  {
    path: "/operativa",
    title: "Bandeja operativa",
    description: "Triage jurídico centralizado para decidir rápido y actuar con contexto."
  },
  {
    path: "/tareas",
    title: "Tareas",
    description: "Acción humana organizada por prioridad y vencimiento."
  },
  {
    path: "/alertas",
    title: "Alertas",
    description: "Auditoría de envíos y control de ruido operativo."
  },
  {
    path: "/configuracion",
    title: "Configuración",
    description: "Preferencias generales, reglas y conectores."
  }
] as const;

export function Topbar() {
  const { pathname } = useLocation();
  const { identity, isAuthenticated, loading, signOut } = useAuth();
  const alertCount = 0;

  const currentRoute = routeMeta
    .slice()
    .sort((left, right) => right.path.length - left.path.length)
    .find((item) => pathname.startsWith(item.path));

  return (
    <header className="sticky top-0 z-30 border-b border-border bg-background/92 backdrop-blur-xl">
      <div className="mx-auto flex w-full max-w-[1400px] items-center justify-between gap-3 px-4 py-2.5 sm:px-6">
        <div className="min-w-0">
          <h2 className="truncate text-lg font-semibold text-foreground">
            {currentRoute?.title ?? "Centro de mando"}
          </h2>
        </div>

        <div className="flex shrink-0 items-center gap-2.5">
          <BrowserConnectorStatusBadge enabled={isAuthenticated} />
          <button
            type="button"
            className="relative inline-flex h-8 w-8 items-center justify-center rounded-full border border-border bg-surface-strong text-muted transition hover:text-foreground"
            title="Alertas"
          >
            <Bell className="h-4 w-4" />
            {alertCount > 0 ? (
              <span className="absolute -right-1 -top-1 inline-flex min-w-[1rem] items-center justify-center rounded-full bg-primary px-1 text-[10px] font-semibold leading-4 text-primary-foreground">
                {alertCount}
              </span>
            ) : null}
          </button>
          {isAuthenticated ? (
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <button className="panel-surface flex items-center gap-2.5 rounded-lg px-2 py-1.5 text-left">
                  <div className="flex h-8 w-8 items-center justify-center rounded-[10px] bg-primary text-xs text-primary-foreground">
                    {initialsFromName(identity.fullName)}
                  </div>
                  <div className="max-w-[140px]">
                    <p className="truncate text-sm font-semibold">{identity.fullName}</p>
                  </div>
                </button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                <DropdownMenuItem>
                  <UserRound className="h-4 w-4" />
                  {identity.email}
                </DropdownMenuItem>
                <DropdownMenuItem>
                  <Settings className="h-4 w-4" />
                  Preferencias
                </DropdownMenuItem>
                <DropdownMenuItem
                  onClick={() => {
                    void signOut();
                  }}
                >
                  <LogOut className="h-4 w-4" />
                  Cerrar sesión
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          ) : !loading ? (
            <AuthAccessDialog />
          ) : (
            <div className="panel-surface rounded-lg px-2 py-1.5 text-sm text-muted">
              Cargando acceso...
            </div>
          )}
        </div>
      </div>
    </header>
  );
}
