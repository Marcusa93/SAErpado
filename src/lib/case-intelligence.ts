import { generateOperationalBrief } from "@/lib/ai-brief-operational";
import { deriveCaseOperationalSummary } from "@/lib/case-operational";
import { getLatestChronologyItem } from "@/lib/case-chronology";
import { matchesFocusMovement } from "@/lib/focus-movement";
import { classifyMovementForOperations } from "@/lib/movement-classification";
import { generateTaskTemplateFromMovementClassification } from "@/lib/task-template-suggestions";
import { deriveCaseDateIntegrityAlerts } from "@/modules/cases/lib/deriveCaseDateIntegrityAlerts";
import { buildCaseTimelineViewModel } from "@/modules/cases/lib/buildCaseTimelineViewModel";
import {
  classifyMovementsForOperationalState,
  deriveCaseOperationalState
} from "@/modules/cases/lib/deriveCaseOperationalState";
import { enrichCaseOperationalState } from "@/modules/cases/lib/enrichCaseOperationalState";
import type {
  CaseAiBrief,
  CaseAiBriefOperational,
  CaseDateIntegrityAlert,
  CaseDocument,
  CaseLatestActivity,
  CaseMovement,
  CaseNotification,
  CaseOperationalState,
  TrackedCase
} from "@/types/domain";

interface DeriveTrackedCaseIntelligenceInput {
  trackedCase: TrackedCase;
  movements: CaseMovement[];
  notifications?: CaseNotification[];
  documents?: CaseDocument[];
}

interface DerivedTrackedCaseIntelligenceSummary {
  interpretedProceduralStatus: string;
  latestRelevantMovement?: CaseLatestActivity;
}

export interface DerivedTrackedCaseIntelligence {
  metadata: Record<string, unknown>;
  aiBrief?: CaseAiBrief;
  aiBriefOperational?: CaseAiBriefOperational;
  caseOperationalState: CaseOperationalState;
  dateIntegrityAlerts: CaseDateIntegrityAlert[];
  summary: DerivedTrackedCaseIntelligenceSummary;
}

function reconcileCaseAiBrief(input: {
  trackedCase: TrackedCase;
  latestMovement?: CaseMovement;
  latestMovementHasDocuments: boolean;
}) {
  const { trackedCase, latestMovement, latestMovementHasDocuments } = input;
  const { aiBrief } = trackedCase;

  if (!aiBrief || !latestMovement) {
    return aiBrief;
  }

  if (matchesFocusMovement(latestMovement, aiBrief)) {
    return aiBrief;
  }

  const nextBrief = {
    ...aiBrief,
    focusMovementTitle: latestMovement.title,
    focusMovementDate: latestMovement.movementDate,
    focusMovementSummary: latestMovement.body ?? aiBrief.focusMovementSummary,
    focusMovementHasDocuments: latestMovementHasDocuments
  };
  const classification = classifyMovementForOperations(
    {
      title: latestMovement.title,
      body: latestMovement.body,
      movementType: latestMovement.movementType
    },
    nextBrief
  );

  return {
    ...nextBrief,
    movementType: classification.movementType,
    movementCategory: classification.movementCategory,
    movementIntent: classification.movementIntent,
    suggestedWorkflow: classification.suggestedWorkflow
  } satisfies CaseAiBrief;
}

export function deriveTrackedCaseIntelligence({
  trackedCase,
  movements,
  notifications = [],
  documents = []
}: DeriveTrackedCaseIntelligenceInput): DerivedTrackedCaseIntelligence {
  const latestMovement = getLatestChronologyItem(movements);
  const latestMovementHasDocuments = latestMovement
    ? documents.some((document) => document.relatedMovementId === latestMovement.id)
    : false;
  const aiBrief = reconcileCaseAiBrief({
    trackedCase,
    latestMovement,
    latestMovementHasDocuments
  });
  const aiBriefOperational = aiBrief
    ? generateOperationalBrief(aiBrief, {
        title: latestMovement?.title,
        date: latestMovement?.movementDate,
        body: latestMovement?.body,
        movementType: latestMovement?.movementType
      })
    : trackedCase.aiBriefOperational;
  const timelineViewModel = buildCaseTimelineViewModel({
    movements,
    notifications,
    documents,
    aiBrief
  });
  const classifiedMovements = classifyMovementsForOperationalState({
    movements,
    timelineViewModel
  });
  const baseOperationalState = deriveCaseOperationalState({
    timelineViewModel,
    aiBrief,
    latestMovement,
    classifiedMovements
  });
  const sourceMovementId =
    baseOperationalState.nextStep.sourceMovementId ?? baseOperationalState.focusMovementId;
  const sourceMovement = sourceMovementId
    ? movements.find((movement) => movement.id === sourceMovementId)
    : latestMovement;
  const [taskTemplate] = generateTaskTemplateFromMovementClassification({
    latestMovement: sourceMovement
      ? {
          id: sourceMovement.id,
          title: sourceMovement.title,
          body: sourceMovement.body,
          movementType: sourceMovement.movementType,
          movementDate: sourceMovement.movementDate
        }
      : undefined,
    aiBrief,
    aiBriefOperational,
    trackedCase,
    relatedMovementId: sourceMovementId
  });
  const caseOperationalState = enrichCaseOperationalState({
    state: baseOperationalState,
    trackedCase,
    generatedAt: aiBrief?.generatedAt,
    classifiedMovements,
    taskTemplate
  });
  const dateIntegrityAlerts = deriveCaseDateIntegrityAlerts({
    movements,
    notifications,
    aiBrief
  });
  const summary = deriveCaseOperationalSummary(movements, trackedCase.proceduralStatus);

  return {
    metadata: {
      ...trackedCase.metadata,
      caseOperationalState
    },
    aiBrief,
    aiBriefOperational,
    caseOperationalState,
    dateIntegrityAlerts,
    summary
  };
}
