import { caseMovementRows, caseTaskRows, trackedCaseRows } from "@/services/api/mock-data";
import { attachRelatedMovementContext } from "@/lib/case-operational";
import { buildMovementDateInfo } from "@/lib/legal-date";
import { mapCaseTask, mapTrackedCase } from "@/services/mappers/caseMappers";
import type { CaseTaskRow, TrackedCaseRow } from "@/types/api";

import { supabaseClient } from "./client";
import {
  compareDatesAsc,
  getWorkspaceDataMode,
  listSupabaseRows,
  resolveQueryResult
} from "./runtime";

export async function getTasks() {
  const mode = await getWorkspaceDataMode();

  const cases =
    mode === "live" && supabaseClient
      ? (
          await listSupabaseRows<TrackedCaseRow>(
            supabaseClient.from("tracked_cases").select("*"),
            "tasks/tracked_cases"
          )
        ).map(mapTrackedCase)
      : trackedCaseRows.map(mapTrackedCase);

  const tasks =
    mode === "live" && supabaseClient
      ? (
          await listSupabaseRows<CaseTaskRow>(
            supabaseClient
              .from("case_tasks")
              .select("*")
              .order("due_at", { ascending: true, nullsFirst: false })
              .order("created_at", { ascending: false }),
            "tasks/case_tasks"
          )
        ).map(mapCaseTask)
      : caseTaskRows.map(mapCaseTask);

  const relatedMovementIds = Array.from(
    new Set(
      tasks
        .map((task) => task.relatedMovementId)
        .filter((value): value is string => Boolean(value))
    )
  );

  const movementContext =
    mode === "live" && supabaseClient
      ? relatedMovementIds.length
        ? await listSupabaseRows<{ id: string; title: string }>(
            supabaseClient
              .from("case_movements")
              .select("id, title")
              .in("id", relatedMovementIds),
            "tasks/case_movements_context"
          )
        : []
      : caseMovementRows
          .filter((movement) => relatedMovementIds.includes(movement.id))
          .map((movement) => ({ id: movement.id, title: movement.title }));

  const tasksWithMovementContext = attachRelatedMovementContext(
    tasks,
    movementContext.map((movement) => {
      const movementStub = {
        id: movement.id,
        trackedCaseId: "",
        movementDate: "",
        title: movement.title,
        source: "sae" as const,
        fingerprint: movement.id,
        rawPayload: {},
        autoTags: [],
        isReviewed: false,
        reviewStatus: "pendiente" as const,
        detectedAt: "",
        createdAt: ""
      };

      return {
        ...movementStub,
        dateInfo: buildMovementDateInfo(movementStub)
      };
    })
  );

  const enrichedTasks = tasksWithMovementContext
    .map((task) => ({
      ...task,
      trackedCase: cases.find((trackedCase) => trackedCase.id === task.trackedCaseId)
    }))
    .sort((left, right) => compareDatesAsc(left.dueAt, right.dueAt));

  return resolveQueryResult(enrichedTasks, mode);
}
