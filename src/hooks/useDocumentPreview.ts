import { useEffect, useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { useQueryClient } from "@tanstack/react-query";

import { getCaseDocumentBinary } from "@/services/api/documents";
import type { CaseDocument } from "@/types/domain";

interface OpenDocumentPreviewInput {
  trackedCaseId: string;
  document: CaseDocument;
}

interface DocumentPreviewState {
  document: CaseDocument;
  fileName: string;
  mimeType: string;
  mode: "remote" | "cached";
  objectUrl: string;
}

type DocumentActionKind = "preview" | "download" | "new-tab";

interface DocumentActionState {
  documentId: string;
  kind: DocumentActionKind;
}

export function useDocumentPreview() {
  const queryClient = useQueryClient();
  const [preview, setPreview] = useState<DocumentPreviewState | null>(null);
  const [activeDocument, setActiveDocument] = useState<CaseDocument | null>(null);
  const [lastInput, setLastInput] = useState<{
    input: OpenDocumentPreviewInput;
    kind: DocumentActionKind;
  } | null>(null);
  const [pendingAction, setPendingAction] = useState<DocumentActionState | null>(null);

  function revokePreviewUrl(currentValue: DocumentPreviewState | null) {
    if (currentValue) {
      URL.revokeObjectURL(currentValue.objectUrl);
    }
  }

  function triggerBlobDownload(objectUrl: string, fileName: string) {
    const link = document.createElement("a");
    link.href = objectUrl;
    link.download = fileName;
    link.rel = "noopener";
    document.body.appendChild(link);
    link.click();
    link.remove();
  }

  function openBlobInNewTab(objectUrl: string) {
    const opened = window.open(objectUrl, "_blank", "noopener,noreferrer");

    if (opened) {
      opened.opener = null;
      return;
    }

    const link = document.createElement("a");
    link.href = objectUrl;
    link.target = "_blank";
    link.rel = "noopener noreferrer";
    document.body.appendChild(link);
    link.click();
    link.remove();
  }

  const mutation = useMutation({
    mutationFn: async (payload: {
      input: OpenDocumentPreviewInput;
      kind: DocumentActionKind;
    }) => {
      const { input, kind } = payload;
      const result = await getCaseDocumentBinary(input.trackedCaseId, input.document);

      return {
        ...result,
        document: input.document,
        trackedCaseId: input.trackedCaseId,
        kind
      };
    },
    onMutate: ({ input, kind }) => {
      setPendingAction({
        documentId: input.document.id,
        kind
      });
      setLastInput({ input, kind });

      if (kind === "preview") {
        setActiveDocument(input.document);
        setPreview((currentValue) => {
          revokePreviewUrl(currentValue);
          return null;
        });
      }
    },
    onSuccess: (result) => {
      const objectUrl = URL.createObjectURL(result.blob);

      if (result.kind === "preview") {
        setPreview({
          document: result.document,
          fileName: result.fileName,
          mimeType: result.mimeType,
          mode: result.mode,
          objectUrl
        });
      } else if (result.kind === "download") {
        triggerBlobDownload(objectUrl, result.fileName);
        window.setTimeout(() => URL.revokeObjectURL(objectUrl), 1000);
      } else {
        openBlobInNewTab(objectUrl);
        window.setTimeout(() => URL.revokeObjectURL(objectUrl), 60_000);
      }

      void Promise.all([
        queryClient.invalidateQueries({ queryKey: ["case-detail"] }),
        queryClient.invalidateQueries({ queryKey: ["cases"] })
      ]);
    },
    onError: () => {
      if (lastInput) {
        setActiveDocument(lastInput.input.document);
      }
    },
    onSettled: () => {
      setPendingAction(null);
    }
  });

  useEffect(() => {
    return () => {
      revokePreviewUrl(preview);
    };
  }, [preview]);

  return {
    isOpen: Boolean(activeDocument),
    activeDocument,
    preview,
    error: mutation.error,
    isLoading: mutation.isPending,
    openingDocumentId:
      pendingAction?.kind === "preview" ? pendingAction.documentId : undefined,
    downloadingDocumentId:
      pendingAction?.kind === "download" ? pendingAction.documentId : undefined,
    openingInNewTabDocumentId:
      pendingAction?.kind === "new-tab" ? pendingAction.documentId : undefined,
    openPreview: async (input: OpenDocumentPreviewInput) => {
      await mutation.mutateAsync({
        input,
        kind: "preview"
      });
    },
    downloadDocument: async (input: OpenDocumentPreviewInput) => {
      await mutation.mutateAsync({
        input,
        kind: "download"
      });
    },
    openInNewTab: async (input: OpenDocumentPreviewInput) => {
      await mutation.mutateAsync({
        input,
        kind: "new-tab"
      });
    },
    retryPreview: async () => {
      if (!lastInput) {
        return;
      }

      await mutation.mutateAsync(lastInput);
    },
    closePreview: () => {
      mutation.reset();
      setActiveDocument(null);
      setLastInput(null);
      setPendingAction(null);
      setPreview((currentValue) => {
        revokePreviewUrl(currentValue);
        return null;
      });
    }
  };
}
