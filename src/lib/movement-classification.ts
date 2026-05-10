import type {
  CaseAiBrief,
  CaseMovementCategory,
  CaseMovementIntent,
  CaseMovementType,
  CaseSuggestedWorkflow
} from "@/types/domain";

export interface MovementOperationalClassification {
  movementType: CaseMovementType;
  movementCategory: CaseMovementCategory;
  movementIntent: CaseMovementIntent;
  suggestedWorkflow: CaseSuggestedWorkflow;
}

interface MovementClassificationInput {
  title?: string;
  body?: string;
  movementType?: string;
}

type MovementAiContext = Pick<
  CaseAiBrief,
  | "focusMovementTitle"
  | "focusMovementSummary"
  | "statusHeadline"
  | "summary"
  | "whyItMatters"
  | "nextStep"
> &
  Partial<
    Pick<
      CaseAiBrief,
      | "movementType"
      | "movementCategory"
      | "movementIntent"
      | "suggestedWorkflow"
    >
  >;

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

function includesAny(text: string, terms: string[]) {
  return terms.some((term) => text.includes(term));
}

const ADMINISTRATIVE_NOISE_TERMS = [
  "acta de sorteo",
  "cargo digital",
  "cargo de exptes",
  "cargo de expedientes",
  "pase a despacho",
  "pasa a despacho",
  "recepcion",
  "recepción",
  "radicacion",
  "radicación",
  "constancia",
  "remision",
  "remisión"
];

const STRONG_OPERATIONAL_TERMS = [
  "traslado",
  "sentencia",
  "autos para sentencia",
  "intimacion",
  "intimación",
  "audiencia",
  "planilla",
  "liquidacion",
  "liquidación",
  "embargo",
  "ejecucion",
  "ejecución",
  "prueba",
  "pericia",
  "documental",
  "testimonial",
  "oficio",
  "informe",
  "cedula",
  "cédula",
  "decreto",
  "providencia",
  "apel"
];

function classifyFromText(text: string): MovementOperationalClassification | undefined {
  if (!text) {
    return undefined;
  }

  if (
    includesAny(text, ADMINISTRATIVE_NOISE_TERMS) &&
    !includesAny(text, STRONG_OPERATIONAL_TERMS)
  ) {
    return {
      movementType: "otro",
      movementCategory: "otro",
      movementIntent: "sin_accion_clara",
      suggestedWorkflow: "seguimiento_simple"
    };
  }

  if (
    includesAny(text, [
      "sentencia",
      "resuelvo",
      "fallo",
      "resolucion definitiva",
      "autos para sentencia"
    ])
  ) {
    return {
      movementType: "sentencia",
      movementCategory: "decision",
      movementIntent: "requiere_revision",
      suggestedWorkflow: "revisar_sentencia"
    };
  }

  if (includesAny(text, ["planilla", "liquidacion", "liquidación", "fiscal"])) {
    return {
      movementType: text.includes("planilla") ? "planilla" : "liquidacion",
      movementCategory: "control",
      movementIntent: "requiere_control",
      suggestedWorkflow: "validar_calculo"
    };
  }

  if (includesAny(text, ["traslado", "correr traslado", "correse traslado", "vista"])) {
    return {
      movementType: "traslado",
      movementCategory: "impulso",
      movementIntent: "requiere_respuesta",
      suggestedWorkflow: "revisar_y_responder"
    };
  }

  if (includesAny(text, ["intimacion", "intimación", "intimese", "intimar"])) {
    return {
      movementType: "intimacion",
      movementCategory: "control",
      movementIntent: "requiere_control",
      suggestedWorkflow: "controlar_cumplimiento"
    };
  }

  if (includesAny(text, ["embargo", "traba", "ejecucion", "ejecución", "ejecutese", "ejecutar"])) {
    return {
      movementType: includesAny(text, ["embargo", "traba"]) ? "embargo" : "ejecucion",
      movementCategory: "ejecucion",
      movementIntent: "requiere_control",
      suggestedWorkflow: "controlar_cumplimiento"
    };
  }

  if (includesAny(text, ["audiencia", "comparendo"])) {
    return {
      movementType: "audiencia",
      movementCategory: "audiencia",
      movementIntent: "requiere_seguimiento",
      suggestedWorkflow: "verificar_plazo"
    };
  }

  if (
    includesAny(text, [
      "prueba",
      "pericia",
      "testimonial",
      "documental",
      "absolve posiciones"
    ])
  ) {
    return {
      movementType: "prueba",
      movementCategory: "prueba",
      movementIntent: "requiere_revision",
      suggestedWorkflow: "revisar_prueba"
    };
  }

  if (includesAny(text, ["cedula", "cédula", "notifiquese", "notifíquese"])) {
    return {
      movementType: "cedula",
      movementCategory: "comunicacion",
      movementIntent: "requiere_control",
      suggestedWorkflow: "verificar_plazo"
    };
  }

  if (includesAny(text, ["oficio"])) {
    return {
      movementType: "oficio",
      movementCategory: "comunicacion",
      movementIntent: "requiere_seguimiento",
      suggestedWorkflow: "controlar_cumplimiento"
    };
  }

  if (includesAny(text, ["informe"])) {
    return {
      movementType: "informe",
      movementCategory: "control",
      movementIntent: "requiere_revision",
      suggestedWorkflow: "revisar_documento"
    };
  }

  if (includesAny(text, ["decreto"])) {
    return {
      movementType: "decreto",
      movementCategory: "decision",
      movementIntent: "requiere_revision",
      suggestedWorkflow: "seguimiento_simple"
    };
  }

  if (includesAny(text, ["providencia", "proveido", "proveído"])) {
    return {
      movementType: "providencia",
      movementCategory: "decision",
      movementIntent: "requiere_revision",
      suggestedWorkflow: "seguimiento_simple"
    };
  }

  if (
    includesAny(text, [
      "presentado por",
      "escrito",
      "contesto",
      "contesta",
      "solicita",
      "acompaña",
      "acompania"
    ])
  ) {
    return {
      movementType: "escrito_parte",
      movementCategory: "impulso",
      movementIntent: "requiere_revision",
      suggestedWorkflow: "preparar_escrito"
    };
  }

  return undefined;
}

export function classifyMovementForOperations(
  latestMovement: MovementClassificationInput | undefined,
  aiBrief?: Partial<MovementAiContext>
): MovementOperationalClassification {
  const explicitTitle = normalizeText(latestMovement?.title);
  if (
    includesAny(explicitTitle, ADMINISTRATIVE_NOISE_TERMS) &&
    !includesAny(explicitTitle, STRONG_OPERATIONAL_TERMS)
  ) {
    return {
      movementType: "otro",
      movementCategory: "otro",
      movementIntent: "sin_accion_clara",
      suggestedWorkflow: "seguimiento_simple"
    };
  }

  const explicitText = normalizeText(
    [latestMovement?.title, latestMovement?.body].filter(Boolean).join(" ")
  );
  const aiText = normalizeText(
    [
      aiBrief?.focusMovementTitle,
      aiBrief?.focusMovementSummary,
      aiBrief?.statusHeadline,
      aiBrief?.summary,
      aiBrief?.whyItMatters,
      aiBrief?.nextStep
    ]
      .filter(Boolean)
      .join(" ")
  );

  return (
    classifyFromText(explicitText) ??
    classifyFromText(aiText) ?? {
      movementType: "otro",
      movementCategory: "otro",
      movementIntent: "sin_accion_clara",
      suggestedWorkflow: "seguimiento_simple"
    }
  );
}

export const MOVEMENT_TYPE_LABELS: Record<CaseMovementType, string> = {
  traslado: "Traslado",
  intimacion: "Intimación",
  planilla: "Planilla",
  sentencia: "Sentencia",
  decreto: "Decreto",
  providencia: "Providencia",
  embargo: "Embargo",
  cedula: "Cédula",
  audiencia: "Audiencia",
  prueba: "Prueba",
  oficio: "Oficio",
  informe: "Informe",
  liquidacion: "Liquidación",
  ejecucion: "Ejecución",
  escrito_parte: "Escrito",
  otro: "Actuación"
};

export const MOVEMENT_INTENT_LABELS: Record<CaseMovementIntent, string> = {
  requiere_respuesta: "Requiere respuesta",
  requiere_revision: "Requiere revisión",
  requiere_control: "Requiere control",
  requiere_carga_documental: "Requiere documental",
  requiere_seguimiento: "Requiere seguimiento",
  informativo: "Informativo",
  sin_accion_clara: "Sin acción clara"
};

export const SUGGESTED_WORKFLOW_LABELS: Record<CaseSuggestedWorkflow, string> = {
  revisar_y_responder: "Revisar y responder",
  revisar_documento: "Revisar documento",
  controlar_cumplimiento: "Controlar cumplimiento",
  preparar_escrito: "Preparar escrito",
  esperar_movimiento: "Esperar movimiento",
  verificar_plazo: "Verificar plazo",
  validar_calculo: "Validar cálculo",
  revisar_prueba: "Revisar prueba",
  revisar_sentencia: "Revisar sentencia",
  seguimiento_simple: "Seguimiento simple"
};
