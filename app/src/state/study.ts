import { normalizeCCW, type DxfImport, type EdgeRole, type Finance, type Pt } from '../engine';
import type { NewProject, ProjectPatch, ProjectRecord } from '../data';

/** Everything the user edits in one plot study (the editable part of a ProjectRecord). */
export interface StudyState {
  name: string;
  pts: Pt[];
  street: boolean[];
  /** Manual edge role per edge; null = automatic. */
  roleOverride: (EdgeRole | null)[];
  zoneId: string;
  floors: number;
  aptSize: number;
  municipality: string;
  basin: string;
  parcel: string;
  finance: Finance;
}

export const DEFAULT_STUDY: StudyState = {
  name: 'دراسة جديدة',
  pts: [[0, 0], [31.3, 0], [30.3, 25], [1, 24.5]],
  street: [true, false, false, false],
  roleOverride: [null, null, null, null],
  zoneId: 'B',
  floors: 4,
  aptSize: 125,
  municipality: 'bethlehem',
  basin: '',
  parcel: '',
  finance: { costPerM2: 1800, pricePerM2: 3000, efficiencyPct: 85, landPerM2: 600, permitPerM2: 50, engineeringPct: 4, contingencyPct: 5, parkingCostPerM2: 1500 },
};

export type Action =
  | { type: 'movePt'; i: number; p: Pt }
  | { type: 'commitShape' }
  | { type: 'setCoord'; i: number; axis: 0 | 1; v: number }
  | { type: 'toggleStreet'; i: number }
  | { type: 'setStreet'; i: number; v: boolean }
  | { type: 'setRole'; i: number; role: EdgeRole | null }
  | { type: 'deleteVertex'; i: number }
  /** Insert a corner on edge `edge` at `p` (default: midpoint of the longest edge). */
  | { type: 'addVertex'; edge?: number; p?: Pt }
  | { type: 'applyRect'; w: number; d: number }
  | { type: 'importDxf'; data: DxfImport }
  | { type: 'set'; patch: Partial<Pick<StudyState, 'name' | 'zoneId' | 'floors' | 'aptSize' | 'basin' | 'parcel'>> }
  | { type: 'setFinance'; key: keyof Finance; v: number };

/** Re-orient CCW, carrying the per-edge street and role flags with their edges. */
function normalize(s: StudyState): StudyState {
  const flags = s.street.map((st, i) => ({ st, r: s.roleOverride[i] ?? null }));
  const { pts, edgeFlags } = normalizeCCW(s.pts, flags);
  return { ...s, pts, street: edgeFlags.map(f => f.st), roleOverride: edgeFlags.map(f => f.r) };
}

const round = (v: number, k: number) => Math.round(v * k) / k;

export function reducer(s: StudyState, a: Action): StudyState {
  switch (a.type) {
    case 'movePt': {
      const pts = s.pts.slice();
      pts[a.i] = [round(a.p[0], 10), round(a.p[1], 10)];
      return { ...s, pts };
    }
    case 'commitShape':
      return normalize(s);
    case 'setCoord': {
      const pts = s.pts.map(p => [p[0], p[1]] as Pt);
      pts[a.i][a.axis] = a.v;
      return normalize({ ...s, pts });
    }
    case 'toggleStreet':
      return { ...s, street: s.street.map((v, i) => (i === a.i ? !v : v)) };
    case 'setStreet':
      return { ...s, street: s.street.map((v, i) => (i === a.i ? a.v : v)) };
    case 'setRole':
      return { ...s, roleOverride: s.roleOverride.map((v, i) => (i === a.i ? a.role : v)) };
    case 'deleteVertex': {
      if (s.pts.length <= 3) return s;
      const drop = <T,>(arr: T[]) => arr.filter((_, i) => i !== a.i);
      return normalize({ ...s, pts: drop(s.pts), street: drop(s.street), roleOverride: drop(s.roleOverride) });
    }
    case 'addVertex': {
      // split an edge (given, or the longest) — both halves keep its street/role flags
      const n = s.pts.length;
      let bi = 0, bl = 0;
      if (a.edge !== undefined && a.edge >= 0 && a.edge < n) bi = a.edge;
      else for (let i = 0; i < n; i++) {
        const p = s.pts[i], q = s.pts[(i + 1) % n], l = Math.hypot(q[0] - p[0], q[1] - p[1]);
        if (l > bl) { bl = l; bi = i; }
      }
      const p = s.pts[bi], q = s.pts[(bi + 1) % n];
      const at: Pt = a.p ?? [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2];
      const ins = <T,>(arr: T[], v: T) => [...arr.slice(0, bi + 1), v, ...arr.slice(bi + 1)];
      return {
        ...s,
        pts: ins(s.pts, [round(at[0], 10), round(at[1], 10)] as Pt),
        street: ins(s.street, s.street[bi]),
        roleOverride: ins(s.roleOverride, s.roleOverride[bi]),
      };
    }
    case 'applyRect':
      if (!(a.w > 0 && a.d > 0)) return s;
      return { ...s, pts: [[0, 0], [a.w, 0], [a.w, a.d], [0, a.d]], street: [true, false, false, false], roleOverride: [null, null, null, null] };
    case 'importDxf':
      return { ...s, pts: a.data.pts, street: a.data.street, roleOverride: a.data.pts.map(() => null) };
    case 'set':
      return { ...s, ...a.patch };
    case 'setFinance':
      return { ...s, finance: { ...s.finance, [a.key]: a.v } };
  }
}

export function studyFromProject(p: ProjectRecord): StudyState {
  const n = p.pts.length;
  const fit = <T,>(arr: T[] | undefined, fill: T) => Array.from({ length: n }, (_, i) => arr?.[i] ?? fill);
  return normalize({
    name: p.name,
    pts: p.pts,
    street: fit(p.street, false),
    roleOverride: fit(p.roleOverride, null),
    zoneId: p.zoneCode,
    floors: p.floors,
    aptSize: p.aptSize,
    municipality: p.municipalityId,
    basin: p.basin,
    parcel: p.parcel,
    // studies saved before parking was costed keep 0 so their results don't change silently
    finance: { ...DEFAULT_STUDY.finance, parkingCostPerM2: 0, ...(p.finance as Partial<Finance>) },
  });
}

export function studyToPatch(s: StudyState): ProjectPatch {
  return {
    name: s.name, pts: s.pts, street: s.street, roleOverride: s.roleOverride, zoneCode: s.zoneId,
    floors: s.floors, aptSize: s.aptSize, municipalityId: s.municipality, basin: s.basin, parcel: s.parcel, finance: s.finance,
  };
}

/** A new study, using the office's default assumptions when set. */
export function newProject(financeDefaults: Finance | null, name = DEFAULT_STUDY.name): NewProject {
  const s = { ...DEFAULT_STUDY, name, finance: { ...DEFAULT_STUDY.finance, ...(financeDefaults ?? {}) } };
  return { ...(studyToPatch(s) as Required<ProjectPatch>), zoneSnapshot: null, dxfPath: null };
}
