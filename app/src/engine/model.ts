import { area, isConvex, isSimple, reversedEdgeIndex, signedArea, type Pt } from './geometry';
import { footprintOf, offsetInward, regionArea, type Region } from './offset';
import type { ZoneRule } from './rules';

export const FLOOR_HEIGHT_M = 3.2;
export const PARKING_SPACE_M2 = 25;

export interface Finance {
  /** Construction cost per m² of gross floor area (ILS). */
  costPerM2: number;
  /** Sale price per sellable m² (ILS). */
  pricePerM2: number;
  /** Sellable / gross floor area, %. */
  efficiencyPct: number;
  /** Land price per m² of plot (ILS). */
  landPerM2: number;
  /** Permit & syndicate fees per m² of GFA (ILS). */
  permitPerM2: number;
  /** Design & supervision fees, % of construction cost. */
  engineeringPct: number;
  /** Contingency, % of construction cost. */
  contingencyPct: number;
  /**
   * Cost per m² of parking area (basement / structured), PARKING_SPACE_M2 per space.
   * 0 = parking not costed. Engineering and contingency % also apply to it.
   */
  parkingCostPerM2: number;
}

export interface StudyInput {
  /** Plot boundary vertices (any winding). */
  pts: Pt[];
  /** street[i] = edge pts[i] -> pts[i+1] fronts a street. */
  street: boolean[];
  /**
   * Optional manual role per edge (input order); null/undefined = automatic.
   * Engineers use this for corner plots or when the auto front/side/rear guess is wrong.
   */
  roleOverride?: (EdgeRole | null | undefined)[];
  zone: ZoneRule;
  /** Floors requested by the user (capped at zone.maxFloors). */
  floors: number;
  /** Average apartment size, m². */
  aptSize: number;
  finance: Finance;
}

export type EdgeRole = 'front' | 'side' | 'rear';
/** Which constraint limits the floor plate. */
export type Governs = 'coverage' | 'setbacks' | 'none';

export interface StudyResult {
  landArea: number;
  /** Buildable envelope inside setbacks; may be several pieces on irregular plots. */
  envelope: Region;
  envelopeArea: number;
  coverageArea: number;
  floorArea: number;
  governs: Governs;
  /** Indicative footprint of floorArea m², a uniform inset of the envelope. */
  footprint: Region;
  requestedFloors: number;
  floors: number;
  heightM: number;
  gfa: number;
  sellable: number;
  aptsPerFloor: number;
  apartments: number;
  parking: number;
  hasStreet: boolean;
  isConvex: boolean;
  /** False when the outline crosses itself or has zero-length edges (results unreliable). */
  isSimple: boolean;
  /** Per-edge values in the input's edge order. */
  edgeRoles: EdgeRole[];
  /** True where the role came from roleOverride. */
  edgeRoleManual: boolean[];
  edgeSetbacks: number[];
  edgeLengths: number[];
  costs: { construction: number; parking: number; parkingArea: number; land: number; permits: number; engineering: number; contingency: number; total: number };
  revenue: number;
  /** Revenue minus construction only. */
  surplus: number;
  profit: number;
  margin: number;
  roi: number;
  /** Sale price per m² at which profit is zero. */
  breakevenPerM2: number;
}

/** Edge whose outward normal points more than ~45° away from the street side counts as rear. */
const REAR_DOT_THRESHOLD = -0.7;

export function runStudy(input: StudyInput): StudyResult {
  const { zone: z, finance: f } = input;
  const n = input.pts.length;
  if (n < 3) throw new Error('Plot needs at least 3 vertices');

  // Work on a CCW copy; map[i] = input edge index of local edge i.
  let P: Pt[] = input.pts.map(p => [p[0], p[1]]);
  let map = [...Array(n).keys()];
  if (signedArea(P) < 0) {
    P = P.reverse();
    map = P.map((_, j) => reversedEdgeIndex(n, j));
  }
  const landArea = area(P);

  const outs: Pt[] = [], ins: Pt[] = [], lens: number[] = [];
  for (let i = 0; i < n; i++) {
    const a = P[i], b = P[(i + 1) % n];
    const dx = b[0] - a[0], dy = b[1] - a[1], L = Math.hypot(dx, dy) || 1;
    lens.push(L);
    outs.push([dy / L, -dx / L]);
    ins.push([-dy / L, dx / L]);
  }

  // Street direction = length-weighted sum of street edges' outward normals.
  let F: Pt = [0, 0];
  let hasStreet = false;
  for (let i = 0; i < n; i++) {
    if (input.street[map[i]]) {
      F = [F[0] + outs[i][0] * lens[i], F[1] + outs[i][1] * lens[i]];
      hasStreet = true;
    }
  }
  const FL = Math.hypot(F[0], F[1]) || 1;
  F = [F[0] / FL, F[1] / FL];

  const roleLocal: EdgeRole[] = [], sbLocal: number[] = [];
  for (let i = 0; i < n; i++) {
    let r: EdgeRole;
    const manual = input.roleOverride?.[map[i]];
    if (manual) r = manual;
    else if (input.street[map[i]]) r = 'front';
    else if (hasStreet && outs[i][0] * F[0] + outs[i][1] * F[1] < REAR_DOT_THRESHOLD) r = 'rear';
    else r = 'side';
    roleLocal.push(r);
    sbLocal.push(r === 'front' ? z.setbackFront : r === 'rear' ? z.setbackRear : z.setbackSide);
  }

  const envelope = offsetInward(P, sbLocal);
  const envelopeArea = regionArea(envelope);

  const coverageArea = (landArea * z.coverage) / 100;
  const floorArea = Math.min(coverageArea, envelopeArea);
  const governs: Governs = envelopeArea <= 0 ? 'none' : coverageArea <= envelopeArea ? 'coverage' : 'setbacks';
  const footprint = footprintOf(envelope, floorArea);

  const requestedFloors = Math.trunc(input.floors);
  const floors = Math.max(1, Math.min(requestedFloors, z.maxFloors));
  const eff = f.efficiencyPct / 100;
  const gfa = floorArea * floors;
  const sellable = gfa * eff;
  const aptsPerFloor = Math.max(0, Math.floor((floorArea * eff) / Math.max(30, input.aptSize)));
  const apartments = aptsPerFloor * floors;
  const parking = Math.ceil(apartments * z.parkingPerUnit);

  const construction = gfa * f.costPerM2;
  const parkingArea = parking * PARKING_SPACE_M2;
  const parkingCost = parkingArea * (f.parkingCostPerM2 ?? 0);
  const works = construction + parkingCost;
  const land = landArea * f.landPerM2;
  const permits = gfa * f.permitPerM2;
  const engineering = (works * f.engineeringPct) / 100;
  const contingency = (works * f.contingencyPct) / 100;
  const total = works + land + permits + engineering + contingency;
  const revenue = sellable * f.pricePerM2;
  const profit = revenue - total;

  const edgeRoles: EdgeRole[] = Array(n), edgeSetbacks: number[] = Array(n), edgeLengths: number[] = Array(n);
  const edgeRoleManual = input.pts.map((_, i) => !!input.roleOverride?.[i]);
  for (let i = 0; i < n; i++) {
    edgeRoles[map[i]] = roleLocal[i];
    edgeSetbacks[map[i]] = sbLocal[i];
    edgeLengths[map[i]] = lens[i];
  }

  return {
    landArea, envelope, envelopeArea, coverageArea, floorArea, governs, footprint,
    requestedFloors, floors, heightM: floors * FLOOR_HEIGHT_M, gfa, sellable, aptsPerFloor, apartments, parking,
    hasStreet, isConvex: isConvex(P), isSimple: isSimple(P), edgeRoles, edgeRoleManual, edgeSetbacks, edgeLengths,
    costs: { construction, parking: parkingCost, parkingArea, land, permits, engineering, contingency, total },
    revenue, surplus: revenue - construction, profit,
    margin: revenue > 0 ? profit / revenue : 0,
    roi: total > 0 ? profit / total : 0,
    breakevenPerM2: sellable > 0 ? total / sellable : 0,
  };
}
