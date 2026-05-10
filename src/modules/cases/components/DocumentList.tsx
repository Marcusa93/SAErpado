import { Download, Eye, ExternalLink, FileStack, Link2 } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { compareChronologyDesc } from "@/lib/case-chronology";
import { formatDateTime, formatFileSize } from "@/lib/formatters";
import { describeMovementDate } from "@/lib/legal-date";
import type { CaseDocument, CaseMovement } from "@/types/domain";

import { DocumentStatusBadge } from "./DocumentStatusBadge";
import { EmptyStateSection } from "./EmptyStateSection";

interface DocumentListProps {
  documents: CaseDocument[];
  movements?: CaseMovement[];
  onPreviewDocument?: (document: CaseDocument) => void;
  onDownloadDocument?: (document: CaseDocument) => void;
  onOpenDocumentInNewTab?: (document: CaseDocument) => void;
  openingDocumentId?: string;
  downloadingDocumentId?: string;
  openingInNewTabDocumentId?: string;
  previewDisabled?: boolean;
}

function isPreviewable(document: CaseDocument) {
  return (
    document.mimeType?.includes("pdf") === true ||
    document.fileExtension?.toLowerCase() === "pdf"
  );
}

export function DocumentList({
  documents,
  movements = [],
  onPreviewDocument,
  onDownloadDocument,
  onOpenDocumentInNewTab,
  openingDocumentId,
  downloadingDocumentId,
  openingInNewTabDocumentId,
  previewDisabled = false
}: DocumentListProps) {
  const movementsById = new Map(movements.map((movement) => [movement.id, movement]));
  const orderedDocuments = [...documents].sort((left, right) => {
    const leftMovement = left.relatedMovementId
      ? movementsById.get(left.relatedMovementId)
      : undefined;
    const rightMovement = right.relatedMovementId
      ? movementsById.get(right.relatedMovementId)
      : undefined;

    return compareChronologyDesc(
      {
        movementDate: leftMovement?.movementDate,
        detectedAt: left.detectedAt,
        createdAt: left.createdAt
      },
      {
        movementDate: rightMovement?.movementDate,
        detectedAt: right.detectedAt,
        createdAt: right.createdAt
      }
    );
  });

  if (!orderedDocuments.length) {
    return (
      <EmptyStateSection
        icon={FileStack}
        title="Todavía no hay documentos vinculados"
        description="Cuando el expediente tenga adjuntos detectados o descargados, aparecerán acá con su contexto."
      />
    );
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>Documentos del expediente</CardTitle>
        <CardDescription>
          Adjuntos detectados durante la sync SAE, listos para abrirse on-demand dentro de la app.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        {orderedDocuments.map((document) => {
          const relatedMovement = document.relatedMovementId
            ? movementsById.get(document.relatedMovementId)
            : undefined;
          const previewing = openingDocumentId === document.id;
          const downloading = downloadingDocumentId === document.id;
          const openingInNewTab = openingInNewTabDocumentId === document.id;
          const canOpen = document.hasBinaryAvailable || Boolean(document.storagePath);
          const requiresRemoteAccess = !document.storagePath;
          const disabledByConnectivity = previewDisabled && requiresRemoteAccess;

          return (
            <article
              key={document.id}
              className="rounded-xl border border-border bg-surface-strong p-4"
            >
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div className="space-y-3">
                  <div className="flex flex-wrap gap-2">
                    <DocumentStatusBadge status={document.downloadStatus} />
                    <span className="rounded-full bg-primary/10 px-3 py-1 text-xs text-primary">
                      {document.documentType ?? "Documento"}
                    </span>
                    {document.sourceLabel ? (
                      <span className="rounded-full bg-surface-muted px-3 py-1 text-xs text-muted">
                        {document.sourceLabel}
                      </span>
                    ) : null}
                  </div>
                  <div>
                    <h4 className="text-lg">{document.name}</h4>
                    <p className="mt-1 text-sm text-muted">
                      {document.mimeType ?? "Sin tipo"} · {formatFileSize(document.fileSizeBytes)}
                    </p>
                  </div>
                </div>
                <div className="flex w-full flex-col gap-2 sm:w-auto sm:flex-row sm:flex-wrap">
                  <Button
                    variant="secondary"
                    size="sm"
                    className="w-full sm:w-auto"
                    onClick={() => onPreviewDocument?.(document)}
                    disabled={
                      disabledByConnectivity ||
                      previewing ||
                      !onPreviewDocument ||
                      !canOpen
                    }
                  >
                    <Eye className="h-4 w-4" />
                    {previewing
                      ? "Abriendo..."
                      : isPreviewable(document)
                        ? "Ver PDF"
                        : "Abrir archivo"}
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    className="w-full sm:w-auto"
                    onClick={() => onDownloadDocument?.(document)}
                    disabled={
                      disabledByConnectivity ||
                      downloading ||
                      !onDownloadDocument ||
                      !canOpen
                    }
                  >
                    <Download className="h-4 w-4" />
                    {downloading ? "Descargando..." : "Descargar"}
                  </Button>
                  <Button
                    variant="ghost"
                    size="sm"
                    className="w-full sm:w-auto"
                    onClick={() => onOpenDocumentInNewTab?.(document)}
                    disabled={
                      disabledByConnectivity ||
                      openingInNewTab ||
                      !onOpenDocumentInNewTab ||
                      !canOpen
                    }
                  >
                    <ExternalLink className="h-4 w-4" />
                    {openingInNewTab ? "Abriendo..." : "Nueva pestaña"}
                  </Button>
                </div>
              </div>
              <div className="mt-4 grid gap-3 md:grid-cols-2">
                <div className="rounded-lg bg-surface-muted px-4 py-3 text-sm text-muted">
                  <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-muted">
                    Contexto
                  </p>
                  <p className="mt-2 leading-6 text-foreground">
                    {relatedMovement?.title ?? "Sin actuación vinculada visible"}
                  </p>
                </div>
                <div className="rounded-lg bg-surface-muted px-4 py-3 text-sm text-muted">
                  <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-muted">
                    Origen
                  </p>
                  <div className="mt-2 space-y-1 leading-6">
                    <p>
                      {relatedMovement?.movementDate
                        ? describeMovementDate(
                            relatedMovement.dateInfo,
                            relatedMovement.movementDate
                          )
                        : `Detectado ${formatDateTime(document.detectedAt)}`}
                    </p>
                    {document.externalUrl ? (
                      <p className="inline-flex items-center gap-2">
                        <Link2 className="h-3.5 w-3.5" />
                        Referencia remota disponible
                      </p>
                    ) : null}
                    {document.storagePath ? <p>Cache local listo</p> : null}
                  </div>
                </div>
              </div>
            </article>
          );
        })}
      </CardContent>
    </Card>
  );
}
