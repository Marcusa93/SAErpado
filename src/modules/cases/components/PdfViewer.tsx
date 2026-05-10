import { Component, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { FileWarning, LoaderCircle } from "lucide-react";
import { Document, Page, pdfjs } from "react-pdf";
import pdfWorkerUrl from "pdfjs-dist/build/pdf.worker.min.mjs?url";

pdfjs.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;

interface PdfViewerProps {
  fileName: string;
  objectUrl: string;
  mimeType: string;
  zoom: number;
  fitMode: "width" | "page" | "custom";
  fullscreen?: boolean;
  readingMode?: boolean;
  onModeChange?: (mode: "canvas" | "native") => void;
}

interface LoadedPdfDocument {
  numPages: number;
  getPage: (pageNumber: number) => Promise<{
    getViewport: (options: { scale: number }) => {
      width: number;
      height: number;
    };
  }>;
}

interface PdfViewerErrorBoundaryProps {
  children: ReactNode;
  fallback: ReactNode;
  onError?: (error: Error) => void;
}

interface PdfViewerErrorBoundaryState {
  hasError: boolean;
}

class PdfViewerErrorBoundary extends Component<
  PdfViewerErrorBoundaryProps,
  PdfViewerErrorBoundaryState
> {
  state: PdfViewerErrorBoundaryState = {
    hasError: false
  };

  static getDerivedStateFromError() {
    return {
      hasError: true
    };
  }

  componentDidCatch(error: Error) {
    this.props.onError?.(error);
  }

  componentDidUpdate(prevProps: PdfViewerErrorBoundaryProps) {
    if (
      this.state.hasError &&
      prevProps.children !== this.props.children
    ) {
      this.setState({
        hasError: false
      });
    }
  }

  render() {
    if (this.state.hasError) {
      return this.props.fallback;
    }

    return this.props.children;
  }
}

function clampWidth(value: number, fullscreen: boolean, readingMode: boolean) {
  const maxWidth = fullscreen ? 2200 : readingMode ? 1700 : 1360;
  return Math.max(320, Math.min(value, maxWidth));
}

export function PdfViewer({
  fileName,
  objectUrl,
  mimeType,
  zoom,
  fitMode,
  fullscreen = false,
  readingMode = false,
  onModeChange
}: PdfViewerProps) {
  const viewportRef = useRef<HTMLDivElement | null>(null);
  const [viewportSize, setViewportSize] = useState({
    width: 0,
    height: 0
  });
  const [pageCount, setPageCount] = useState<number>(0);
  const [renderError, setRenderError] = useState<string | null>(null);
  const [loadedFileKey, setLoadedFileKey] = useState<string | null>(null);
  const [renderedPagesCount, setRenderedPagesCount] = useState(0);
  const [viewerMode, setViewerMode] = useState<"canvas" | "native">("canvas");
  const [pageSize, setPageSize] = useState({
    width: 612,
    height: 792
  });

  useEffect(() => {
    setPageCount(0);
    setRenderError(null);
    setLoadedFileKey(null);
    setRenderedPagesCount(0);
    setViewerMode("canvas");
  }, [objectUrl]);

  useEffect(() => {
    onModeChange?.(viewerMode);
  }, [onModeChange, viewerMode]);

  useEffect(() => {
    const element = viewportRef.current;

    if (!element || typeof ResizeObserver === "undefined") {
      return;
    }

    const observer = new ResizeObserver((entries) => {
      const entry = entries[0];

      if (!entry) {
        return;
      }

      setViewportSize({
        width: entry.contentRect.width,
        height: entry.contentRect.height
      });
    });

    observer.observe(element);
    const bounds = element.getBoundingClientRect();
    setViewportSize({
      width: bounds.width,
      height: bounds.height
    });

    return () => observer.disconnect();
  }, []);

  const pageWidth = useMemo(() => {
    const chromePadding = fullscreen ? 24 : readingMode ? 28 : 40;
    const availableWidth = Math.max(viewportSize.width - chromePadding, 320);
    const availableHeight = Math.max(viewportSize.height - 40, 420);
    const pageRatio = pageSize.width / pageSize.height;
    const fitWidthWidth = clampWidth(availableWidth, fullscreen, readingMode);
    const fitPageWidth = clampWidth(
      Math.min(availableWidth, availableHeight * pageRatio),
      fullscreen,
      readingMode
    );

    if (fitMode === "page") {
      return fitPageWidth;
    }

    if (fitMode === "custom") {
      return clampWidth(fitWidthWidth * zoom, fullscreen, readingMode);
    }

    return fitWidthWidth;
  }, [fitMode, fullscreen, pageSize.height, pageSize.width, readingMode, viewportSize.height, viewportSize.width, zoom]);

  function handleLoadSuccess(documentProxy: LoadedPdfDocument) {
    setPageCount(documentProxy.numPages);
    setRenderError(null);
    setLoadedFileKey(objectUrl);
    setRenderedPagesCount(0);

    void documentProxy
      .getPage(1)
      .then((firstPage) => {
        const firstViewport = firstPage.getViewport({ scale: 1 });
        setPageSize({
          width: firstViewport.width,
          height: firstViewport.height
        });
      })
      .catch(() => {
        setPageSize({
          width: 612,
          height: 792
        });
      });
  }

  useEffect(() => {
    if (
      viewerMode !== "canvas" ||
      loadedFileKey !== objectUrl ||
      pageCount === 0 ||
      renderedPagesCount > 0
    ) {
      return;
    }

    const timeoutId = window.setTimeout(() => {
      setRenderError("El visor integrado no terminó de dibujar el PDF correctamente.");
      setViewerMode("native");
    }, 2200);

    return () => window.clearTimeout(timeoutId);
  }, [loadedFileKey, objectUrl, pageCount, renderedPagesCount, viewerMode]);

  return (
    <div
      ref={viewportRef}
      className={[
        "min-h-[28rem] flex-1 overflow-auto bg-[#09111d]",
        fullscreen ? "p-3 sm:p-4" : readingMode ? "p-2 sm:p-3" : "p-3 sm:p-4 lg:p-5"
      ].join(" ")}
    >
      <div className="mx-auto flex min-h-full max-w-[140rem] items-start justify-center">
        {viewerMode === "native" ? (
          <div className="w-full overflow-hidden rounded-lg border border-white/10 bg-white shadow-[0_20px_60px_rgba(2,8,18,0.34)]">
            <iframe
              key={`${objectUrl}-native`}
              src={objectUrl}
              title={fileName}
              className="h-[72vh] w-full bg-white"
            />
          </div>
        ) : (
          <PdfViewerErrorBoundary
            onError={(error) => {
              setRenderError(error instanceof Error ? error.message : "No pudimos mostrar el PDF.");
              setViewerMode("native");
            }}
            fallback={
              <div className="flex min-h-[60vh] w-full items-center justify-center px-6">
                <div className="flex max-w-lg flex-col items-center gap-3 rounded-xl border border-warning/30 bg-warning/10 px-6 py-8 text-center text-warning">
                  <FileWarning className="h-6 w-6" />
                  <div>
                    <p className="font-semibold">Cambiamos a visor compatible</p>
                    <p className="mt-2 text-sm leading-6 text-slate-200">
                      {renderError ?? "El visor integrado tuvo un problema. Abrimos el PDF con un modo más estable dentro de la app."}
                    </p>
                  </div>
                </div>
              </div>
            }
          >
            <Document
              key={objectUrl}
              file={objectUrl}
              onLoadSuccess={handleLoadSuccess}
              onLoadError={(error) => {
                setRenderError(error instanceof Error ? error.message : "No pudimos renderizar el PDF.");
                setLoadedFileKey(null);
                setViewerMode("native");
              }}
              loading={
                <div className="flex min-h-[60vh] w-full items-center justify-center">
                  <div className="flex flex-col items-center gap-3 text-slate-200">
                    <LoaderCircle className="h-6 w-6 animate-spin" />
                    <p className="text-sm">Renderizando PDF…</p>
                  </div>
                </div>
              }
              error={
                <div className="flex min-h-[60vh] w-full items-center justify-center px-6">
                  <div className="flex max-w-lg flex-col items-center gap-3 rounded-xl border border-warning/30 bg-warning/10 px-6 py-8 text-center text-warning">
                    <FileWarning className="h-6 w-6" />
                    <div>
                      <p className="font-semibold">Cambiamos a visor compatible</p>
                      <p className="mt-2 text-sm leading-6 text-slate-200">
                        {renderError ?? "El visor integrado falló. Abrimos el documento con un modo más estable."}
                      </p>
                    </div>
                  </div>
                </div>
              }
              options={{
                cMapPacked: true
              }}
            >
              <div className="space-y-5 pb-8">
                {loadedFileKey === objectUrl && pageCount > 0
                  ? Array.from({ length: pageCount }, (_, index) => (
                      <div
                        key={`${fileName}-page-${index + 1}`}
                        className="overflow-hidden rounded-lg border border-white/10 bg-white shadow-[0_20px_60px_rgba(2,8,18,0.34)]"
                      >
                        <Page
                          pageNumber={index + 1}
                          width={pageWidth}
                          renderAnnotationLayer={false}
                          renderTextLayer={false}
                          onRenderSuccess={() => {
                            setRenderedPagesCount((currentValue) => currentValue + 1);
                          }}
                          onRenderError={(error) => {
                            setRenderError(error instanceof Error ? error.message : "No pudimos dibujar una página del PDF.");
                            setViewerMode("native");
                          }}
                          loading={
                            <div
                              className="flex items-center justify-center bg-white text-slate-600"
                              style={{ width: pageWidth, minHeight: Math.round(pageWidth * 1.35) }}
                            >
                              <LoaderCircle className="h-5 w-5 animate-spin" />
                            </div>
                          }
                        />
                      </div>
                    ))
                  : null}
              </div>
            </Document>
          </PdfViewerErrorBoundary>
        )}
      </div>
      <div className="sr-only">
        {mimeType} · {pageCount} página{pageCount === 1 ? "" : "s"}
      </div>
    </div>
  );
}
