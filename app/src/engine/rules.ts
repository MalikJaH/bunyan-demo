/** Zoning rule for one zone of one municipality. */
export interface RuleSource {
  /** Document name, e.g. the approved master plan or building regulations. */
  doc: string;
  /** Article / clause reference within the document. */
  article?: string;
  /** ISO date the rule took effect. */
  effectiveDate?: string;
  /** Engineer who checked the value against the source. */
  verifiedBy?: string;
  /** ISO date of verification. */
  verifiedAt?: string;
}

export interface ZoneRule {
  id: string;
  name: string;
  /** Minimum plot area, m². */
  minArea: number;
  /** Max building coverage, % of plot area. */
  coverage: number;
  maxFloors: number;
  /** Setbacks in metres. */
  setbackFront: number;
  setbackSide: number;
  setbackRear: number;
  /** Required parking spaces per apartment. */
  parkingPerUnit: number;
  source?: RuleSource;
}

/** A rule is only trusted once it names a source and someone verified it. */
export function isVerified(z: ZoneRule): boolean {
  return !!(z.source && z.source.doc.trim() && z.source.verifiedBy?.trim());
}

/**
 * PLACEHOLDER values carried over from the prototype. Not verified.
 * Replace with sourced Bethlehem values (MVP_PLAN.md, week 1 research track).
 */
export const PLACEHOLDER_ZONES: readonly ZoneRule[] = [
  { id: 'A', name: 'سكن أ', minArea: 1000, coverage: 36, maxFloors: 4, setbackFront: 5, setbackSide: 4, setbackRear: 4, parkingPerUnit: 1 },
  { id: 'B', name: 'سكن ب', minArea: 750, coverage: 40, maxFloors: 4, setbackFront: 4, setbackSide: 3, setbackRear: 3, parkingPerUnit: 1 },
  { id: 'C', name: 'سكن ج', minArea: 500, coverage: 48, maxFloors: 4, setbackFront: 3, setbackSide: 3, setbackRear: 3, parkingPerUnit: 1 },
];
