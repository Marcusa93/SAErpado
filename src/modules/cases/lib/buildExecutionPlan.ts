import type { CaseOperationalNextStepType } from "@/types/domain";

export interface ExecutionChecklistItem {
  id: string;
  label: string;
}

export interface ExecutionPlan {
  title: string;
  description: string;
  checklist: ExecutionChecklistItem[];
}

interface BuildExecutionPlanInput {
  nextStepType: CaseOperationalNextStepType;
  movementTitle?: string;
  hasDocuments?: boolean;
  hasTemplate?: boolean;
}

function withOptionalSteps(
  baseItems: ExecutionChecklistItem[],
  input: BuildExecutionPlanInput
) {
  const items = [...baseItems];

  if (input.hasDocuments) {
    items.splice(1, 0, {
      id: "abrir-pdf",
      label: "Abrir y revisar PDF vinculado"
    });
  }

  if (input.hasTemplate) {
    items.push({
      id: "usar-plantilla",
      label: "Usar plantilla sugerida para empezar"
    });
  }

  return items;
}

export function buildExecutionPlan({
  nextStepType,
  movementTitle,
  hasDocuments = false,
  hasTemplate = false
}: BuildExecutionPlanInput): ExecutionPlan {
  const subject = movementTitle ?? "la actuación foco";

  switch (nextStepType) {
    case "responder_traslado":
      return {
        title: "Traslado",
        description: `Revisá ${subject} y prepará una respuesta sin releer todo el expediente.`,
        checklist: withOptionalSteps(
          [
            { id: "revisar-traslado", label: "Revisar el traslado completo" },
            { id: "identificar-plazo", label: "Identificar plazo y alcance procesal" },
            { id: "definir-estrategia", label: "Definir estrategia de respuesta" },
            { id: "crear-tarea", label: "Crear o actualizar la tarea operativa" }
          ],
          { nextStepType, movementTitle, hasDocuments, hasTemplate }
        )
      };
    case "revisar_sentencia":
      return {
        title: "Sentencia",
        description: `Leé ${subject}, medí impacto y definí el frente inmediato.`,
        checklist: withOptionalSteps(
          [
            { id: "leer-resolutivo", label: "Leer resolutivo y fundamentos clave" },
            { id: "medir-impacto", label: "Medir impacto sobre la estrategia del caso" },
            { id: "definir-siguiente", label: "Definir recurso, cumplimiento o seguimiento" },
            { id: "crear-tarea", label: "Crear tarea o seguimiento crítico" }
          ],
          { nextStepType, movementTitle, hasDocuments, hasTemplate }
        )
      };
    case "validar_planilla":
      return {
        title: "Planilla",
        description: `Validá ${subject} y definí si corresponde observación o impugnación.`,
        checklist: withOptionalSteps(
          [
            { id: "revisar-montos", label: "Revisar montos y conceptos incluidos" },
            { id: "contrastar-calculo", label: "Contrastar cálculo con el expediente" },
            { id: "definir-observacion", label: "Definir si corresponde observación" },
            { id: "crear-tarea", label: "Crear tarea de validación o respuesta" }
          ],
          { nextStepType, movementTitle, hasDocuments, hasTemplate }
        )
      };
    case "revisar_prueba":
      return {
        title: "Prueba",
        description: `Leé ${subject} y evaluá si modifica la posición del expediente.`,
        checklist: withOptionalSteps(
          [
            { id: "revisar-prueba", label: "Revisar la prueba incorporada" },
            { id: "medir-valor", label: "Medir valor estratégico o técnico" },
            { id: "definir-respuesta", label: "Definir si requiere producción o respuesta" },
            { id: "crear-tarea", label: "Crear tarea de análisis o reacción" }
          ],
          { nextStepType, movementTitle, hasDocuments, hasTemplate }
        )
      };
    case "controlar_cumplimiento":
      return {
        title: "Control",
        description: `Verificá ${subject} y confirmá si hay plazo, carga o cumplimiento pendiente.`,
        checklist: withOptionalSteps(
          [
            { id: "leer-actuacion", label: "Leer la actuación y detectar exigencias" },
            { id: "verificar-plazo", label: "Verificar plazo o vencimiento probable" },
            { id: "controlar-cumplimiento", label: "Confirmar cumplimiento o reacción necesaria" },
            { id: "crear-tarea", label: "Crear tarea de control inmediato" }
          ],
          { nextStepType, movementTitle, hasDocuments, hasTemplate }
        )
      };
    case "revisar_documento":
      return {
        title: "Documento",
        description: `Usá ${subject} como contexto documental para decidir el próximo carril.`,
        checklist: withOptionalSteps(
          [
            { id: "abrir-contexto", label: "Abrir documento o actuación vinculada" },
            { id: "extraer-puntos", label: "Extraer puntos que cambian el caso" },
            { id: "decidir-carril", label: "Decidir si abre respuesta, control o seguimiento" },
            { id: "crear-tarea", label: "Crear tarea si aparece frente operativo" }
          ],
          { nextStepType, movementTitle, hasDocuments, hasTemplate }
        )
      };
    case "evaluar_impulso":
      return {
        title: "Impulso",
        description: "No hubo novedad concluyente reciente. Revisá si corresponde impulsar.",
        checklist: [
          { id: "revisar-ultima", label: "Revisar última actuación relevante" },
          { id: "medir-inactividad", label: "Medir inactividad y estado procesal" },
          { id: "definir-impulso", label: "Definir si corresponde impulso procesal" },
          { id: "crear-tarea", label: "Crear tarea de seguimiento o impulso" }
        ]
      };
    case "seguimiento":
    default:
      return {
        title: "Seguimiento",
        description: `No hay una acción automática única sobre ${subject}. Ordená el seguimiento sin perder contexto.`,
        checklist: [
          { id: "revisar-foco", label: "Revisar actuación foco y contexto inmediato" },
          { id: "confirmar-sin-accion", label: "Confirmar que no hay acción inmediata" },
          { id: "registrar-criterio", label: "Registrar criterio o siguiente control" },
          { id: "crear-seguimiento", label: "Crear tarea si necesitás recordatorio" }
        ]
      };
  }
}
