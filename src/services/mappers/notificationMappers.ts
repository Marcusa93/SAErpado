import type { CaseNotification } from "@/types/domain";

export function groupNotificationsByReviewState(notifications: CaseNotification[]) {
  return notifications.reduce(
    (accumulator, notification) => {
      accumulator[notification.reviewStatus].push(notification);
      return accumulator;
    },
    {
      pendiente: [] as CaseNotification[],
      en_revision: [] as CaseNotification[],
      revisada: [] as CaseNotification[],
      descartada: [] as CaseNotification[]
    }
  );
}
