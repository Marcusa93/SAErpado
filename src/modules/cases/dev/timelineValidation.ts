import { getCaseDetail } from "@/services/api/cases";
import { buildMovementDateInfo, buildNotificationDateInfo } from "@/lib/legal-date";
import { generateOperationalBrief } from "@/lib/ai-brief-operational";
import { classifyMovementForOperations } from "@/lib/movement-classification";
import { mapCaseMovement } from "@/services/mappers/caseMappers";
import type {
  CaseAiBrief,
  CaseDocument,
  CaseMovement,
  CaseNotification
} from "@/types/domain";
import type { CaseMovementRow } from "@/types/api";

import type { IntelligentTimelineEntry } from "../lib/buildIntelligentTimeline";
import { buildCaseTimelineViewModel } from "../lib/buildCaseTimelineViewModel";
import {
  classifyMovementsForOperationalState,
  deriveCaseOperationalState
} from "../lib/deriveCaseOperationalState";
import { getTimelineDateLabel } from "../lib/timelineDate";

interface ValidationOutcome {
  name: string;
  passed: boolean;
  notes: string[];
}

function movementFactory(
  id: string,
  overrides: Partial<CaseMovement> = {}
): CaseMovement {
  const movement = {
    id,
    trackedCaseId: "fixture-case",
    movementDate: "2026-03-25T10:00:00.000Z",
    title: `Movimiento ${id}`,
    body: "",
    movementType: "otro" as const,
    source: "sae" as const,
    fingerprint: `fp-${id}`,
    rawPayload: {},
    autoTags: [],
    isReviewed: false as const,
    reviewStatus: "pendiente" as const,
    detectedAt: "2026-03-25T10:00:00.000Z",
    createdAt: "2026-03-25T10:00:00.000Z",
    ...overrides
  };

  return {
    ...movement,
    dateInfo: overrides.dateInfo ?? buildMovementDateInfo(movement)
  };
}

function notificationFactory(
  id: string,
  overrides: Partial<CaseNotification> = {}
): CaseNotification {
  const notification = {
    id,
    trackedCaseId: "fixture-case",
    notificationDate: "2026-03-25T10:01:00.000Z",
    subject: `Notificación ${id}`,
    source: "sae" as const,
    fingerprint: `fp-not-${id}`,
    isReviewed: false as const,
    reviewStatus: "pendiente" as const,
    alertStatus: "no_enviada" as const,
    rawPayload: {},
    detectedAt: "2026-03-25T10:01:00.000Z",
    createdAt: "2026-03-25T10:01:00.000Z",
    ...overrides
  };

  return {
    ...notification,
    dateInfo: overrides.dateInfo ?? buildNotificationDateInfo(notification)
  };
}

function documentFactory(
  id: string,
  overrides: Partial<CaseDocument> = {}
): CaseDocument {
  return {
    id,
    trackedCaseId: "fixture-case",
    externalProvider: "sae",
    name: `Documento ${id}.pdf`,
    mimeType: "application/pdf",
    fileExtension: "pdf",
    hasBinaryAvailable: true,
    fileSizeBytes: 12000,
    fingerprint: `fp-doc-${id}`,
    downloadStatus: "cached",
    rawPayload: {},
    detectedAt: "2026-03-25T10:02:00.000Z",
    createdAt: "2026-03-25T10:02:00.000Z",
    ...overrides
  };
}

function aiBriefFactory(overrides: Partial<CaseAiBrief> = {}): CaseAiBrief {
  return {
    generatedAt: "2026-03-25T10:10:00.000Z",
    sourceCount: 1,
    documentCount: 0,
    summary: "Resumen breve.",
    statusHeadline: "Actuación relevante",
    whyItMatters: "Importa.",
    nextStep: "Revisar actuación.",
    urgency: "alta",
    attentionPoints: [],
    suggestedTasks: [],
    movementType: "otro",
    movementCategory: "otro",
    movementIntent: "sin_accion_clara",
    suggestedWorkflow: "seguimiento_simple",
    ...overrides
  };
}

function flattenEntryLabels(entries: IntelligentTimelineEntry[]) {
  return entries.flatMap((entry) =>
    entry.entryType === "group" ? entry.items.map((item) => item.title) : [entry.item.title]
  );
}

function assertCondition(condition: boolean, message: string, notes: string[]) {
  if (!condition) {
    notes.push(message);
  }
}

async function runValidations(): Promise<ValidationOutcome[]> {
  const outcomes: ValidationOutcome[] = [];

  {
    const notes: string[] = [];
    const detail = await getCaseDetail("case-1");
    const view = buildCaseTimelineViewModel(detail);
    const allLabels = flattenEntryLabels(view.itemsByFilter.all);

    assertCondition(allLabels[0] === "Se corre traslado de la documental acompañada", "case-1 no abre con el traslado más reciente como primer elemento visible.", notes);
    assertCondition(!allLabels.includes("Cedula digital con traslado de documental"), "case-1 sigue duplicando una notificación ya asociada al movimiento principal.", notes);
    assertCondition(view.itemsByFilter.with_documents.length >= 3, "case-1 debería mostrar tres frentes con documentos vinculados.", notes);

    outcomes.push({ name: "Mock case-1 / mezcla relevante con adjuntos", passed: notes.length === 0, notes });
  }

  {
    const notes: string[] = [];
    const detail = await getCaseDetail("case-3");
    const view = buildCaseTimelineViewModel(detail);

    assertCondition(view.itemsByFilter.all.length === 1, "case-3 debería mostrar una sola notificación operativa en Todo.", notes);
    assertCondition(view.itemsByFilter.relevant.length === 1, "case-3 debería considerar relevante una notificación pendiente sin movimientos.", notes);
    assertCondition(view.focusItem === undefined, "case-3 no debería inventar foco IA sin movimientos.", notes);

    outcomes.push({ name: "Mock case-3 / notificación sin movimientos", passed: notes.length === 0, notes });
  }

  {
    const notes: string[] = [];
    const movementA = movementFactory("same-a", {
      movementDate: "2026-03-25T10:00:00.000Z",
      detectedAt: "2026-03-25T10:01:00.000Z",
      createdAt: "2026-03-25T10:01:00.000Z",
      title: "Primer ingreso mismo horario",
      body: "Cargo digital",
      movementType: "otro"
    });
    const movementB = movementFactory("same-b", {
      movementDate: "2026-03-25T10:00:00.000Z",
      detectedAt: "2026-03-25T10:02:00.000Z",
      createdAt: "2026-03-25T10:02:00.000Z",
      title: "Segundo ingreso mismo horario",
      body: "Cargo digital",
      movementType: "otro"
    });
    const view = buildCaseTimelineViewModel({
      movements: [movementA, movementB],
      notifications: [],
      documents: [],
      aiBrief: undefined
    });

    const topEntry = view.itemsByFilter.all[0];
    assertCondition(topEntry.entryType === "group", "los movimientos administrativos simultáneos deberían compactarse en grupo.", notes);
    if (topEntry.entryType === "group") {
      assertCondition(topEntry.items[0].title === "Segundo ingreso mismo horario", "el desempate cronológico debería usar detectedAt/createdAt cuando movementDate empata.", notes);
    }

    outcomes.push({ name: "Fixture / empates de fecha y hora", passed: notes.length === 0, notes });
  }

  {
    const notes: string[] = [];
    const traslado = movementFactory("important-1", {
      movementDate: "2026-03-25T09:40:00.000Z",
      title: "Se corre traslado de demanda",
      body: "Traslado por cinco días.",
      movementType: "traslado"
    });
    const cargo1 = movementFactory("admin-1", {
      movementDate: "2026-03-25T10:30:00.000Z",
      title: "Cargo digital",
      body: "Se agrega cargo digital.",
      movementType: "otro"
    });
    const cargo2 = movementFactory("admin-2", {
      movementDate: "2026-03-25T10:20:00.000Z",
      title: "Pase a despacho",
      body: "Pasa a despacho para proveer.",
      movementType: "otro"
    });
    const cargo3 = movementFactory("admin-3", {
      movementDate: "2026-03-25T08:10:00.000Z",
      title: "Recepción",
      body: "Se recibe escrito.",
      movementType: "otro"
    });
    const view = buildCaseTimelineViewModel({
      movements: [cargo1, cargo2, traslado, cargo3],
      notifications: [],
      documents: [],
      aiBrief: aiBriefFactory({
        focusMovementTitle: "SE CORRE TRASLADO DE DEMANDA",
        focusMovementDate: "2026-03-25T09:40:00.000Z"
      })
    });

    const allEntries = view.itemsByFilter.all;
    assertCondition(flattenEntryLabels(view.itemsByFilter.relevant).includes("Se corre traslado de demanda"), "la actuación importante debería seguir visible en Relevantes aunque esté rodeada de ruido.", notes);
    assertCondition(
      allEntries.some(
        (entry) =>
          entry.entryType === "group" ||
          (entry.entryType === "item" && entry.item.title === "Pase a despacho")
      ),
      "el ruido ritual debería agruparse cuando es nítidamente administrativo o, en caso dudoso, quedar visible."
    , notes);
    assertCondition(view.focusItem?.title === "Se corre traslado de demanda", "el foco IA debería encontrar la actuación aunque cambie mayúsculas/acentos del título.", notes);

    outcomes.push({ name: "Fixture / ruido administrativo alrededor de una actuación clave", passed: notes.length === 0, notes });
  }

  {
    const notes: string[] = [];
    const adminMovement = movementFactory("admin-with-notif", {
      title: "Cargo digital",
      body: "Se agrega cargo digital.",
      movementType: "otro"
    });
    const relatedNotification = notificationFactory("notif-related", {
      relatedMovementId: "admin-with-notif",
      subject: "Cédula digital pendiente de revisión"
    });
    const view = buildCaseTimelineViewModel({
      movements: [adminMovement],
      notifications: [relatedNotification],
      documents: [],
      aiBrief: undefined
    });

    assertCondition(view.itemsByFilter.administrative.length === 0, "un movimiento ritual con notificación asociada no debería comprimirse como administrativo puro.", notes);
    const movementEntry = view.itemsByFilter.all[0];
    assertCondition(
      movementEntry.entryType === "item" && movementEntry.item.notificationsCount === 1,
      "la relación movimiento-notificación debería mantenerse visible en la card del movimiento."
    , notes);

    outcomes.push({ name: "Fixture / administrativo con notificación asociada", passed: notes.length === 0, notes });
  }

  {
    const notes: string[] = [];
    const orphanDoc = documentFactory("orphan-doc", {
      relatedMovementId: undefined,
      relatedNotificationId: "notif-orphan"
    });
    const orphanNotification = notificationFactory("notif-orphan", {
      subject: "Informe agregado sin movimiento claro"
    });
    const view = buildCaseTimelineViewModel({
      movements: [],
      notifications: [orphanNotification],
      documents: [orphanDoc],
      aiBrief: undefined
    });

    const withDocumentsLabels = flattenEntryLabels(view.itemsByFilter.with_documents);
    assertCondition(withDocumentsLabels.includes("Documento orphan-doc.pdf"), "un expediente sin movimientos pero con adjuntos debería seguir mostrando el documento en Con documentos.", notes);
    const documentEntry = view.itemsByFilter.with_documents.find(
      (entry) => entry.entryType === "item" && entry.item.kind === "document"
    );
    assertCondition(
      Boolean(documentEntry?.entryType === "item" && documentEntry.item.meta.some((meta) => meta.includes("notificación: Informe agregado sin movimiento claro"))),
      "un adjunto huérfano con notificación asociada debería conservar ese contexto visible."
    , notes);

    outcomes.push({ name: "Fixture / expediente sin movimientos pero con adjunto", passed: notes.length === 0, notes });
  }

  {
    const notes: string[] = [];
    const nullDateMovement = movementFactory("null-date", {
      movementDate: undefined as unknown as string,
      detectedAt: "2026-03-25T11:30:00.000Z",
      createdAt: "2026-03-25T11:30:00.000Z",
      title: "Providencia sin movement_date",
      body: "Notifíquese a las partes.",
      movementType: "providencia"
    });
    const olderMovement = movementFactory("older-date", {
      movementDate: "2026-03-25T10:00:00.000Z",
      title: "Cargo previo",
      body: "Cargo digital.",
      movementType: "otro"
    });
    const view = buildCaseTimelineViewModel({
      movements: [olderMovement, nullDateMovement],
      notifications: [],
      documents: [],
      aiBrief: undefined
    });

    const allLabels = flattenEntryLabels(view.itemsByFilter.all);
    assertCondition(allLabels[0] === "Providencia sin movement_date", "si falta movement_date, el timeline debería caer a detectedAt/createdAt sin romper el orden.", notes);
    const topEntry = view.itemsByFilter.all[0];
    assertCondition(
      topEntry.entryType === "item" && topEntry.item.displayDateSource === "detected_at",
      "si falta movement_date, la card debería marcar la fecha visible como detectada y no como actuación formal.",
      notes
    );
    assertCondition(
      topEntry.entryType === "item" &&
        getTimelineDateLabel(topEntry.item).includes("Fecha de actuacion no informada"),
      "si falta movement_date, el copy visible debería advertir que no hay fecha de actuación informada.",
      notes
    );

    outcomes.push({ name: "Fixture / fechas nulas o incompletas", passed: notes.length === 0, notes });
  }

  {
    const notes: string[] = [];
    const dateOnlyMovement = movementFactory("date-only", {
      movementDate: "2026-10-03",
      title: "Actuación con fecha sin hora",
      body: "Providencia simple.",
      movementType: "providencia"
    });
    const view = buildCaseTimelineViewModel({
      movements: [dateOnlyMovement],
      notifications: [],
      documents: [],
      aiBrief: undefined
    });
    const topEntry = view.itemsByFilter.all[0];
    const label =
      topEntry?.entryType === "item" ? getTimelineDateLabel(topEntry.item) : "sin label";

    assertCondition(
      !label.includes("12:00"),
      "una fecha sin hora no debería inventar medianoche en la tarjeta del timeline.",
      notes
    );
    assertCondition(
      /\boct\b/i.test(label) && /\b2026\b/.test(label) && !/\b\d{1,2}:\d{2}\b/.test(label),
      "una fecha sin hora debería mostrarse solo como fecha visible.",
      notes
    );

    outcomes.push({
      name: "Fixture / fecha sin hora no inventa medianoche",
      passed: notes.length === 0,
      notes
    });
  }

  {
    const notes: string[] = [];
    const mapped = mapCaseMovement({
      id: "raw-ddmmyyyy",
      tracked_case_id: "fixture-case",
      external_id: "raw-ddmmyyyy",
      movement_date: "2026-12-03T00:00:00.000Z",
      title: "OTROS - POR: APUD, MARCOS - 12/03/2026 08:35",
      body: "PROVEÍDO CORRESPONDIENTE.",
      movement_type: "otro",
      source: "sae",
      source_url: null,
      fingerprint: "raw-ddmmyyyy-fp",
      raw_payload: {
        story: {
          fecha: "12/03/2026 08:35"
        }
      },
      is_reviewed: false,
      review_status: "pendiente",
      reviewed_at: null,
      import_sync_log_id: null,
      detected_at: "2026-03-12T12:00:00.000Z",
      created_at: "2026-03-12T12:00:00.000Z"
    } satisfies CaseMovementRow);

    assertCondition(
      mapped.movementDate.startsWith("2026-03-12T"),
      "el mapper debería corregir una fecha SAE dd/mm/yyyy aunque movement_date haya quedado mal persistida.",
      notes
    );
    assertCondition(
      !mapped.movementDate.startsWith("2026-12-03"),
      "el mapper no debería conservar la inversión mes/día cuando raw_payload trae la fecha original.",
      notes
    );

    outcomes.push({
      name: "Fixture / corrige dd-mm-yyyy invertido desde raw payload",
      passed: notes.length === 0,
      notes
    });
  }

  {
    const notes: string[] = [];
    const mapped = mapCaseMovement({
      id: "title-ddmmyyyy",
      tracked_case_id: "fixture-case",
      external_id: "title-ddmmyyyy",
      movement_date: "2026-12-03T03:00:00.000Z",
      title: "OTROS - POR: APUD, MARCOS - 12/03/2026 08:35",
      body: "PROVEÍDO CORRESPONDIENTE.",
      movement_type: "otro",
      source: "sae",
      source_url: null,
      fingerprint: "title-ddmmyyyy-fp",
      raw_payload: {},
      is_reviewed: false,
      review_status: "pendiente",
      reviewed_at: null,
      import_sync_log_id: null,
      detected_at: "2026-03-12T12:00:00.000Z",
      created_at: "2026-03-12T12:00:00.000Z"
    } satisfies CaseMovementRow);

    assertCondition(
      mapped.movementDate.startsWith("2026-03-12T"),
      "si el payload no trae fecha pero el título sí, el mapper debería recuperar la fecha jurídica desde el título.",
      notes
    );
    assertCondition(
      mapped.dateInfo.source === "title_embedded",
      "la fuente de fecha debería quedar marcada como recuperada desde el título.",
      notes
    );

    outcomes.push({
      name: "Fixture / corrige dd-mm-yyyy invertido desde título embebido",
      passed: notes.length === 0,
      notes
    });
  }

  {
    const notes: string[] = [];
    const mapped = mapCaseMovement({
      id: "body-ddmmyyyy-hyphen",
      tracked_case_id: "fixture-case",
      external_id: "body-ddmmyyyy-hyphen",
      movement_date: "2026-12-03T03:00:00.000Z",
      title: "PLANILLA FISCAL",
      body: "Depositado en casillero virtual el 13/03/2026 - 00:00.",
      movement_type: "planilla",
      source: "sae",
      source_url: null,
      fingerprint: "body-ddmmyyyy-hyphen-fp",
      raw_payload: {
        openCaseMovement: {
          body: "Depositado en casillero virtual el 13/03/2026 - 00:00."
        }
      },
      is_reviewed: false,
      review_status: "pendiente",
      reviewed_at: null,
      import_sync_log_id: null,
      detected_at: "2026-03-13T12:00:00.000Z",
      created_at: "2026-03-13T12:00:00.000Z"
    } satisfies CaseMovementRow);

    assertCondition(
      mapped.movementDate.startsWith("2026-03-13"),
      "si SAE guarda la fecha solo en el body del movimiento con formato 'dd/mm/yyyy - hh:mm', el mapper debería recuperarla aunque la hora 00:00 se trate como placeholder.",
      notes
    );

    outcomes.push({
      name: "Fixture / corrige fecha embebida en body con guion",
      passed: notes.length === 0,
      notes
    });
  }

  {
    const notes: string[] = [];
    const mapped = mapCaseMovement({
      id: "body-ddmmyyyy-midnight",
      tracked_case_id: "fixture-case",
      external_id: "body-ddmmyyyy-midnight",
      movement_date: "2026-03-13T03:00:00.000Z",
      title: "EMBARGO CUENTA BANCARIA - NUEVA VISTA FISCAL",
      body: "Depositado en casillero virtual el 13/03/2026 - 00:00.",
      movement_type: "embargo",
      source: "sae",
      source_url: null,
      fingerprint: "body-ddmmyyyy-midnight-fp",
      raw_payload: {
        story: {
          fechaDeposito: "13/03/2026 - 00:00"
        }
      },
      is_reviewed: false,
      review_status: "pendiente",
      reviewed_at: null,
      import_sync_log_id: null,
      detected_at: "2026-03-13T12:00:00.000Z",
      created_at: "2026-03-13T12:00:00.000Z"
    } satisfies CaseMovementRow);
    const label = getTimelineDateLabel({
      kind: "movement",
      displayDate: mapped.dateInfo.value,
      displayDateSource: mapped.dateInfo.source
    });

    assertCondition(
      mapped.dateInfo.precision === "date",
      "si SAE informa 00:00 como placeholder, la fecha jurídica debería bajar a precisión de calendario.",
      notes
    );
    assertCondition(
      !/\b12:00\b/.test(label) && !/\ba\. m\./i.test(label),
      "una fecha SAE con 00:00 placeholder no debería mostrarse como hora real en el timeline.",
      notes
    );

    outcomes.push({
      name: "Fixture / 00:00 SAE se trata como fecha sin hora",
      passed: notes.length === 0,
      notes
    });
  }

  {
    const notes: string[] = [];
    const movement = movementFactory("focus-date-only", {
      movementDate: "2026-03-12",
      title: "Embargo cuenta bancaria - nueva vista fiscal",
      body: "Providencia simple.",
      movementType: "embargo"
    });
    const aiBrief = aiBriefFactory({
      focusMovementTitle: "EMBARGO CUENTA BANCARIA - NUEVA VISTA FISCAL",
      focusMovementDate: "2026-03-12T11:35:00.000Z"
    });
    const view = buildCaseTimelineViewModel({
      movements: [movement],
      notifications: [],
      documents: [],
      aiBrief
    });

    assertCondition(
      view.focusItem?.id === "focus-date-only",
      "el foco IA debería seguir encontrando una actuación cuando la fecha visible es solo de calendario y la IA trae timestamp del mismo día.",
      notes
    );

    outcomes.push({
      name: "Fixture / foco IA matchea fecha calendario contra timestamp",
      passed: notes.length === 0,
      notes
    });
  }

  {
    const notes: string[] = [];
    const movement = movementFactory("admin-sorteo", {
      movementDate: "2026-03-05",
      title: "ACTA DE SORTEO - OGA - EXPTES. FALLOS - - EA",
      body: "En marzo de 2026, procedo al sorteo a los fines de establecer el orden de estudio y votación.",
      movementType: "otro"
    });
    const aiBrief = aiBriefFactory({
      focusMovementTitle: movement.title,
      focusMovementDate: "2026-03-05",
      statusHeadline: "Sentencia detectada",
      whyItMatters: "Define situación del expediente"
    });
    const classification = classifyMovementForOperations(
      {
        title: movement.title,
        body: movement.body,
        movementType: movement.movementType
      },
      aiBrief
    );
    const operationalBrief = generateOperationalBrief(aiBrief, {
      title: movement.title,
      date: movement.movementDate,
      body: movement.body,
      movementType: movement.movementType
    });

    assertCondition(
      classification.movementType === "otro",
      "un acta de sorteo no debería clasificarse como sentencia por contaminación del resumen IA.",
      notes
    );
    assertCondition(
      operationalBrief?.headline !== "Sentencia detectada",
      "el brief operativo no debería sostener una sentencia cuando la actuación explícita es meramente ritual.",
      notes
    );
    assertCondition(
      operationalBrief?.nextAction === "Seguir expediente",
      "un movimiento ritual debería caer en seguimiento y no en una acción de sentencia.",
      notes
    );

    outcomes.push({
      name: "Fixture / acto ritual no contamina el foco como sentencia",
      passed: notes.length === 0,
      notes
    });
  }

  {
    const notes: string[] = [];
    const detail = await getCaseDetail("case-1");

    assertCondition(
      detail.caseOperationalState?.nextStep.type === "responder_traslado",
      "case-1 debería resolver un próximo paso claro de responder traslado.",
      notes
    );
    assertCondition(
      detail.caseOperationalState?.nextStep.sourceMovementId === "movement-1",
      "case-1 debería anclar la decisión operativa a la actuación de traslado.",
      notes
    );

    outcomes.push({
      name: "Mock case-1 / estado operativo responde traslado",
      passed: notes.length === 0,
      notes
    });
  }

  {
    const notes: string[] = [];
    const detail = await getCaseDetail("case-2");

    assertCondition(
      detail.caseOperationalState?.nextStep.type === "revisar_sentencia",
      "case-2 debería traducir autos para sentencia en revisar sentencia.",
      notes
    );
    assertCondition(
      detail.caseOperationalState?.nextStep.urgency === "critica",
      "case-2 debería elevar la revisión de sentencia a criticidad alta.",
      notes
    );

    outcomes.push({
      name: "Mock case-2 / estado operativo revisa sentencia",
      passed: notes.length === 0,
      notes
    });
  }

  {
    const notes: string[] = [];
    const detail = await getCaseDetail("case-3");

    assertCondition(
      detail.caseOperationalState?.nextStep.type === "evaluar_impulso",
      "case-3 debería caer en evaluar impulso cuando no hay actuaciones recientes.",
      notes
    );

    outcomes.push({
      name: "Mock case-3 / estado operativo evalúa impulso",
      passed: notes.length === 0,
      notes
    });
  }

  {
    const notes: string[] = [];
    const movementA = movementFactory("conflict-a", {
      movementDate: "2026-03-25T11:00:00.000Z",
      title: "Se corre traslado de demanda",
      body: "Traslado por cinco días.",
      movementType: "traslado"
    });
    const movementB = movementFactory("conflict-b", {
      movementDate: "2026-03-25T10:30:00.000Z",
      title: "Se aprueba planilla de liquidación",
      body: "Planilla para observaciones.",
      movementType: "planilla"
    });
    const aiBrief = aiBriefFactory({
      focusMovementTitle: "Se aprueba planilla de liquidación",
      focusMovementDate: "2026-03-25T10:30:00.000Z",
      movementType: "planilla",
      movementCategory: "control",
      movementIntent: "requiere_control",
      suggestedWorkflow: "validar_calculo"
    });
    const timelineView = buildCaseTimelineViewModel({
      movements: [movementA, movementB],
      notifications: [],
      documents: [],
      aiBrief
    });
    const state = deriveCaseOperationalState({
      timelineViewModel: timelineView,
      aiBrief,
      latestMovement: movementA,
      classifiedMovements: classifyMovementsForOperationalState({
        movements: [movementA, movementB],
        timelineViewModel: timelineView
      })
    });

    assertCondition(
      state.nextStep.type === "seguimiento",
      "si la actuación foco IA y la actuación líder no convergen, el sistema debería caer en seguimiento.",
      notes
    );

    outcomes.push({
      name: "Fixture / señales en conflicto caen en seguimiento",
      passed: notes.length === 0,
      notes
    });
  }

  return outcomes;
}

function render(outcomes: ValidationOutcome[]) {
  const root = document.getElementById("app");

  if (!root) {
    return;
  }

  const passedCount = outcomes.filter((outcome) => outcome.passed).length;
  const failedCount = outcomes.length - passedCount;

  root.innerHTML = `
    <section class="card">
      <h1>Validación de timeline inteligente</h1>
      <p>Escenarios ejecutados: <code>${outcomes.length}</code> · OK: <code>${passedCount}</code> · Fallos: <code>${failedCount}</code></p>
      <p class="${failedCount === 0 ? "ok" : "fail"}">${failedCount === 0 ? "Todos los escenarios pasaron." : "Hay escenarios que requieren revisión."}</p>
    </section>
    ${outcomes
      .map(
        (outcome) => `
          <section class="card">
            <h2 class="${outcome.passed ? "ok" : "fail"}">${outcome.passed ? "OK" : "FAIL"} · ${outcome.name}</h2>
            ${outcome.notes.length ? `<ul>${outcome.notes.map((note) => `<li>${note}</li>`).join("")}</ul>` : "<p>Sin observaciones.</p>"}
          </section>
        `
      )
      .join("")}
  `;

  document.body.dataset.status = failedCount === 0 ? "passed" : "failed";
}

runValidations()
  .then(render)
  .catch((error) => {
    const root = document.getElementById("app");

    if (root) {
      root.innerHTML = `<section class="card"><h1 class="fail">Error ejecutando validaciones</h1><pre>${String(error)}</pre></section>`;
    }

    document.body.dataset.status = "error";
  });
