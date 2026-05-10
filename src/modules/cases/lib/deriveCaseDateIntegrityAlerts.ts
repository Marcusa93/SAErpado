import { matchesFocusMovement } from "@/lib/focus-movement";
import { parseJudicialDateString } from "@/lib/legal-date";
import type {
  CaseAiBrief,
  CaseDateIntegrityAlert,
  CaseMovement,
  CaseNotification
} from "@/types/domain";

interface DeriveCaseDateIntegrityAlertsInput {
  movements: CaseMovement[];
  notifications?: CaseNotification[];
  aiBrief?: CaseAiBrief;
}

const FUTURE_TOLERANCE_MS = 36 * 60 * 60 * 1000;

function toTimestamp(value?: string) {
  const normalized = parseJudicialDateString(value);

  if (!normalized) {
    return Number.NaN;
  }

  const timestamp = new Date(normalized).getTime();
  return Number.isNaN(timestamp) ? Number.NaN : timestamp;
}

export function deriveCaseDateIntegrityAlerts({
  movements,
  notifications = [],
  aiBrief
}: DeriveCaseDateIntegrityAlertsInput): CaseDateIntegrityAlert[] {
  const alerts: CaseDateIntegrityAlert[] = [];
  const correctedMovements = movements.filter((movement) => movement.dateInfo.wasRecovered);
  const correctedNotifications = notifications.filter(
    (notification) => notification.dateInfo.wasRecovered
  );
  const fallbackMovements = movements.filter((movement) => movement.dateInfo.isFallback);
  const fallbackNotifications = notifications.filter((notification) => notification.dateInfo.isFallback);
  const futureMovements = movements.filter((movement) => {
    const timestamp = toTimestamp(movement.dateInfo.value);
    return Number.isFinite(timestamp) && timestamp > Date.now() + FUTURE_TOLERANCE_MS;
  });
  const focusMismatch =
    aiBrief?.focusMovementTitle &&
    !movements.some((movement) => matchesFocusMovement(movement, aiBrief));

  if (futureMovements.length) {
    alerts.push({
      id: "future-juridical-dates",
      severity: "critical",
      title: "Fechas jurídicas futuras detectadas",
      message:
        futureMovements.length === 1
          ? "Hay una actuación con fecha futura improbable y conviene revisarla antes de trabajar el expediente."
          : `Hay ${futureMovements.length} actuaciones con fechas futuras improbables y conviene revisarlas antes de trabajar el expediente.`,
      affectedCount: futureMovements.length
    });
  }

  if (fallbackMovements.length || fallbackNotifications.length) {
    const affectedCount = fallbackMovements.length + fallbackNotifications.length;
    alerts.push({
      id: "fallback-legal-dates",
      severity: "warning",
      title: "Hay actuaciones sin fecha jurídica informada",
      message:
        affectedCount === 1
          ? "Se está mostrando una fecha de detección o registro porque la fecha procesal no vino informada en SAE."
          : `Se están mostrando ${affectedCount} fechas de detección o registro porque SAE no informó la fecha procesal en esos elementos.`,
      affectedCount
    });
  }

  if (correctedMovements.length || correctedNotifications.length) {
    const affectedCount = correctedMovements.length + correctedNotifications.length;
    alerts.push({
      id: "recovered-legal-dates",
      severity: "info",
      title: "Se corrigieron fechas desde el payload original",
      message:
        affectedCount === 1
          ? "Se recuperó una fecha jurídica correcta desde el payload crudo o el título de la actuación para evitar una interpretación errónea."
          : `Se recuperaron ${affectedCount} fechas jurídicas correctas desde el payload crudo o el título de la actuación para evitar interpretaciones erróneas.`,
      affectedCount
    });
  }

  if (focusMismatch) {
    alerts.push({
      id: "focus-date-mismatch",
      severity: "warning",
      title: "La fecha del foco IA no coincide con la historia visible",
      message:
        "La actuación foco informada por IA no encontró un match exacto en la historia del expediente. Conviene revisar la cronología antes de actuar."
    });
  }

  return alerts;
}
