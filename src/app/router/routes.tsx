import { Suspense, lazy, type ReactNode } from "react";
import { createBrowserRouter, Navigate } from "react-router-dom";

import { AppLayout } from "@/app/layouts/AppLayout";
import { RouteErrorPage } from "@/app/router/RouteErrorPage";

const DashboardPage = lazy(() =>
  import("@/modules/dashboard/pages/DashboardPage").then((module) => ({
    default: module.DashboardPage
  }))
);
const CasesPage = lazy(() =>
  import("@/modules/cases/pages/CasesPage").then((module) => ({
    default: module.CasesPage
  }))
);
const NewCasePage = lazy(() =>
  import("@/modules/cases/pages/NewCasePage").then((module) => ({
    default: module.NewCasePage
  }))
);
const CaseDetailPage = lazy(() =>
  import("@/modules/cases/pages/CaseDetailPage").then((module) => ({
    default: module.CaseDetailPage
  }))
);
const NotificationsInboxPage = lazy(() =>
  import("@/modules/notifications/pages/NotificationsInboxPage").then((module) => ({
    default: module.NotificationsInboxPage
  }))
);
const TasksPage = lazy(() =>
  import("@/modules/tasks/pages/TasksPage").then((module) => ({
    default: module.TasksPage
  }))
);
const AlertsPage = lazy(() =>
  import("@/modules/alerts/pages/AlertsPage").then((module) => ({
    default: module.AlertsPage
  }))
);
const SettingsPage = lazy(() =>
  import("@/modules/settings/pages/SettingsPage").then((module) => ({
    default: module.SettingsPage
  }))
);
const IntegrationsPage = lazy(() =>
  import("@/modules/settings/pages/IntegrationsPage").then((module) => ({
    default: module.IntegrationsPage
  }))
);

function withSuspense(element: ReactNode) {
  return (
    <Suspense
      fallback={
        <div className="panel-surface rounded-xl px-6 py-12 text-sm text-muted">
          Cargando módulo...
        </div>
      }
    >
      {element}
    </Suspense>
  );
}

export const router = createBrowserRouter([
  {
    path: "/",
    element: <AppLayout />,
    errorElement: <RouteErrorPage />,
    children: [
      { index: true, element: <Navigate to="/dashboard" replace /> },
      { path: "dashboard", element: withSuspense(<DashboardPage />) },
      { path: "expedientes", element: withSuspense(<CasesPage />) },
      { path: "expedientes/nuevo", element: withSuspense(<NewCasePage />) },
      {
        path: "expedientes/:caseId",
        element: withSuspense(<CaseDetailPage />),
        errorElement: <RouteErrorPage />
      },
      { path: "operativa", element: withSuspense(<NotificationsInboxPage />) },
      { path: "bandeja-operativa", element: <Navigate to="/operativa" replace /> },
      { path: "novedades", element: <Navigate to="/operativa" replace /> },
      { path: "tareas", element: withSuspense(<TasksPage />) },
      { path: "alertas", element: withSuspense(<AlertsPage />) },
      { path: "configuracion", element: withSuspense(<SettingsPage />) },
      {
        path: "configuracion/integraciones",
        element: withSuspense(<IntegrationsPage />)
      }
    ]
  }
]);
