import { formatDateTime } from "@/lib/formatters";
import type { TimelineDisplayDateSource, TimelineItemKind } from "@/types/domain";

interface TimelineDateDescriptor {
  kind: TimelineItemKind;
  displayDate?: string;
  displayDateSource?: TimelineDisplayDateSource;
}

interface TimelineGroupDateDescriptor {
  displayDate?: string;
  displayDateSource?: TimelineDisplayDateSource;
}

function formatKnownDate(value?: string) {
  return value ? formatDateTime(value) : undefined;
}

export function getTimelineDateLabel({
  kind,
  displayDate,
  displayDateSource
}: TimelineDateDescriptor) {
  const formattedDate = formatKnownDate(displayDate);

  if (!formattedDate) {
    switch (kind) {
      case "notification":
        return "Fecha de notificacion no informada";
      case "document":
        return "Fecha documental no informada";
      case "movement":
      default:
        return "Fecha de actuacion no informada";
    }
  }

  if (kind === "movement") {
    switch (displayDateSource) {
      case "movement_date":
      case "raw_payload":
      case "title_embedded":
        return `Actuacion del ${formattedDate}`;
      case "detected_at":
        return `Fecha de actuacion no informada · detectado ${formattedDate}`;
      case "created_at":
        return `Fecha de actuacion no informada · registrado ${formattedDate}`;
      default:
        return `Fecha de actuacion ${formattedDate}`;
    }
  }

  if (kind === "notification") {
    switch (displayDateSource) {
      case "notification_date":
      case "raw_payload":
      case "title_embedded":
        return `Notificacion del ${formattedDate}`;
      case "detected_at":
        return `Fecha de notificacion no informada · detectado ${formattedDate}`;
      case "created_at":
        return `Fecha de notificacion no informada · registrada ${formattedDate}`;
      default:
        return `Notificacion ${formattedDate}`;
    }
  }

  switch (displayDateSource) {
    case "detected_at":
      return `Documento detectado ${formattedDate}`;
    case "created_at":
      return `Documento registrado ${formattedDate}`;
    default:
      return `Documento ${formattedDate}`;
  }
}

export function getTimelineGroupDateLabel({
  displayDate,
  displayDateSource
}: TimelineGroupDateDescriptor) {
  const formattedDate = formatKnownDate(displayDate);

  if (!formattedDate) {
    return "Fecha de actuacion no informada";
  }

  switch (displayDateSource) {
    case "movement_date":
    case "raw_payload":
    case "title_embedded":
      return `Ultimo movimiento del ${formattedDate}`;
    case "detected_at":
      return `Fecha de actuacion no informada · ultimo detectado ${formattedDate}`;
    case "created_at":
      return `Fecha de actuacion no informada · ultimo registrado ${formattedDate}`;
    default:
      return `Ultimo movimiento ${formattedDate}`;
  }
}
