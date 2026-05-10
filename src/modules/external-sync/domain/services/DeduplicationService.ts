import type { DeduplicatedCaseBundle, NormalizedCaseBundle, NormalizedDocument, NormalizedMovement, NormalizedNotification } from "../models/NormalizedModels";

interface ExistingFingerprints {
  movements: Iterable<string>;
  notifications: Iterable<string>;
  documents: Iterable<string>;
}

function partitionByFingerprint<T extends { fingerprint: string }>(
  items: T[],
  fingerprints: Iterable<string>
) {
  const existingSet = new Set(fingerprints);
  const fresh: T[] = [];
  const duplicates: T[] = [];

  items.forEach((item) => {
    if (existingSet.has(item.fingerprint)) {
      duplicates.push(item);
      return;
    }

    fresh.push(item);
  });

  return { fresh, duplicates };
}

export class DeduplicationService {
  deduplicate(
    normalized: NormalizedCaseBundle,
    existing: ExistingFingerprints
  ): DeduplicatedCaseBundle {
    const movements = partitionByFingerprint<NormalizedMovement>(
      normalized.movements,
      existing.movements
    );
    const notifications = partitionByFingerprint<NormalizedNotification>(
      normalized.notifications,
      existing.notifications
    );
    const documents = partitionByFingerprint<NormalizedDocument>(
      normalized.documents,
      existing.documents
    );

    return {
      caseData: normalized.caseData,
      newMovements: movements.fresh,
      duplicateMovements: movements.duplicates,
      newNotifications: notifications.fresh,
      duplicateNotifications: notifications.duplicates,
      newDocuments: documents.fresh,
      duplicateDocuments: documents.duplicates
    };
  }
}
