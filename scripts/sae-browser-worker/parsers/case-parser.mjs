function isRecord(value) {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

function safeText(value) {
  return typeof value === "string" && value.trim() ? value.trim() : undefined;
}

function compactWhitespace(value) {
  return String(value ?? "")
    .replace(/\r/g, "")
    .replace(/[ \t]+/g, " ")
    .replace(/\n{2,}/g, "\n")
    .trim();
}

function parseSaeDate(value) {
  if (typeof value !== "string" || !value.trim()) {
    return null;
  }

  const normalized = value.trim();
  const match = normalized.match(
    /^(\d{1,2})\/(\d{1,2})\/(\d{2,4})(?:\s*(?:-|T)?\s*(\d{1,2}):(\d{2})(?::(\d{2}))?)?$/
  );

  if (match) {
    const [, day, month, year, hour, minute = "00", second = "00"] = match;
    const normalizedYear = year.length === 2 ? `20${year}` : year;
    const date = hour
      ? new Date(
          Number(normalizedYear),
          Number(month) - 1,
          Number(day),
          Number(hour),
          Number(minute),
          Number(second),
          0
        )
      : new Date(
          Number(normalizedYear),
          Number(month) - 1,
          Number(day),
          12,
          0,
          0,
          0
        );

    if (Number.isNaN(date.getTime())) {
      return null;
    }

    return date.toISOString();
  }

  if (normalized.includes("/")) {
    return null;
  }

  const isoCandidate = new Date(normalized);
  return Number.isNaN(isoCandidate.getTime()) ? null : isoCandidate.toISOString();
}

function extractEmbeddedSaeDate(value) {
  if (typeof value !== "string" || !value.trim()) {
    return null;
  }

  const match = value.match(
    /(\d{1,2}\/\d{1,2}\/\d{2,4}(?:\s*(?:-|T)?\s*\d{1,2}:\d{2}(?::\d{2})?)?)/
  );
  return match?.[1] ? parseSaeDate(match[1]) : null;
}

function readFirst(...values) {
  for (const value of values) {
    const normalized = safeText(value);

    if (normalized) {
      return normalized;
    }
  }

  return undefined;
}

function extractLabeledValue(bodyText, labels) {
  const normalizedBody = compactWhitespace(bodyText);

  for (const label of labels) {
    const escapedLabel = label.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const regex = new RegExp(`${escapedLabel}\\s*:?\\s*([^\\n]+)`, "i");
    const match = normalizedBody.match(regex);

    if (match?.[1]) {
      return compactWhitespace(match[1]);
    }
  }

  return undefined;
}

function parseExternalCaseIdFromUrl(pageUrl) {
  const normalizedUrl = safeText(pageUrl);

  if (!normalizedUrl) {
    return undefined;
  }

  const match = normalizedUrl.match(/expediente\/(\d+)|proceeding=(\d+)/i);
  const candidate = match?.[1] ?? match?.[2];

  return safeText(candidate);
}

async function collectPageText(page) {
  try {
    return compactWhitespace(await page.locator("body").innerText());
  } catch {
    return "";
  }
}

async function collectVisibleTables(page) {
  try {
    return await page.locator("table").evaluateAll((tables) =>
      tables.slice(0, 6).map((table, index) => ({
        index,
        text: (table.textContent || "").replace(/\s+/g, " ").trim().slice(0, 2000)
      }))
    );
  } catch {
    return [];
  }
}

async function collectVisibleSectionTitles(page) {
  try {
    return await page
      .locator("h1, h2, h3, h4, [role=\"heading\"], .card-header, .panel-title")
      .evaluateAll((nodes) =>
        nodes
          .map((node) => (node.textContent || "").replace(/\s+/g, " ").trim())
          .filter(Boolean)
          .slice(0, 20)
      );
  } catch {
    return [];
  }
}

async function expandSectionIfPresent(page, pattern) {
  const candidateSelectors = [
    "button",
    "[role=\"button\"]",
    "summary",
    ".accordion-button",
    ".dropdown-toggle",
    ".card-header"
  ];

  for (const selector of candidateSelectors) {
    const elements = await page.locator(selector).all().catch(() => []);

    for (const element of elements.slice(0, 20)) {
      const text = await element.innerText().catch(() => "");

      if (!pattern.test(text)) {
        continue;
      }

      try {
        await element.click({ timeout: 1_500 });
        await page.waitForTimeout(300);
      } catch {
        continue;
      }
    }
  }
}

export async function prepareCaseDetailView(page) {
  await page.waitForLoadState("domcontentloaded");
  await page.waitForTimeout(700);
  await expandSectionIfPresent(page, /movimientos|actuaciones|historial/i);
  await expandSectionIfPresent(page, /partes|intervinientes/i);
}

function buildCaseCaption(proceeding, fallbackCaption, bodyText) {
  const actor = safeText(proceeding?.acto);
  const defendant = safeText(proceeding?.dema);
  const subject = safeText(proceeding?.tipo_proceso);

  if (actor && defendant && subject) {
    return `${actor} C/ ${defendant} S/ ${subject}`;
  }

  if (fallbackCaption) {
    return fallbackCaption;
  }

  const candidateLine = String(bodyText ?? "")
    .split("\n")
    .map((line) => line.trim())
    .find((line) => line.includes(" C/ ") || line.includes(" S/ "));

  return candidateLine || "Expediente SAE";
}

export async function parseCaseHeader(page, { input, proceeding, bodyText }) {
  const pageText = bodyText || (await collectPageText(page));
  const normalizedProceeding = isRecord(proceeding) ? proceeding : {};
  const pageUrl = page.url();

  return {
    externalCaseId: readFirst(
      input.externalCaseId,
      normalizedProceeding.procid != null ? String(normalizedProceeding.procid) : undefined,
      parseExternalCaseIdFromUrl(pageUrl),
      extractLabeledValue(pageText, ["ID", "ID expediente", "Expediente ID"])
    ),
    caseNumber: readFirst(
      input.caseNumber,
      normalizedProceeding.nro_expediente,
      extractLabeledValue(pageText, ["Expediente", "Número de expediente", "Nro expediente"])
    ),
    caption: buildCaseCaption(normalizedProceeding, input.caption, pageText),
    court: readFirst(
      normalizedProceeding?.juzgado?.dscr,
      normalizedProceeding?.juzgado,
      input.court,
      extractLabeledValue(pageText, ["Juzgado", "Tribunal", "Oficina"])
    ),
    jurisdiction: readFirst(
      normalizedProceeding?.jurisdiction_description,
      normalizedProceeding?.jurisdiction,
      input.jurisdiction,
      extractLabeledValue(pageText, ["Jurisdicción", "Fuero"])
    )
  };
}

export async function parseCaseMetadata(page, { proceeding, bodyText }) {
  const pageText = bodyText || (await collectPageText(page));
  const normalizedProceeding = isRecord(proceeding) ? proceeding : {};

  return {
    subjectMatter: readFirst(
      normalizedProceeding.tipo_proceso,
      extractLabeledValue(pageText, ["Materia", "Tipo de proceso", "Proceso"])
    ),
    instanceLevel: readFirst(
      normalizedProceeding.instancia,
      extractLabeledValue(pageText, ["Instancia", "Nivel de instancia"])
    ),
    proceduralStatus: readFirst(
      normalizedProceeding.ultimo_tramite,
      extractLabeledValue(pageText, ["Estado", "Estado procesal", "Último trámite"])
    )
  };
}

export async function parseCaseParties(page, { proceeding, bodyText }) {
  const pageText = bodyText || (await collectPageText(page));
  const normalizedProceeding = isRecord(proceeding) ? proceeding : {};
  const parties = [
    {
      role: "actor",
      name: readFirst(
        normalizedProceeding.acto,
        extractLabeledValue(pageText, ["Actor", "Parte actora", "Demandante"])
      )
    },
    {
      role: "demandado",
      name: readFirst(
        normalizedProceeding.dema,
        extractLabeledValue(pageText, ["Demandado", "Parte demandada", "Accionado"])
      )
    }
  ]
    .filter((party) => party.name)
    .map((party) => ({
      role: party.role,
      name: party.name
    }));

  if (parties.length) {
    return parties;
  }

  const partiesBlock = extractLabeledValue(pageText, ["Partes", "Intervinientes"]);

  if (!partiesBlock) {
    return [];
  }

  return partiesBlock
    .split(/ · | \| | ; /)
    .map((entry) => compactWhitespace(entry))
    .filter(Boolean)
    .slice(0, 6)
    .map((entry) => ({
      name: entry
    }));
}

export async function parseCaseMovements(page, { stories, limit = 10 }) {
  const sortedStories = [...stories].sort((left, right) => {
    const leftTime =
      parseSaeDate(left.fechaDeposito) ??
      parseSaeDate(left.fecha) ??
      extractEmbeddedSaeDate(left.dscr) ??
      "";
    const rightTime =
      parseSaeDate(right.fechaDeposito) ??
      parseSaeDate(right.fecha) ??
      extractEmbeddedSaeDate(right.dscr) ??
      "";

    return new Date(rightTime).getTime() - new Date(leftTime).getTime();
  });

  return sortedStories.slice(0, limit).map((story, index) => ({
    externalId: readFirst(story.histid != null ? String(story.histid) : undefined, `story-${index}`),
    date:
      parseSaeDate(story.fechaDeposito) ??
      parseSaeDate(story.fecha) ??
      extractEmbeddedSaeDate(story.dscr) ??
      undefined,
    title: readFirst(story.dscr, "Actuación SAE"),
    body: readFirst(
      story.texto,
      safeText(story.fechaDeposito)
        ? `Depositado en casillero virtual el ${story.fechaDeposito}.`
        : undefined
    ),
    hasDocuments:
      (Array.isArray(story.archivos) && story.archivos.length > 0) ||
      (Array.isArray(story.vinculos) && story.vinculos.length > 0)
  }));
}

export async function buildCaseRawSnapshot(page, { proceeding, stories, bodyText }) {
  return {
    pageUrl: page.url(),
    pageTextExcerpt: compactWhitespace(bodyText).slice(0, 4000),
    sectionTitles: await collectVisibleSectionTitles(page),
    tables: await collectVisibleTables(page),
    proceeding: isRecord(proceeding) ? proceeding : null,
    movementSample: stories.slice(0, 10),
    movementCount: stories.length
  };
}

export async function parseCaseDetail(page, { input, proceeding, stories, bodyText }) {
  const header = await parseCaseHeader(page, {
    input,
    proceeding,
    bodyText
  });
  const metadata = await parseCaseMetadata(page, {
    proceeding,
    bodyText
  });
  const parties = await parseCaseParties(page, {
    proceeding,
    bodyText
  });
  const movements = await parseCaseMovements(page, {
    stories,
    limit: 10
  });
  const rawSnapshot = await buildCaseRawSnapshot(page, {
    proceeding,
    stories,
    bodyText
  });

  return {
    ...header,
    ...metadata,
    parties,
    movements,
    rawSnapshot,
    rawPayload: rawSnapshot
  };
}
