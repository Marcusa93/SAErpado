import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  Archive,
  Ellipsis,
  LoaderCircle,
  PauseCircle,
  PlayCircle,
  RotateCcw,
  Trash2
} from "lucide-react";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle
} from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger
} from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { isTrackedCaseArchived } from "@/lib/tracked-case-state";
import { getTrackedCaseDeletionPreview } from "@/services/api/cases";
import type { TrackedCase } from "@/types/domain";

interface TrackedCaseLifecycleMenuProps {
  trackedCase: Pick<
    TrackedCase,
    "id" | "caseNumber" | "caption" | "internalStatus" | "followUpEnabled"
  >;
  onToggleArchived: (nextArchived: boolean) => void;
  onToggleFollowUp: (enabled: boolean) => void;
  onDelete?: () => void;
  isArchivePending?: boolean;
  isFollowUpPending?: boolean;
  isDeletePending?: boolean;
  showDeleteAction?: boolean;
  buttonLabel?: string;
  buttonVariant?: "ghost" | "surface" | "outline";
  buttonSize?: "sm" | "md";
  align?: "start" | "end";
}

export function TrackedCaseLifecycleMenu({
  trackedCase,
  onToggleArchived,
  onToggleFollowUp,
  onDelete,
  isArchivePending = false,
  isFollowUpPending = false,
  isDeletePending = false,
  showDeleteAction = false,
  buttonLabel = "Gestionar",
  buttonVariant = "ghost",
  buttonSize = "sm",
  align = "end"
}: TrackedCaseLifecycleMenuProps) {
  const [archiveDialogOpen, setArchiveDialogOpen] = useState(false);
  const [followUpDialogOpen, setFollowUpDialogOpen] = useState(false);
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [deleteConfirmationValue, setDeleteConfirmationValue] = useState("");
  const archived = isTrackedCaseArchived(trackedCase);
  const followUpEnabled = trackedCase.followUpEnabled !== false;
  const deleteConfirmed = useMemo(
    () => deleteConfirmationValue.trim().toUpperCase() === "ELIMINAR",
    [deleteConfirmationValue]
  );
  const {
    data: deletionPreview,
    isLoading: isLoadingDeletionPreview,
    isError: isDeletionPreviewError,
    error: deletionPreviewError
  } = useQuery({
    queryKey: ["tracked-case-delete-preview", trackedCase.id],
    queryFn: () => getTrackedCaseDeletionPreview(trackedCase.id),
    enabled: deleteDialogOpen && showDeleteAction
  });

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button
            variant={buttonVariant}
            size={buttonSize}
            aria-label={`Gestionar ${trackedCase.caseNumber}`}
            title={`Gestionar ${trackedCase.caseNumber}`}
          >
            <Ellipsis className="h-4 w-4" />
            {buttonLabel ? buttonLabel : null}
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align={align}>
          <DropdownMenuItem
            onSelect={() => {
              setArchiveDialogOpen(true);
            }}
            disabled={isArchivePending || isDeletePending}
          >
            {isArchivePending ? (
              <LoaderCircle className="h-4 w-4 animate-spin" />
            ) : archived ? (
              <RotateCcw className="h-4 w-4" />
            ) : (
              <Archive className="h-4 w-4" />
            )}
            {archived ? "Reactivar expediente" : "Archivar expediente"}
          </DropdownMenuItem>
          <DropdownMenuItem
            onSelect={() => {
              setFollowUpDialogOpen(true);
            }}
            disabled={isFollowUpPending || isDeletePending}
          >
            {isFollowUpPending ? (
              <LoaderCircle className="h-4 w-4 animate-spin" />
            ) : followUpEnabled ? (
              <PauseCircle className="h-4 w-4" />
            ) : (
              <PlayCircle className="h-4 w-4" />
            )}
            {followUpEnabled ? "Detener seguimiento" : "Reanudar seguimiento"}
          </DropdownMenuItem>
          {showDeleteAction && onDelete ? (
            <DropdownMenuItem
              onSelect={() => {
                setDeleteDialogOpen(true);
              }}
              disabled={isDeletePending}
              className="text-destructive focus:bg-destructive/10 focus:text-destructive"
            >
              {isDeletePending ? (
                <LoaderCircle className="h-4 w-4 animate-spin" />
              ) : (
                <Trash2 className="h-4 w-4" />
              )}
              Eliminar definitivamente
            </DropdownMenuItem>
          ) : null}
        </DropdownMenuContent>
      </DropdownMenu>

      <Dialog open={archiveDialogOpen} onOpenChange={setArchiveDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{archived ? "Reactivar expediente" : "Archivar expediente"}</DialogTitle>
            <DialogDescription>
              {archived
                ? "El expediente volverá a la circulación operativa y reaparecerá en las vistas activas."
                : "El expediente dejará de aparecer en la operación diaria, pero conservará su historial."}
            </DialogDescription>
          </DialogHeader>

          <div className="rounded-lg border border-border bg-surface-strong px-4 py-4">
            <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-muted">
              Expediente
            </p>
            <p className="mt-2 text-sm font-semibold text-foreground">{trackedCase.caseNumber}</p>
            <p className="mt-1 text-sm text-muted">{trackedCase.caption}</p>
          </div>

          <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
            <Button variant="ghost" onClick={() => setArchiveDialogOpen(false)}>
              Cancelar
            </Button>
            <Button
              variant={archived ? "success" : "secondary"}
              onClick={() => {
                onToggleArchived(!archived);
                setArchiveDialogOpen(false);
              }}
              disabled={isArchivePending}
            >
              {archived ? "Reactivar" : "Archivar"}
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      <Dialog open={followUpDialogOpen} onOpenChange={setFollowUpDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              {followUpEnabled ? "Detener seguimiento" : "Reanudar seguimiento"}
            </DialogTitle>
            <DialogDescription>
              {followUpEnabled
                ? "El expediente dejará de sincronizar y de generar señales automáticas."
                : "El expediente vuelve a participar de sync, bandeja operativa y señales automáticas."}
            </DialogDescription>
          </DialogHeader>

          <div className="rounded-lg border border-border bg-surface-strong px-4 py-4">
            <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-muted">
              Estado actual
            </p>
            <p className="mt-2 text-sm font-semibold text-foreground">
              {followUpEnabled ? "Seguimiento activo" : "Seguimiento detenido"}
            </p>
            <p className="mt-1 text-sm text-muted">{trackedCase.caseNumber}</p>
          </div>

          <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
            <Button variant="ghost" onClick={() => setFollowUpDialogOpen(false)}>
              Cancelar
            </Button>
            <Button
              variant={followUpEnabled ? "outline" : "success"}
              onClick={() => {
                onToggleFollowUp(!followUpEnabled);
                setFollowUpDialogOpen(false);
              }}
              disabled={isFollowUpPending}
            >
              {followUpEnabled ? "Detener seguimiento" : "Reanudar seguimiento"}
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      {showDeleteAction && onDelete ? (
        <Dialog
          open={deleteDialogOpen}
          onOpenChange={(open) => {
            setDeleteDialogOpen(open);

            if (!open) {
              setDeleteConfirmationValue("");
            }
          }}
        >
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Eliminar definitivamente</DialogTitle>
              <DialogDescription>
                Esta acción elimina el expediente y sus vínculos asociados. No se puede deshacer.
              </DialogDescription>
            </DialogHeader>

            <div className="space-y-4">
              <div className="rounded-lg border border-destructive/30 bg-destructive/8 px-4 py-4 text-sm text-foreground">
                <p className="font-semibold text-destructive">Borrado irreversible</p>
                <p className="mt-2 text-muted">
                  Se eliminarán movimientos, documentos, señales operativas, sugerencias y vínculos internos asociados a{" "}
                  <span className="font-medium text-foreground">{trackedCase.caseNumber}</span>.
                </p>
              </div>

              <div className="rounded-lg border border-border bg-surface-strong px-4 py-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-muted">
                      Impacto del borrado
                    </p>
                    <p className="mt-2 text-sm font-semibold text-foreground">
                      {deletionPreview?.caseNumber ?? trackedCase.caseNumber}
                    </p>
                    <p className="mt-1 text-sm text-muted">
                      {deletionPreview?.caption ?? trackedCase.caption}
                    </p>
                  </div>
                  {deletionPreview ? (
                    <div className="flex flex-wrap gap-2">
                      <span className="inline-flex items-center rounded-full border border-border bg-background/60 px-3 py-1 text-xs text-muted">
                        {deletionPreview.hasSaeLink ? "Vínculo SAE activo" : "Sin vínculo SAE"}
                      </span>
                      <span className="inline-flex items-center rounded-full border border-border bg-background/60 px-3 py-1 text-xs text-muted">
                        {deletionPreview.cachedFilesCount > 0
                          ? `${deletionPreview.cachedFilesCount} archivo${deletionPreview.cachedFilesCount === 1 ? "" : "s"} cacheado${deletionPreview.cachedFilesCount === 1 ? "" : "s"}`
                          : "Sin archivos cacheados"}
                      </span>
                    </div>
                  ) : null}
                </div>

                {isLoadingDeletionPreview ? (
                  <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                    {Array.from({ length: 6 }).map((_, index) => (
                      <div
                        key={`tracked-case-delete-preview-skeleton-${index}`}
                        className="rounded-lg border border-border/80 bg-background/45 px-3 py-3"
                      >
                        <Skeleton className="h-3 w-20" />
                        <Skeleton className="mt-3 h-6 w-12" />
                      </div>
                    ))}
                  </div>
                ) : isDeletionPreviewError ? (
                  <div className="mt-4 rounded-lg border border-destructive/25 bg-destructive/8 px-4 py-3 text-sm text-destructive">
                    {deletionPreviewError instanceof Error
                      ? deletionPreviewError.message
                      : "No pudimos calcular el impacto del borrado."}
                  </div>
                ) : deletionPreview ? (
                  <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                    {[
                      ["Movimientos", deletionPreview.movementsCount],
                      ["Documentos", deletionPreview.documentsCount],
                      ["Señales", deletionPreview.operationalEventsCount],
                      ["Sugerencias", deletionPreview.operationalSuggestionsCount],
                      ["Tareas", deletionPreview.tasksCount],
                      ["Archivos cacheados", deletionPreview.cachedFilesCount]
                    ].map(([label, value]) => (
                      <div
                        key={label}
                        className="rounded-lg border border-border/80 bg-background/45 px-3 py-3"
                      >
                        <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-muted">
                          {label}
                        </p>
                        <p className="mt-2 text-2xl font-semibold text-foreground">{value}</p>
                      </div>
                    ))}
                  </div>
                ) : null}
              </div>

              <div className="space-y-2">
                <label className="text-sm font-medium text-foreground" htmlFor="delete-case-confirmation">
                  Escribí <span className="font-semibold">ELIMINAR</span> para confirmar
                </label>
                <Input
                  id="delete-case-confirmation"
                  value={deleteConfirmationValue}
                  onChange={(event) => setDeleteConfirmationValue(event.target.value)}
                  placeholder="ELIMINAR"
                />
              </div>
            </div>

            <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
              <Button variant="ghost" onClick={() => setDeleteDialogOpen(false)}>
                Cancelar
              </Button>
              <Button
                variant="destructive"
                onClick={() => {
                  onDelete();
                  setDeleteDialogOpen(false);
                  setDeleteConfirmationValue("");
                }}
                disabled={
                  !deleteConfirmed ||
                  isDeletePending ||
                  isLoadingDeletionPreview ||
                  isDeletionPreviewError
                }
              >
                {isDeletePending ? "Eliminando..." : "Eliminar definitivamente"}
              </Button>
            </div>
          </DialogContent>
        </Dialog>
      ) : null}
    </>
  );
}
