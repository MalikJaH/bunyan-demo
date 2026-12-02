import { area, normalizeCCW, type Pt } from './geometry';

/**
 * Minimal ASCII DXF reader: returns the largest closed LWPOLYLINE / POLYLINE
 * (by area) as raw vertices, or null if none has 3+ vertices.
 */
export function largestPolygon(txt: string): Pt[] | null {
  const L = txt.split(/\r?\n/);
  const polys: Pt[][] = [];
  let cur: Pt[] | null = null;
  let mode: 'lw' | 'pl' | null = null;
  let inVertex = false;
  let px: number | null = null;

  for (let i = 0; i + 1 < L.length; i += 2) {
    const code = L[i].trim(), val = L[i + 1].trim();
    if (code === '0') {
      if (val === 'LWPOLYLINE') { cur = []; polys.push(cur); mode = 'lw'; }
      else if (val === 'POLYLINE') { cur = []; polys.push(cur); mode = 'pl'; inVertex = false; }
      else if (val === 'VERTEX' && mode === 'pl') { inVertex = true; }
      else { mode = null; cur = null; }
      px = null;
      continue;
    }
    if (!cur || (mode === 'pl' && !inVertex)) continue;
    if (code === '10') px = parseFloat(val);
    else if (code === '20' && px !== null) { cur.push([px, parseFloat(val)]); px = null; }
  }

  let best: Pt[] | null = null, bestArea = 0;
  for (const p of polys) {
    if (p.length > 2) {
      const f = p[0], l = p[p.length - 1];
      if (Math.hypot(f[0] - l[0], f[1] - l[1]) < 1e-6) p.pop();
    }
    if (p.length >= 3) {
      const a = area(p);
      if (a > bestArea) { bestArea = a; best = p; }
    }
  }
  return best;
}

export interface DxfImport {
  pts: Pt[];
  street: boolean[];
  /** True when coordinates looked like millimetres and were divided by 1000. */
  convertedFromMm: boolean;
}

/** Plots above this area (m²) are assumed to be drawn in millimetres. */
const MM_AREA_THRESHOLD = 1e6;

/**
 * Read a DXF plot boundary: translate to origin, round to cm, orient CCW and
 * guess the street as the lowest edge (user should confirm).
 */
export function importDXF(txt: string): DxfImport | null {
  let p = largestPolygon(txt);
  if (!p) return null;
  let convertedFromMm = false;
  if (area(p) > MM_AREA_THRESHOLD) {
    p = p.map(q => [q[0] / 1000, q[1] / 1000] as Pt);
    convertedFromMm = true;
  }
  const mx = Math.min(...p.map(q => q[0])), my = Math.min(...p.map(q => q[1]));
  const rounded = p.map(q => [Math.round((q[0] - mx) * 100) / 100, Math.round((q[1] - my) * 100) / 100] as Pt);
  const { pts } = normalizeCCW(rounded, rounded.map(() => false));

  const n = pts.length;
  let lowest = 0, lowestY = Infinity;
  for (let i = 0; i < n; i++) {
    const m = (pts[i][1] + pts[(i + 1) % n][1]) / 2;
    if (m < lowestY) { lowestY = m; lowest = i; }
  }
  const street = pts.map((_, i) => i === lowest);
  return { pts, street, convertedFromMm };
}
