/** Bounded pairwise work; 5 × 4 findings still compare all 20 cross-source pairs. */
export const MAX_MULTI_SOURCE_RELATIONSHIP_PAIRS = 64;
export const MULTI_SOURCE_RELATIONSHIP_BATCH_SIZE = 12;

export interface RelationshipPairFinding {
  id: string;
  sourceId: string;
  title: string;
  description: string;
  proposedClassification: string;
  evidence: string | null;
  evidenceStatus: string;
  evidenceContext: string | null;
}

export interface MultiSourceRelationshipPair {
  pairId: string;
  findingIds: [string, string];
  findings: [RelationshipPairFinding, RelationshipPairFinding];
}

export class RelationshipPairLimitError extends Error {
  constructor(readonly pairCount: number, readonly maxPairs: number) {
    super("The multi-source relationship pair limit was exceeded.");
    this.name = "RelationshipPairLimitError";
  }
}

/**
 * Enumerates each cross-source unordered finding pair once, in stable input
 * order. Finding IDs and source IDs are copied from server-owned findings.
 */
export function generateMultiSourceRelationshipPairs(
  findings: readonly RelationshipPairFinding[],
  maxPairs = MAX_MULTI_SOURCE_RELATIONSHIP_PAIRS,
): MultiSourceRelationshipPair[] {
  const pairs: MultiSourceRelationshipPair[] = [];
  for (let leftIndex = 0; leftIndex < findings.length; leftIndex += 1) {
    const left = findings[leftIndex]!;
    for (let rightIndex = leftIndex + 1; rightIndex < findings.length; rightIndex += 1) {
      const right = findings[rightIndex]!;
      if (left.sourceId === right.sourceId) continue;
      if (pairs.length >= maxPairs) throw new RelationshipPairLimitError(pairs.length + 1, maxPairs);
      const pairNumber = pairs.length + 1;
      pairs.push({
        pairId: `pair-${String(pairNumber).padStart(3, "0")}`,
        findingIds: [left.id, right.id],
        findings: [left, right],
      });
    }
  }
  return pairs;
}

export function chunkMultiSourceRelationshipPairs(
  pairs: readonly MultiSourceRelationshipPair[],
  batchSize = MULTI_SOURCE_RELATIONSHIP_BATCH_SIZE,
): MultiSourceRelationshipPair[][] {
  if (!Number.isInteger(batchSize) || batchSize < 1) throw new RangeError("Relationship batch size must be a positive integer.");
  const batches: MultiSourceRelationshipPair[][] = [];
  for (let index = 0; index < pairs.length; index += batchSize) {
    batches.push(pairs.slice(index, index + batchSize));
  }
  return batches;
}
