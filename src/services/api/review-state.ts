import { userReviewStateRows } from "@/services/api/mock-data";
import { mapUserReviewState } from "@/services/mappers/caseMappers";
import type { UserReviewStateRow } from "@/types/api";

import { getSupabaseSession, supabaseClient } from "./client";
import {
  getWorkspaceDataMode,
  logSupabaseReadFailure,
  resolveQueryResult
} from "./runtime";

function getDemoReviewStateRow() {
  return userReviewStateRows[0] ?? null;
}

export async function getCurrentUserReviewState() {
  const mode = await getWorkspaceDataMode();

  if (mode === "demo") {
    const row = getDemoReviewStateRow();
    return resolveQueryResult(row ? mapUserReviewState(row) : null, "demo", 120);
  }

  if (!supabaseClient) {
    return null;
  }

  const session = await getSupabaseSession();

  if (!session) {
    return null;
  }

  const { data, error } = await supabaseClient
    .from("user_review_state")
    .select("*")
    .eq("user_id", session.user.id)
    .maybeSingle();

  if (error) {
    logSupabaseReadFailure("user_review_state/get", error.message);
    return null;
  }

  return data ? mapUserReviewState(data as UserReviewStateRow) : null;
}

export async function markUserReviewStateSeen(seenAt = new Date().toISOString()) {
  const mode = await getWorkspaceDataMode();

  if (mode === "demo") {
    const nextRow: UserReviewStateRow = {
      user_id: getDemoReviewStateRow()?.user_id ?? "user-1",
      last_seen_at: seenAt,
      updated_at: seenAt
    };

    if (userReviewStateRows.length) {
      userReviewStateRows[0] = nextRow;
    } else {
      userReviewStateRows.push(nextRow);
    }

    return resolveQueryResult(mapUserReviewState(nextRow), "demo", 80);
  }

  if (!supabaseClient) {
    throw new Error("Supabase no está disponible para actualizar la revisión de novedades.");
  }

  const session = await getSupabaseSession();

  if (!session) {
    throw new Error("Necesitas iniciar sesión para registrar la revisión de novedades.");
  }

  const { data, error } = await supabaseClient
    .from("user_review_state")
    .upsert(
      {
        user_id: session.user.id,
        last_seen_at: seenAt
      },
      { onConflict: "user_id" }
    )
    .select("*")
    .single();

  if (error) {
    throw new Error(`No pudimos registrar la revisión de la bandeja: ${error.message}`);
  }

  return mapUserReviewState(data as UserReviewStateRow);
}
