import { BrowserConnectorError } from "./errors.mjs";
import { sortChronologyDesc } from "./chronology.mjs";
import { generateOperationalBrief } from "./operational-brief.mjs";

const OPENROUTER_URL = "https://openrouter.ai/api/v1/chat/completions";
const DEFAULT_MODEL = process.env.OPENROUTER_MODEL?.trim() || "openai/gpt-4o-mini";

const LEGAL_ACTION_CONFIG = {
  automatico_operativo: {
    title: "Bogabot · Borrador automático",
    instruction:
      "Generá una base de trabajo alineada al próximo paso operativo del expediente. Si el contexto justifica una presentación judicial concreta, redactá el escrito. Si no alcanza para una presentación prudente, devolvé una minuta operativa clara, editable y formal."
  },
  escrito_por_intencion: {
    title: "Bogabot · Borrador por intención",
    instruction:
      "Tomá la intención del usuario como objeto principal y convertíla en un escrito jurídico argentino sobrio, formal y editable, usando solo el contexto confirmado del expediente."
  },
  contestacion: {
    title: "Borrador de contestación",
    instruction:
      "Redactá una contestación procesal sobria y prudente. Estructura sugerida: encabezado, personería/objeto, respuesta, observaciones o reservas si corresponden y petitorio. Si el contexto no alcanza para una afirmación concreta, usá marcadores [completar]."
  },
  escrito_simple: {
    title: "Borrador de escrito simple",
    instruction:
      "Redactá un escrito simple y operativo, breve, adecuado al estado del expediente. Si el contexto no justifica una petición específica, generá un modelo neutro y editable con marcadores [completar]."
  },
  resumir_expediente: {
    title: "Resumen operativo del expediente",
    instruction:
      "Redactá un resumen operativo para trabajo interno. Estructura obligatoria: estado actual, última actuación relevante, puntos de atención y próximo paso sugerido."
  },
  explicar_ultima_actuacion: {
    title: "Explicación de la última actuación",
    instruction:
      "Explicá la última actuación en lenguaje jurídico claro, orientado al trabajo profesional. Estructura obligatoria: qué pasó, por qué importa y qué conviene revisar."
  }
};

const LEGAL_REFINEMENT_CONFIG = {
  mas_formal:
    "Reescribí el texto con un registro más formal, técnico y sobrio, sin agregar hechos nuevos.",
  mas_breve:
    "Reescribí el texto en una versión más breve y directa, preservando lo sustancial.",
  agregar_fundamentos:
    "Reescribí el texto incorporando fundamentos jurídicos generales y prudentes. No inventes normas concretas: si hace falta precisión, usá [norma aplicable] o [jurisprudencia pertinente].",
  reescribir:
    "Reescribí completamente el texto manteniendo el mismo objetivo y el mismo contexto, con mejor orden y fluidez."
};

const AUTOMATIC_OPERATIONAL_DRAFT_CONFIG = {
  responder_traslado: {
    title: "Bogabot · Contestación sugerida",
    instruction:
      "La decisión operativa del expediente indica responder un traslado. Redactá un primer borrador de contestación o respuesta procesal, prudente, completo y listo para editar."
  },
  revisar_sentencia: {
    title: "Bogabot · Minuta de revisión de sentencia",
    instruction:
      "La decisión operativa del expediente indica revisar una sentencia. Redactá una minuta jurídica interna, no un escrito automático al juzgado salvo que el contexto lo vuelva inequívoco. Estructura: síntesis, impacto, puntos a revisar y próximos pasos."
  },
  validar_planilla: {
    title: "Bogabot · Revisión de planilla",
    instruction:
      "La decisión operativa del expediente indica validar una planilla o liquidación. Redactá una minuta técnica de control o, si el contexto justifica una presentación concreta, un escrito breve y prudente para observar o reservar revisión."
  },
  revisar_prueba: {
    title: "Bogabot · Revisión de prueba",
    instruction:
      "La decisión operativa del expediente indica revisar prueba incorporada. Redactá una minuta jurídica interna con impacto, puntos a verificar y acción sugerida. Solo redactá un escrito si el contexto lo justifica claramente."
  },
  controlar_cumplimiento: {
    title: "Bogabot · Control o cumplimiento sugerido",
    instruction:
      "La decisión operativa del expediente indica controlar cumplimiento, plazo o carga. Redactá un escrito breve y operativo si corresponde impulsar o dejar constancia; si no, devolvé una minuta de control lista para usar."
  },
  revisar_documento: {
    title: "Bogabot · Revisión documental",
    instruction:
      "La decisión operativa del expediente indica revisar documental vinculada. Redactá una minuta jurídica de lectura y control, con foco en qué revisar y qué hacer después."
  },
  evaluar_impulso: {
    title: "Bogabot · Impulso sugerido",
    instruction:
      "La decisión operativa del expediente indica evaluar impulso procesal. Redactá un escrito simple de impulso o pronto despacho si el contexto acompaña; si no alcanza, devolvé una minuta operativa con el texto base más prudente posible."
  },
  seguimiento: {
    title: "Bogabot · Minuta operativa",
    instruction:
      "La decisión operativa del expediente no converge en una presentación automática confiable. Redactá una minuta operativa formal, breve y clara para ordenar el caso y definir el siguiente paso."
  }
};

const AI_BRIEF_ALLOWED_PRIORITIES = new Set(["baja", "media", "alta", "critica"]);

function normalizeIntent(value) {
  if (typeof value !== "string") {
    return "";
  }

  return value.replace(/\s+/g, " ").trim();
}

function humanizeIntent(value, fallback = "Borrador por intención") {
  const normalized = normalizeIntent(value);

  if (!normalized) {
    return fallback;
  }

  const compact = truncateText(normalized, 72);
  return compact.charAt(0).toUpperCase() + compact.slice(1);
}

function inferLegalDraftMode(input) {
  if (input.mode === "automatic" || input.mode === "intent" || input.mode === "manual") {
    return input.mode;
  }

  if (input.action === "automatico_operativo") {
    return "automatic";
  }

  if (input.action === "escrito_por_intencion") {
    return "intent";
  }

  return "manual";
}

function readCaseOperationalState(trackedCase) {
  if (!trackedCase || typeof trackedCase !== "object") {
    return null;
  }

  const candidate = trackedCase.caseOperationalState;
  return candidate && typeof candidate === "object" ? candidate : null;
}

function readOperationalBrief(trackedCase) {
  if (!trackedCase || typeof trackedCase !== "object") {
    return null;
  }

  const candidate = trackedCase.aiBriefOperational;
  return candidate && typeof candidate === "object" ? candidate : null;
}

function resolveLegalDraftScenario(input) {
  if (input.action === "automatico_operativo") {
    const caseOperationalState = readCaseOperationalState(input.trackedCase);
    const nextStepType = caseOperationalState?.nextStep?.type ?? "seguimiento";
    const nextStepConfig =
      AUTOMATIC_OPERATIONAL_DRAFT_CONFIG[nextStepType] ??
      AUTOMATIC_OPERATIONAL_DRAFT_CONFIG.seguimiento;

    return {
      mode: "automatic",
      intent: undefined,
      title: nextStepConfig.title,
      instruction: nextStepConfig.instruction
    };
  }

  if (input.action === "escrito_por_intencion") {
    const intent = normalizeIntent(input.intent);

    if (!intent) {
      throw new BrowserConnectorError(
        "LEGAL_DRAFT_INTENT_REQUIRED",
        "browser-worker/legal-draft",
        "Necesitamos una intención clara para redactar desde Bogabot.",
        "La UI pidió un borrador por intención, pero no envió texto útil para orientar el escrito.",
        400
      );
    }

    return {
      mode: "intent",
      intent,
      title: `Bogabot · ${humanizeIntent(intent)}`,
      instruction:
        "Usá la intención explícita del usuario como eje del escrito. Convertí esa intención en un escrito jurídico argentino formal, prudente y editable. Si falta un dato concreto, usá [completar] sin inventar hechos, fechas, plazos ni resoluciones."
    };
  }

  const actionConfig = LEGAL_ACTION_CONFIG[input.action] ?? LEGAL_ACTION_CONFIG.escrito_simple;

  return {
    mode: inferLegalDraftMode(input),
    intent: normalizeIntent(input.intent) || undefined,
    title: actionConfig.title,
    instruction: actionConfig.instruction
  };
}

function extractContent(payload) {
  const content = payload?.choices?.[0]?.message?.content;

  if (typeof content === "string") {
    return content.trim();
  }

  if (Array.isArray(content)) {
    return content
      .flatMap((item) => {
        if (typeof item === "string") {
          return item;
        }

        if (item && typeof item === "object" && typeof item.text === "string") {
          return item.text;
        }

        return [];
      })
      .join("\n")
      .trim();
  }

  return "";
}

function truncateText(value, maxLength = 1_800) {
  if (!value || value.length <= maxLength) {
    return value;
  }

  return `${value.slice(0, maxLength - 1).trimEnd()}…`;
}

function extractJsonObject(text) {
  if (typeof text !== "string" || !text.trim()) {
    return null;
  }

  const fencedMatch = text.match(/```json\s*([\s\S]*?)```/i) ?? text.match(/```\s*([\s\S]*?)```/i);
  const candidate = fencedMatch?.[1] ?? text.slice(text.indexOf("{"), text.lastIndexOf("}") + 1);

  if (!candidate || !candidate.trim().startsWith("{")) {
    return null;
  }

  try {
    return JSON.parse(candidate);
  } catch {
    return null;
  }
}

function normalizePriority(value, fallback = "media") {
  return typeof value === "string" && AI_BRIEF_ALLOWED_PRIORITIES.has(value) ? value : fallback;
}

function normalizeStringArray(value, maxItems = 4) {
  if (!Array.isArray(value)) {
    return [];
  }

  return value
    .filter((item) => typeof item === "string" && item.trim().length > 0)
    .map((item) => item.trim())
    .slice(0, maxItems);
}

function normalizeSuggestedTasks(value) {
  if (!Array.isArray(value)) {
    return [];
  }

  return value
    .flatMap((item) => {
      if (!item || typeof item !== "object") {
        return [];
      }

      const title = typeof item.title === "string" ? item.title.trim() : "";

      if (!title) {
        return [];
      }

      return [
        {
          title,
          description:
            typeof item.description === "string" && item.description.trim()
              ? truncateText(item.description.trim(), 360)
              : undefined,
          priority: normalizePriority(item.priority)
        }
      ];
    })
    .slice(0, 3);
}

function buildFocusMovementMetadata(movement) {
  if (!movement || typeof movement !== "object") {
    return {};
  }

  return {
    focusMovementTitle:
      typeof movement.title === "string" && movement.title.trim() ? movement.title.trim() : undefined,
    focusMovementDate:
      typeof movement.date === "string" && movement.date.trim() ? movement.date : undefined,
    focusMovementSummary:
      typeof movement.body === "string" && movement.body.trim()
        ? truncateText(movement.body.trim(), 280)
        : undefined,
    focusMovementHasDocuments: movement.hasDocuments === true
  };
}

function parseCaseAiBriefPayload(
  text,
  fallbackSummary,
  movementCount,
  documentCount,
  focusMovement
) {
  const payload = extractJsonObject(text);

  if (!payload || typeof payload !== "object") {
    throw new BrowserConnectorError(
      "OPENROUTER_INVALID_CASE_BRIEF",
      "browser-worker/ai",
      "La IA respondió, pero no devolvió un brief operativo en formato válido.",
      "El modelo devolvió texto en un formato inesperado para el brief estructurado.",
      502,
      { responseText: text }
    );
  }

  const summary =
    typeof payload.summary === "string" && payload.summary.trim()
      ? payload.summary.trim()
      : fallbackSummary;
  const statusHeadline =
    typeof payload.statusHeadline === "string" && payload.statusHeadline.trim()
      ? payload.statusHeadline.trim()
      : summary;
  const whyItMatters =
    typeof payload.whyItMatters === "string" && payload.whyItMatters.trim()
      ? payload.whyItMatters.trim()
      : "Sin explicación adicional.";
  const nextStep =
    typeof payload.nextStep === "string" && payload.nextStep.trim()
      ? payload.nextStep.trim()
      : "Revisar manualmente el expediente.";

  const brief = {
    ...buildFocusMovementMetadata(focusMovement),
    summary,
    statusHeadline,
    whyItMatters,
    nextStep,
    urgency: normalizePriority(payload.urgency, "media"),
    attentionPoints: normalizeStringArray(payload.attentionPoints, 4),
    suggestedTasks: normalizeSuggestedTasks(payload.suggestedTasks),
    sourceCount: movementCount,
    documentCount
  };
  const operationalBrief = generateOperationalBrief(brief, focusMovement);

  return {
    brief: operationalBrief
      ? {
          ...brief,
          movementType: operationalBrief.movementType,
          movementCategory: operationalBrief.movementCategory,
          movementIntent: operationalBrief.movementIntent,
          suggestedWorkflow: operationalBrief.suggestedWorkflow
        }
      : brief,
    operationalBrief
  };
}

function readApiKey(optional = false) {
  const apiKey = process.env.OPENROUTER_API_KEY?.trim();

  if (!apiKey && !optional) {
    throw new BrowserConnectorError(
      "OPENROUTER_DISABLED",
      "browser-worker/ai",
      "No hay clave de OpenRouter configurada para generar borradores jurídicos.",
      "Definí OPENROUTER_API_KEY en .env.local y reiniciá el worker browser.",
      400
    );
  }

  return apiKey;
}

async function requestOpenRouterText({
  scope,
  apiKey,
  systemPrompt,
  userPrompt,
  temperature = 0.2,
  maxTokens = 320,
  networkMessage,
  networkCause,
  rejectMessage,
  rejectCause,
  authErrorCode,
  genericErrorCode,
  emptyCode,
  emptyMessage,
  emptyCause
}) {
  let response;

  try {
    response = await fetch(OPENROUTER_URL, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
        "HTTP-Referer": process.env.OPENROUTER_SITE_URL?.trim() || "http://localhost:5173",
        "X-OpenRouter-Title": process.env.OPENROUTER_APP_NAME?.trim() || "SAErpado"
      },
      body: JSON.stringify({
        model: DEFAULT_MODEL,
        messages: [
          {
            role: "system",
            content: systemPrompt
          },
          {
            role: "user",
            content: userPrompt
          }
        ],
        temperature,
        max_tokens: maxTokens
      })
    });
  } catch (error) {
    throw new BrowserConnectorError(
      "OPENROUTER_NETWORK_ERROR",
      scope,
      networkMessage,
      networkCause,
      502,
      {
        reason: error instanceof Error ? error.message : String(error)
      }
    );
  }

  let payload = null;

  try {
    payload = await response.json();
  } catch {
    payload = null;
  }

  if (!response.ok) {
    throw new BrowserConnectorError(
      response.status === 401 || response.status === 403
        ? authErrorCode
        : genericErrorCode,
      scope,
      rejectMessage,
      response.status === 401 || response.status === 403
        ? "La clave de OpenRouter es inválida o ya no tiene permiso."
        : rejectCause,
      response.status,
      {
        payload
      }
    );
  }

  const text = extractContent(payload);

  if (!text) {
    throw new BrowserConnectorError(
      emptyCode,
      scope,
      emptyMessage,
      emptyCause,
      502,
      {
        payload
      }
    );
  }

  return text;
}

function buildContextSection(id, title, items) {
  const normalizedItems = items.filter((item) => typeof item === "string" && item.trim().length > 0);

  if (!normalizedItems.length) {
    return null;
  }

  return {
    id,
    title,
    items: normalizedItems
  };
}

function formatDateLabel(value) {
  if (typeof value !== "string" || !value.trim()) {
    return undefined;
  }

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    return value;
  }

  return new Intl.DateTimeFormat("es-AR", {
    dateStyle: "short",
    timeStyle: "short"
  }).format(date);
}

function readMovementDate(movement) {
  return movement?.movementDate ?? movement?.date;
}

function buildLegalDraftContextSections(input) {
  const sections = [];
  const trackedCase = input.trackedCase ?? {};
  const caseOperationalState = readCaseOperationalState(trackedCase);
  const operationalBrief = readOperationalBrief(trackedCase);
  const sortedMovements = sortChronologyDesc(Array.isArray(input.movements) ? input.movements : []);
  const latestMovement = sortedMovements[0];
  const openTasks = (input.tasks ?? []).filter(
    (task) => task.status === "pendiente" || task.status === "en_progreso"
  );

  sections.push(
    buildContextSection("expediente", "Expediente", [
      `Número: ${trackedCase.caseNumber}`,
      `Carátula: ${trackedCase.caption}`,
      trackedCase.court ? `Tribunal: ${trackedCase.court}` : "",
      trackedCase.jurisdiction ? `Jurisdicción: ${trackedCase.jurisdiction}` : "",
      trackedCase.subjectMatter ? `Materia: ${trackedCase.subjectMatter}` : "",
      trackedCase.proceduralStatus ? `Estado oficial: ${trackedCase.proceduralStatus}` : "",
      trackedCase.interpretedProceduralStatus
        ? `Estado interpretado: ${trackedCase.interpretedProceduralStatus}`
        : "",
      latestMovement
        ? `Última actuación detectada: ${latestMovement.title} (${formatDateLabel(readMovementDate(latestMovement)) ?? readMovementDate(latestMovement)})`
        : ""
    ])
  );

  sections.push(
    buildContextSection("estado_operativo", "Estado operativo", [
      caseOperationalState?.currentPhase
        ? `Fase actual: ${caseOperationalState.currentPhase}`
        : "",
      caseOperationalState?.currentNeed
        ? `Necesidad actual: ${caseOperationalState.currentNeed}`
        : "",
      caseOperationalState?.nextStep?.label
        ? `Próximo paso sugerido: ${caseOperationalState.nextStep.label}`
        : "",
      caseOperationalState?.nextStep?.reason
        ? `Motivo: ${truncateText(caseOperationalState.nextStep.reason, 260)}`
        : "",
      caseOperationalState?.nextStep?.urgency
        ? `Urgencia: ${caseOperationalState.nextStep.urgency}`
        : "",
      Array.isArray(caseOperationalState?.blockers) && caseOperationalState.blockers.length > 0
        ? `Bloqueantes: ${caseOperationalState.blockers.join("; ")}`
        : ""
    ])
  );

  sections.push(
    buildContextSection("lectura_ia", "Lectura IA operativa", [
      operationalBrief?.headline ? `Headline: ${operationalBrief.headline}` : "",
      operationalBrief?.focus ? `Foco: ${operationalBrief.focus}` : "",
      operationalBrief?.impact ? `Impacto: ${operationalBrief.impact}` : "",
      operationalBrief?.nextAction ? `Lectura IA del siguiente paso: ${operationalBrief.nextAction}` : ""
    ])
  );

  sections.push(
    buildContextSection("intencion_usuario", "Intención del usuario", [
      normalizeIntent(input.intent)
        ? `Intención explícita: ${normalizeIntent(input.intent)}`
        : ""
    ])
  );

  sections.push(
    buildContextSection(
      "partes",
      "Partes relevantes",
      (input.parties ?? [])
        .slice(0, 6)
        .map((party) => `${party.role}: ${party.name}`)
    )
  );

  sections.push(
    buildContextSection(
      "actuaciones",
      "Actuaciones recientes",
      sortedMovements.slice(0, 8).map((movement) => {
        const summary = truncateText(movement.body, 220);
        const movementDate = readMovementDate(movement);
        return [
          `${formatDateLabel(movementDate) ?? movementDate} · ${movement.title}`,
          summary ? `Detalle: ${summary}` : ""
        ]
          .filter(Boolean)
          .join(" — ");
      })
    )
  );

  sections.push(
    buildContextSection(
      "documentos",
      "Documentos detectados",
      (input.documents ?? []).slice(0, 6).map((document) => {
        const detectedLabel = formatDateLabel(document.detectedAt);
        return [
          document.name,
          document.documentType ? `tipo ${document.documentType}` : "",
          document.hasBinaryAvailable ? "binario disponible" : "solo referencia",
          detectedLabel ? `detectado ${detectedLabel}` : ""
        ]
          .filter(Boolean)
          .join(" · ");
      })
    )
  );

  sections.push(
    buildContextSection(
      "tareas",
      "Tareas abiertas",
      openTasks.slice(0, 5).map((task) => {
        const dueLabel = formatDateLabel(task.dueAt);
        return [
          `${task.title} (${task.status})`,
          `Prioridad ${task.priority}`,
          dueLabel ? `vencimiento ${dueLabel}` : "",
          task.relatedMovementTitle ? `relacionada con ${task.relatedMovementTitle}` : ""
        ]
          .filter(Boolean)
          .join(" · ");
      })
    )
  );

  sections.push(
    buildContextSection("notas", "Notas internas", [
      trackedCase.notes ? truncateText(trackedCase.notes, 360) : ""
    ])
  );

  return sections.filter(Boolean);
}

function formatContextSectionsForPrompt(sections) {
  return sections
    .map((section) =>
      [`${section.title}:`, ...section.items.map((item) => `- ${item}`)].join("\n")
    )
    .join("\n\n");
}

export async function generateCaseAiSummary(input) {
  const apiKey = readApiKey(true);

  if (!apiKey) {
    return {
      status: "disabled",
      message: "No hay clave de OpenRouter configurada para generar síntesis IA."
    };
  }

  const allMovements = sortChronologyDesc(Array.isArray(input.movements) ? input.movements : []);
  const focusMovement = allMovements[0];
  const contextualMovements = allMovements.slice(1, 6);
  const movementBlocks = contextualMovements
    .map((movement, index) => {
      const parts = [
        `${index + 1}. ${movement.date} - ${movement.title}`,
        movement.body ? truncateText(movement.body, 900) : "Sin texto ampliado."
      ];

      return parts.join("\n");
    })
    .join("\n\n");

  const focusDocumentBlocks = (input.documents ?? [])
    .filter(
      (document) =>
        document.relatedMovementFingerprint &&
        focusMovement?.fingerprint &&
        document.relatedMovementFingerprint === focusMovement.fingerprint
    )
    .slice(0, 4)
    .map((document, index) => {
      const detail = [
        `${index + 1}. ${document.name}`,
        document.sourceLabel ? `Origen: ${document.sourceLabel}` : ""
      ]
        .filter(Boolean)
        .join(" — ");

      return detail;
    })
    .join("\n");

  const prompt = [
    `Expediente: ${input.caseNumber}`,
    `Carátula: ${input.caption}`,
    input.court ? `Tribunal: ${input.court}` : null,
    input.jurisdiction ? `Jurisdicción: ${input.jurisdiction}` : null,
    "",
    "Actuación foco (basá el análisis principalmente en esta novedad):",
    focusMovement
      ? `${focusMovement.date} - ${focusMovement.title}`
      : "Sin actuación foco disponible.",
    focusMovement?.body ? truncateText(focusMovement.body, 1_100) : "Sin texto ampliado.",
    focusMovement
      ? `Adjuntos detectados en esta actuación: ${focusMovement.hasDocuments ? "sí" : "no"}`
      : null,
    "",
    "Adjuntos detectados en la actuación foco:",
    focusDocumentBlocks || "Sin adjuntos detectados en la actuación foco.",
    "",
    "Contexto reciente del expediente (solo para entender la etapa; no desvíes el foco):",
    movementBlocks || "Sin contexto reciente adicional.",
    "",
    "Devolvé únicamente un objeto JSON válido, sin markdown ni explicación extra.",
    "Formato obligatorio del JSON:",
    '{',
    '  "summary": "síntesis operativa breve",',
    '  "statusHeadline": "lectura corta del estado actual",',
    '  "whyItMatters": "por qué importa esta novedad",',
    '  "nextStep": "próximo paso sugerido, prudente y concreto",',
    '  "urgency": "baja|media|alta|critica",',
    '  "attentionPoints": ["punto 1", "punto 2"],',
    '  "suggestedTasks": [',
    '    { "title": "tarea sugerida", "description": "descripción breve", "priority": "media" }',
    "  ]",
    '}',
    "Reglas:",
    "- El brief debe estar centrado en la última actuación. Usá el resto solo como contexto.",
    "- No inventes hechos, plazos, normas, resoluciones ni estrategia cerrada.",
    "- Si el contexto no alcanza, mantené el próximo paso prudente y genérico.",
    "- No propongas acciones desconectadas de la última actuación analizada.",
    "- Solo mencioná adjuntos, PDFs o documental si la actuación foco los muestra o los menciona claramente.",
    "- suggestedTasks debe tener entre 0 y 3 items realmente útiles para trabajo interno."
  ]
    .filter(Boolean)
    .join("\n");

  const briefText = await requestOpenRouterText({
    scope: "browser-worker/ai",
    apiKey,
    systemPrompt:
      "Sos un asistente de gestión judicial. Solo resumís y señalás puntos de atención operativos. Nunca sustituyas criterio profesional ni des consejo jurídico concluyente. Respondé solo JSON válido.",
    userPrompt: prompt,
    temperature: 0.2,
    maxTokens: 540,
    networkMessage: "No pudimos contactar OpenRouter para generar la síntesis del expediente.",
    networkCause: "Hubo un problema de red o el worker no pudo salir a OpenRouter.",
    rejectMessage: "OpenRouter rechazó la generación de la síntesis del expediente.",
    rejectCause: "El proveedor de IA devolvió un error y no pudimos generar el resumen.",
    authErrorCode: "OPENROUTER_AUTH_ERROR",
    genericErrorCode: "OPENROUTER_SUMMARY_ERROR",
    emptyCode: "OPENROUTER_EMPTY_SUMMARY",
    emptyMessage: "OpenRouter respondió, pero no devolvió una síntesis utilizable.",
    emptyCause: "El modelo devolvió una respuesta vacía o en un formato inesperado."
  });

  const { brief, operationalBrief } = parseCaseAiBriefPayload(
    briefText,
    "Sin síntesis operativa disponible.",
    allMovements.length,
    Array.isArray(input.documents) ? input.documents.length : 0,
    focusMovement
  );

  return {
    status: "generated",
    summary: brief.summary,
    brief,
    operationalBrief,
    model: DEFAULT_MODEL,
    message: "Síntesis IA generada correctamente."
  };
}

export async function generateLegalDraft(input) {
  const apiKey = readApiKey(false);
  const scenario = resolveLegalDraftScenario(input);
  const refinementInstruction = input.refinement
    ? LEGAL_REFINEMENT_CONFIG[input.refinement]
    : null;
  const contextSections = buildLegalDraftContextSections(input);
  const prompt = [
    `Objetivo: ${scenario.title}`,
    "",
    "Contexto confirmado del expediente:",
    formatContextSectionsForPrompt(contextSections) || "- Sin contexto utilizable.",
    "",
    "Instrucciones de redacción:",
    `- ${scenario.instruction}`,
    "- No inventes hechos, presentaciones, resoluciones, plazos, normas ni tribunales.",
    "- Si falta un dato, usá marcadores [completar].",
    "- Mantené tono jurídico argentino, sobrio y profesional.",
    scenario.mode === "automatic"
      ? "- Priorizá el próximo paso operativo persistido del expediente por encima de lecturas genéricas."
      : null,
    scenario.mode === "intent"
      ? "- La intención explícita del usuario manda sobre la forma final del escrito, siempre dentro del contexto confirmado del expediente."
      : null,
    input.currentDraft?.trim()
      ? ""
      : "- Entregá un primer borrador completo, listo para editar.",
    refinementInstruction ? "" : null,
    refinementInstruction ? `Ajuste solicitado: ${refinementInstruction}` : null,
    input.currentDraft?.trim()
      ? ""
      : null,
    input.currentDraft?.trim() ? "Borrador actual a revisar:" : null,
    input.currentDraft?.trim() ? truncateText(input.currentDraft.trim(), 5_000) : null
  ]
    .filter(Boolean)
    .join("\n");

  const draft = await requestOpenRouterText({
    scope: "browser-worker/legal-draft",
    apiKey,
    systemPrompt:
      "Sos Bogabot, un asistente de redacción jurídica argentina para trabajo profesional. Redactás borradores prudentes y editables usando solo el contexto provisto. Nunca inventes hechos, fechas, notificaciones, normas ni estrategia; cuando falte información, usá [completar]. No respondas como chat: devolvé solo el texto solicitado.",
    userPrompt: prompt,
    temperature: 0.18,
    maxTokens: 900,
    networkMessage: "No pudimos contactar OpenRouter para generar el borrador jurídico.",
    networkCause: "Hubo un problema de red o el worker no pudo salir a OpenRouter.",
    rejectMessage: "OpenRouter rechazó la generación del borrador jurídico.",
    rejectCause: "El proveedor de IA devolvió un error y no pudimos generar el borrador.",
    authErrorCode: "OPENROUTER_AUTH_ERROR",
    genericErrorCode: "OPENROUTER_LEGAL_DRAFT_ERROR",
    emptyCode: "OPENROUTER_EMPTY_LEGAL_DRAFT",
    emptyMessage: "OpenRouter respondió, pero no devolvió un borrador utilizable.",
    emptyCause: "El modelo devolvió una respuesta vacía o en un formato inesperado."
  });

  return {
    action: input.action,
    mode: scenario.mode,
    intent: scenario.intent,
    refinement: input.refinement,
    generatedAt: new Date().toISOString(),
    title: scenario.title,
    draft,
    model: DEFAULT_MODEL,
    message: refinementInstruction
      ? "Borrador reescrito con la instrucción solicitada."
      : scenario.mode === "intent"
        ? "Bogabot redactó un borrador a partir de tu intención."
        : scenario.mode === "automatic"
          ? "Bogabot generó un borrador alineado al próximo paso del expediente."
          : "Borrador jurídico generado correctamente.",
    contextUsed: contextSections
  };
}
