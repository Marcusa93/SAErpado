import type { CaseAiBrief, CaseMovement } from "@/types/domain";
import { judicialDatesMatch } from "@/lib/legal-date";

function normalizeText(value: string | undefined) {
  if (typeof value !== "string") {
    return "";
  }

  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();
}

export function matchesFocusMovement(
  movement: Pick<CaseMovement, "title" | "movementDate">,
  aiBrief:
    | Pick<CaseAiBrief, "focusMovementTitle" | "focusMovementDate">
    | undefined
) {
  if (!aiBrief?.focusMovementTitle) {
    return false;
  }

  const sameTitle =
    normalizeText(movement.title) === normalizeText(aiBrief.focusMovementTitle);

  if (!sameTitle) {
    return false;
  }

  if (!aiBrief.focusMovementDate) {
    return true;
  }

  return judicialDatesMatch(movement.movementDate, aiBrief.focusMovementDate);
}

export function findFocusMovement<T extends Pick<CaseMovement, "title" | "movementDate">>(
  movements: T[],
  aiBrief:
    | Pick<CaseAiBrief, "focusMovementTitle" | "focusMovementDate">
    | undefined
) {
  return movements.find((movement) => matchesFocusMovement(movement, aiBrief));
}
