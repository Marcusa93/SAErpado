import { useEffect, useMemo, useState } from "react";

import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue
} from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import { MOVEMENT_AUTO_TAG_LABELS } from "@/lib/constants";
import { describeMovementDate } from "@/lib/legal-date";
import type {
  CaseMovement,
  CasePriority,
  CreateCaseTaskInput,
  TrackedCase
} from "@/types/domain";

interface CreateTaskDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  trackedCase: Pick<TrackedCase, "id" | "caseNumber" | "caption">;
  movement?: CaseMovement;
  relatedMovementId?: string;
  initialValues?: Partial<
    Pick<CreateCaseTaskInput, "title" | "description" | "priority" | "dueAt" | "metadata">
  >;
  isSubmitting?: boolean;
  onSubmit: (input: CreateCaseTaskInput) => Promise<void> | void;
}

function toDateTimeLocalValue(value?: string) {
  if (!value) {
    const nextDay = new Date(Date.now() + 24 * 60 * 60 * 1000);
    nextDay.setMinutes(0, 0, 0);
    return nextDay.toISOString().slice(0, 16);
  }

  return value.slice(0, 16);
}

export function CreateTaskDialog({
  open,
  onOpenChange,
  trackedCase,
  movement,
  relatedMovementId,
  initialValues,
  isSubmitting = false,
  onSubmit
}: CreateTaskDialogProps) {
  const initialState = useMemo(() => {
    const title =
      initialValues?.title?.trim() ||
      (movement ? `Revisar: ${movement.title}` : `Nueva tarea para ${trackedCase.caseNumber}`);
    const description =
      initialValues?.description?.trim() ||
      (movement?.body ? `Actuación origen: ${movement.title}\n\n${movement.body}` : "");

    return {
      title,
      description,
      priority:
        initialValues?.priority ??
        ((movement?.autoTags.includes("sentencia") ? "critica" : "alta") as CasePriority),
      dueAt: toDateTimeLocalValue(initialValues?.dueAt)
    };
  }, [initialValues, movement, trackedCase.caseNumber]);

  const [title, setTitle] = useState(initialState.title);
  const [description, setDescription] = useState(initialState.description);
  const [priority, setPriority] = useState<CasePriority>(initialState.priority);
  const [dueAt, setDueAt] = useState(initialState.dueAt);
  const taskMetadata = initialValues?.metadata;
  const isSuggestedTask =
    typeof taskMetadata?.templateKey === "string" ||
    taskMetadata?.source === "operational-event" ||
    taskMetadata?.source === "operational-suggestion" ||
    taskMetadata?.sourceKind === "movement_classification_template";

  useEffect(() => {
    if (!open) {
      return;
    }

    setTitle(initialState.title);
    setDescription(initialState.description);
    setPriority(initialState.priority);
    setDueAt(initialState.dueAt);
  }, [initialState, open]);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>
            {isSuggestedTask ? "Revisar tarea sugerida" : "Crear tarea operativa"}
          </DialogTitle>
          <DialogDescription>
            {isSuggestedTask
              ? "Ajustá la propuesta antes de convertirla en una tarea real del expediente."
              : "Convertí la actuación en una acción concreta sin salir del expediente."}
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-5">
          <div className="rounded-lg border border-border bg-surface-strong p-4">
            <p className="text-xs font-semibold uppercase tracking-[0.16em] text-primary">
              Expediente
            </p>
            <p className="mt-2 text-sm font-medium">
              {trackedCase.caseNumber} · {trackedCase.caption}
            </p>
            {taskMetadata ? (
              <div className="mt-3 flex flex-wrap gap-2">
                <Badge tone="primary">Tarea sugerida</Badge>
                {typeof taskMetadata.templateKey === "string" ? (
                  <Badge tone="neutral">Plantilla operativa</Badge>
                ) : null}
                {typeof taskMetadata.sourceKind === "string" &&
                taskMetadata.sourceKind === "movement_classification_template" ? (
                  <Badge tone="success">Última actuación</Badge>
                ) : null}
              </div>
            ) : null}
            {movement ? (
              <div className="mt-3 space-y-2">
                <p className="text-sm text-muted">
                  Origen: {movement.title} · {describeMovementDate(movement.dateInfo, movement.movementDate)}
                </p>
                {movement.autoTags.length ? (
                  <div className="flex flex-wrap gap-2">
                    {movement.autoTags.map((tag) => (
                      <Badge key={tag} tone="neutral">
                        {MOVEMENT_AUTO_TAG_LABELS[tag]}
                      </Badge>
                    ))}
                  </div>
                ) : null}
              </div>
            ) : null}
          </div>

          <div className="space-y-2">
            <label className="text-sm font-medium text-foreground">Título</label>
            <Input value={title} onChange={(event) => setTitle(event.target.value)} />
          </div>

          <div className="grid gap-4 md:grid-cols-[0.85fr_1.15fr]">
            <div className="space-y-2">
              <label className="text-sm font-medium text-foreground">Prioridad</label>
              <Select value={priority} onValueChange={(value) => setPriority(value as CasePriority)}>
                <SelectTrigger>
                  <SelectValue placeholder="Elegí prioridad" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="baja">Baja</SelectItem>
                  <SelectItem value="media">Media</SelectItem>
                  <SelectItem value="alta">Alta</SelectItem>
                  <SelectItem value="critica">Crítica</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <label className="text-sm font-medium text-foreground">Fecha objetivo</label>
              <Input
                type="datetime-local"
                value={dueAt}
                onChange={(event) => setDueAt(event.target.value)}
              />
            </div>
          </div>

          <div className="space-y-2">
            <label className="text-sm font-medium text-foreground">Descripción</label>
            <Textarea
              value={description}
              onChange={(event) => setDescription(event.target.value)}
              placeholder="Contexto breve para la tarea"
            />
          </div>

          <div className="flex justify-end gap-3">
            <Button variant="ghost" onClick={() => onOpenChange(false)} disabled={isSubmitting}>
              Cancelar
            </Button>
            <Button
              onClick={() => {
                void onSubmit({
                  trackedCaseId: trackedCase.id,
                  relatedMovementId: relatedMovementId ?? movement?.id,
                  title: title.trim(),
                  description: description.trim() || undefined,
                  priority,
                  dueAt: dueAt ? new Date(dueAt).toISOString() : undefined,
                  metadata: taskMetadata
                });
              }}
              disabled={isSubmitting || !title.trim()}
            >
              {isSubmitting ? "Creando..." : "Crear tarea"}
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
