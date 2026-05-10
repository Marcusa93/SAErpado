import { getSupabaseSession, withMockLatency } from "./client";
import { parseJudicialDateString } from "@/lib/legal-date";

export type WorkspaceDataMode = "demo" | "live";

interface QueryResultLike {
  data: unknown;
  error: { message: string } | null;
}

export async function getWorkspaceDataMode(): Promise<WorkspaceDataMode> {
  const session = await getSupabaseSession();

  return session ? "live" : "demo";
}

export async function hasAuthenticatedSession() {
  return (await getWorkspaceDataMode()) === "live";
}

export function logSupabaseReadFailure(scope: string, message: string) {
  console.warn(`[api:${scope}] ${message}`);
}

export async function listSupabaseRows<T>(
  query: PromiseLike<QueryResultLike>,
  scope: string
) {
  const result = await query;

  if (result.error) {
    logSupabaseReadFailure(scope, result.error.message);
    return [] as T[];
  }

  return (result.data ?? []) as T[];
}

export function compareDatesDesc(value?: string, other?: string) {
  const left = value ? parseJudicialDateString(value) ?? value : undefined;
  const right = other ? parseJudicialDateString(other) ?? other : undefined;
  return new Date(right ?? 0).getTime() - new Date(left ?? 0).getTime();
}

export function compareDatesAsc(value?: string, other?: string) {
  const normalizedLeft = value ? parseJudicialDateString(value) ?? value : undefined;
  const normalizedRight = other ? parseJudicialDateString(other) ?? other : undefined;
  const leftDate = normalizedLeft ? new Date(normalizedLeft).getTime() : Number.POSITIVE_INFINITY;
  const rightDate = normalizedRight ? new Date(normalizedRight).getTime() : Number.POSITIVE_INFINITY;

  return leftDate - rightDate;
}

export function isUuid(value: string) {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
    value
  );
}

export async function resolveQueryResult<T>(
  value: T,
  mode: WorkspaceDataMode,
  delayMs = 180
) {
  return mode === "demo" ? withMockLatency(value, delayMs) : value;
}
