import {
  ChevronLeft,
  ChevronRight,
  Download,
  Expand,
  ExternalLink,
  Minimize2,
  PanelRightClose,
  PanelRightOpen,
  ScanSearch,
  ZoomIn,
  ZoomOut
} from "lucide-react";

import { Button } from "@/components/ui/button";

interface PdfToolbarProps {
  zoomPercent: number;
  fitMode: "width" | "page" | "custom";
  readingMode: boolean;
  fullscreen: boolean;
  viewerMode?: "canvas" | "native";
  canGoPrevious: boolean;
  canGoNext: boolean;
  currentIndex?: number;
  totalDocuments?: number;
  onZoomIn: () => void;
  onZoomOut: () => void;
  onFitWidth: () => void;
  onFitPage: () => void;
  onToggleReadingMode: () => void;
  onToggleFullscreen: () => void;
  onOpenInNewTab?: () => void;
  onDownload?: () => void;
  onPrevious?: () => void;
  onNext?: () => void;
}

export function PdfToolbar({
  zoomPercent,
  fitMode,
  readingMode,
  fullscreen,
  viewerMode = "canvas",
  canGoPrevious,
  canGoNext,
  currentIndex,
  totalDocuments,
  onZoomIn,
  onZoomOut,
  onFitWidth,
  onFitPage,
  onToggleReadingMode,
  onToggleFullscreen,
  onOpenInNewTab,
  onDownload,
  onPrevious,
  onNext
}: PdfToolbarProps) {
  const usesNativeViewer = viewerMode === "native";

  return (
    <div className="sticky top-0 z-10 flex flex-col gap-3 border-b border-border bg-background/92 px-3 py-3 backdrop-blur sm:px-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <Button variant="ghost" size="sm" onClick={onToggleReadingMode}>
            {readingMode ? <PanelRightOpen className="h-4 w-4" /> : <PanelRightClose className="h-4 w-4" />}
            {readingMode ? "Mostrar panel" : "Modo lectura"}
          </Button>
          <Button variant="ghost" size="sm" onClick={onToggleFullscreen}>
            {fullscreen ? <Minimize2 className="h-4 w-4" /> : <Expand className="h-4 w-4" />}
            {fullscreen ? "Salir de full-screen" : "Full-screen"}
          </Button>
        </div>
        {typeof currentIndex === "number" && typeof totalDocuments === "number" && totalDocuments > 1 ? (
          <div className="rounded-full bg-surface-muted px-3 py-1 text-xs font-semibold uppercase tracking-[0.14em] text-muted">
            Documento {currentIndex + 1} de {totalDocuments}
          </div>
        ) : null}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <Button variant="outline" size="sm" onClick={onZoomOut} disabled={usesNativeViewer}>
            <ZoomOut className="h-4 w-4" />
          </Button>
          <div className="min-w-[5rem] rounded-full bg-surface-muted px-3 py-2 text-center text-xs font-semibold uppercase tracking-[0.14em] text-muted">
            {usesNativeViewer
              ? "Visor estable"
              : fitMode === "custom"
                ? `${zoomPercent}%`
                : fitMode === "width"
                  ? "Ajustar ancho"
                  : "Ajustar página"}
          </div>
          <Button variant="outline" size="sm" onClick={onZoomIn} disabled={usesNativeViewer}>
            <ZoomIn className="h-4 w-4" />
          </Button>
          <Button
            variant={fitMode === "width" ? "secondary" : "ghost"}
            size="sm"
            onClick={onFitWidth}
            disabled={usesNativeViewer}
          >
            <ScanSearch className="h-4 w-4" />
            Ajustar ancho
          </Button>
          <Button
            variant={fitMode === "page" ? "secondary" : "ghost"}
            size="sm"
            onClick={onFitPage}
            disabled={usesNativeViewer}
          >
            <ScanSearch className="h-4 w-4" />
            Ajustar página
          </Button>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {canGoPrevious || canGoNext ? (
            <>
              <Button variant="ghost" size="sm" onClick={onPrevious} disabled={!canGoPrevious}>
                <ChevronLeft className="h-4 w-4" />
                Anterior
              </Button>
              <Button variant="ghost" size="sm" onClick={onNext} disabled={!canGoNext}>
                Siguiente
                <ChevronRight className="h-4 w-4" />
              </Button>
            </>
          ) : null}
          {onOpenInNewTab ? (
            <Button variant="ghost" size="sm" onClick={onOpenInNewTab}>
              <ExternalLink className="h-4 w-4" />
              Nueva pestaña
            </Button>
          ) : null}
          {onDownload ? (
            <Button variant="secondary" size="sm" onClick={onDownload}>
              <Download className="h-4 w-4" />
              Descargar
            </Button>
          ) : null}
        </div>
      </div>
    </div>
  );
}
