import { createHash } from "node:crypto";
import { createServer } from "node:http";

import { generateCaseAiSummary, generateLegalDraft } from "./sae-browser-worker/ai.mjs";
import { BrowserConnector } from "./sae-browser-worker/BrowserConnector.mjs";
import { buildOperationalEventsFromSync } from "./sae-browser-worker/operational-events-generator.mjs";
import { generateOperationalBrief } from "./sae-browser-worker/operational-brief.mjs";
import {
  buildTaskTemplateFingerprint,
  generateTaskTemplateFromMovementClassification
} from "./sae-browser-worker/task-template-suggestions.mjs";
import { buildPersistedCaseOperationalState } from "./sae-browser-worker/case-operational-state.mjs";
import {
  cacheCaseDocumentBinary,
  decodeIntegrationSecret,
  getCaseDocument,
  getCaseDraftContext,
  getIntegrationAccount,
  listOpenCaseTasks,
  getTrackedCase,
  insertOperationalActionSuggestions,
  insertSyncLog,
  resolveUserContext,
  upsertOperationalEvents,
  updateCaseDocument,
  updateIntegrationAccount,
  updateSyncLog
} from "./sae-browser-worker/supabase.mjs";
import {
  BrowserConnectorError,
  normalizeBrowserConnectorError,
  toErrorPayload
} from "./sae-browser-worker/errors.mjs";

const port = Number(process.env.SAE_BROWSER_CONNECTOR_PORT ?? "4318");

function isRecord(value) {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

function slugifySuggestionFragment(value, fallback = "accion") {
  if (typeof value !== "string" || !value.trim()) {
    return fallback;
  }

  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80) || fallback;
}

function buildOperationalSuggestionFingerprint(trackedCaseId, reason, slot) {
  return `${trackedCaseId}:${reason}:${slot}`;
}

function deriveSuggestedForDate(latestActivityAt, offsetDays = 1) {
  if (!latestActivityAt) {
    return null;
  }

  const base = new Date(latestActivityAt);

  if (Number.isNaN(base.getTime())) {
    return null;
  }

  base.setDate(base.getDate() + offsetDays);
  return base.toISOString();
}

function buildOperationalSuggestionsFromAiBrief({
  trackedCaseId,
  logId,
  latestMovementId,
  latestActivityAt,
  aiBrief,
  aiBriefOperational,
  trackedCase,
  latestMovement,
  openTasks
}) {
  if (!aiBrief) {
    return [];
  }

  const rows = [];
  const operationalBrief =
    aiBriefOperational ??
    generateOperationalBrief(aiBrief, {
      id: latestMovementId ?? undefined,
      title: latestMovement?.title,
      body: latestMovement?.body,
      movementType: latestMovement?.movementType,
      date: latestMovement?.date
    });
  const templateSuggestions = generateTaskTemplateFromMovementClassification({
    latestMovement: {
      id: latestMovementId ?? undefined,
      title: latestMovement?.title ?? aiBrief.focusMovementTitle,
      body: latestMovement?.body ?? aiBrief.focusMovementSummary,
      movementType: latestMovement?.movementType ?? undefined,
      date: latestMovement?.date ?? aiBrief.focusMovementDate
    },
    movementType: operationalBrief?.movementType,
    movementCategory: operationalBrief?.movementCategory,
    movementIntent: operationalBrief?.movementIntent,
    suggestedWorkflow: operationalBrief?.suggestedWorkflow,
    aiBrief,
    aiBriefOperational: operationalBrief,
    trackedCase: trackedCase
      ? {
          id: trackedCaseId,
          caseNumber: trackedCase.case_number,
          caption: trackedCase.caption
        }
      : undefined,
    relatedMovementId: latestMovementId ?? undefined,
    existingOpenTasks: openTasks
  });

  for (const template of templateSuggestions) {
    rows.push({
      tracked_case_id: trackedCaseId,
      related_movement_id: template.relatedMovementId ?? latestMovementId ?? null,
      source_sync_log_id: logId,
      source: "ai_brief",
      reason: "suggested_task",
      title: template.title,
      description: template.description ?? null,
      priority: template.priority,
      suggested_for: template.suggestedDueAt ?? deriveSuggestedForDate(latestActivityAt, 1),
      fingerprint: buildTaskTemplateFingerprint(
        trackedCaseId,
        template.templateKey,
        template.relatedMovementId ?? latestMovementId ?? null,
        template.title
      ),
      raw_payload: {
        source: "ai_brief",
        sourceKind: "movement_classification_template",
        reason: template.reason ?? null,
        templateKey: template.templateKey,
        taskTemplate: template,
        focusMovementTitle: aiBrief.focusMovementTitle ?? null,
        focusMovementDate: aiBrief.focusMovementDate ?? null,
        focusMovementSummary: aiBrief.focusMovementSummary ?? null,
        movementType: operationalBrief?.movementType ?? null,
        movementIntent: operationalBrief?.movementIntent ?? null,
        suggestedWorkflow: operationalBrief?.suggestedWorkflow ?? null
      }
    });
  }

  return rows.filter((row, index, allRows) => {
    return allRows.findIndex((entry) => entry.fingerprint === row.fingerprint) === index;
  });
}

function buildOpenCaseMovementFingerprint(caseNumber, date, title, body) {
  return createHash("sha256")
    .update([caseNumber, date, title, body ?? ""].join("|"))
    .digest("hex");
}

function normalizeOpenedCaseMovements(openedCase) {
  const fallbackDate = new Date().toISOString();
  const sourceUrl =
    isRecord(openedCase.rawSnapshot) && typeof openedCase.rawSnapshot.pageUrl === "string"
      ? openedCase.rawSnapshot.pageUrl
      : null;

  return (Array.isArray(openedCase.movements) ? openedCase.movements : []).map(
    (movement, index) => {
      const date =
        typeof movement.date === "string" && movement.date.trim()
          ? movement.date
          : fallbackDate;
      const title =
        typeof movement.title === "string" && movement.title.trim()
          ? movement.title.trim()
          : `Actuación SAE ${index + 1}`;
      const body =
        typeof movement.body === "string" && movement.body.trim()
          ? movement.body.trim()
          : null;
      const externalId =
        typeof movement.externalId === "string" && movement.externalId.trim()
          ? movement.externalId.trim()
          : null;

      return {
        externalId,
        date,
        title,
        body,
        movementType: null,
        sourceUrl,
        fingerprint: buildOpenCaseMovementFingerprint(
          openedCase.caseNumber,
          date,
          title,
          body
        ),
        rawPayload: {
          source: "sae-open-case-refresh",
          hasDocuments: movement.hasDocuments === true,
          openCaseMovement: movement,
          caseSnapshot: {
            externalCaseId: openedCase.externalCaseId,
            caseNumber: openedCase.caseNumber
          }
        }
      };
    }
  );
}

function collectTrackedCaseUpdatedFields(trackedCase, openedCase) {
  const comparisons = [
    ["caption", trackedCase.caption, openedCase.caption],
    ["court", trackedCase.court, openedCase.court],
    ["jurisdiction", trackedCase.jurisdiction, openedCase.jurisdiction],
    ["subjectMatter", trackedCase.subject_matter, openedCase.subjectMatter],
    ["instanceLevel", trackedCase.instance_level, openedCase.instanceLevel],
    ["proceduralStatus", trackedCase.procedural_status, openedCase.proceduralStatus]
  ];

  return comparisons.flatMap(([field, currentValue, nextValue]) => {
    const normalizedCurrent =
      typeof currentValue === "string" && currentValue.trim() ? currentValue.trim() : null;
    const normalizedNext =
      typeof nextValue === "string" && nextValue.trim() ? nextValue.trim() : null;

    return normalizedCurrent !== normalizedNext ? [field] : [];
  });
}

function buildTrackedCaseRefreshMetadata(
  existingMetadata,
  openedCase,
  now,
  aiResult,
  trackedCase,
  latestMovementId
) {
  const metadata = isRecord(existingMetadata) ? existingMetadata : {};
  const latestMovement = Array.isArray(openedCase.movements) ? openedCase.movements[0] : undefined;
  const caseOperationalState =
    aiResult.status === "generated" && aiResult.operationalBrief
      ? buildPersistedCaseOperationalState({
          aiBrief: aiResult.brief,
          operationalBrief: aiResult.operationalBrief,
          latestMovement,
          latestMovementId,
          trackedCase,
          updatedAt: now
        })
      : metadata.caseOperationalState ?? null;

  return {
    ...metadata,
    saeRefresh: {
      refreshedAt: now,
      connectorMode: "browser",
      source: "sae-open-case",
      externalCaseId: openedCase.externalCaseId,
      caseNumber: openedCase.caseNumber,
      movementCount: Array.isArray(openedCase.movements) ? openedCase.movements.length : 0,
      rawSnapshot: isRecord(openedCase.rawSnapshot) ? openedCase.rawSnapshot : null
    },
    aiSummary:
      aiResult.status === "generated"
        ? {
            generatedAt: now,
            model: aiResult.model,
            sourceCount: Array.isArray(openedCase.movements) ? openedCase.movements.length : 0,
            latestActivityAt:
              typeof openedCase.movements?.[0]?.date === "string"
                ? openedCase.movements[0].date
                : null
          }
        : metadata.aiSummary ?? null,
    aiBrief:
      aiResult.status === "generated" && aiResult.brief
        ? {
            ...aiResult.brief,
            generatedAt: now,
            model: aiResult.model
          }
        : metadata.aiBrief ?? null,
    aiBriefOperational:
      aiResult.status === "generated" && aiResult.operationalBrief
        ? aiResult.operationalBrief
        : metadata.aiBriefOperational ?? null,
    caseOperationalState
  };
}

async function updateTrackedCaseAfterOpenCaseRefresh(
  client,
  trackedCase,
  openedCase,
  aiResult,
  latestMovementId
) {
  const now = new Date().toISOString();
  const updatedFields = collectTrackedCaseUpdatedFields(trackedCase, openedCase);
  const nextMetadata = buildTrackedCaseRefreshMetadata(
    trackedCase.metadata,
    openedCase,
    now,
    aiResult,
    trackedCase,
    latestMovementId
  );

  const payload = {
    external_provider: "sae",
    external_case_id: trackedCase.external_case_id,
    caption: openedCase.caption ?? trackedCase.caption,
    court: openedCase.court ?? trackedCase.court ?? null,
    jurisdiction: openedCase.jurisdiction ?? trackedCase.jurisdiction ?? null,
    subject_matter: openedCase.subjectMatter ?? trackedCase.subject_matter ?? null,
    instance_level: openedCase.instanceLevel ?? trackedCase.instance_level ?? null,
    procedural_status: openedCase.proceduralStatus ?? trackedCase.procedural_status ?? null,
    last_synced_at: now,
    last_activity_at:
      openedCase.movements?.[0]?.date ?? trackedCase.last_activity_at ?? now,
    notes: aiResult.status === "generated" ? aiResult.summary : trackedCase.notes ?? null,
    metadata: nextMetadata
  };

  const { data, error } = await client
    .from("tracked_cases")
    .update(payload)
    .eq("id", trackedCase.id)
    .select("*")
    .single();

  if (error) {
    throw new Error(`No pudimos actualizar el expediente desde SAE: ${error.message}`);
  }

  return {
    row: data,
    updatedFields
  };
}

function sendJson(response, status, payload) {
  response.writeHead(status, {
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Headers": "authorization, content-type",
    "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
    "Access-Control-Expose-Headers":
      "Content-Type, Content-Disposition, X-SAE-Document-Mode, X-SAE-File-Name",
    "Content-Type": "application/json; charset=utf-8"
  });
  response.end(JSON.stringify(payload));
}

function sendBinary(response, status, payload) {
  response.writeHead(status, {
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Headers": "authorization, content-type",
    "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
    "Access-Control-Expose-Headers":
      "Content-Type, Content-Disposition, X-SAE-Document-Mode, X-SAE-File-Name",
    "Cache-Control": "no-store",
    "Content-Type": payload.mimeType,
    "Content-Disposition": `inline; filename="${payload.fileName}"`,
    "X-SAE-Document-Mode": payload.mode,
    "X-SAE-File-Name": encodeURIComponent(payload.fileName)
  });
  response.end(payload.body);
}

async function readJsonBody(request) {
  const chunks = [];

  for await (const chunk of request) {
    chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
  }

  const body = Buffer.concat(chunks).toString("utf8");

  if (!body.trim()) {
    return {};
  }

  return JSON.parse(body);
}

function readBearerToken(request) {
  const authorization = request.headers.authorization;

  if (!authorization?.startsWith("Bearer ")) {
    return null;
  }

  return authorization.slice("Bearer ".length).trim();
}

async function listTrackedCases(client) {
  const { data, error } = await client
    .from("tracked_cases")
    .select("*")
    .order("updated_at", { ascending: false });

  if (error) {
    throw new Error(`No pudimos leer tracked_cases para importar desde SAE: ${error.message}`);
  }

  return data ?? [];
}

function buildTrackedCaseMetadata(existingMetadata, proceeding, now) {
  const metadata = isRecord(existingMetadata) ? existingMetadata : {};

  return {
    ...metadata,
    saeLink: {
      linkedAt: now,
      externalCaseId: proceeding.externalCaseId,
      connectorMode: "browser",
      source: "sae-my-proceedings-import",
      rawPayload: proceeding.rawPayload
    },
    saeImport: {
      importedAt: now,
      connectorMode: "browser",
      source: "sae-my-proceedings",
      rawPayload: proceeding.rawPayload
    }
  };
}

async function upsertTrackedCasesFromProceedings(client, userId, proceedings) {
  const now = new Date().toISOString();
  const existingRows = await listTrackedCases(client);
  const existingByExternalId = new Map();
  const existingByCaseNumber = new Map();

  existingRows.forEach((row) => {
    if (typeof row.external_case_id === "string" && row.external_case_id.trim()) {
      existingByExternalId.set(row.external_case_id.trim(), row);
    }

    if (typeof row.case_number === "string" && row.case_number.trim()) {
      existingByCaseNumber.set(row.case_number.trim().toLowerCase(), row);
    }
  });

  const inserts = [];
  const updates = [];

  proceedings.forEach((proceeding) => {
    const existing =
      existingByExternalId.get(proceeding.externalCaseId) ??
      existingByCaseNumber.get(proceeding.caseNumber.trim().toLowerCase()) ??
      null;

    if (existing) {
      updates.push({
        id: existing.id,
        owner_user_id: userId,
        external_provider: "sae",
        external_case_id: proceeding.externalCaseId,
        case_number: proceeding.caseNumber,
        caption: proceeding.caption,
        court: proceeding.court ?? existing.court ?? null,
        jurisdiction: proceeding.jurisdiction ?? existing.jurisdiction ?? null,
        last_synced_at: now,
        metadata: buildTrackedCaseMetadata(existing.metadata, proceeding, now)
      });
      return;
    }

    inserts.push({
      owner_user_id: userId,
      external_provider: "sae",
      external_case_id: proceeding.externalCaseId,
      case_number: proceeding.caseNumber,
      caption: proceeding.caption,
      court: proceeding.court ?? null,
      jurisdiction: proceeding.jurisdiction ?? null,
      internal_status: "activo",
      priority: "media",
      tracked_since: now,
      last_synced_at: now,
      last_activity_at: now,
      metadata: buildTrackedCaseMetadata({}, proceeding, now)
    });
  });

  const persistedCases = [];

  for (const row of updates) {
    const { data, error } = await client
      .from("tracked_cases")
      .update({
        external_provider: row.external_provider,
        external_case_id: row.external_case_id,
        case_number: row.case_number,
        caption: row.caption,
        court: row.court,
        jurisdiction: row.jurisdiction,
        last_synced_at: row.last_synced_at,
        metadata: row.metadata
      })
      .eq("id", row.id)
      .eq("owner_user_id", userId)
      .select("*")
      .single();

    if (error) {
      throw new Error(`No pudimos actualizar el expediente ${row.case_number}: ${error.message}`);
    }

    persistedCases.push(data);
  }

  if (inserts.length) {
    const { data, error } = await client
      .from("tracked_cases")
      .insert(inserts)
      .select("*");

    if (error) {
      throw new Error(`No pudimos insertar expedientes importados desde SAE: ${error.message}`);
    }

    persistedCases.push(...(data ?? []));
  }

  return {
    importedCount: inserts.length,
    updatedCount: updates.length,
    totalRead: proceedings.length,
    persistedCases
  };
}

function readString(...values) {
  for (const value of values) {
    if (typeof value === "string" && value.trim()) {
      return value.trim();
    }
  }

  return undefined;
}

function readNumber(...values) {
  for (const value of values) {
    if (typeof value === "number" && Number.isFinite(value)) {
      return value;
    }

    if (typeof value === "string" && value.trim()) {
      const parsed = Number(value);

      if (Number.isFinite(parsed)) {
        return parsed;
      }
    }
  }

  return undefined;
}

function slugifyJurisdiction(value) {
  if (typeof value !== "string" || !value.trim()) {
    return undefined;
  }

  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

function resolveSaeLocator(trackedCase, scope = "browser-case-detail") {
  const metadata = isRecord(trackedCase.metadata) ? trackedCase.metadata : {};
  const linkMetadata = isRecord(metadata.saeLink) ? metadata.saeLink : {};
  const importMetadata = isRecord(metadata.saeImport) ? metadata.saeImport : {};
  const rawCandidates = [linkMetadata.rawPayload, importMetadata.rawPayload].filter(isRecord);

  const externalCaseId = readString(
    trackedCase.external_case_id,
    ...rawCandidates.map((entry) =>
      readString(entry.procid != null ? String(entry.procid) : undefined, entry.externalCaseId, entry.id)
    )
  );
  const jurisdictionId = readNumber(
    ...rawCandidates.map((entry) =>
      readNumber(
        entry.jurisdiction_id,
        entry.jurisdictionId,
        entry.jurisdictionid,
        entry.searched_jurisdiction_id
      )
    )
  );
  const jurisdictionSlug = readString(
    ...rawCandidates.map((entry) => readString(entry.jurisdiction_slug, entry.jurisdictionSlug)),
    slugifyJurisdiction(trackedCase.jurisdiction)
  );

  if (!externalCaseId || !jurisdictionId) {
    throw new BrowserConnectorError(
      "SAE_BROWSER_CASE_LOCATOR_MISSING",
      scope,
      "El expediente no tiene suficientes metadatos SAE para sincronizar historia.",
      "Reimportalo desde SAE o revinculalo para recuperar `procid` y `jurisdiction_id`."
    );
  }

  return {
    externalCaseId,
    jurisdictionId,
    jurisdictionSlug
  };
}

function resolveDocumentLocator(caseDocument, trackedCase) {
  const rawPayload = isRecord(caseDocument.raw_payload) ? caseDocument.raw_payload : {};
  const trackedCaseLocator = resolveSaeLocator(trackedCase, "browser-document");

  return {
    externalCaseId: readString(
      caseDocument.external_case_id,
      rawPayload.proceedingId,
      trackedCase.external_case_id,
      trackedCaseLocator.externalCaseId
    ),
    jurisdictionId: readNumber(
      rawPayload.jurisdictionId,
      rawPayload.jurisdiction_id,
      trackedCaseLocator.jurisdictionId
    ),
    historyId: readString(rawPayload.historyId, rawPayload.history_id, rawPayload.historia_id),
    externalUrl: readString(
      caseDocument.external_url,
      rawPayload.externalUrl,
      rawPayload.url,
      rawPayload.link,
      rawPayload.href
    ),
    fileName: readString(rawPayload.fileName, caseDocument.name),
    fileExtension: readString(rawPayload.fileExtension, caseDocument.file_extension),
    mimeType: readString(rawPayload.mimeType, caseDocument.mime_type)
  };
}

async function listCaseMovementIndex(client, trackedCaseId) {
  const { data, error } = await client
    .from("case_movements")
    .select("id, fingerprint, external_id, movement_date, title, body")
    .eq("tracked_case_id", trackedCaseId);

  if (error) {
    throw new Error(`No pudimos leer movimientos existentes: ${error.message}`);
  }

  const fingerprints = new Set();
  const byExternalId = new Map();

  (data ?? []).forEach((row) => {
    if (typeof row.fingerprint === "string" && row.fingerprint) {
      fingerprints.add(row.fingerprint);
    }

    if (typeof row.external_id === "string" && row.external_id) {
      byExternalId.set(row.external_id, row);
    }
  });

  return {
    fingerprints,
    byExternalId
  };
}

async function insertCaseMovements(client, trackedCaseId, movements, importSyncLogId = null) {
  if (!movements.length) {
    return {
      newMovements: 0,
      duplicateMovements: 0,
      newMovementFingerprints: []
    };
  }

  const now = new Date().toISOString();
  const existingIndex = await listCaseMovementIndex(client, trackedCaseId);
  const seenFingerprints = existingIndex.fingerprints;
  const existingByExternalId = existingIndex.byExternalId;
  const rows = [];
  const updates = [];
  const newMovementFingerprints = [];
  let duplicateMovements = 0;

  movements.forEach((movement) => {
    if (seenFingerprints.has(movement.fingerprint)) {
      duplicateMovements += 1;
      return;
    }

    if (movement.externalId && existingByExternalId.has(movement.externalId)) {
      const existing = existingByExternalId.get(movement.externalId);
      duplicateMovements += 1;
      seenFingerprints.add(movement.fingerprint);

      if (
        existing &&
        (existing.movement_date !== movement.date ||
          existing.title !== movement.title ||
          (existing.body ?? null) !== (movement.body ?? null) ||
          existing.fingerprint !== movement.fingerprint)
      ) {
        updates.push({
          id: existing.id,
          movement_date: movement.date,
          title: movement.title,
          body: movement.body ?? null,
          source_url: movement.sourceUrl ?? null,
          fingerprint: movement.fingerprint,
          raw_payload: movement.rawPayload,
          import_sync_log_id: importSyncLogId
        });
      }

      return;
    }

    seenFingerprints.add(movement.fingerprint);
    newMovementFingerprints.push(movement.fingerprint);
    rows.push({
      tracked_case_id: trackedCaseId,
      external_id: movement.externalId ?? null,
      movement_date: movement.date,
      title: movement.title,
      body: movement.body ?? null,
      movement_type: movement.movementType ?? null,
      source: "sae",
      source_url: movement.sourceUrl ?? null,
      fingerprint: movement.fingerprint,
      raw_payload: movement.rawPayload,
      is_reviewed: false,
      review_status: "pendiente",
      reviewed_at: null,
      import_sync_log_id: importSyncLogId,
      detected_at: now
    });
  });

  if (!rows.length) {
    if (updates.length) {
      const updateResults = await Promise.all(
        updates.map((patch) =>
          client
            .from("case_movements")
            .update({
              movement_date: patch.movement_date,
              title: patch.title,
              body: patch.body,
              source_url: patch.source_url,
              fingerprint: patch.fingerprint,
              raw_payload: patch.raw_payload,
              import_sync_log_id: patch.import_sync_log_id
            })
            .eq("id", patch.id)
        )
      );

      const failedUpdate = updateResults.find((result) => result.error);

      if (failedUpdate?.error) {
        throw new Error(
          `No pudimos actualizar actuaciones existentes del expediente: ${failedUpdate.error.message}`
        );
      }
    }

    return {
      newMovements: 0,
      duplicateMovements,
      newMovementFingerprints
    };
  }

  const { error } = await client.from("case_movements").insert(rows);

  if (error) {
    throw new Error(`No pudimos guardar actuaciones del expediente: ${error.message}`);
  }

  if (updates.length) {
    const updateResults = await Promise.all(
      updates.map((patch) =>
        client
          .from("case_movements")
          .update({
            movement_date: patch.movement_date,
            title: patch.title,
            body: patch.body,
            source_url: patch.source_url,
            fingerprint: patch.fingerprint,
            raw_payload: patch.raw_payload,
            import_sync_log_id: patch.import_sync_log_id
          })
          .eq("id", patch.id)
      )
    );

    const failedUpdate = updateResults.find((result) => result.error);

    if (failedUpdate?.error) {
      throw new Error(
        `No pudimos actualizar actuaciones existentes del expediente: ${failedUpdate.error.message}`
      );
    }
  }

  return {
    newMovements: rows.length,
    duplicateMovements,
    newMovementFingerprints
  };
}

async function listCaseMovementIdsByFingerprint(client, trackedCaseId, fingerprints) {
  if (!fingerprints.length) {
    return new Map();
  }

  const { data, error } = await client
    .from("case_movements")
    .select("id, fingerprint")
    .eq("tracked_case_id", trackedCaseId)
    .in("fingerprint", fingerprints);

  if (error) {
    throw new Error(`No pudimos releer movimientos para vincular documentos: ${error.message}`);
  }

  return new Map(
    (data ?? [])
      .filter((row) => typeof row.id === "string" && typeof row.fingerprint === "string")
      .map((row) => [row.fingerprint, row.id])
  );
}

async function listCaseDocumentFingerprints(client, trackedCaseId) {
  const { data, error } = await client
    .from("case_documents")
    .select("fingerprint")
    .eq("tracked_case_id", trackedCaseId);

  if (error) {
    throw new Error(`No pudimos leer documentos existentes: ${error.message}`);
  }

  return new Set(
    (data ?? [])
      .map((row) => (typeof row.fingerprint === "string" ? row.fingerprint : ""))
      .filter(Boolean)
  );
}

async function insertCaseDocuments(
  client,
  trackedCaseId,
  documents,
  movementIdsByFingerprint
) {
  if (!documents.length) {
    return {
      newDocuments: 0,
      duplicateDocuments: 0
    };
  }

  const now = new Date().toISOString();
  const seenFingerprints = await listCaseDocumentFingerprints(client, trackedCaseId);
  const rows = [];
  let duplicateDocuments = 0;

  documents.forEach((document) => {
    if (seenFingerprints.has(document.fingerprint)) {
      duplicateDocuments += 1;
      return;
    }

    seenFingerprints.add(document.fingerprint);
    rows.push({
      tracked_case_id: trackedCaseId,
      related_movement_id:
        movementIdsByFingerprint.get(document.relatedMovementFingerprint) ?? null,
      related_notification_id: null,
      external_provider: "sae",
      external_document_id: document.externalDocumentId ?? null,
      external_case_id: document.externalCaseId ?? null,
      external_url: document.externalUrl ?? null,
      name: document.name,
      document_type: document.documentType ?? null,
      mime_type: document.mimeType ?? null,
      file_extension: document.fileExtension ?? null,
      file_size_bytes: document.fileSizeBytes ?? null,
      fingerprint: document.fingerprint,
      has_binary_available: document.hasBinaryAvailable === true,
      download_status: document.downloadStatus,
      storage_path: null,
      storage_bucket: null,
      source_label: document.sourceLabel ?? null,
      raw_payload: document.rawPayload,
      detected_at: now,
      downloaded_at: null
    });
  });

  if (!rows.length) {
    return {
      newDocuments: 0,
      duplicateDocuments
    };
  }

  const { error } = await client.from("case_documents").insert(rows);

  if (error) {
    throw new Error(`No pudimos guardar documentos detectados desde SAE: ${error.message}`);
  }

  return {
    newDocuments: rows.length,
    duplicateDocuments
  };
}

async function tryLoadCachedDocumentBinary(client, caseDocument) {
  if (
    typeof caseDocument.storage_bucket !== "string" ||
    !caseDocument.storage_bucket.trim() ||
    typeof caseDocument.storage_path !== "string" ||
    !caseDocument.storage_path.trim()
  ) {
    return null;
  }

  const { data, error } = await client.storage
    .from(caseDocument.storage_bucket)
    .createSignedUrl(caseDocument.storage_path, 60);

  if (error || !data?.signedUrl) {
    return null;
  }

  const response = await fetch(data.signedUrl);

  if (!response.ok) {
    return null;
  }

  return {
    fileName: caseDocument.name,
    mimeType: response.headers.get("content-type") ?? caseDocument.mime_type ?? "application/pdf",
    mode: "cached",
    body: Buffer.from(await response.arrayBuffer())
  };
}

async function insertMissingCaseParties(client, trackedCaseId, parties) {
  if (!parties.length) {
    return 0;
  }

  const { data, error } = await client
    .from("case_parties")
    .select("role, name")
    .eq("tracked_case_id", trackedCaseId);

  if (error) {
    throw new Error(`No pudimos leer partes existentes: ${error.message}`);
  }

  const existing = new Set(
    (data ?? []).map((entry) => `${entry.role}|${String(entry.name).trim().toLowerCase()}`)
  );
  const now = new Date().toISOString();
  const rows = parties
    .filter((party) => !existing.has(`${party.role}|${party.name.trim().toLowerCase()}`))
    .map((party) => ({
      tracked_case_id: trackedCaseId,
      role: party.role,
      name: party.name,
      document_id: null,
      extra_data: {
        source: "sae-browser-case-sync",
        syncedAt: now
      }
    }));

  if (!rows.length) {
    return 0;
  }

  const { error: insertError } = await client.from("case_parties").insert(rows);

  if (insertError) {
    throw new Error(`No pudimos guardar partes detectadas desde SAE: ${insertError.message}`);
  }

  return rows.length;
}

function buildTrackedCaseSyncMetadata(
  existingMetadata,
  syncResult,
  now,
  aiResult,
  trackedCase,
  latestMovementId
) {
  const metadata = isRecord(existingMetadata) ? existingMetadata : {};
  const latestMovement = Array.isArray(syncResult.movements) ? syncResult.movements[0] : undefined;
  const caseOperationalState =
    aiResult.status === "generated" && aiResult.operationalBrief
      ? buildPersistedCaseOperationalState({
          aiBrief: aiResult.brief,
          operationalBrief: aiResult.operationalBrief,
          latestMovement,
          latestMovementId,
          trackedCase,
          updatedAt: now
        })
      : metadata.caseOperationalState ?? null;

  return {
    ...metadata,
    saeHistory: {
      syncedAt: now,
      connectorMode: "browser",
      latestActivityAt: syncResult.meta.latestActivityAt,
      proceeding: syncResult.proceeding?.rawPayload ?? null,
      movementCount: syncResult.movements.length,
      documentCount: Array.isArray(syncResult.documents) ? syncResult.documents.length : 0
    },
    aiSummary:
      aiResult.status === "generated"
        ? {
            generatedAt: now,
            model: aiResult.model,
            sourceCount: syncResult.movements.length,
            latestActivityAt: syncResult.meta.latestActivityAt
          }
        : metadata.aiSummary ?? null,
    aiBrief:
      aiResult.status === "generated" && aiResult.brief
        ? {
            ...aiResult.brief,
            generatedAt: now,
            model: aiResult.model
          }
        : metadata.aiBrief ?? null,
    aiBriefOperational:
      aiResult.status === "generated" && aiResult.operationalBrief
        ? aiResult.operationalBrief
        : metadata.aiBriefOperational ?? null,
    caseOperationalState
  };
}

async function updateTrackedCaseAfterSync(
  client,
  trackedCase,
  syncResult,
  aiResult,
  latestMovementId
) {
  const now = new Date().toISOString();
  const nextMetadata = buildTrackedCaseSyncMetadata(
    trackedCase.metadata,
    syncResult,
    now,
    aiResult,
    trackedCase,
    latestMovementId
  );

  const payload = {
    external_provider: "sae",
    external_case_id: trackedCase.external_case_id,
    caption: syncResult.proceeding?.caption ?? trackedCase.caption,
    court: syncResult.proceeding?.court ?? trackedCase.court ?? null,
    jurisdiction: syncResult.proceeding?.jurisdiction ?? trackedCase.jurisdiction ?? null,
    subject_matter:
      syncResult.proceeding?.subjectMatter ?? trackedCase.subject_matter ?? null,
    procedural_status:
      syncResult.proceeding?.proceduralStatus ?? trackedCase.procedural_status ?? null,
    last_synced_at: now,
    last_activity_at: syncResult.meta.latestActivityAt ?? trackedCase.last_activity_at ?? now,
    notes: aiResult.status === "generated" ? aiResult.summary : trackedCase.notes ?? null,
    metadata: nextMetadata
  };

  const { data, error } = await client
    .from("tracked_cases")
    .update(payload)
    .eq("id", trackedCase.id)
    .select("*")
    .single();

  if (error) {
    throw new Error(`No pudimos actualizar el expediente sincronizado: ${error.message}`);
  }

  return data;
}

const server = createServer(async (request, response) => {
  if (!request.url) {
    sendJson(response, 400, {
      error: "Request inválida."
    });
    return;
  }

  if (request.method === "OPTIONS") {
    sendJson(response, 204, {});
    return;
  }

  if (request.method === "GET" && request.url === "/health") {
    sendJson(response, 200, {
      status: "ok",
      connector: "browser",
      port
    });
    return;
  }

  if (
    request.method !== "POST" ||
    (request.url !== "/sae/search-case" &&
      request.url !== "/sae/open-case" &&
      request.url !== "/sae/refresh-case-detail" &&
      request.url !== "/sae/import-my-cases" &&
      request.url !== "/sae/sync-case-detail" &&
      request.url !== "/documents/content" &&
      request.url !== "/ai/generate-legal-draft")
  ) {
    sendJson(response, 404, {
      error: "Ruta no encontrada."
    });
    return;
  }

  const accessToken = readBearerToken(request);

  if (!accessToken) {
    sendJson(response, 401, {
      code: "SAE_BROWSER_AUTH_REQUIRED",
      error: "El BrowserConnector necesita un JWT de Supabase.",
      probableCause: "La app llamó al worker sin la sesión autenticada.",
      scope: "browser-worker/auth"
    });
    return;
  }

  const startedAt = new Date().toISOString();
  let trackedCaseId = null;
  let userId = null;
  let client = null;
  let integrationAccount = null;
  let syncScope = "case_search";
  let bulkSyncRunId = null;
  let startedSyncLogId = null;
  let currentDocumentId = null;
  let shouldUpdateIntegrationOnError = true;
  let shouldPersistSyncError = true;

  try {
    const body = await readJsonBody(request);
    const userContext = await resolveUserContext(accessToken);
    client = userContext.client;
    userId = userContext.user.id;

    if (request.url === "/ai/generate-legal-draft") {
      trackedCaseId =
        typeof body.caseId === "string" && body.caseId.trim() ? body.caseId.trim() : null;

      if (!trackedCaseId) {
        sendJson(response, 400, {
          code: "LEGAL_DRAFT_CASE_REQUIRED",
          error: "Necesitamos un caseId para generar el borrador jurídico contextual.",
          probableCause: "La UI llamó al asistente sin identificar el expediente.",
          scope: "browser-worker/legal-draft",
          status: 400
        });
        return;
      }

      if (
        body.action !== "automatico_operativo" &&
        body.action !== "escrito_por_intencion" &&
        body.action !== "contestacion" &&
        body.action !== "escrito_simple" &&
        body.action !== "resumir_expediente" &&
        body.action !== "explicar_ultima_actuacion"
      ) {
        sendJson(response, 400, {
          code: "LEGAL_DRAFT_ACTION_INVALID",
          error: "La acción solicitada para el asistente jurídico no es válida.",
          probableCause: "La UI envió un tipo de acción fuera del contrato soportado.",
          scope: "browser-worker/legal-draft",
          status: 400
        });
        return;
      }

      if (
        body.mode != null &&
        body.mode !== "automatic" &&
        body.mode !== "intent" &&
        body.mode !== "manual"
      ) {
        sendJson(response, 400, {
          code: "LEGAL_DRAFT_MODE_INVALID",
          error: "El modo de redacción solicitado no es válido.",
          probableCause: "La UI envió un modo fuera del contrato soportado por Bogabot.",
          scope: "browser-worker/legal-draft",
          status: 400
        });
        return;
      }

      if (
        (body.action === "escrito_por_intencion" || body.mode === "intent") &&
        (typeof body.intent !== "string" || !body.intent.trim())
      ) {
        sendJson(response, 400, {
          code: "LEGAL_DRAFT_INTENT_REQUIRED",
          error: "Necesitamos una intención clara para redactar el escrito.",
          probableCause: "La UI pidió un borrador por intención sin enviar un objetivo legible.",
          scope: "browser-worker/legal-draft",
          status: 400
        });
        return;
      }

      if (
        body.refinement != null &&
        body.refinement !== "mas_formal" &&
        body.refinement !== "mas_breve" &&
        body.refinement !== "agregar_fundamentos" &&
        body.refinement !== "reescribir"
      ) {
        sendJson(response, 400, {
          code: "LEGAL_DRAFT_REFINEMENT_INVALID",
          error: "La instrucción de reescritura no es válida.",
          probableCause: "La UI envió un tipo de refinamiento fuera del contrato soportado.",
          scope: "browser-worker/legal-draft",
          status: 400
        });
        return;
      }

      const context = await getCaseDraftContext(client, trackedCaseId);
      const draftResult = await generateLegalDraft({
        action: body.action,
        mode:
          body.mode === "automatic" || body.mode === "intent" || body.mode === "manual"
            ? body.mode
            : undefined,
        intent: typeof body.intent === "string" ? body.intent.trim() : undefined,
        refinement:
          typeof body.refinement === "string" ? body.refinement : undefined,
        currentDraft:
          typeof body.currentDraft === "string" ? body.currentDraft.trim() : undefined,
        trackedCase: {
          caseNumber: context.trackedCase.case_number,
          caption: context.trackedCase.caption,
          court: context.trackedCase.court,
          jurisdiction: context.trackedCase.jurisdiction,
          subjectMatter: context.trackedCase.subject_matter,
          proceduralStatus: context.trackedCase.procedural_status,
          interpretedProceduralStatus:
            typeof context.trackedCase.metadata?.interpretedProceduralStatus === "string"
              ? context.trackedCase.metadata.interpretedProceduralStatus
              : undefined,
          notes: context.trackedCase.notes,
          aiBrief:
            context.trackedCase.metadata &&
            typeof context.trackedCase.metadata.aiBrief === "object" &&
            !Array.isArray(context.trackedCase.metadata.aiBrief)
              ? context.trackedCase.metadata.aiBrief
              : undefined,
          aiBriefOperational:
            context.trackedCase.metadata &&
            typeof context.trackedCase.metadata.aiBriefOperational === "object" &&
            !Array.isArray(context.trackedCase.metadata.aiBriefOperational)
              ? context.trackedCase.metadata.aiBriefOperational
              : undefined,
          caseOperationalState:
            context.trackedCase.metadata &&
            typeof context.trackedCase.metadata.caseOperationalState === "object" &&
            !Array.isArray(context.trackedCase.metadata.caseOperationalState)
              ? context.trackedCase.metadata.caseOperationalState
              : undefined
        },
        movements: context.movements.map((movement) => ({
          movementDate: movement.movement_date,
          title: movement.title,
          body: movement.body,
          movementType: movement.movement_type,
          detectedAt: movement.detected_at,
          isReviewed: movement.is_reviewed,
          reviewStatus: movement.review_status
        })),
        parties: context.parties.map((party) => ({
          role: party.role,
          name: party.name
        })),
        tasks: context.tasks.map((task) => ({
          title: task.title,
          description: task.description,
          status: task.status,
          priority: task.priority,
          dueAt: task.due_at
        })),
        documents: context.documents.map((document) => ({
          relatedMovementId: document.related_movement_id,
          name: document.name,
          documentType: document.document_type,
          mimeType: document.mime_type,
          hasBinaryAvailable: document.has_binary_available === true,
          sourceLabel: document.source_label,
          detectedAt: document.detected_at,
          createdAt: document.created_at
        }))
      });

      sendJson(response, 200, draftResult);
      return;
    }

    integrationAccount = await getIntegrationAccount(client);
    const connector = new BrowserConnector();
    const auth = {
      credentials: {
        provider: "sae",
        username: integrationAccount.username,
        password: decodeIntegrationSecret(integrationAccount.encrypted_secret)
      },
      sessionKey: userId
    };

    if (request.url === "/documents/content") {
      shouldUpdateIntegrationOnError = false;
      shouldPersistSyncError = false;
      trackedCaseId =
        typeof body.trackedCaseId === "string" && body.trackedCaseId.trim()
          ? body.trackedCaseId.trim()
          : null;
      currentDocumentId =
        typeof body.documentId === "string" && body.documentId.trim()
          ? body.documentId.trim()
          : null;

      if (!trackedCaseId || !currentDocumentId) {
        sendJson(response, 400, {
          code: "SAE_BROWSER_DOCUMENT_INPUT_REQUIRED",
          error: "Necesitamos trackedCaseId y documentId para abrir el adjunto.",
          probableCause: "La UI llamó al worker sin identificar correctamente el documento del expediente.",
          scope: "browser-document",
          status: 400
        });
        return;
      }

      const trackedCase = await getTrackedCase(client, trackedCaseId);
      const caseDocument = await getCaseDocument(client, currentDocumentId, trackedCaseId);
      const cachedBinary = await tryLoadCachedDocumentBinary(client, caseDocument);

      if (cachedBinary) {
        await updateCaseDocument(client, caseDocument.id, {
          download_status: "cached",
          mime_type: cachedBinary.mimeType,
          file_size_bytes: cachedBinary.body.length,
          downloaded_at: new Date().toISOString(),
          has_binary_available: true
        });
        sendBinary(response, 200, cachedBinary);
        return;
      }

      const locator = resolveDocumentLocator(caseDocument, trackedCase);
      const binary = await connector.downloadDocumentByReference(
        {
          documentId: caseDocument.id,
          externalCaseId: locator.externalCaseId,
          jurisdictionId: locator.jurisdictionId,
          historyId: locator.historyId,
          externalUrl: locator.externalUrl,
          fileName: locator.fileName,
          fileExtension: locator.fileExtension,
          mimeType: locator.mimeType
        },
        auth
      );

      let cachedLocation = null;

      try {
        cachedLocation = await cacheCaseDocumentBinary(client, {
          userId,
          trackedCaseId,
          documentId: caseDocument.id,
          fileName: locator.fileName ?? caseDocument.name,
          mimeType: binary.mimeType,
          body: binary.body
        });
      } catch (cacheError) {
        const normalizedCacheError = normalizeBrowserConnectorError(
          cacheError,
          "browser-document/cache"
        );

        console.warn("[sae-browser-worker] no pudimos cachear el documento en Storage", {
          documentId: caseDocument.id,
          code: normalizedCacheError.code,
          message: normalizedCacheError.message,
          probableCause: normalizedCacheError.probableCause,
          details: normalizedCacheError.details
        });
      }

      await updateCaseDocument(client, caseDocument.id, {
        has_binary_available: true,
        download_status: cachedLocation ? "cached" : "available_remote",
        mime_type: binary.mimeType,
        file_size_bytes: binary.body.length,
        downloaded_at: new Date().toISOString(),
        external_case_id: locator.externalCaseId ?? caseDocument.external_case_id ?? null,
        storage_bucket: cachedLocation?.bucket ?? caseDocument.storage_bucket ?? null,
        storage_path: cachedLocation?.path ?? caseDocument.storage_path ?? null
      });

      sendBinary(response, 200, {
        ...binary,
        mode: cachedLocation ? "cached" : binary.mode
      });
      return;
    }

    if (request.url === "/sae/search-case") {
      syncScope = "case_search";
      const caseNumber =
        typeof body.caseNumber === "string" ? body.caseNumber.trim() : "";
      const jurisdictionHint =
        typeof body.jurisdictionHint === "string" ? body.jurisdictionHint.trim() : "";
      trackedCaseId =
        typeof body.trackedCaseId === "string" && body.trackedCaseId.trim()
          ? body.trackedCaseId.trim()
          : null;

      if (!caseNumber) {
        sendJson(response, 400, {
          code: "SAE_BROWSER_SEARCH_EMPTY_INPUT",
          error: "Necesitamos un número de expediente para consultar SAE por browser.",
          probableCause: "La búsqueda mínima actual sigue dependiendo del número oficial del expediente.",
          scope: "browser-case-search",
          status: 400
        });
        return;
      }

      await getTrackedCase(client, trackedCaseId);

      const result = await connector.searchCase(
        {
          caseNumber,
          jurisdictionHint
        },
        auth
      );

      const finishedAt = new Date().toISOString();
      const logId = await insertSyncLog(client, {
        owner_user_id: userId,
        tracked_case_id: trackedCaseId,
        provider: "sae",
        connector_mode: "browser",
        sync_scope: "case_search",
        status: "success",
        started_at: startedAt,
        finished_at: finishedAt,
        items_read: result.results.length,
        new_movements: 0,
        new_notifications: 0,
        new_documents: 0,
        error_message: null,
        raw_meta: {
          code: null,
          searchStatus: result.results.length ? "found" : "not_found",
          jurisdictionsScanned: result.meta.jurisdictionsScanned,
          authenticatedSearchConfirmed: result.meta.authenticatedSearchConfirmed,
          reusedSession: result.meta.reusedSession,
          storageStatePath: result.meta.storageStatePath,
          statusCounts: result.meta.statusCounts ?? {}
        }
      });

      await updateIntegrationAccount(client, integrationAccount.id, {
        status: "active",
        last_login_at: finishedAt,
        last_sync_at: finishedAt,
        last_error: null
      });

      sendJson(response, 200, {
        candidates: result.results.map((candidate) => ({
          externalCaseId: candidate.externalCaseId,
          caseNumber: candidate.caseNumber,
          caption: candidate.caption,
          court: candidate.court,
          jurisdiction: candidate.jurisdiction,
          connectorMode: "browser",
          matchReason: "Coincidencia real obtenida por navegador automatizado",
          rawPayload: candidate.sourceSnapshot ?? candidate
        })),
        meta: {
          connectorMode: "browser",
          authenticatedSearchConfirmed: result.meta.authenticatedSearchConfirmed,
          jurisdictionsScanned: result.meta.jurisdictionsScanned,
          reusedSession: result.meta.reusedSession,
          statusCounts: result.meta.statusCounts ?? {},
          logId
        }
      });
      return;
    }

    if (request.url === "/sae/open-case") {
      syncScope = "case_open";
      trackedCaseId =
        typeof body.trackedCaseId === "string" && body.trackedCaseId.trim()
          ? body.trackedCaseId.trim()
          : null;

      let openCaseInput = null;

      if (trackedCaseId) {
        const trackedCase = await getTrackedCase(client, trackedCaseId);
        const locator = resolveSaeLocator(trackedCase);
        openCaseInput = {
          externalCaseId: locator.externalCaseId,
          jurisdictionId: locator.jurisdictionId,
          jurisdictionSlug: locator.jurisdictionSlug,
          caseNumber: trackedCase.case_number,
          caption: trackedCase.caption,
          court: trackedCase.court,
          jurisdiction: trackedCase.jurisdiction
        };
      } else {
        const caseNumber =
          typeof body.caseNumber === "string" ? body.caseNumber.trim() : "";
        const externalCaseId =
          typeof body.externalCaseId === "string" ? body.externalCaseId.trim() : "";
        const jurisdictionId =
          typeof body.jurisdictionId === "number"
            ? body.jurisdictionId
            : typeof body.jurisdictionId === "string" && body.jurisdictionId.trim()
              ? Number(body.jurisdictionId)
              : NaN;

        if (!caseNumber || !externalCaseId || !Number.isFinite(jurisdictionId)) {
          sendJson(response, 400, {
            code: "SAE_BROWSER_OPEN_CASE_INPUT_REQUIRED",
            error: "Necesitamos caseNumber, externalCaseId y jurisdictionId para abrir el expediente.",
            probableCause: "La UI o el flujo de integración llamó al worker sin el locator mínimo del expediente SAE.",
            scope: "browser-open-case",
            status: 400
          });
          return;
        }

        openCaseInput = {
          caseNumber,
          externalCaseId,
          jurisdictionId,
          jurisdictionSlug:
            typeof body.jurisdictionSlug === "string" ? body.jurisdictionSlug.trim() : undefined,
          caption: typeof body.caption === "string" ? body.caption.trim() : undefined,
          court: typeof body.court === "string" ? body.court.trim() : undefined,
          jurisdiction:
            typeof body.jurisdiction === "string" ? body.jurisdiction.trim() : undefined
        };
      }

      startedSyncLogId = await insertSyncLog(client, {
        owner_user_id: userId,
        tracked_case_id: trackedCaseId,
        provider: "sae",
        connector_mode: "browser",
        sync_scope: "case_open",
        status: "started",
        started_at: startedAt,
        finished_at: null,
        items_read: 0,
        new_movements: 0,
        new_notifications: 0,
        new_documents: 0,
        error_message: null,
        raw_meta: {
          code: null,
          phase: "starting",
          caseNumber: openCaseInput.caseNumber
        }
      });

      const result = await connector.openCase(openCaseInput, auth);
      const finishedAt = new Date().toISOString();
      const logId =
        (await updateSyncLog(client, startedSyncLogId, {
          status: "success",
          finished_at: finishedAt,
          items_read: result.case.movements.length,
          new_movements: 0,
          new_notifications: 0,
          new_documents: 0,
          error_message: null,
          raw_meta: {
            code: null,
            caseNumber: result.case.caseNumber,
            openCaseUrl: result.meta.openCaseUrl,
            attemptedOpenCaseUrl: result.meta.attemptedOpenCaseUrl,
            navigationMode: result.meta.navigationMode,
            storyCount: result.meta.storyCount,
            reusedSession: result.meta.reusedSession,
            storageStatePath: result.meta.storageStatePath
          }
        })) ??
        (await insertSyncLog(client, {
          owner_user_id: userId,
          tracked_case_id: trackedCaseId,
          provider: "sae",
          connector_mode: "browser",
          sync_scope: "case_open",
          status: "success",
          started_at: startedAt,
          finished_at: finishedAt,
          items_read: result.case.movements.length,
          new_movements: 0,
          new_notifications: 0,
          new_documents: 0,
          error_message: null,
          raw_meta: {
            code: null,
            caseNumber: result.case.caseNumber,
            openCaseUrl: result.meta.openCaseUrl,
            attemptedOpenCaseUrl: result.meta.attemptedOpenCaseUrl,
            navigationMode: result.meta.navigationMode,
            storyCount: result.meta.storyCount,
            reusedSession: result.meta.reusedSession,
            storageStatePath: result.meta.storageStatePath
          }
        }));

      await updateIntegrationAccount(client, integrationAccount.id, {
        status: "active",
        last_login_at: finishedAt,
        last_sync_at: finishedAt,
        last_error: null
      });

      sendJson(response, 200, {
        case: result.case,
        meta: {
          connectorMode: "browser",
          reusedSession: result.meta.reusedSession,
          openCaseUrl: result.meta.openCaseUrl,
          attemptedOpenCaseUrl: result.meta.attemptedOpenCaseUrl,
          navigationMode: result.meta.navigationMode,
          storyCount: result.meta.storyCount,
          logId
        }
      });
      return;
    }

    if (request.url === "/sae/refresh-case-detail") {
      syncScope = "case_refresh";
      trackedCaseId =
        typeof body.trackedCaseId === "string" && body.trackedCaseId.trim()
          ? body.trackedCaseId.trim()
          : null;

      if (!trackedCaseId) {
        sendJson(response, 400, {
          code: "SAE_BROWSER_TRACKED_CASE_REQUIRED",
          error: "Necesitamos un trackedCaseId para actualizar este expediente desde SAE.",
          probableCause: "La UI llamó al worker sin identificar el expediente interno.",
          scope: "browser-case-refresh",
          status: 400
        });
        return;
      }

      const trackedCase = await getTrackedCase(client, trackedCaseId);
      const previousAiBrief =
        isRecord(trackedCase.metadata) && isRecord(trackedCase.metadata.aiBrief)
          ? trackedCase.metadata.aiBrief
          : null;
      const locator = resolveSaeLocator(trackedCase, "browser-case-refresh");

      startedSyncLogId = await insertSyncLog(client, {
        owner_user_id: userId,
        tracked_case_id: trackedCaseId,
        provider: "sae",
        connector_mode: "browser",
        sync_scope: syncScope,
        status: "started",
        started_at: startedAt,
        finished_at: null,
        items_read: 0,
        new_movements: 0,
        new_notifications: 0,
        new_documents: 0,
        error_message: null,
        raw_meta: {
          code: null,
          phase: "starting",
          caseNumber: trackedCase.case_number,
          externalCaseId: locator.externalCaseId
        }
      });

      const openCaseResult = await connector.openCase(
        {
          externalCaseId: locator.externalCaseId,
          jurisdictionId: locator.jurisdictionId,
          jurisdictionSlug: locator.jurisdictionSlug,
          caseNumber: trackedCase.case_number,
          caption: trackedCase.caption,
          court: trackedCase.court,
          jurisdiction: trackedCase.jurisdiction
        },
        auth
      );

      const normalizedMovements = normalizeOpenedCaseMovements(openCaseResult.case);
      const movementPersistence = await insertCaseMovements(
        client,
        trackedCaseId,
        normalizedMovements,
        startedSyncLogId
      );
      const movementIdsByFingerprint = await listCaseMovementIdsByFingerprint(
        client,
        trackedCaseId,
        normalizedMovements.map((movement) => movement.fingerprint)
      );
      const newParties = await insertMissingCaseParties(
        client,
        trackedCaseId,
        (openCaseResult.case.parties ?? []).filter(
          (party) =>
            typeof party?.role === "string" &&
            party.role.trim() &&
            typeof party?.name === "string" &&
            party.name.trim()
        )
      );

      let aiResult = {
        status: "disabled",
        summary: undefined,
        brief: undefined,
        operationalBrief: undefined,
        message: "No hay síntesis IA configurada."
      };
      let syncStatus = "success";
      let syncErrorMessage = null;

      try {
        aiResult = await generateCaseAiSummary({
          caseNumber: openCaseResult.case.caseNumber,
          caption: openCaseResult.case.caption,
          court: openCaseResult.case.court,
          jurisdiction: openCaseResult.case.jurisdiction,
          movements: normalizedMovements.map((movement) => ({
            fingerprint: movement.fingerprint,
            date: movement.date,
            title: movement.title,
            body: movement.body,
            hasDocuments: movement.rawPayload?.hasDocuments === true
          })),
          documents: []
        });
      } catch (aiError) {
        aiResult = {
          status: "error",
          summary: undefined,
          brief: undefined,
          operationalBrief: undefined,
          message: aiError instanceof Error ? aiError.message : "Falló la síntesis IA."
        };
        syncStatus = "partial";
        syncErrorMessage =
          "El expediente se actualizó desde SAE, pero falló la lectura operativa con IA.";
      }

      const updatedTrackedCase = await updateTrackedCaseAfterOpenCaseRefresh(
        client,
        trackedCase,
        openCaseResult.case,
        aiResult,
        normalizedMovements[0]?.fingerprint
          ? movementIdsByFingerprint.get(normalizedMovements[0].fingerprint) ?? null
          : null
      );
      const finishedAt = new Date().toISOString();
      const finalSyncLogPayload = {
        status: syncStatus,
        finished_at: finishedAt,
        items_read: normalizedMovements.length,
        new_movements: movementPersistence.newMovements,
        new_notifications: 0,
        new_documents: 0,
        error_message: syncErrorMessage,
        raw_meta: {
          code: null,
          caseNumber: openCaseResult.case.caseNumber,
          externalCaseId: openCaseResult.case.externalCaseId,
          updatedFields: updatedTrackedCase.updatedFields,
          newParties,
          duplicateMovements: movementPersistence.duplicateMovements,
          navigationMode: openCaseResult.meta.navigationMode,
          openCaseUrl: openCaseResult.meta.openCaseUrl,
          attemptedOpenCaseUrl: openCaseResult.meta.attemptedOpenCaseUrl,
          storyCount: openCaseResult.meta.storyCount,
          reusedSession: openCaseResult.meta.reusedSession,
          storageStatePath: openCaseResult.meta.storageStatePath,
          aiStatus: aiResult.status,
          aiMessage: aiResult.message ?? null,
          aiUrgency: aiResult.brief?.urgency ?? null,
          aiNextStep: aiResult.brief?.nextStep ?? null,
          aiFocusMovementTitle: aiResult.brief?.focusMovementTitle ?? null,
          aiFocusMovementDate: aiResult.brief?.focusMovementDate ?? null
        }
      };

      const logId =
        (await updateSyncLog(client, startedSyncLogId, finalSyncLogPayload)) ??
        (await insertSyncLog(client, {
          owner_user_id: userId,
          tracked_case_id: trackedCaseId,
          provider: "sae",
          connector_mode: "browser",
          sync_scope: syncScope,
          started_at: startedAt,
          ...finalSyncLogPayload
        }));
      const openTasks = await listOpenCaseTasks(client, trackedCaseId);

      const operationalSuggestionPersistence = await insertOperationalActionSuggestions(
        client,
        trackedCaseId,
        buildOperationalSuggestionsFromAiBrief({
          trackedCaseId,
          logId,
          latestMovementId:
            normalizedMovements[0]?.fingerprint
              ? movementIdsByFingerprint.get(normalizedMovements[0].fingerprint) ?? null
              : null,
          latestActivityAt: normalizedMovements[0]?.date ?? null,
          aiBrief: aiResult.brief,
          aiBriefOperational: aiResult.operationalBrief,
          trackedCase: updatedTrackedCase.row,
          latestMovement: normalizedMovements[0],
          openTasks
        }),
        {
          refreshExisting: aiResult.status === "generated" && Boolean(aiResult.brief)
        }
      );
      const newMovementFingerprintSet = new Set(movementPersistence.newMovementFingerprints);
      const generatedOperationalEvents = buildOperationalEventsFromSync({
        ownerUserId: userId,
        trackedCaseId,
        caseNumber: openCaseResult.case.caseNumber,
        caption: openCaseResult.case.caption,
        aiBrief: aiResult.brief,
        previousAiBrief,
        visibleMovements: normalizedMovements,
        newMovements: normalizedMovements.filter((movement) =>
          newMovementFingerprintSet.has(movement.fingerprint)
        ),
        openTasks,
        movementIdsByFingerprint,
        sourceSyncLogId: logId,
        bulkSyncRunId:
          typeof finalSyncLogPayload.raw_meta.bulkSyncRunId === "string"
            ? finalSyncLogPayload.raw_meta.bulkSyncRunId
            : null,
        detectedAt: finishedAt
      });
      const operationalEventPersistence = await upsertOperationalEvents(
        client,
        userId,
        trackedCaseId,
        generatedOperationalEvents,
        {
          refreshExisting: generatedOperationalEvents.length > 0
        }
      );

      if (logId) {
        await updateSyncLog(client, logId, {
          raw_meta: {
            ...finalSyncLogPayload.raw_meta,
            newOperationalSuggestions: operationalSuggestionPersistence.newSuggestions,
            duplicateOperationalSuggestions: operationalSuggestionPersistence.duplicateSuggestions,
            refreshedOperationalSuggestions: operationalSuggestionPersistence.refreshedSuggestions,
            archivedOperationalSuggestions: operationalSuggestionPersistence.archivedSuggestions,
            newOperationalEvents: operationalEventPersistence.newEvents,
            duplicateOperationalEvents: operationalEventPersistence.duplicateEvents,
            refreshedOperationalEvents: operationalEventPersistence.refreshedEvents,
            autoResolvedOperationalEvents: operationalEventPersistence.autoResolvedEvents
          }
        });
      }

      await updateIntegrationAccount(client, integrationAccount.id, {
        status: "active",
        last_login_at: finishedAt,
        last_sync_at: finishedAt,
        last_error: syncStatus === "partial" ? syncErrorMessage : null
      });

      sendJson(response, 200, {
        trackedCaseId: updatedTrackedCase.row.id,
        connectorMode: "browser",
        refreshedAt: finishedAt,
        movementsRead: normalizedMovements.length,
        newMovements: movementPersistence.newMovements,
        duplicateMovements: movementPersistence.duplicateMovements,
        newParties,
        updatedFields: updatedTrackedCase.updatedFields,
        changesDetected:
          updatedTrackedCase.updatedFields.length > 0 ||
          movementPersistence.newMovements > 0 ||
          newParties > 0,
        aiRefreshed: aiResult.status === "generated",
        latestActivity: normalizedMovements[0]
          ? {
              title: normalizedMovements[0].title,
              date: normalizedMovements[0].date
            }
          : null,
        aiStatus: aiResult.status,
        aiSummary: aiResult.summary,
        aiBrief: aiResult.brief,
        aiBriefOperational: aiResult.operationalBrief,
        aiMessage: aiResult.message,
        newOperationalSuggestions: operationalSuggestionPersistence.newSuggestions,
        duplicateOperationalSuggestions: operationalSuggestionPersistence.duplicateSuggestions,
        archivedOperationalSuggestions: operationalSuggestionPersistence.archivedSuggestions,
        newOperationalEvents: operationalEventPersistence.newEvents,
        duplicateOperationalEvents: operationalEventPersistence.duplicateEvents,
        autoResolvedOperationalEvents: operationalEventPersistence.autoResolvedEvents,
        logId
      });
      return;
    }

    if (request.url === "/sae/import-my-cases") {
      syncScope = "my_proceedings_import";
      const result = await connector.importMyProceedings(auth);
      const persisted = await upsertTrackedCasesFromProceedings(
        client,
        userId,
        result.proceedings
      );
      const finishedAt = new Date().toISOString();
      const logId = await insertSyncLog(client, {
        owner_user_id: userId,
        tracked_case_id: null,
        provider: "sae",
        connector_mode: "browser",
        sync_scope: syncScope,
        status: "success",
        started_at: startedAt,
        finished_at: finishedAt,
        items_read: persisted.totalRead,
        new_movements: 0,
        new_notifications: 0,
        new_documents: 0,
        error_message: null,
        raw_meta: {
          code: null,
          importedCount: persisted.importedCount,
          updatedCount: persisted.updatedCount,
          reusedSession: result.meta.reusedSession,
          storageStatePath: result.meta.storageStatePath
        }
      });

      await updateIntegrationAccount(client, integrationAccount.id, {
        status: "active",
        last_login_at: finishedAt,
        last_sync_at: finishedAt,
        last_error: null
      });

      sendJson(response, 200, {
        importedCount: persisted.importedCount,
        updatedCount: persisted.updatedCount,
        totalRead: persisted.totalRead,
        connectorMode: "browser",
        logId,
        cases: persisted.persistedCases.map((trackedCase) => ({
          id: trackedCase.id,
          caseNumber: trackedCase.case_number,
          caption: trackedCase.caption,
          externalCaseId: trackedCase.external_case_id,
          court: trackedCase.court,
          jurisdiction: trackedCase.jurisdiction
        }))
      });
      return;
    }

    syncScope = "case_detail_sync";
    trackedCaseId =
      typeof body.trackedCaseId === "string" && body.trackedCaseId.trim()
        ? body.trackedCaseId.trim()
        : null;
    bulkSyncRunId =
      typeof body.bulkSyncRunId === "string" && body.bulkSyncRunId.trim()
        ? body.bulkSyncRunId.trim()
        : null;

    if (!trackedCaseId) {
      sendJson(response, 400, {
        code: "SAE_BROWSER_TRACKED_CASE_REQUIRED",
        error: "Necesitamos un trackedCaseId para sincronizar actuaciones desde SAE.",
        probableCause: "La UI llamó al worker sin identificar el expediente interno.",
        scope: "browser-case-detail",
        status: 400
      });
      return;
    }

    const trackedCase = await getTrackedCase(client, trackedCaseId);
    const locator = resolveSaeLocator(trackedCase, "browser-case-detail");
    startedSyncLogId = await insertSyncLog(client, {
      owner_user_id: userId,
      tracked_case_id: trackedCaseId,
      provider: "sae",
      connector_mode: "browser",
      sync_scope: syncScope,
      status: "started",
      started_at: startedAt,
      finished_at: null,
      items_read: 0,
      new_movements: 0,
      new_notifications: 0,
      new_documents: 0,
      error_message: null,
      raw_meta: {
        code: null,
        bulkSyncRunId,
        phase: "starting"
      }
    });
    const syncResult = await connector.syncCaseDetail(
      {
        externalCaseId: locator.externalCaseId,
        jurisdictionId: locator.jurisdictionId,
        jurisdictionSlug: locator.jurisdictionSlug,
        caseNumber: trackedCase.case_number,
        caption: trackedCase.caption,
        court: trackedCase.court,
        jurisdiction: trackedCase.jurisdiction
      },
      auth
    );
    const movementPersistence = await insertCaseMovements(
      client,
      trackedCaseId,
      syncResult.movements,
      startedSyncLogId
    );
    const movementIdsByFingerprint = await listCaseMovementIdsByFingerprint(
      client,
      trackedCaseId,
      syncResult.movements.map((movement) => movement.fingerprint)
    );
    const previousAiBrief =
      isRecord(trackedCase.metadata) && isRecord(trackedCase.metadata.aiBrief)
        ? trackedCase.metadata.aiBrief
        : null;
    const documentPersistence = await insertCaseDocuments(
      client,
      trackedCaseId,
      syncResult.documents ?? [],
      movementIdsByFingerprint
    );
    const newParties = await insertMissingCaseParties(
      client,
      trackedCaseId,
      syncResult.proceeding?.parties ?? []
    );

    let aiResult = {
      status: "disabled",
      summary: undefined,
      brief: undefined,
      operationalBrief: undefined,
      message: "No hay síntesis IA configurada."
    };
    let syncStatus = "success";
    let syncErrorMessage = null;

    try {
      aiResult = await generateCaseAiSummary({
        caseNumber: trackedCase.case_number,
        caption: syncResult.proceeding?.caption ?? trackedCase.caption,
        court: syncResult.proceeding?.court ?? trackedCase.court,
        jurisdiction: syncResult.proceeding?.jurisdiction ?? trackedCase.jurisdiction,
        movements: syncResult.movements.map((movement) => ({
          fingerprint: movement.fingerprint,
          date: movement.date,
          title: movement.title,
          body: movement.body,
          hasDocuments: (syncResult.documents ?? []).some(
            (document) => document.relatedMovementFingerprint === movement.fingerprint
          )
        })),
        documents: (syncResult.documents ?? []).map((document) => ({
          name: document.name,
          sourceLabel: document.sourceLabel,
          relatedMovementFingerprint: document.relatedMovementFingerprint,
          relatedMovementTitle: syncResult.movements.find(
            (movement) => movement.fingerprint === document.relatedMovementFingerprint
          )?.title
        }))
      });
    } catch (aiError) {
      aiResult = {
        status: "error",
        summary: undefined,
        brief: undefined,
        operationalBrief: undefined,
        message: aiError instanceof Error ? aiError.message : "Falló la síntesis IA."
      };
      syncStatus = "partial";
      syncErrorMessage = "Actuaciones sincronizadas, pero falló la síntesis IA.";
    }

    const updatedTrackedCase = await updateTrackedCaseAfterSync(
      client,
      trackedCase,
      syncResult,
      aiResult,
      syncResult.movements[0]?.fingerprint
        ? movementIdsByFingerprint.get(syncResult.movements[0].fingerprint) ?? null
        : null
    );
    const finishedAt = new Date().toISOString();
    const finalSyncLogPayload = {
      status: syncStatus,
      finished_at: finishedAt,
      items_read: syncResult.movements.length,
      new_movements: movementPersistence.newMovements,
      new_notifications: 0,
      new_documents: documentPersistence.newDocuments,
      error_message: syncErrorMessage,
      raw_meta: {
        code: null,
        bulkSyncRunId,
        reusedSession: syncResult.meta.reusedSession,
        storageStatePath: syncResult.meta.storageStatePath,
        latestActivityAt: syncResult.meta.latestActivityAt,
        latestMovementTitle: syncResult.movements[0]?.title ?? null,
        newParties,
        duplicateMovements: movementPersistence.duplicateMovements,
        duplicateDocuments: documentPersistence.duplicateDocuments,
        aiStatus: aiResult.status,
        aiMessage: aiResult.message ?? null,
        aiUrgency: aiResult.brief?.urgency ?? null,
        aiNextStep: aiResult.brief?.nextStep ?? null,
        aiFocusMovementTitle: aiResult.brief?.focusMovementTitle ?? null,
        aiFocusMovementDate: aiResult.brief?.focusMovementDate ?? null
      }
    };
    const logId =
      (await updateSyncLog(client, startedSyncLogId, finalSyncLogPayload)) ??
      (await insertSyncLog(client, {
        owner_user_id: userId,
        tracked_case_id: trackedCaseId,
        provider: "sae",
        connector_mode: "browser",
        sync_scope: syncScope,
        started_at: startedAt,
        ...finalSyncLogPayload
      }));
    const openTasks = await listOpenCaseTasks(client, trackedCaseId);

    const operationalSuggestionPersistence = await insertOperationalActionSuggestions(
      client,
      trackedCaseId,
      buildOperationalSuggestionsFromAiBrief({
        trackedCaseId,
        logId,
        latestMovementId:
          syncResult.movements[0]?.fingerprint
            ? movementIdsByFingerprint.get(syncResult.movements[0].fingerprint) ?? null
            : null,
        latestActivityAt: syncResult.meta.latestActivityAt,
        aiBrief: aiResult.brief,
        aiBriefOperational: aiResult.operationalBrief,
        trackedCase,
        latestMovement: syncResult.movements[0],
        openTasks
      }),
      {
        refreshExisting: aiResult.status === "generated" && Boolean(aiResult.brief)
      }
    );
    const newMovementFingerprintSet = new Set(movementPersistence.newMovementFingerprints);
    const generatedOperationalEvents = buildOperationalEventsFromSync({
      ownerUserId: userId,
      trackedCaseId,
      caseNumber: trackedCase.case_number,
      caption: trackedCase.caption,
      aiBrief: aiResult.brief,
      previousAiBrief,
      visibleMovements: syncResult.movements,
      newMovements: syncResult.movements.filter((movement) =>
        newMovementFingerprintSet.has(movement.fingerprint)
      ),
      openTasks,
      movementIdsByFingerprint,
      sourceSyncLogId: logId,
      bulkSyncRunId,
      detectedAt: finishedAt
    });
    const operationalEventPersistence = await upsertOperationalEvents(
      client,
      userId,
      trackedCaseId,
      generatedOperationalEvents,
      {
        refreshExisting: generatedOperationalEvents.length > 0
      }
    );

    if (logId) {
      await updateSyncLog(client, logId, {
        raw_meta: {
          ...finalSyncLogPayload.raw_meta,
          newOperationalSuggestions: operationalSuggestionPersistence.newSuggestions,
          duplicateOperationalSuggestions: operationalSuggestionPersistence.duplicateSuggestions,
          refreshedOperationalSuggestions: operationalSuggestionPersistence.refreshedSuggestions,
          archivedOperationalSuggestions: operationalSuggestionPersistence.archivedSuggestions,
          newOperationalEvents: operationalEventPersistence.newEvents,
          duplicateOperationalEvents: operationalEventPersistence.duplicateEvents,
          refreshedOperationalEvents: operationalEventPersistence.refreshedEvents,
          autoResolvedOperationalEvents: operationalEventPersistence.autoResolvedEvents
        }
      });
    }

    await updateIntegrationAccount(client, integrationAccount.id, {
      status: syncStatus === "partial" ? "active" : "active",
      last_login_at: finishedAt,
      last_sync_at: finishedAt,
      last_error: syncStatus === "partial" ? syncErrorMessage : null
    });

    sendJson(response, 200, {
      trackedCaseId: updatedTrackedCase.id,
      connectorMode: "browser",
      syncedAt: finishedAt,
      movementsRead: syncResult.movements.length,
      newMovements: movementPersistence.newMovements,
      duplicateMovements: movementPersistence.duplicateMovements,
      newDocuments: documentPersistence.newDocuments,
      duplicateDocuments: documentPersistence.duplicateDocuments,
      newOperationalSuggestions: operationalSuggestionPersistence.newSuggestions,
      duplicateOperationalSuggestions: operationalSuggestionPersistence.duplicateSuggestions,
      archivedOperationalSuggestions: operationalSuggestionPersistence.archivedSuggestions,
      latestActivity: syncResult.movements[0]
        ? {
            title: syncResult.movements[0].title,
            date: syncResult.movements[0].date
          }
        : null,
      aiStatus: aiResult.status,
      aiSummary: aiResult.summary,
      aiBrief: aiResult.brief,
      aiBriefOperational: aiResult.operationalBrief,
      aiMessage: aiResult.message,
      newOperationalEvents: operationalEventPersistence.newEvents,
      duplicateOperationalEvents: operationalEventPersistence.duplicateEvents,
      autoResolvedOperationalEvents: operationalEventPersistence.autoResolvedEvents,
      logId
    });
    return;
  } catch (error) {
    const normalizedError = normalizeBrowserConnectorError(error);
    const finishedAt = new Date().toISOString();

    if (client && userId) {
      if (currentDocumentId) {
        await updateCaseDocument(client, currentDocumentId, {
          download_status: "error"
        });
      }

      if (integrationAccount?.id && shouldUpdateIntegrationOnError) {
        await updateIntegrationAccount(client, integrationAccount.id, {
          status: "error",
          last_error: normalizedError.message
        });
      }

      if (!shouldPersistSyncError) {
        sendJson(response, normalizedError.status ?? 500, toErrorPayload(normalizedError));
        return;
      }

      const logId =
        (await updateSyncLog(client, startedSyncLogId, {
          status: "failed",
          finished_at: finishedAt,
          items_read: 0,
          new_movements: 0,
          new_notifications: 0,
          new_documents: 0,
          error_message: normalizedError.message,
          raw_meta: {
            code: normalizedError.code,
            probableCause: normalizedError.probableCause,
            scope: normalizedError.scope,
            details: normalizedError.details,
            bulkSyncRunId
          }
        })) ??
        (await insertSyncLog(client, {
          owner_user_id: userId,
          tracked_case_id: trackedCaseId,
          provider: "sae",
          connector_mode: "browser",
          sync_scope: syncScope,
          status: "failed",
          started_at: startedAt,
          finished_at: finishedAt,
          items_read: 0,
          new_movements: 0,
          new_notifications: 0,
          new_documents: 0,
          error_message: normalizedError.message,
          raw_meta: {
            code: normalizedError.code,
            probableCause: normalizedError.probableCause,
            scope: normalizedError.scope,
            details: normalizedError.details,
            bulkSyncRunId
          }
        }));

      sendJson(response, normalizedError.status ?? 500, {
        ...toErrorPayload(normalizedError),
        logId
      });
      return;
    }

    sendJson(response, normalizedError.status ?? 500, toErrorPayload(normalizedError));
  }
});

server.listen(port, "127.0.0.1", () => {
  console.info(`[sae-browser-worker] escuchando en http://127.0.0.1:${port}`);
});
