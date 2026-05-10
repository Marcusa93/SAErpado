import type {
  RawCaseSearchResult
} from "@/modules/external-sync/domain/models/RawModels";
import type {
  AlertDeliveryRow,
  CaseDocumentRow,
  CaseMovementRow,
  CaseNotificationRow,
  OperationalEventRow,
  OperationalActionSuggestionRow,
  CasePartyRow,
  CaseTaskRow,
  IntegrationAccountRow,
  SyncLogRow,
  TrackedCaseRow,
  UserReviewStateRow
} from "@/types/api";
import type { CaseNote } from "@/types/domain";

export const trackedCaseRows: TrackedCaseRow[] = [
  {
    id: "case-1",
    owner_user_id: "user-1",
    external_provider: "sae",
    external_case_id: "SAE-TUC-0001",
    case_number: "TUC-14523/24",
    caption: "Gomez c/ Provincia de Tucuman s/ daños y perjuicios",
    court: "Juzgado Civil y Comercial II",
    jurisdiction: "San Miguel de Tucuman",
    instance_level: "Primera instancia",
    subject_matter: "Daños",
    procedural_status: "Traslado pendiente",
    internal_status: "pendiente_revision",
    priority: "critica",
    is_favorite: true,
    tracked_since: "2026-03-05T09:15:00.000Z",
    last_synced_at: "2026-03-20T11:15:00.000Z",
    last_activity_at: "2026-03-20T10:54:00.000Z",
    last_reviewed_at: "2026-03-19T18:30:00.000Z",
    archived_at: null,
    archived_by: null,
    follow_up_enabled: true,
    notes: "Preparar respuesta y revisar documental pendiente.",
    metadata: {
      tags: ["urgente", "cliente-premium"]
    },
    created_at: "2026-03-05T09:15:00.000Z",
    updated_at: "2026-03-20T11:15:00.000Z"
  },
  {
    id: "case-2",
    owner_user_id: "user-1",
    external_provider: "sae",
    case_number: "TUC-7781/23",
    caption: "Perez c/ Banco del Norte s/ cobro de pesos",
    court: "Camara Civil Sala A",
    jurisdiction: "San Miguel de Tucuman",
    instance_level: "Segunda instancia",
    subject_matter: "Cobro de pesos",
    procedural_status: "A despacho",
    internal_status: "en_seguimiento",
    priority: "alta",
    is_favorite: false,
    tracked_since: "2026-02-14T14:00:00.000Z",
    last_synced_at: "2026-03-20T10:48:00.000Z",
    last_activity_at: "2026-03-18T15:12:00.000Z",
    last_reviewed_at: "2026-03-18T16:00:00.000Z",
    archived_at: null,
    archived_by: null,
    follow_up_enabled: true,
    notes: "Cliente pidió informe semanal resumido.",
    metadata: {
      tags: ["apelacion"]
    },
    created_at: "2026-02-14T14:00:00.000Z",
    updated_at: "2026-03-20T10:48:00.000Z"
  },
  {
    id: "case-3",
    owner_user_id: "user-1",
    external_provider: "sae",
    case_number: "TUC-2120/25",
    caption: "Suarez s/ sucesion testamentaria",
    court: "Juzgado de Familia y Sucesiones IV",
    jurisdiction: "Yerba Buena",
    instance_level: "Primera instancia",
    subject_matter: "Sucesiones",
    procedural_status: "Sin novedades",
    internal_status: "activo",
    priority: "media",
    is_favorite: false,
    tracked_since: "2026-01-12T13:40:00.000Z",
    last_synced_at: "2026-03-20T09:30:00.000Z",
    last_activity_at: "2026-03-01T12:30:00.000Z",
    last_reviewed_at: "2026-03-07T12:00:00.000Z",
    archived_at: null,
    archived_by: null,
    follow_up_enabled: true,
    notes: "Esperando informe registral.",
    metadata: {
      tags: ["familia"]
    },
    created_at: "2026-01-12T13:40:00.000Z",
    updated_at: "2026-03-20T09:30:00.000Z"
  },
  {
    id: "case-4",
    owner_user_id: "user-1",
    external_provider: "sae",
    case_number: "TUC-9010/24",
    caption: "Lopez c/ Seguros del Tucuman s/ daños",
    court: "Juzgado Civil y Comercial VI",
    jurisdiction: "Concepcion",
    instance_level: "Primera instancia",
    subject_matter: "Daños",
    procedural_status: "Prueba informativa",
    internal_status: "activo",
    priority: "alta",
    is_favorite: true,
    tracked_since: "2026-02-01T11:00:00.000Z",
    last_synced_at: "2026-03-19T16:00:00.000Z",
    last_activity_at: "2026-03-17T13:15:00.000Z",
    last_reviewed_at: "2026-03-19T16:30:00.000Z",
    archived_at: null,
    archived_by: null,
    follow_up_enabled: true,
    notes: "Confirmar pericia pendiente.",
    metadata: {
      tags: ["pericia", "seguros"]
    },
    created_at: "2026-02-01T11:00:00.000Z",
    updated_at: "2026-03-19T16:00:00.000Z"
  }
];

export const userReviewStateRows: UserReviewStateRow[] = [
  {
    user_id: "user-1",
    last_seen_at: "2026-03-19T21:00:00.000Z",
    updated_at: "2026-03-19T21:00:00.000Z"
  }
];

export const casePartyRows: CasePartyRow[] = [
  {
    id: "party-1",
    tracked_case_id: "case-1",
    role: "actor",
    name: "Martin Gomez",
    document_id: "DNI 24.001.888",
    extra_data: {},
    created_at: "2026-03-05T09:15:00.000Z"
  },
  {
    id: "party-2",
    tracked_case_id: "case-1",
    role: "demandado",
    name: "Provincia de Tucuman",
    extra_data: {},
    created_at: "2026-03-05T09:15:00.000Z"
  },
  {
    id: "party-6",
    tracked_case_id: "case-1",
    role: "letrado actor",
    name: "Dr. Marco Rossi",
    extra_data: {
      book: "T 145 F 32"
    },
    created_at: "2026-03-05T09:15:00.000Z"
  },
  {
    id: "party-7",
    tracked_case_id: "case-1",
    role: "tercero citado",
    name: "Caja Popular de Ahorros",
    extra_data: {},
    created_at: "2026-03-05T09:15:00.000Z"
  },
  {
    id: "party-3",
    tracked_case_id: "case-2",
    role: "actor",
    name: "Lucia Perez",
    extra_data: {},
    created_at: "2026-02-14T14:00:00.000Z"
  },
  {
    id: "party-4",
    tracked_case_id: "case-2",
    role: "demandado",
    name: "Banco del Norte",
    extra_data: {},
    created_at: "2026-02-14T14:00:00.000Z"
  },
  {
    id: "party-5",
    tracked_case_id: "case-4",
    role: "actor",
    name: "Nadia Lopez",
    extra_data: {},
    created_at: "2026-02-01T11:00:00.000Z"
  }
];

export const caseMovementRows: CaseMovementRow[] = [
  {
    id: "movement-1",
    tracked_case_id: "case-1",
    external_id: "mov-98001",
    movement_date: "2026-03-20T10:54:00.000Z",
    title: "Se corre traslado de la documental acompañada",
    body: "El tribunal ordena el traslado por el plazo de cinco días.",
    movement_type: "traslado",
    source: "sae",
    source_url: "https://oostwodfuzlxuvoewqth.supabase.co/mock/case-1/mov-98001",
    fingerprint: "fp-mov-1",
    raw_payload: {},
    is_reviewed: false,
    review_status: "pendiente",
    import_sync_log_id: "sync-log-1",
    detected_at: "2026-03-20T10:55:00.000Z",
    created_at: "2026-03-20T10:55:00.000Z"
  },
  {
    id: "movement-4",
    tracked_case_id: "case-1",
    external_id: "mov-97997",
    movement_date: "2026-03-18T09:40:00.000Z",
    title: "Se tiene por presentado informe pericial contable",
    body: "Se incorpora el informe preliminar y se ordena ponerlo a conocimiento de las partes.",
    movement_type: "prueba",
    source: "sae",
    fingerprint: "fp-mov-4",
    raw_payload: {},
    is_reviewed: false,
    review_status: "pendiente",
    import_sync_log_id: "sync-log-3",
    detected_at: "2026-03-18T09:41:00.000Z",
    created_at: "2026-03-18T09:41:00.000Z"
  },
  {
    id: "movement-5",
    tracked_case_id: "case-1",
    external_id: "mov-97990",
    movement_date: "2026-03-12T12:15:00.000Z",
    title: "Se fija audiencia testimonial",
    body: "Se señala audiencia para el 2 de abril a horas 09:30 y se ordena librar cédulas.",
    movement_type: "audiencia",
    source: "sae",
    fingerprint: "fp-mov-5",
    raw_payload: {},
    is_reviewed: true,
    review_status: "revisada",
    reviewed_at: "2026-03-13T09:10:00.000Z",
    import_sync_log_id: "sync-log-3",
    detected_at: "2026-03-12T12:16:00.000Z",
    created_at: "2026-03-12T12:16:00.000Z"
  },
  {
    id: "movement-6",
    tracked_case_id: "case-1",
    external_id: "mov-97982",
    movement_date: "2026-03-08T17:20:00.000Z",
    title: "Se tiene por contestada la demanda",
    body: "La demandada acompaña documental y plantea excepción de falta de legitimación pasiva.",
    movement_type: "contestacion",
    source: "sae",
    fingerprint: "fp-mov-6",
    raw_payload: {},
    is_reviewed: true,
    review_status: "revisada",
    reviewed_at: "2026-03-10T11:45:00.000Z",
    import_sync_log_id: "sync-log-3",
    detected_at: "2026-03-08T17:21:00.000Z",
    created_at: "2026-03-08T17:21:00.000Z"
  },
  {
    id: "movement-2",
    tracked_case_id: "case-2",
    external_id: "mov-98002",
    movement_date: "2026-03-18T15:12:00.000Z",
    title: "Autos para sentencia",
    body: "La sala deja la causa en estado de resolver.",
    movement_type: "despacho",
    source: "sae",
    fingerprint: "fp-mov-2",
    raw_payload: {},
    is_reviewed: false,
    review_status: "pendiente",
    import_sync_log_id: "sync-log-2",
    detected_at: "2026-03-18T15:13:00.000Z",
    created_at: "2026-03-18T15:13:00.000Z"
  },
  {
    id: "movement-3",
    tracked_case_id: "case-4",
    external_id: "mov-98003",
    movement_date: "2026-03-17T13:15:00.000Z",
    title: "Se agrega informe pericial",
    body: "El perito presenta informe preliminar.",
    movement_type: "prueba",
    source: "sae",
    fingerprint: "fp-mov-3",
    raw_payload: {},
    is_reviewed: true,
    review_status: "revisada",
    reviewed_at: "2026-03-18T08:30:00.000Z",
    import_sync_log_id: "sync-log-2",
    detected_at: "2026-03-17T13:16:00.000Z",
    created_at: "2026-03-17T13:16:00.000Z"
  }
];

export const caseNotificationRows: CaseNotificationRow[] = [
  {
    id: "notification-1",
    tracked_case_id: "case-1",
    related_movement_id: "movement-1",
    external_id: "not-1001",
    notification_date: "2026-03-20T10:56:00.000Z",
    subject: "Cedula digital con traslado de documental",
    body: "Se notifica providencia con plazo de cinco días para contestar.",
    notification_type: "cedula",
    issuing_body: "Juzgado Civil y Comercial II",
    source: "sae",
    source_url: "https://oostwodfuzlxuvoewqth.supabase.co/mock/not-1001",
    fingerprint: "fp-not-1",
    is_reviewed: false,
    review_status: "pendiente",
    alert_status: "enviada",
    raw_payload: {},
    detected_at: "2026-03-20T10:56:00.000Z",
    created_at: "2026-03-20T10:56:00.000Z"
  },
  {
    id: "notification-5",
    tracked_case_id: "case-1",
    related_movement_id: "movement-4",
    external_id: "not-0998",
    notification_date: "2026-03-18T09:42:00.000Z",
    subject: "Providencia sobre informe pericial contable",
    body: "Se hace saber a las partes la incorporación del informe pericial y se concede plazo para observaciones.",
    notification_type: "providencia",
    issuing_body: "Juzgado Civil y Comercial II",
    source: "sae",
    fingerprint: "fp-not-5",
    is_reviewed: false,
    review_status: "en_revision",
    alert_status: "enviada",
    raw_payload: {},
    detected_at: "2026-03-18T09:42:00.000Z",
    created_at: "2026-03-18T09:42:00.000Z"
  },
  {
    id: "notification-6",
    tracked_case_id: "case-1",
    related_movement_id: "movement-5",
    external_id: "not-0991",
    notification_date: "2026-03-12T12:17:00.000Z",
    subject: "Audiencia testimonial fijada para abril",
    body: "Se notifica a las partes la fecha de audiencia y la orden de diligenciar cédulas.",
    notification_type: "cedula",
    issuing_body: "Juzgado Civil y Comercial II",
    source: "sae",
    fingerprint: "fp-not-6",
    is_reviewed: true,
    review_status: "revisada",
    alert_status: "omitida",
    raw_payload: {},
    detected_at: "2026-03-12T12:17:00.000Z",
    created_at: "2026-03-12T12:17:00.000Z"
  },
  {
    id: "notification-2",
    tracked_case_id: "case-2",
    external_id: "not-1002",
    notification_date: "2026-03-18T15:14:00.000Z",
    subject: "Pase a despacho",
    body: "Se hace saber el estado de autos para sentencia.",
    notification_type: "providencia",
    issuing_body: "Camara Civil Sala A",
    source: "sae",
    fingerprint: "fp-not-2",
    is_reviewed: true,
    review_status: "revisada",
    alert_status: "omitida",
    raw_payload: {},
    detected_at: "2026-03-18T15:14:00.000Z",
    created_at: "2026-03-18T15:14:00.000Z"
  },
  {
    id: "notification-3",
    tracked_case_id: "case-4",
    external_id: "not-1003",
    notification_date: "2026-03-17T13:17:00.000Z",
    subject: "Informe pericial agregado",
    body: "Se pone a conocimiento el informe presentado por el perito.",
    notification_type: "proveido",
    issuing_body: "Juzgado Civil y Comercial VI",
    source: "sae",
    fingerprint: "fp-not-3",
    is_reviewed: false,
    review_status: "en_revision",
    alert_status: "no_enviada",
    raw_payload: {},
    detected_at: "2026-03-17T13:17:00.000Z",
    created_at: "2026-03-17T13:17:00.000Z"
  },
  {
    id: "notification-4",
    tracked_case_id: "case-3",
    external_id: "not-1004",
    notification_date: "2026-03-01T12:31:00.000Z",
    subject: "Informe registral pendiente",
    body: "Se solicita insistir con la oficina registral.",
    notification_type: "oficio",
    issuing_body: "Juzgado de Familia y Sucesiones IV",
    source: "sae",
    fingerprint: "fp-not-4",
    is_reviewed: false,
    review_status: "pendiente",
    alert_status: "error",
    raw_payload: {},
    detected_at: "2026-03-01T12:31:00.000Z",
    created_at: "2026-03-01T12:31:00.000Z"
  }
];

export const operationalActionSuggestionRows: OperationalActionSuggestionRow[] = [
  {
    id: "suggestion-1",
    tracked_case_id: "case-1",
    source_sync_log_id: "sync-log-1",
    source: "ai_brief",
    reason: "suggested_task",
    title: "Controlar vencimiento del traslado documental",
    description: "Verificar respuesta y preparar borrador corto antes del vencimiento del plazo de cinco días.",
    priority: "alta",
    status: "pending_review",
    fingerprint: "op-case-1-traslado-documental",
    raw_payload: {
      origin: "ai_brief",
      nextStep: "Preparar respuesta al traslado documental."
    },
    suggested_for: "2026-03-21T12:00:00.000Z",
    created_at: "2026-03-20T11:05:00.000Z",
    updated_at: "2026-03-20T11:05:00.000Z"
  },
  {
    id: "suggestion-2",
    tracked_case_id: "case-2",
    source_sync_log_id: "sync-log-2",
    source: "ai_brief",
    reason: "next_step",
    title: "Revisar si conviene pronto despacho interno",
    description: "La causa quedó a despacho para sentencia; controlar si corresponde seguimiento de despacho y parte al cliente.",
    priority: "media",
    status: "pending_review",
    fingerprint: "op-case-2-pronto-despacho",
    raw_payload: {
      origin: "ai_brief"
    },
    created_at: "2026-03-18T15:20:00.000Z",
    updated_at: "2026-03-18T15:20:00.000Z"
  }
];

export const operationalEventRows: OperationalEventRow[] = [
  {
    id: "event-1",
    owner_user_id: "user-1",
    tracked_case_id: "case-1",
    source_type: "ai",
    source_movement_id: "movement-1",
    related_movement_id: "movement-1",
    event_type: "ai_attention",
    title: "La IA detectó atención alta sobre el traslado documental",
    summary: "Hay una actuación nueva que puede impactar en la estrategia inmediata.",
    why_it_matters:
      "El expediente quedó con una novedad que requiere revisar contenido y definir respuesta interna.",
    suggested_action: "Verificar el traslado documental y definir borrador de respuesta.",
    urgency: "alta",
    attention_score: 88,
    status: "new",
    ai_generated: true,
    dedupe_key: "case-1|ai_attention|movement-1|ia-atencion-traslado",
    detected_at: "2026-03-20T11:06:00.000Z",
    metadata: {
      focusMovementTitle: "TRASLADO DE LA DOCUMENTAL ACOMPAÑADA",
      focusMovementDate: "2026-03-20T10:54:00.000Z",
      sourceSyncLogId: "sync-1"
    },
    created_at: "2026-03-20T11:06:00.000Z",
    updated_at: "2026-03-20T11:06:00.000Z"
  },
  {
    id: "event-2",
    owner_user_id: "user-1",
    tracked_case_id: "case-1",
    source_type: "movement",
    source_movement_id: "movement-1",
    related_movement_id: "movement-1",
    event_type: "important_movement",
    title: "Nueva actuación relevante detectada",
    summary: "Ingresó un movimiento nuevo con impacto potencial sobre el traslado.",
    why_it_matters:
      "Es la última actuación visible del expediente y puede cambiar el próximo paso operativo.",
    suggested_action: "Abrir expediente y revisar la actuación foco.",
    urgency: "alta",
    attention_score: 82,
    status: "new",
    ai_generated: false,
    dedupe_key: "case-1|important_movement|movement-1|nueva-actuacion-relevante-detectada",
    detected_at: "2026-03-20T10:56:00.000Z",
    metadata: {
      focusMovementTitle: "TRASLADO DE LA DOCUMENTAL ACOMPAÑADA",
      focusMovementDate: "2026-03-20T10:54:00.000Z",
      sourceSyncLogId: "sync-1"
    },
    created_at: "2026-03-20T10:56:00.000Z",
    updated_at: "2026-03-20T10:56:00.000Z"
  },
  {
    id: "event-3",
    owner_user_id: "user-1",
    tracked_case_id: "case-2",
    source_type: "ai",
    source_movement_id: "movement-3",
    related_movement_id: "movement-3",
    event_type: "task_suggestion",
    title: "Preparar seguimiento interno de sentencia",
    summary: "La lectura IA sugiere abrir una tarea liviana de control.",
    why_it_matters:
      "La causa quedó a despacho y conviene registrar seguimiento interno para no perder trazabilidad.",
    suggested_action: "Crear tarea de control de despacho y aviso al cliente.",
    urgency: "media",
    attention_score: 61,
    status: "in_review",
    ai_generated: true,
    dedupe_key: "case-2|task_suggestion|movement-3|preparar-seguimiento-interno-de-sentencia",
    detected_at: "2026-03-18T15:20:00.000Z",
    reviewed_at: "2026-03-18T15:33:00.000Z",
    reviewed_by: "user-1",
    metadata: {
      focusMovementTitle: "AUTOS PARA SENTENCIA",
      focusMovementDate: "2026-03-18T12:12:00.000Z",
      sourceSyncLogId: "sync-2"
    },
    created_at: "2026-03-18T15:20:00.000Z",
    updated_at: "2026-03-18T15:33:00.000Z"
  }
];

export const caseDocumentRows: CaseDocumentRow[] = [
  {
    id: "document-1",
    tracked_case_id: "case-1",
    related_movement_id: "movement-1",
    related_notification_id: "notification-1",
    external_provider: "sae",
    external_document_id: "hist-98001:cedula-traslado-documental.pdf",
    external_case_id: "SAE-CASE-1",
    name: "Cedula traslado documental.pdf",
    document_type: "cedula",
    mime_type: "application/pdf",
    file_extension: "pdf",
    external_url: "https://oostwodfuzlxuvoewqth.supabase.co/mock/doc-1.pdf",
    has_binary_available: true,
    storage_bucket: "case-documents",
    storage_path: "documents/case-1/doc-1.pdf",
    file_size_bytes: 245000,
    fingerprint: "fp-doc-1",
    download_status: "cached",
    source_label: "Adjunto SAE",
    raw_payload: {
      historyId: "98001",
      fileName: "Cedula traslado documental.pdf",
      jurisdictionId: 2
    },
    detected_at: "2026-03-20T10:56:00.000Z",
    downloaded_at: "2026-03-20T11:03:00.000Z",
    created_at: "2026-03-20T10:57:00.000Z"
  },
  {
    id: "document-3",
    tracked_case_id: "case-1",
    related_movement_id: "movement-4",
    related_notification_id: "notification-5",
    external_provider: "sae",
    external_document_id: "hist-97982:informe-pericial-contable-preliminar.pdf",
    external_case_id: "SAE-CASE-1",
    name: "Informe pericial contable preliminar.pdf",
    document_type: "pericia",
    mime_type: "application/pdf",
    file_extension: "pdf",
    external_url: "https://oostwodfuzlxuvoewqth.supabase.co/mock/doc-3.pdf",
    has_binary_available: true,
    storage_bucket: "case-documents",
    storage_path: "documents/case-1/doc-3.pdf",
    file_size_bytes: 830240,
    fingerprint: "fp-doc-3",
    download_status: "cached",
    source_label: "Adjunto SAE",
    raw_payload: {
      historyId: "97982",
      fileName: "Informe pericial contable preliminar.pdf",
      jurisdictionId: 2
    },
    detected_at: "2026-03-18T09:43:00.000Z",
    downloaded_at: "2026-03-18T09:50:00.000Z",
    created_at: "2026-03-18T09:44:00.000Z"
  },
  {
    id: "document-4",
    tracked_case_id: "case-1",
    related_movement_id: "movement-6",
    external_provider: "sae",
    external_document_id: "hist-97970:contestacion-de-demanda.pdf",
    external_case_id: "SAE-CASE-1",
    name: "Contestacion de demanda.pdf",
    document_type: "escrito",
    mime_type: "application/pdf",
    file_extension: "pdf",
    external_url: "https://oostwodfuzlxuvoewqth.supabase.co/mock/doc-4.pdf",
    has_binary_available: true,
    file_size_bytes: 420550,
    fingerprint: "fp-doc-4",
    download_status: "available_remote",
    source_label: "Adjunto SAE",
    raw_payload: {
      historyId: "97970",
      fileName: "Contestacion de demanda.pdf",
      jurisdictionId: 2
    },
    detected_at: "2026-03-08T17:21:00.000Z",
    created_at: "2026-03-08T17:22:00.000Z"
  },
  {
    id: "document-2",
    tracked_case_id: "case-4",
    related_notification_id: "notification-3",
    external_provider: "sae",
    external_document_id: "hist-1002:informe-pericial-preliminar.docx",
    external_case_id: "SAE-CASE-4",
    name: "Informe pericial preliminar.docx",
    document_type: "informe",
    mime_type: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    file_extension: "docx",
    external_url: "https://oostwodfuzlxuvoewqth.supabase.co/mock/doc-2.docx",
    has_binary_available: true,
    file_size_bytes: 512000,
    fingerprint: "fp-doc-2",
    download_status: "available_remote",
    source_label: "Adjunto SAE",
    raw_payload: {
      historyId: "1002",
      fileName: "Informe pericial preliminar.docx",
      jurisdictionId: 4
    },
    detected_at: "2026-03-17T13:17:00.000Z",
    created_at: "2026-03-17T13:18:00.000Z"
  }
];

export const caseTaskRows: CaseTaskRow[] = [
  {
    id: "task-1",
    tracked_case_id: "case-1",
    related_movement_id: "movement-1",
    title: "Preparar contestación al traslado",
    description: "Revisar documental y definir estrategia de respuesta.",
    status: "pendiente",
    priority: "critica",
    due_at: "2026-03-22T16:00:00.000Z",
    metadata: {
      source: "manual"
    },
    created_at: "2026-03-20T11:00:00.000Z",
    updated_at: "2026-03-20T11:00:00.000Z"
  },
  {
    id: "task-4",
    tracked_case_id: "case-1",
    related_movement_id: "movement-4",
    title: "Definir observaciones a la pericia contable",
    description: "Chequear rubros admitidos y contraste con documental bancaria.",
    status: "en_progreso",
    priority: "alta",
    due_at: "2026-03-24T12:30:00.000Z",
    metadata: {
      source: "manual"
    },
    created_at: "2026-03-18T10:00:00.000Z",
    updated_at: "2026-03-20T09:40:00.000Z"
  },
  {
    id: "task-5",
    tracked_case_id: "case-1",
    related_movement_id: "movement-5",
    title: "Confirmar disponibilidad del testigo M. Juarez",
    description: "Coordinar citación y confirmar domicilio constituido para audiencia testimonial.",
    status: "pendiente",
    priority: "media",
    due_at: "2026-03-28T17:00:00.000Z",
    metadata: {
      source: "workflow"
    },
    created_at: "2026-03-12T13:00:00.000Z",
    updated_at: "2026-03-12T13:00:00.000Z"
  },
  {
    id: "task-2",
    tracked_case_id: "case-2",
    title: "Enviar informe al cliente",
    status: "en_progreso",
    priority: "alta",
    due_at: "2026-03-21T18:00:00.000Z",
    metadata: {
      source: "alert-engine"
    },
    created_at: "2026-03-19T10:00:00.000Z",
    updated_at: "2026-03-20T09:00:00.000Z"
  },
  {
    id: "task-3",
    tracked_case_id: "case-4",
    title: "Llamar al perito",
    status: "pendiente",
    priority: "media",
    due_at: "2026-03-23T14:30:00.000Z",
    metadata: {},
    created_at: "2026-03-18T12:00:00.000Z",
    updated_at: "2026-03-18T12:00:00.000Z"
  }
];

export const alertDeliveryRows: AlertDeliveryRow[] = [
  {
    id: "alert-1",
    tracked_case_id: "case-1",
    notification_id: "notification-1",
    channel: "email",
    recipient: "marco.rossi@derecho.unt.edu.ar",
    summary: "Nueva cédula digital con traslado pendiente de revisión.",
    sent_at: "2026-03-20T10:58:00.000Z",
    status: "enviada",
    result: "250 queued"
  },
  {
    id: "alert-2",
    tracked_case_id: "case-3",
    notification_id: "notification-4",
    channel: "email",
    recipient: "marco.rossi@derecho.unt.edu.ar",
    summary: "Falló el envío de alerta por informe registral.",
    sent_at: "2026-03-01T12:32:00.000Z",
    status: "error",
    result: "SMTP timeout"
  }
];

export const integrationAccountRows: IntegrationAccountRow[] = [
  {
    id: "integration-1",
    owner_user_id: "user-1",
    provider: "sae",
    username: "marco.rossi",
    encrypted_secret: "ZGVtby1zYWUtc2VjcmV0",
    status: "active",
    last_login_at: "2026-03-20T11:10:00.000Z",
    last_sync_at: "2026-03-20T11:15:00.000Z",
    config: {
      connectorMode: "auto",
      automationEnabled: true,
      syncEveryMinutes: 20,
      notificationWindowMinutes: 15
    },
    created_at: "2026-03-05T08:00:00.000Z",
    updated_at: "2026-03-20T11:15:00.000Z"
  }
];

export const saeCaseSearchResults: RawCaseSearchResult[] = [
  {
    externalCaseId: "SAE-TUC-0001",
    caseNumber: "TUC-14523/24",
    caption: "Gomez c/ Provincia de Tucuman s/ daños y perjuicios",
    court: "Juzgado Civil y Comercial II",
    jurisdiction: "San Miguel de Tucuman",
    sourceSnapshot: {
      stub: true,
      matchedBy: "case_number"
    }
  },
  {
    externalCaseId: "SAE-TUC-0002",
    caseNumber: "TUC-7781/23",
    caption: "Perez c/ Banco del Norte s/ cobro de pesos",
    court: "Camara Civil Sala A",
    jurisdiction: "San Miguel de Tucuman",
    sourceSnapshot: {
      stub: true,
      matchedBy: "case_number"
    }
  },
  {
    externalCaseId: "SAE-TUC-0003",
    caseNumber: "TUC-2120/25",
    caption: "Suarez s/ sucesion testamentaria",
    court: "Juzgado de Familia y Sucesiones IV",
    jurisdiction: "Yerba Buena",
    sourceSnapshot: {
      stub: true,
      matchedBy: "case_number"
    }
  },
  {
    externalCaseId: "SAE-TUC-0004",
    caseNumber: "TUC-9010/24",
    caption: "Lopez c/ Seguros del Tucuman s/ daños",
    court: "Juzgado Civil y Comercial VI",
    jurisdiction: "Concepcion",
    sourceSnapshot: {
      stub: true,
      matchedBy: "case_number"
    }
  },
  {
    externalCaseId: "SAE-TUC-0048",
    caseNumber: "TUC-11842/25",
    caption: "Roldan c/ Municipalidad de Yerba Buena s/ amparo",
    court: "Juzgado Contencioso Administrativo I",
    jurisdiction: "Yerba Buena",
    sourceSnapshot: {
      stub: true,
      matchedBy: "caption"
    }
  }
];

export const syncLogRows: SyncLogRow[] = [
  {
    id: "sync-1",
    owner_user_id: "user-1",
    tracked_case_id: "case-1",
    provider: "sae",
    connector_mode: "browser",
    sync_scope: "tracked_case",
    status: "success",
    started_at: "2026-03-20T10:52:00.000Z",
    finished_at: "2026-03-20T10:56:00.000Z",
    items_read: 3,
    new_movements: 1,
    new_notifications: 1,
    new_documents: 1,
    raw_meta: {
      durationMs: 24000
    },
    created_at: "2026-03-20T10:56:00.000Z"
  },
  {
    id: "sync-3",
    owner_user_id: "user-1",
    tracked_case_id: "case-1",
    provider: "sae",
    connector_mode: "request",
    sync_scope: "notifications_inbox",
    status: "partial",
    started_at: "2026-03-18T09:39:00.000Z",
    finished_at: "2026-03-18T09:44:00.000Z",
    items_read: 5,
    new_movements: 1,
    new_notifications: 1,
    new_documents: 1,
    raw_meta: {
      fallbackToBrowser: true,
      warning: "Respuesta incompleta del portal en modo request"
    },
    created_at: "2026-03-18T09:44:00.000Z"
  },
  {
    id: "sync-2",
    owner_user_id: "user-1",
    tracked_case_id: "case-3",
    provider: "sae",
    connector_mode: "request",
    sync_scope: "tracked_case",
    status: "failed",
    started_at: "2026-03-20T09:28:00.000Z",
    finished_at: "2026-03-20T09:30:00.000Z",
    items_read: 1,
    new_movements: 0,
    new_notifications: 0,
    new_documents: 0,
    error_message: "La respuesta del portal cambió de estructura.",
    raw_meta: {
      fallbackSuggested: true
    },
    created_at: "2026-03-20T09:30:00.000Z"
  }
];

export const caseNoteRecords: Record<string, CaseNote[]> = {
  "case-1": [
    {
      id: "note-1",
      trackedCaseId: "case-1",
      title: "Estrategia de contestación",
      body: "Conviene enfocar la respuesta en la extensión del daño y reservar objeciones sobre la legitimación para no abrir un frente innecesario antes de la pericia definitiva.",
      tone: "estrategia",
      author: "Marco Rossi",
      createdAt: "2026-03-20T11:08:00.000Z"
    },
    {
      id: "note-2",
      trackedCaseId: "case-1",
      title: "Comunicación con el cliente",
      body: "El cliente pidió un parte corto apenas ingrese cualquier movimiento que impacte en plazos. Mantener mail separado del resumen semanal.",
      tone: "cliente",
      author: "Marco Rossi",
      createdAt: "2026-03-19T18:26:00.000Z"
    }
  ],
  "case-2": [
    {
      id: "note-3",
      trackedCaseId: "case-2",
      title: "Seguimiento de sentencia",
      body: "No mover hasta nuevo despacho; solo mantener informado al cliente si hay novedad relevante.",
      tone: "operativa",
      author: "Marco Rossi",
      createdAt: "2026-03-18T16:05:00.000Z"
    }
  ]
};
