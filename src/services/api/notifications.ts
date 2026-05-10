import { caseNotificationRows, trackedCaseRows } from "@/services/api/mock-data";
import { mapCaseNotification, mapTrackedCase } from "@/services/mappers/caseMappers";
import type { CaseNotificationRow, TrackedCaseRow } from "@/types/api";

import { supabaseClient } from "./client";
import {
  compareDatesDesc,
  getWorkspaceDataMode,
  listSupabaseRows,
  resolveQueryResult
} from "./runtime";

export interface NotificationFiltersInput {
  reviewStatus?: string;
  priority?: string;
  trackedCaseId?: string;
}

export async function getNotifications(filters: NotificationFiltersInput = {}) {
  const mode = await getWorkspaceDataMode();

  const cases =
    mode === "live" && supabaseClient
      ? (
          await listSupabaseRows<TrackedCaseRow>(
            supabaseClient.from("tracked_cases").select("*"),
            "notifications/tracked_cases"
          )
        ).map(mapTrackedCase)
      : trackedCaseRows.map(mapTrackedCase);

  const notifications =
    mode === "live" && supabaseClient
      ? (
          await listSupabaseRows<CaseNotificationRow>(
            supabaseClient
              .from("case_notifications")
              .select("*")
              .order("notification_date", { ascending: false }),
            "notifications/case_notifications"
          )
        ).map(mapCaseNotification)
      : caseNotificationRows
          .map(mapCaseNotification)
          .sort((left, right) => compareDatesDesc(left.notificationDate, right.notificationDate));

  const filteredNotifications = notifications
    .map((notification) => ({
      ...notification,
      trackedCase: cases.find((trackedCase) => trackedCase.id === notification.trackedCaseId)
    }))
    .filter((notification) => {
      const matchesReview = filters.reviewStatus
        ? notification.reviewStatus === filters.reviewStatus
        : true;

      const matchesPriority = filters.priority
        ? notification.trackedCase?.priority === filters.priority
        : true;

      const matchesCase = filters.trackedCaseId
        ? notification.trackedCaseId === filters.trackedCaseId
        : true;

      return matchesReview && matchesPriority && matchesCase;
    })
    .sort((left, right) => compareDatesDesc(left.notificationDate, right.notificationDate));

  return resolveQueryResult(filteredNotifications, mode);
}
