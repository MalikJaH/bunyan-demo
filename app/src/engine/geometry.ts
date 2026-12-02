/** Pure 2D polygon helpers. Coordinates are metres, Y up. */
export type Pt = [number, number];

/** Signed area (positive = counter-clockwise). */
export function signedArea(P: readonly Pt[]): number {
  let a = 0;
  for (let i = 0; i < P.length; i++) {
    const p = P[i], q = P[(i + 1) % P.length];
    a += p[0] * q[1] - q[0] * p[1];
  }
  return a / 2;
}

export function area(P: readonly Pt[]): number {
  return Math.abs(signedArea(P));
}

export function centroid(P: readonly Pt[]): Pt {
  let a = 0, cx = 0, cy = 0;
  for (let i = 0; i < P.length; i++) {
    const p = P[i], q = P[(i + 1) % P.length];
    const c = p[0] * q[1] - q[0] * p[1];
    a += c;
    cx += (p[0] + q[0]) * c;
    cy += (p[1] + q[1]) * c;
  }
  a /= 2;
  if (Math.abs(a) < 1e-9) return [P[0][0], P[0][1]];
  return [cx / (6 * a), cy / (6 * a)];
}

/**
 * Clip a polygon to the half-plane { p : (p - a)·n >= d }.
 * `n` is a unit normal; with `d` = setback distance this offsets a boundary edge inward.
 */
export function clipHalfPlane(poly: readonly Pt[], a: Pt, n: Pt, d: number): Pt[] {
  const out: Pt[] = [];
  const f = (p: Pt) => (p[0] - a[0]) * n[0] + (p[1] - a[1]) * n[1] - d;
  for (let i = 0; i < poly.length; i++) {
    const p = poly[i], q = poly[(i + 1) % poly.length];
    const fp = f(p), fq = f(q);
    if (fp >= 0) out.push([p[0], p[1]]);
    if ((fp >= 0) !== (fq >= 0)) {
      const t = fp / (fp - fq);
      out.push([p[0] + t * (q[0] - p[0]), p[1] + t * (q[1] - p[1])]);
    }
  }
  return out;
}

export function isConvex(P: readonly Pt[]): boolean {
  let s = 0;
  for (let i = 0; i < P.length; i++) {
    const a = P[i], b = P[(i + 1) % P.length], c = P[(i + 2) % P.length];
    const cr = (b[0] - a[0]) * (c[1] - b[1]) - (b[1] - a[1]) * (c[0] - b[0]);
    if (Math.abs(cr) < 1e-9) continue;
    const sg = Math.sign(cr);
    if (s === 0) s = sg;
    else if (sg !== s) return false;
  }
  return true;
}

/**
 * Index map for reversing a polygon's vertex order: after reversal, edge j
 * (new[j] -> new[j+1]) is the old edge (n-2-j) mod n traversed backwards.
 */
export function reversedEdgeIndex(n: number, j: number): number {
  return (((n - 2 - j) % n) + n) % n;
}

/** Return the polygon (and its per-edge flags) in counter-clockwise order. */
export function normalizeCCW<T>(pts: readonly Pt[], edgeFlags: readonly T[]): { pts: Pt[]; edgeFlags: T[] } {
  const copy = pts.map(p => [p[0], p[1]] as Pt);
  if (signedArea(copy) >= 0) return { pts: copy, edgeFlags: edgeFlags.slice() };
  const n = copy.length;
  return {
    pts: copy.reverse(),
    edgeFlags: copy.map((_, j) => edgeFlags[reversedEdgeIndex(n, j)]),
  };
}
