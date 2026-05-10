import { Download, ExternalLink, Eye, FileText, Link2 } from "lucide-react";

import { Button } from "@/components/ui/button";
import { formatFileSize } from "@/lib/formatters";
import type { CaseDocument } from "@/types/domain";

import { DocumentStatusBadge } from "./DocumentStatusBadge";

interface MovementDocumentsListProps {
  documents: CaseDocument[];
  onPreviewDocument?: (document: CaseDocument) => void;
  onDownloadDocument?: (document: CaseDocument) => void;
  onOpenDocumentInNewTab?: (document: CaseDocument) => void;
  openingDocumentId?: string;
  downloadingDocumentId?: string;
  openingInNewTabDocumentId?: string;
  disabled?: boolean;
}

function isPreviewable(document: CaseDocument) {
  return (
    document.mimeType?.includes("pdf") === true ||
    document.fileExtension?.toLowerCase() === "pdf"
  );
}

export function MovementDocumentsList({
  documents,
  onPreviewDocument,
  onDownloadDocument,
  onOpenDocumentInNewTab,
  openingDocumentId,
  downloadingDocumentId,
  openingInNewTabDocumentId,
  disabled = false
}: MovementDocumentsListProps) {
  if (!documents.length) {
    return null;
  }

  return (
    <div className="mt-3.5 space-y-2.5 border-t border-border/70 pt-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.16em] text-muted">
          <Link2 className="h-3.5 w-3.5" />
          Adjuntos detectados
        </div>
        <span className="rounded-full bg-primary/10 px-3 py-1 text-[11px] font-semibold uppercase tracking-[0.14em] text-primary">
          {documents.length} PDF{documents.length === 1 ? "" : "s"}
        </span>
      </div>
      <div className="space-y-2">
        {documents.map((document) => {
          const previewing = openingDocumentId === document.id;
          const downloading = downloadingDocumentId === document.id;
          const openingInNewTab = openingInNewTabDocumentId === document.id;
          const canOpen = document.hasBinaryAvailable || Boolean(document.storagePath);
          const disabledByConnectivity = disabled && !document.storagePath;

          return (
            <div
              key={document.id}
              className="rounded-lg border border-border bg-surface-muted/70 p-3"
            >
              <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
                <div className="min-w-0 space-y-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <DocumentStatusBadge status={document.downloadStatus} />
                    {document.sourceLabel ? (
                      <span className="text-xs text-muted">{document.sourceLabel}</span>
                    ) : null}
                  </div>
                  <div className="flex items-start gap-2.5">
                    <div className="mt-0.5 rounded-lg bg-primary/10 p-1.5 text-primary">
                      <FileText className="h-3.5 w-3.5" />
                    </div>
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium text-foreground">
                        {document.name}
                      </p>
                      <p className="mt-1 text-xs text-muted">
                        {document.mimeType ?? "Sin tipo"} · {formatFileSize(document.fileSizeBytes)}
                      </p>
                    </div>
                  </div>
                </div>
                <div className="flex w-full flex-wrap gap-2 lg:w-auto lg:justify-end">
                  <Button
                    size="sm"
                    variant="secondary"
                    className="h-auto min-h-8 flex-1 px-3 py-1.5 text-xs sm:flex-none"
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
                  <div className="flex items-center gap-2">
                    <Button
                      size="sm"
                      className="h-8 flex-1 px-0 sm:w-9 sm:flex-none"
                      variant="outline"
                      onClick={() => onDownloadDocument?.(document)}
                      disabled={
                        disabledByConnectivity ||
                        downloading ||
                        !onDownloadDocument ||
                        !canOpen
                      }
                      title={downloading ? "Descargando..." : "Descargar"}
                    >
                      <Download className="h-4 w-4" />
                      <span className="sm:hidden">
                        {downloading ? "Descargando..." : "Descargar"}
                      </span>
                    </Button>
                    <Button
                      size="sm"
                      className="h-8 flex-1 px-0 sm:w-9 sm:flex-none"
                      variant="ghost"
                      onClick={() => onOpenDocumentInNewTab?.(document)}
                      disabled={
                        disabledByConnectivity ||
                        openingInNewTab ||
                        !onOpenDocumentInNewTab ||
                        !canOpen
                      }
                      title={openingInNewTab ? "Abriendo..." : "Abrir en pestaña nueva"}
                    >
                      <ExternalLink className="h-4 w-4" />
                      <span className="sm:hidden">
                        {openingInNewTab ? "Abriendo..." : "Nueva pestaña"}
                      </span>
                    </Button>
                  </div>
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
