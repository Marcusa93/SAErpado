import { ArrowRight } from "lucide-react";
import { Link } from "react-router-dom";

import { PriorityBadge } from "@/components/shared/PriorityBadge";
import { StatusBadge } from "@/components/shared/StatusBadge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { describeNotificationDate } from "@/lib/legal-date";
import type { CaseNotification, TrackedCase } from "@/types/domain";

interface RecentNotificationsProps {
  notifications: CaseNotification[];
  trackedCases: TrackedCase[];
}

export function RecentNotifications({
  notifications,
  trackedCases
}: RecentNotificationsProps) {
  return (
    <Card className="h-full">
      <CardHeader className="flex-row items-end justify-between">
        <div>
          <CardTitle>Notificaciones recientes</CardTitle>
          <CardDescription>Lo último que entró a tu bandeja operativa.</CardDescription>
        </div>
        <Button asChild variant="ghost" size="sm">
          <Link to="/operativa">
            Abrir inbox
            <ArrowRight className="h-4 w-4" />
          </Link>
        </Button>
      </CardHeader>
      <CardContent className="space-y-4">
        {notifications.map((notification) => {
          const trackedCase = trackedCases.find((entry) => entry.id === notification.trackedCaseId);

          return (
            <article
              key={notification.id}
              className="rounded-xl border border-border bg-surface-strong p-4"
            >
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <div className="flex flex-wrap gap-2">
                    <StatusBadge status={trackedCase?.internalStatus ?? "activo"} />
                    <PriorityBadge priority={trackedCase?.priority ?? "media"} />
                  </div>
                  <h4 className="mt-3 text-lg">{notification.subject}</h4>
                  <p className="mt-1 text-sm text-muted">
                    {trackedCase?.caseNumber} · {trackedCase?.caption}
                  </p>
                </div>
                <p className="text-sm text-muted">
                  {describeNotificationDate(notification.dateInfo, notification.notificationDate)}
                </p>
              </div>
              <p className="mt-3 text-sm leading-6 text-muted">{notification.body}</p>
            </article>
          );
        })}
      </CardContent>
    </Card>
  );
}
