import { BellRing } from "lucide-react";

import { EmptyState } from "@/components/shared/EmptyState";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { useDashboard } from "@/hooks/useDashboard";
import { formatDateTime } from "@/lib/formatters";

export function AlertsPage() {
  const { data } = useDashboard();
  const alerts = data?.recentAlerts ?? [];

  return (
    <div className="space-y-6">
      {alerts.length ? (
        <div className="grid gap-4">
          {alerts.map((alert) => (
            <Card key={alert.id}>
              <CardHeader>
                <CardTitle>{alert.summary}</CardTitle>
                <CardDescription>{formatDateTime(alert.sentAt)}</CardDescription>
              </CardHeader>
              <CardContent className="space-y-2 text-sm text-muted">
                <p>Canal: {alert.channel}</p>
                <p>Destinatario: {alert.recipient}</p>
                <p>Estado: {alert.status}</p>
                {alert.result ? <p>Resultado: {alert.result}</p> : null}
              </CardContent>
            </Card>
          ))}
        </div>
      ) : (
        <EmptyState
          icon={BellRing}
          title="Todavía no hay alertas registradas"
          description="Cuando el motor de alertas emita o falle un aviso, aparecerá acá."
        />
      )}
    </div>
  );
}
