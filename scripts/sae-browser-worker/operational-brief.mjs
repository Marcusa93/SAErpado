import { classifyMovementForOperations } from "./movement-classification.mjs";

function normalizeText(value) {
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

function isAdministrativeMovement(movement) {
  const text = normalizeText(
    [movement?.movementType, movement?.title, movement?.body].filter(Boolean).join(" ")
  );

  if (!text) {
    return false;
  }

  return [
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
  ].some((term) => text.includes(term));
}

function compactText(value, maxLength) {
  if (typeof value !== "string") {
    return undefined;
  }

  const normalized = value.trim().replace(/\s+/g, " ");

  if (!normalized) {
    return undefined;
  }

  if (normalized.length <= maxLength) {
    return normalized;
  }

  return `${normalized.slice(0, maxLength - 1).trimEnd()}…`;
}

function formatFocusMoment(value) {
  if (typeof value !== "string" || !value.trim()) {
    return undefined;
  }

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    return undefined;
  }

  const diffMs = Date.now() - date.getTime();
  const diffMinutes = Math.round(diffMs / 60_000);

  if (diffMinutes >= 0 && diffMinutes < 90) {
    return `hace ${Math.max(diffMinutes, 1)} min`;
  }

  const diffHours = Math.round(diffMs / 3_600_000);

  if (diffHours >= 0 && diffHours < 36) {
    return `hace ${Math.max(diffHours, 1)} h`;
  }

  const diffDays = Math.round(diffMs / 86_400_000);

  if (diffDays >= 0 && diffDays < 8) {
    return `hace ${Math.max(diffDays, 1)} d`;
  }

  return date.toLocaleDateString("es-AR", {
    day: "numeric",
    month: "short"
  });
}

function normalizeUrgency(value) {
  return value === "baja" || value === "media" || value === "alta" || value === "critica"
    ? value
    : "media";
}

function buildHeadline(type, fallback) {
  switch (type) {
    case "traslado":
      return "Traslado detectado";
    case "intimacion":
      return "Intimación detectada";
    case "planilla":
      return "Planilla presentada";
    case "liquidacion":
      return "Liquidación detectada";
    case "sentencia":
      return "Sentencia detectada";
    case "decreto":
      return "Decreto detectado";
    case "providencia":
      return "Providencia detectada";
    case "embargo":
      return "Embargo informado";
    case "cedula":
      return "Cédula detectada";
    case "audiencia":
      return "Audiencia detectada";
    case "prueba":
      return "Prueba incorporada";
    case "oficio":
      return "Oficio detectado";
    case "informe":
      return "Informe incorporado";
    case "ejecucion":
      return "Acto de ejecución";
    case "escrito_parte":
      return "Escrito presentado";
    case "otro":
    default:
      return compactText(fallback, 56) ?? "Actuación reciente";
  }
}

function buildImpact(classification, aiBrief, latestMovement) {
  if (classification.movementType === "otro" && isAdministrativeMovement(latestMovement)) {
    return "No aporta una decisión inmediata y conviene seguir el expediente.";
  }

  switch (classification.suggestedWorkflow) {
    case "revisar_y_responder":
      return "Puede requerir respuesta";
    case "validar_calculo":
      return "Impacta en liquidación";
    case "revisar_sentencia":
      return "Define situación del expediente";
    case "controlar_cumplimiento":
      return "Conviene controlar cumplimiento";
    case "verificar_plazo":
      return "Conviene verificar plazo";
    case "revisar_prueba":
      return "Puede alterar estrategia probatoria";
    case "preparar_escrito":
      return "Puede requerir impulso o respuesta";
    case "revisar_documento":
      return "Conviene revisar documento";
    case "esperar_movimiento":
      return "Queda en seguimiento";
    case "seguimiento_simple":
    default:
      return (
        compactText(aiBrief.whyItMatters, 72) ??
        compactText(aiBrief.summary, 72) ??
        "Conviene seguir el expediente"
      );
  }
}

function buildNextAction(classification) {
  switch (classification.movementType) {
    case "traslado":
      return "Revisar traslado";
    case "intimacion":
      return "Controlar intimación";
    case "planilla":
      return "Validar planilla";
    case "liquidacion":
      return "Validar liquidación";
    case "sentencia":
      return "Revisar sentencia";
    case "embargo":
      return "Controlar embargo";
    case "audiencia":
      return "Verificar audiencia";
    case "prueba":
      return "Revisar prueba";
    case "oficio":
      return "Controlar oficio";
    case "informe":
      return "Revisar informe";
    case "cedula":
      return "Verificar plazo";
    case "decreto":
    case "providencia":
      return "Revisar actuación";
    case "escrito_parte":
      return "Revisar escrito";
    case "ejecucion":
      return "Controlar ejecución";
    case "otro":
    default:
      return "Seguir expediente";
  }
}

export function generateOperationalBrief(aiBrief, latestMovement) {
  if (!aiBrief || typeof aiBrief !== "object") {
    return undefined;
  }

  const focusTitle = compactText(
    aiBrief.focusMovementTitle ?? latestMovement?.title ?? "Actuación reciente",
    72
  );
  const focusMoment = formatFocusMoment(aiBrief.focusMovementDate ?? latestMovement?.date);
  const classification = classifyMovementForOperations(
    {
      title: aiBrief.focusMovementTitle ?? latestMovement?.title,
      body: aiBrief.focusMovementSummary ?? latestMovement?.body,
      movementType: latestMovement?.movementType
    },
    aiBrief
  );
  const impact =
    buildImpact(classification, aiBrief, latestMovement) ??
    compactText(Array.isArray(aiBrief.attentionPoints) ? aiBrief.attentionPoints[0] : undefined, 72) ??
    compactText(aiBrief.summary, 72) ??
    "Sin impacto adicional.";
  const nextAction =
    buildNextAction(classification) ??
    compactText(aiBrief.nextStep, 72) ??
    compactText(Array.isArray(aiBrief.suggestedTasks) ? aiBrief.suggestedTasks[0]?.title : undefined, 72) ??
    "Revisar expediente.";

  return {
    headline: buildHeadline(
      classification.movementType,
      latestMovement?.title ?? aiBrief.focusMovementTitle ?? aiBrief.statusHeadline
    ),
    focus: [focusTitle, focusMoment].filter(Boolean).join(" · ") || "Sin actuación foco",
    impact,
    nextAction,
    urgency: normalizeUrgency(aiBrief.urgency),
    movementType: classification.movementType,
    movementCategory: classification.movementCategory,
    movementIntent: classification.movementIntent,
    suggestedWorkflow: classification.suggestedWorkflow
  };
}
