import type {
  OperationalEventInboxItem,
  OperationalEventUrgency
} from "@/types/domain";

import { readOperationalEventClassification } from "./operationalEventUi";

export type OperationalGroupKey =
  | "traslados"
  | "planillas"
  | "sentencias"
  | "prueba"
  | "control"
  | "otros";

export interface OperationalWorkGroup {
  key: OperationalGroupKey;
  title: string;
  shortLabel: string;
  helper: string;
  primaryActionLabel: string;
  count: number;
  caseCount: number;
  urgency: OperationalEventUrgency;
  lastActivityAt: string;
  attentionScore: number;
  items: OperationalEventInboxItem[];
  previewItems: OperationalEventInboxItem[];
  hiddenCount: number;
}

const urgencyRank: Record<OperationalEventUrgency, number> = {
  critica: 4,
  alta: 3,
  media: 2,
  baja: 1
};

const groupCopy: Record<
  OperationalGroupKey,
  Pick<OperationalWorkGroup, "title" | "shortLabel" | "helper" | "primaryActionLabel">
> = {
  traslados: {
    title: "Traslados pendientes",
    shortLabel: "traslados",
    helper: "Frente para revisar y responder con criterio procesal.",
    primaryActionLabel: "Revisar traslados"
  },
  planillas: {
    title: "Planillas para validar",
    shortLabel: "planillas",
    helper: "Bloque de cálculo, liquidación y control de montos.",
    primaryActionLabel: "Validar planillas"
  },
  sentencias: {
    title: "Sentencias para revisar",
    shortLabel: "sentencias",
    helper: "Resoluciones con impacto directo sobre la estrategia.",
    primaryActionLabel: "Revisar sentencias"
  },
  prueba: {
    title: "Prueba para revisar",
    shortLabel: "prueba",
    helper: "Actuaciones probatorias que pueden cambiar la lectura del caso.",
    primaryActionLabel: "Revisar prueba"
  },
  control: {
    title: "Control y seguimiento",
    shortLabel: "control",
    helper: "Frente de verificación, cumplimiento y seguimiento operativo.",
    primaryActionLabel: "Controlar casos"
  },
  otros: {
    title: "Actuaciones para revisar",
    shortLabel: "actuaciones",
    helper: "Señales relevantes que todavía no encajan en un carril específico.",
    primaryActionLabel: "Revisar actuaciones"
  }
};

function compareEvents(left: OperationalEventInboxItem, right: OperationalEventInboxItem) {
  const urgencyOrder = urgencyRank[right.urgency] - urgencyRank[left.urgency];

  if (urgencyOrder !== 0) {
    return urgencyOrder;
  }

  const attentionOrder = right.attentionScore - left.attentionScore;

  if (attentionOrder !== 0) {
    return attentionOrder;
  }

  return new Date(right.detectedAt).getTime() - new Date(left.detectedAt).getTime();
}

function resolveOperationalGroupKey(event: OperationalEventInboxItem): OperationalGroupKey {
  const classification = readOperationalEventClassification(event.metadata);
  const movementType = classification.movementType;
  const workflow = classification.suggestedWorkflow;

  if (
    movementType === "traslado" ||
    movementType === "intimacion" ||
    workflow === "revisar_y_responder" ||
    workflow === "preparar_escrito"
  ) {
    return "traslados";
  }

  if (
    movementType === "planilla" ||
    movementType === "liquidacion" ||
    workflow === "validar_calculo"
  ) {
    return "planillas";
  }

  if (movementType === "sentencia" || workflow === "revisar_sentencia") {
    return "sentencias";
  }

  if (movementType === "prueba" || workflow === "revisar_prueba") {
    return "prueba";
  }

  if (
    movementType === "decreto" ||
    movementType === "providencia" ||
    movementType === "embargo" ||
    movementType === "cedula" ||
    movementType === "audiencia" ||
    movementType === "oficio" ||
    movementType === "informe" ||
    movementType === "ejecucion" ||
    movementType === "escrito_parte" ||
    workflow === "revisar_documento" ||
    workflow === "controlar_cumplimiento" ||
    workflow === "verificar_plazo" ||
    workflow === "seguimiento_simple" ||
    event.eventType === "new_document" ||
    event.eventType === "state_change"
  ) {
    return "control";
  }

  return "otros";
}

function compareGroups(left: OperationalWorkGroup, right: OperationalWorkGroup) {
  const urgencyOrder = urgencyRank[right.urgency] - urgencyRank[left.urgency];

  if (urgencyOrder !== 0) {
    return urgencyOrder;
  }

  if (right.count !== left.count) {
    return right.count - left.count;
  }

  if (right.attentionScore !== left.attentionScore) {
    return right.attentionScore - left.attentionScore;
  }

  return new Date(right.lastActivityAt).getTime() - new Date(left.lastActivityAt).getTime();
}

export function buildOperationalWorkGroups(events: OperationalEventInboxItem[]) {
  const buckets = new Map<OperationalGroupKey, OperationalEventInboxItem[]>();

  for (const event of [...events].sort(compareEvents)) {
    const key = resolveOperationalGroupKey(event);
    const currentItems = buckets.get(key) ?? [];
    currentItems.push(event);
    buckets.set(key, currentItems);
  }

  return Array.from(buckets.entries())
    .map(([key, rawItems]) => {
      const items = [...rawItems].sort(compareEvents);
      const caseCount = new Set(items.map((item) => item.trackedCaseId)).size;
      const urgency = items.reduce<OperationalEventUrgency>((currentValue, item) => {
        return urgencyRank[item.urgency] > urgencyRank[currentValue] ? item.urgency : currentValue;
      }, items[0]?.urgency ?? "media");
      const attentionScore = items.reduce(
        (currentValue, item) => Math.max(currentValue, item.attentionScore),
        0
      );

      return {
        key,
        ...groupCopy[key],
        count: items.length,
        caseCount,
        urgency,
        lastActivityAt: items[0]?.detectedAt ?? new Date().toISOString(),
        attentionScore,
        items,
        previewItems: items.slice(0, 3),
        hiddenCount: Math.max(items.length - 3, 0)
      } satisfies OperationalWorkGroup;
    })
    .sort(compareGroups);
}
