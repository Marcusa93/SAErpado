import { Outlet } from "react-router-dom";

import { useAuth } from "@/app/providers/AuthProvider";
import { AuthAccessDialog } from "@/components/shared/AuthAccessDialog";
import { AppSidebar } from "@/components/shared/AppSidebar";
import { Topbar } from "@/components/shared/Topbar";

export function AppLayout() {
  const { isAuthenticated, loading } = useAuth();

  return (
    <div className="min-h-screen bg-background text-foreground">
      <div className="flex min-h-screen">
        <AppSidebar />
        <div className="flex min-w-0 flex-1 flex-col">
          <Topbar />
          <main className="shell-grid relative flex-1 overflow-auto px-4 py-3 sm:px-5 sm:py-4">
            <div className="relative mx-auto flex w-full max-w-[1400px] flex-col gap-4">
              {!loading && !isAuthenticated ? (
                <div className="panel-surface flex flex-col items-start justify-between gap-4 rounded-[16px] px-3 py-3 sm:flex-row sm:items-center">
                  <div>
                    <p className="text-sm font-semibold text-foreground">
                      Sin sesión activa
                    </p>
                    <p className="mt-1 text-sm text-muted">
                      Estás viendo expedientes de ejemplo. Para recuperar tus expedientes reales, iniciá sesión con tu cuenta.
                    </p>
                  </div>
                  <AuthAccessDialog />
                </div>
              ) : null}
              <Outlet />
            </div>
          </main>
        </div>
      </div>
    </div>
  );
}
