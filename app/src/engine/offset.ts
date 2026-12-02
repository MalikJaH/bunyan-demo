import polygonClipping, { type MultiPolygon, type Polygon } from 'polygon-clipping';
import { area, clipHalfPlane, isConvex, signedArea, type Pt } from './geometry';

/** A region made of one or more separate polygons (outer rings, CCW, not closed). */
export type Region = Pt[][];

/** At reflex corners, miter points further than this × setback are bevelled. */
const MITER_LIMIT = 3;
const EPS = 1e-9;

export const regionArea = (r: Region) => r.reduce((s, p) => s + area(p), 0);

function inwardNormals(P: readonly Pt[]) {
  const n = P.length, ins: Pt[] = [], dirs: Pt[] = [];
  for (let i = 0; i < n; i++) {
    const a = P[i], b = P[(i + 1) % n], dx = b[0] - a[0], dy = b[1] - a[1], L = Math.hypot(dx, dy) || 1;
    dirs.push([dx / L, dy / L]);
    ins.push([-dy / L, dx / L]);
  }
  return { ins, dirs };
}

/** Intersection of lines p + t·u and q + s·v, or null if parallel. */
function lineX(p: Pt, u: Pt, q: Pt, v: Pt): Pt | null {
  const den = u[0] * v[1] - u[1] * v[0];
  if (Math.abs(den) < EPS) return null;
  const t = ((q[0] - p[0]) * v[1] - (q[1] - p[1]) * v[0]) / den;
  return [p[0] + t * u[0], p[1] + t * u[1]];
}

const add = (p: Pt, v: Pt, k: number): Pt => [p[0] + v[0] * k, p[1] + v[1] * k];
const dot = (a: Pt, b: Pt) => a[0] * b[0] + a[1] * b[1];
const sub = (a: Pt, b: Pt): Pt => [a[0] - b[0], a[1] - b[1]];

function convexHull(pts: Pt[]): Pt[] {
  const s = pts.slice().sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const cross = (o: Pt, a: Pt, b: Pt) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const lo: Pt[] = [], hi: Pt[] = [];
  for (const p of s) { while (lo.length >= 2 && cross(lo[lo.length - 2], lo[lo.length - 1], p) <= 0) lo.pop(); lo.push(p); }
  for (const p of s.reverse()) { while (hi.length >= 2 && cross(hi[hi.length - 2], hi[hi.length - 1], p) <= 0) hi.pop(); hi.push(p); }
  return lo.slice(0, -1).concat(hi.slice(0, -1));
}

const toPoly = (ring: Pt[]): Polygon => [ring.map(p => [p[0], p[1]] as [number, number])];

function fromMulti(m: MultiPolygon): Region {
  const out: Region = [];
  for (const poly of m) {
    const ring = poly[0].map(p => [p[0], p[1]] as Pt);
    const f = ring[0], l = ring[ring.length - 1];
    if (ring.length > 1 && f[0] === l[0] && f[1] === l[1]) ring.pop();
    if (ring.length < 3 || area(ring) < 1e-6) continue;
    out.push(signedArea(ring) < 0 ? ring.reverse() : ring);
  }
  return out;
}

/** Exact for convex polygons: intersect inward half-planes. */
function offsetConvex(P: Pt[], d: readonly number[]): Region {
  const { ins } = inwardNormals(P);
  let env: Pt[] = P.map(p => [p[0], p[1]]);
  for (let i = 0; i < P.length && env.length; i++) env = clipHalfPlane(env, P[i], ins[i], d[i]);
  return env.length >= 3 && area(env) > 1e-6 ? [env] : [];
}

/**
 * Mitered inward offset for any simple polygon: subtract from the plot the
 * band each edge forbids (edge → its offset line, closed at the corners by the
 * miter points), bevelling sharp reflex corners.
 */
function offsetGeneral(P: Pt[], d: readonly number[]): Region {
  const n = P.length;
  const { ins, dirs } = inwardNormals(P);
  // start[i] / end[i]: where edge i's offset line begins / ends.
  const start: Pt[] = Array(n), end: Pt[] = Array(n);
  const bevels: Pt[][] = [];
  for (let v = 0; v < n; v++) {
    const a = (v - 1 + n) % n, b = v; // edges meeting at vertex v
    const pa = add(P[v], ins[a], d[a]), pb = add(P[v], ins[b], d[b]);
    const m = lineX(pa, dirs[a], pb, dirs[b]);
    const turn = dirs[a][0] * dirs[b][1] - dirs[a][1] * dirs[b][0]; // < 0 → reflex
    const limit = MITER_LIMIT * Math.max(d[a], d[b], EPS);
    if (!m) { end[a] = pa; start[b] = pb; }
    else if (turn < 0 && Math.hypot(m[0] - P[v][0], m[1] - P[v][1]) > limit) {
      end[a] = pa; start[b] = pb;
      bevels.push([P[v], pa, pb]);
    } else { end[a] = m; start[b] = m; }
  }
  const bands: Polygon[] = [];
  for (let i = 0; i < n; i++) {
    if (d[i] <= 0) continue;
    const A = P[i], B = P[(i + 1) % n];
    let quad: Pt[] = [A, B, end[i], start[i]];
    // Offset line runs backwards → edge is consumed by its neighbours; stay conservative.
    if (dot(sub(end[i], start[i]), dirs[i]) < 0) quad = convexHull(quad);
    if (area(quad) > 1e-9) bands.push(toPoly(quad));
  }
  for (const t of bevels) if (area(t) > 1e-9) bands.push(toPoly(t));
  if (!bands.length) return [P.map(p => [p[0], p[1]] as Pt)];
  return fromMulti(polygonClipping.difference(toPoly(P), ...bands));
}

/**
 * Buildable region of polygon P (CCW) after moving each edge i inward by d[i].
 * Convex plots use exact half-plane clipping; others use mitered bands, falling
 * back to half-plane clipping (more conservative) if the boolean op fails.
 */
export function offsetInward(P: Pt[], d: readonly number[]): Region {
  if (isConvex(P)) return offsetConvex(P, d);
  try { return offsetGeneral(P, d); }
  catch { return offsetConvex(P, d); }
}

/**
 * A footprint of `target` m² inside `region`: inset every piece uniformly,
 * finding the inset distance by bisection, so it always stays inside.
 */
export function footprintOf(region: Region, target: number): Region {
  const full = regionArea(region);
  if (full <= 0 || target <= 0) return [];
  if (target >= full - 1e-6) return region.map(r => r.map(p => [p[0], p[1]] as Pt));
  const inset = (k: number) => region.flatMap(r => offsetInward(r, r.map(() => k)));
  let lo = 0, hi = Math.sqrt(full);
  for (let it = 0; it < 50; it++) {
    const mid = (lo + hi) / 2;
    if (regionArea(inset(mid)) > target) lo = mid; else hi = mid;
  }
  return inset(lo);
}
