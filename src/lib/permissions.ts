export type AppAction =
  | "tracked_cases.create"
  | "tracked_cases.update"
  | "tracked_cases.sync"
  | "notifications.review"
  | "tasks.create"
  | "alerts.read"
  | "settings.manage";

const grantedActions: AppAction[] = [
  "tracked_cases.create",
  "tracked_cases.update",
  "tracked_cases.sync",
  "notifications.review",
  "tasks.create",
  "alerts.read",
  "settings.manage"
];

export function can(action: AppAction) {
  return grantedActions.includes(action);
}
