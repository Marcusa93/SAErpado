import type { GenerateLegalDraftInput } from "@/types/domain";

import { generateLegalDraftViaBrowserWorker } from "./browser-connector";

export async function generateLegalDraft(input: GenerateLegalDraftInput) {
  return generateLegalDraftViaBrowserWorker(input);
}
