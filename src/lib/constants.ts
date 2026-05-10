import type {
  AlertStatus,
  CaseInternalStatus,
  CasePriority,
  ConnectorMode,
  MovementAutoTag,
  ReviewStatus
} from "@/types/domain";

export const APP_NAME = "SAErpado";

export const APP_NAVIGATION = [
  { to: "/dashboard", label: "Dashboard", description: "Vista de comando" },
  { to: "/expedientes", label: "Expedientes", description: "Base de trabajo" },
  { to: "/operativa", label: "Operativa", description: "Bandeja de triage" },
  { to: "/tareas", label: "Tareas", description: "Seguimiento interno" },
  { to: "/alertas", label: "Alertas", description: "Auditoría de envíos" },
  { to: "/configuracion", label: "Configuración", description: "Preferencias del sistema" }
] as const;

export const CASE_PRIORITY_LABELS: Record<CasePriority, string> = {
  baja: "Baja",
  media: "Media",
  alta: "Alta",
  critica: "Crítica"
};

export const CASE_STATUS_LABELS: Record<CaseInternalStatus, string> = {
  activo: "Activo",
  en_seguimiento: "En seguimiento",
  pendiente_revision: "Pendiente revisión",
  cerrado: "Cerrado",
  archivado: "Archivado"
};

export const REVIEW_STATUS_LABELS: Record<ReviewStatus, string> = {
  pendiente: "Pendiente",
  en_revision: "En revisión",
  revisada: "Revisada",
  descartada: "Descartada"
};

export const ALERT_STATUS_LABELS: Record<AlertStatus, string> = {
  no_enviada: "No enviada",
  enviada: "Enviada",
  omitida: "Omitida",
  error: "Error"
};

export const CONNECTOR_MODE_LABELS: Record<ConnectorMode, string> = {
  request: "HTTP request",
  browser: "Navegador automatizado",
  auto: "Auto"
};

export const MOVEMENT_AUTO_TAG_LABELS: Record<MovementAutoTag, string> = {
  traslado: "Traslado",
  audiencia: "Audiencia",
  sentencia: "Sentencia",
  cedula: "Cédula"
};

export const INTEGRATION_STATUS_LABELS = {
  active: "Conectada",
  disabled: "Desconectada",
  error: "Con incidencia"
} as const;
