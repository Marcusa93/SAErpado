import type { CaseDocument, CaseDocumentBinaryResult } from "@/types/domain";

import { getSupabaseSession, supabaseClient } from "./client";
import { getCaseDocumentBinaryViaBrowserWorker } from "./browser-connector";
import { getWorkspaceDataMode, resolveQueryResult } from "./runtime";

function escapePdfText(value: string) {
  return value.replaceAll("\\", "\\\\").replaceAll("(", "\\(").replaceAll(")", "\\)");
}

function buildMockPdf(document: CaseDocument) {
  const lines = [
    "SAErpado · Vista previa",
    document.name,
    document.documentType ? `Tipo: ${document.documentType}` : "Tipo: documento SAE",
    "Esta vista genera una previsualización local del documento.",
    "Cuando el archivo esté disponible desde SAE, se va a abrir desde la ficha."
  ];
  const textCommands = lines
    .map((line, index) => `BT /F1 12 Tf 72 ${730 - index * 22} Td (${escapePdfText(line)}) Tj ET`)
    .join("\n");
  const pdf = `%PDF-1.4
1 0 obj
<< /Type /Catalog /Pages 2 0 R >>
endobj
2 0 obj
<< /Type /Pages /Count 1 /Kids [3 0 R] >>
endobj
3 0 obj
<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>
endobj
4 0 obj
<< /Length ${textCommands.length} >>
stream
${textCommands}
endstream
endobj
5 0 obj
<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>
endobj
xref
0 6
0000000000 65535 f 
0000000010 00000 n 
0000000063 00000 n 
0000000122 00000 n 
0000000248 00000 n 
0000000405 00000 n 
trailer
<< /Root 1 0 R /Size 6 >>
startxref
475
%%EOF`;

  return new Blob([pdf], {
    type: document.mimeType ?? "application/pdf"
  });
}

async function tryReadCachedDocumentFromStorage(
  document: CaseDocument
): Promise<CaseDocumentBinaryResult | null> {
  if (
    !supabaseClient ||
    !document.storageBucket ||
    !document.storagePath
  ) {
    return null;
  }

  const session = await getSupabaseSession();

  if (!session) {
    return null;
  }

  const { data, error } = await supabaseClient.storage
    .from(document.storageBucket)
    .createSignedUrl(document.storagePath, 60);

  if (error || !data?.signedUrl) {
    return null;
  }

  const response = await fetch(data.signedUrl);

  if (!response.ok) {
    return null;
  }

  return {
    documentId: document.id,
    fileName: document.name,
    mimeType: response.headers.get("content-type") ?? document.mimeType ?? "application/pdf",
    mode: "cached",
    blob: await response.blob()
  };
}

export async function getCaseDocumentBinary(
  trackedCaseId: string,
  document: CaseDocument
): Promise<CaseDocumentBinaryResult> {
  const mode = await getWorkspaceDataMode();

  if (mode === "demo") {
    return resolveQueryResult(
      {
        documentId: document.id,
        fileName: document.name,
        mimeType: document.mimeType ?? "application/pdf",
        mode: document.storagePath ? "cached" : "remote",
        blob: buildMockPdf(document)
      },
      "demo",
      150
    );
  }

  const cachedBinary = await tryReadCachedDocumentFromStorage(document);

  if (cachedBinary) {
    return cachedBinary;
  }

  return getCaseDocumentBinaryViaBrowserWorker(trackedCaseId, document.id);
}
