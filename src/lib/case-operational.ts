import type {
  CaseLatestActivity,
  CaseMovement,
  CaseTask,
  MovementAutoTag
} from "@/types/domain";
import { getLatestChronologyItem } from "@/lib/case-chronology";

const MOVEMENT_TAG_PATTERNS: Array<{
  tag: MovementAutoTag;
  patterns: RegExp[];
}> = [
  {
    tag: "traslado",
    patterns: [/\btraslado\b/, /\bse corre traslado\b/]
  },
  {
    tag: "audiencia",
    patterns: [/\baudiencia\b/, /\bfija audiencia\b/, /\bse señala audiencia\b/]
  },
  {
    tag: "sentencia",
    patterns: [/\bsentencia\b/, /\bautos para sentencia\b/]
  },
  {
    tag: "cedula",
    patterns: [/\bcedula\b/, /\bc[eé]dula\b/, /\bc[eé]dulas\b/]
  }
];

function normalizeText(value: string | undefined) {
  return (value ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();
}

function buildMovementSearchText(movement: Pick<CaseMovement, "title" | "body" | "movementType">) {
  return normalizeText([movement.title, movement.body, movement.movementType].filter(Boolean).join(" "));
}

export function deriveMovementAutoTags(
  movement: Pick<CaseMovement, "title" | "body" | "movementType">
): MovementAutoTag[] {
  const searchText = buildMovementSearchText(movement);

  return MOVEMENT_TAG_PATTERNS.flatMap((entry) =>
    entry.patterns.some((pattern) => pattern.test(searchText)) ? [entry.tag] : []
  );
}

function deriveInterpretedStatusLabel(
  movement: CaseMovement | undefined,
  fallbackStatus?: string
) {
  if (!movement) {
    return fallbackStatus ?? "Sin interpretación";
  }

  const searchText = buildMovementSearchText(movement);

  if (searchText.includes("autos para sentencia") || movement.autoTags.includes("sentencia")) {
    return "A despacho / sentencia";
  }

  if (movement.autoTags.includes("audiencia")) {
    return "Audiencia fijada";
  }

  if (movement.autoTags.includes("traslado")) {
    return "Traslado en curso";
  }

  if (movement.autoTags.includes("cedula")) {
    return "Cédula diligenciada";
  }

  if (searchText.includes("prueba") || searchText.includes("pericia")) {
    return "Etapa probatoria";
  }

  if (searchText.includes("decreto")) {
    return "Decreto reciente";
  }

  return fallbackStatus ?? "Seguimiento activo";
}

export function deriveCaseOperationalSummary(
  movements: CaseMovement[],
  fallbackStatus?: string
): {
  interpretedProceduralStatus: string;
  latestRelevantMovement?: CaseLatestActivity;
} {
  const latestMovement = getLatestChronologyItem(movements);

  return {
    interpretedProceduralStatus: deriveInterpretedStatusLabel(
      latestMovement,
      fallbackStatus
    ),
    latestRelevantMovement: latestMovement
        ? {
          title: latestMovement.title,
          date: latestMovement.movementDate,
          dateInfo: latestMovement.dateInfo,
          movementType: latestMovement.movementType,
          autoTags: latestMovement.autoTags
        }
      : undefined
  };
}

export function attachRelatedMovementContext(
  tasks: CaseTask[],
  movements: CaseMovement[]
) {
  const movementTitles = new Map(movements.map((movement) => [movement.id, movement.title]));

  return tasks.map((task) => ({
    ...task,
    relatedMovementTitle: task.relatedMovementId
      ? movementTitles.get(task.relatedMovementId)
      : undefined
  }));
}
