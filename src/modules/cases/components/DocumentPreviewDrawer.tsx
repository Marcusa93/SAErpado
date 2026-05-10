import { useEffect, useMemo, useRef, useState } from "react";
import { AlertTriangle, CalendarDays, FileStack, RefreshCcw } from "lucide-react";

import { Button } from "@/components/ui/button";
import { DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Drawer, DrawerContent } from "@/components/ui/drawer";
import { formatDateTime, formatFileSize } from "@/lib/formatters";
import { describeMovementDate } from "@/lib/legal-date";
import type { CaseDocument, CaseMovement } from "@/types/domain";

import { DocumentStatusBadge } from "./DocumentStatusBadge";
import { PdfToolbar } from "./PdfToolbar";
import { PdfViewer } from "./PdfViewer";

const PDF_READING_MODE_STORAGE_KEY = "saerpado.pdf-reading-mode";
const PDF_ZOOM_STORAGE_KEY = "saerpado.pdf-zoom";
const PDF_FIT_MODE_STORAGE_KEY = "saerpado.pdf-fit-mode";

interface DocumentPreviewDrawerProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  document?: CaseDocument | null;
  relatedMovement?: CaseMovement | null;
  preview?: {
    fileName: string;
    mimeType: string;
    mode: "remote" | "cached";
    objectUrl: string;
  } | null;
  isLoading?: boolean;
  error?: Error | null;
  onRetry?: () => void;
  onDownload?: () => void;
  onOpenInNewTab?: () => void;
  onPrevious?: () => void;
  onNext?: () => void;
  canGoPrevious?: boolean;
  canGoNext?: boolean;
  currentIndex?: number;
  totalDocuments?: number;
}

function isPreviewable(caseDocument?: CaseDocument | null, previewMimeType?: string) {
  const mimeType = previewMimeType ?? caseDocument?.mimeType ?? "";
  const extension = caseDocument?.fileExtension?.toLowerCase();

  return mimeType.includes("pdf") || extension === "pdf";
}

function readStoredBoolean(key: string, fallbackValue: boolean) {
  if (typeof window === "undefined") {
    return fallbackValue;
  }

  const stored = window.localStorage.getItem(key);

  if (stored == null) {
    return fallbackValue;
  }

  return stored === "true";
}

function readStoredNumber(key: string, fallbackValue: number) {
  if (typeof window === "undefined") {
    return fallbackValue;
  }

  const stored = Number(window.localStorage.getItem(key));
  return Number.isFinite(stored) ? stored : fallbackValue;
}

function readStoredFitMode(
  key: string,
  fallbackValue: "width" | "page" | "custom"
): "width" | "page" | "custom" {
  if (typeof window === "undefined") {
    return fallbackValue;
  }

  const stored = window.localStorage.getItem(key);
  return stored === "width" || stored === "page" || stored === "custom"
    ? stored
    : fallbackValue;
}

function clampZoom(value: number) {
  return Math.min(2.5, Math.max(0.6, Number(value.toFixed(2))));
}

export function DocumentPreviewDrawer({
  open,
  onOpenChange,
  document: caseDocument,
  relatedMovement,
  preview,
  isLoading = false,
  error,
  onRetry,
  onDownload,
  onOpenInNewTab,
  onPrevious,
  onNext,
  canGoPrevious = false,
  canGoNext = false,
  currentIndex,
  totalDocuments
}: DocumentPreviewDrawerProps) {
  const fullscreenContainerRef = useRef<HTMLDivElement | null>(null);
  const [readingMode, setReadingMode] = useState(() =>
    readStoredBoolean(PDF_READING_MODE_STORAGE_KEY, false)
  );
  const [fullscreen, setFullscreen] = useState(false);
  const [zoom, setZoom] = useState(() => readStoredNumber(PDF_ZOOM_STORAGE_KEY, 1));
  const [fitMode, setFitMode] = useState<"width" | "page" | "custom">(() =>
    readStoredFitMode(PDF_FIT_MODE_STORAGE_KEY, "width")
  );
  const [viewerMode, setViewerMode] = useState<"canvas" | "native">("canvas");

  useEffect(() => {
    if (typeof window === "undefined") {
      return;
    }

    window.localStorage.setItem(PDF_READING_MODE_STORAGE_KEY, String(readingMode));
  }, [readingMode]);

  useEffect(() => {
    if (typeof window === "undefined") {
      return;
    }

    window.localStorage.setItem(PDF_ZOOM_STORAGE_KEY, String(zoom));
  }, [zoom]);

  useEffect(() => {
    if (typeof window === "undefined") {
      return;
    }

    window.localStorage.setItem(PDF_FIT_MODE_STORAGE_KEY, fitMode);
  }, [fitMode]);

  useEffect(() => {
    if (!open) {
      setFullscreen(false);
    }
  }, [open]);

  useEffect(() => {
    if (!open) {
      setViewerMode("canvas");
    }
  }, [open, preview?.objectUrl]);

  useEffect(() => {
    if (typeof document === "undefined") {
      return;
    }

    const handleFullscreenChange = () => {
      setFullscreen(document.fullscreenElement === fullscreenContainerRef.current);
    };

    document.addEventListener("fullscreenchange", handleFullscreenChange);
    return () => document.removeEventListener("fullscreenchange", handleFullscreenChange);
  }, []);

  useEffect(() => {
    if (
      open ||
      typeof document === "undefined" ||
      document.fullscreenElement !== fullscreenContainerRef.current
    ) {
      return;
    }

    void document.exitFullscreen().catch(() => undefined);
  }, [open]);

  const pdfZoomPercent = Math.round(zoom * 100);
  const previewable = isPreviewable(caseDocument, preview?.mimeType);
  const shouldHideSidebar = readingMode && !error && !isLoading;
  const headerMeta = useMemo(() => {
    if (!caseDocument) {
      return "Documento SAE";
    }

    const source = caseDocument.sourceLabel ?? "Adjunto SAE";
    const dateLabel = relatedMovement?.movementDate
      ? ` · ${describeMovementDate(relatedMovement.dateInfo, relatedMovement.movementDate).toLowerCase()}`
      : caseDocument.detectedAt
        ? ` · detectado ${formatDateTime(caseDocument.detectedAt)}`
        : "";

    return `${source}${dateLabel}`;
  }, [caseDocument, relatedMovement]);

  async function handleToggleFullscreen() {
    if (typeof document === "undefined") {
      setFullscreen((currentValue) => !currentValue);
      return;
    }

    try {
      if (document.fullscreenElement === fullscreenContainerRef.current) {
        await document.exitFullscreen();
        return;
      }

      if (fullscreenContainerRef.current?.requestFullscreen) {
        await fullscreenContainerRef.current.requestFullscreen();
        return;
      }
    } catch {
      // Fallback visual when native fullscreen is blocked.
    }

    setFullscreen((currentValue) => !currentValue);
  }

  return (
    <Drawer open={open} onOpenChange={onOpenChange}>
      <DrawerContent
        side="center"
        className={[
          "overflow-hidden border p-0",
          fullscreen
            ? "left-0 top-0 h-screen w-screen max-w-none translate-x-0 translate-y-0 rounded-none"
            : "h-[min(97vh,72rem)] w-[min(99vw,128rem)]"
        ]
          .filter(Boolean)
          .join(" ")}
      >
        <DialogHeader className="sr-only">
          <DialogTitle>{caseDocument?.name ?? "Vista previa de documento"}</DialogTitle>
          <DialogDescription>
            Visor documental del expediente con acciones para abrir, descargar o recorrer adjuntos vinculados.
          </DialogDescription>
        </DialogHeader>
        <div ref={fullscreenContainerRef} className="flex h-full min-h-0 flex-col bg-[#0d1727]">
          <header
            className={[
              "border-b border-white/10 bg-background/95 backdrop-blur",
              readingMode ? "px-4 py-3 sm:px-5" : "px-4 py-4 sm:px-6"
            ]
              .filter(Boolean)
              .join(" ")}
          >
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div className="min-w-0 space-y-2">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-xs font-semibold uppercase tracking-[0.16em] text-primary">
                    Documento SAE
                  </span>
                  {caseDocument ? <DocumentStatusBadge status={caseDocument.downloadStatus} /> : null}
                  {preview ? (
                    <span className="rounded-full bg-surface-muted px-3 py-1 text-xs text-muted">
                      {preview.mode === "cached" ? "Cacheado" : "Remoto"}
                    </span>
                  ) : null}
                </div>
                <div>
                  <h2 className="break-words pr-10 text-xl font-semibold text-foreground sm:text-2xl">
                    {caseDocument?.name ?? "Documento"}
                  </h2>
                  <p className="mt-1 text-sm text-muted">
                    {caseDocument?.mimeType ?? preview?.mimeType ?? "Sin tipo"} ·{" "}
                    {formatFileSize(caseDocument?.fileSizeBytes)} · {headerMeta}
                  </p>
                </div>
              </div>
            </div>
          </header>

          <PdfToolbar
            zoomPercent={pdfZoomPercent}
            fitMode={fitMode}
            readingMode={readingMode}
            fullscreen={fullscreen}
            viewerMode={viewerMode}
            canGoPrevious={canGoPrevious}
            canGoNext={canGoNext}
            currentIndex={currentIndex}
            totalDocuments={totalDocuments}
            onZoomIn={() => {
              setFitMode("custom");
              setZoom((currentValue) => clampZoom(currentValue + 0.1));
            }}
            onZoomOut={() => {
              setFitMode("custom");
              setZoom((currentValue) => clampZoom(currentValue - 0.1));
            }}
            onFitWidth={() => {
              setFitMode("width");
              setZoom(1);
            }}
            onFitPage={() => {
              setFitMode("page");
              setZoom(1);
            }}
            onToggleReadingMode={() => setReadingMode((currentValue) => !currentValue)}
            onToggleFullscreen={handleToggleFullscreen}
            onOpenInNewTab={preview ? onOpenInNewTab : undefined}
            onDownload={preview ? onDownload : undefined}
            onPrevious={onPrevious}
            onNext={onNext}
          />

          <div
            className={[
              "grid min-h-0 flex-1 overflow-hidden",
              shouldHideSidebar
                ? "grid-cols-[minmax(0,1fr)]"
                : "lg:grid-cols-[minmax(0,1fr)_22rem]"
            ]
              .filter(Boolean)
              .join(" ")}
          >
            <section className="flex min-h-[28rem] min-w-0 flex-col lg:min-h-0">
              {isLoading ? (
                <div className="flex h-full min-h-[24rem] flex-col items-center justify-center gap-4 px-6 text-slate-100">
                  <div className="rounded-2xl bg-white/8 p-4">
                    <RefreshCcw className="h-6 w-6 animate-spin" />
                  </div>
                  <div className="space-y-1 text-center">
                    <p className="font-medium">Abriendo documento</p>
                    <p className="text-sm text-slate-300">
                      Estamos preparando el PDF para una lectura cómoda.
                    </p>
                  </div>
                </div>
              ) : error ? (
                <div className="flex h-full min-h-[24rem] flex-col items-center justify-center gap-4 px-8 text-slate-100">
                  <div className="rounded-2xl bg-destructive/20 p-4 text-destructive">
                    <AlertTriangle className="h-6 w-6" />
                  </div>
                  <div className="max-w-xl space-y-2 text-center">
                    <p className="text-lg font-semibold">No pudimos abrir el adjunto</p>
                    <p className="text-sm leading-7 text-slate-300">{error.message}</p>
                  </div>
                  {onRetry ? (
                    <Button variant="secondary" onClick={onRetry}>
                      <RefreshCcw className="h-4 w-4" />
                      Reintentar
                    </Button>
                  ) : null}
                </div>
              ) : preview && previewable ? (
                <PdfViewer
                  fileName={preview.fileName}
                  objectUrl={preview.objectUrl}
                  mimeType={preview.mimeType}
                  zoom={zoom}
                  fitMode={fitMode}
                  fullscreen={fullscreen}
                  readingMode={readingMode}
                  onModeChange={setViewerMode}
                />
              ) : (
                <div className="flex h-full min-h-[24rem] flex-col items-center justify-center gap-4 px-8 text-slate-100">
                  <div className="rounded-2xl bg-white/8 p-4">
                    <FileStack className="h-6 w-6" />
                  </div>
                  <div className="max-w-lg space-y-2 text-center">
                    <p className="text-lg font-semibold">Vista previa no disponible</p>
                    <p className="text-sm leading-7 text-slate-300">
                      Este archivo no se puede renderizar embebido. Igual podés abrirlo en una pestaña nueva o descargarlo.
                    </p>
                  </div>
                </div>
              )}
            </section>

            {!shouldHideSidebar ? (
              <aside className="overflow-auto border-t border-white/10 bg-background/96 px-4 py-4 backdrop-blur sm:px-5 lg:border-l lg:border-t-0">
                <div className="space-y-3">
                  <div className="rounded-[20px] border border-border bg-surface-strong p-4">
                    <p className="text-xs font-semibold uppercase tracking-[0.16em] text-muted">
                      Documento
                    </p>
                    <div className="mt-3 space-y-2 text-sm text-muted">
                      <p className="break-words text-foreground">{caseDocument?.name ?? "Sin dato"}</p>
                      <p>Origen: {caseDocument?.sourceLabel ?? "Adjunto SAE"}</p>
                      <p>Estado: {preview?.mode === "cached" ? "Cacheado" : "Remoto"}</p>
                      <p>Binario: {caseDocument?.hasBinaryAvailable ? "Disponible" : "No confirmado"}</p>
                    </div>
                  </div>

                  <div className="rounded-[20px] border border-border bg-surface-strong p-4">
                    <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.16em] text-muted">
                      <CalendarDays className="h-3.5 w-3.5" />
                      Contexto
                    </div>
                    <div className="mt-3 space-y-2 text-sm text-muted">
                      <p className="text-foreground">
                        {relatedMovement?.title ?? "Sin actuación vinculada"}
                      </p>
                      <p>
                        Fecha:{" "}
                        {relatedMovement?.movementDate
                          ? describeMovementDate(
                              relatedMovement.dateInfo,
                              relatedMovement.movementDate
                            )
                          : caseDocument?.detectedAt
                            ? formatDateTime(caseDocument.detectedAt)
                            : "Sin dato"}
                      </p>
                      {typeof currentIndex === "number" &&
                      typeof totalDocuments === "number" &&
                      totalDocuments > 1 ? (
                        <p>
                          Grupo: documento {currentIndex + 1} de {totalDocuments}
                        </p>
                      ) : null}
                    </div>
                  </div>

                  <div className="rounded-[20px] border border-border bg-surface-strong p-4">
                    <p className="text-xs font-semibold uppercase tracking-[0.16em] text-muted">
                      Acciones rápidas
                    </p>
                    <div className="mt-3 flex flex-col gap-2">
                      {onOpenInNewTab ? (
                        <Button variant="outline" size="sm" onClick={onOpenInNewTab}>
                          Abrir en nueva pestaña
                        </Button>
                      ) : null}
                      {onDownload ? (
                        <Button variant="secondary" size="sm" onClick={onDownload}>
                          Descargar PDF
                        </Button>
                      ) : null}
                    </div>
                  </div>
                </div>
              </aside>
            ) : null}
          </div>
        </div>
      </DrawerContent>
    </Drawer>
  );
}
