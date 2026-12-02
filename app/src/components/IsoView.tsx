import { FLOOR_HEIGHT_M, signedArea, type Pt, type Region, type StudyResult } from '../engine';
import { fmt } from '../lib/format';

const C30 = Math.cos(Math.PI / 6), S30 = 0.5;
/** Isometric projection: viewer looks from −x, −y. */
const pr = (p: Pt, z: number): Pt => [(p[0] - p[1]) * C30, -(p[0] + p[1]) * S30 - z];
const P = (arr: Pt[]) => arr.map(q => `${q[0].toFixed(3)},${q[1].toFixed(3)}`).join(' ');
const NS = { vectorEffect: 'non-scaling-stroke' } as const;

/** Shadow direction on the ground per metre of height (towards the viewer's right, in front of the visible faces). */
const SUN: Pt = [0.12, -0.62];

interface Props {
  pts: Pt[]; street: boolean[]; r: StudyResult;
  /** Quarter turns around the plot centre (0–3); 0 is the report's default view. */
  turn?: number;
}

export function IsoView({ pts: pts0, street, r, turn = 0 }: Props) {
  const H = r.floors * FLOOR_HEIGHT_M;

  // Rotate the whole scene around the plot centre in 90° steps.
  const xs0 = pts0.map(p => p[0]), ys0 = pts0.map(p => p[1]);
  const cx = (Math.min(...xs0) + Math.max(...xs0)) / 2, cy = (Math.min(...ys0) + Math.max(...ys0)) / 2;
  const q = ((turn % 4) + 4) % 4, cos = [1, 0, -1, 0][q], sin = [0, 1, 0, -1][q];
  const rot = (p: Pt): Pt => [cx + (p[0] - cx) * cos - (p[1] - cy) * sin, cy + (p[0] - cx) * sin + (p[1] - cy) * cos];
  const rotR = (g: Region): Region => g.map(ring => ring.map(rot));
  const pts = pts0.map(rot), envelope = rotR(r.envelope), footprint = rotR(r.footprint);

  const shadowOf = (F: Pt[]) => F.map((p): Pt => [p[0] + SUN[0] * H, p[1] + SUN[1] * H]);
  const all: Pt[] = [
    ...pts.map(p => pr(p, 0)),
    ...footprint.flat().map(p => pr(p, H)),
    ...footprint.flatMap(shadowOf).map(p => pr(p, 0)),
  ];
  const xs = all.map(p => p[0]), ys = all.map(p => p[1]);
  let x0 = Math.min(...xs), y0 = Math.min(...ys), w = Math.max(...xs) - x0, h = Math.max(...ys) - y0;
  const pad = Math.max(w, h) * 0.12 + 2;
  x0 -= pad; y0 -= pad; w += 2 * pad; h += 2 * pad;
  if (w / h < 4 / 3) { const nw = (h * 4) / 3; x0 -= (nw - w) / 2; w = nw; } else { const nh = (w * 3) / 4; y0 -= (nh - h) / 2; h = nh; }
  const k = w / 640;

  const n = pts.length, sgn = signedArea(pts) >= 0 ? 1 : -1;

  // Painter's order: farthest pieces (largest x+y) first.
  const depth = (ring: Pt[]) => ring.reduce((s, p) => s + p[0] + p[1], 0) / ring.length;
  const pieces = footprint.slice().sort((a, b) => depth(b) - depth(a));

  // Height marker at the left-most corner of the building on screen.
  const corners = footprint.flat();
  const anchor = corners.length ? corners.reduce((a, b) => (pr(b, 0)[0] < pr(a, 0)[0] ? b : a)) : null;

  return (
    <svg className="iso" role="img" aria-label="الكتلة البنائية ثلاثية الأبعاد" viewBox={`${x0} ${y0} ${w} ${h}`}>
      {street.map((on, i) => {
        if (!on) return null;
        const a = pts[i], b = pts[(i + 1) % n], dx = b[0] - a[0], dy = b[1] - a[1], L = Math.hypot(dx, dy) || 1;
        const o: Pt = [sgn * dy / L, -sgn * dx / L], off = (p: Pt, d: number): Pt => [p[0] + o[0] * d, p[1] + o[1] * d];
        return <polygon key={i} points={P([pr(off(a, 0.6), 0), pr(off(b, 0.6), 0), pr(off(b, 6), 0), pr(off(a, 6), 0)])} fill="var(--street)" />;
      })}
      <polygon points={P(pts.map(p => pr(p, 0)))} fill="var(--plot)" stroke="var(--plot-line)" strokeWidth={1.5} {...NS} />
      {envelope.map((e, j) => <polygon key={j} points={P(e.map(p => pr(p, 0)))} fill="none" stroke="var(--ochre)" strokeWidth={1.3} strokeDasharray="6 4" {...NS} />)}

      {H > 0 && (
        <g fill="#000" opacity={0.22}>
          {/* the prism's ground shadow = shifted footprint + swept edges; group opacity keeps overlaps even */}
          <g>
            {footprint.map((F, j) => {
              const S = shadowOf(F);
              return (
                <g key={j}>
                  <polygon points={P(F.map(p => pr(p, 0)))} />
                  <polygon points={P(S.map(p => pr(p, 0)))} />
                  {F.map((a, i) => {
                    const b = F[(i + 1) % F.length];
                    return <polygon key={i} points={P([a, b, S[(i + 1) % F.length], S[i]].map(p => pr(p, 0)))} />;
                  })}
                </g>
              );
            })}
          </g>
        </g>
      )}

      {pieces.map((F, j) => <Block key={j} F={F} H={H} floors={r.floors} />)}

      {anchor && H > 0 && (() => {
        const b = pr(anchor, 0), t = pr(anchor, H), dx = -16 * k;
        return (
          <g stroke="var(--muted)" fill="var(--muted)" style={{ pointerEvents: 'none' }}>
            <line x1={b[0] + dx} y1={b[1]} x2={t[0] + dx} y2={t[1]} strokeWidth={1} {...NS} />
            <line x1={b[0] + dx - 4 * k} y1={b[1]} x2={b[0] + dx + 4 * k} y2={b[1]} strokeWidth={1} {...NS} />
            <line x1={t[0] + dx - 4 * k} y1={t[1]} x2={t[0] + dx + 4 * k} y2={t[1]} strokeWidth={1} {...NS} />
            <text x={t[0] + dx - 6 * k} y={(b[1] + t[1]) / 2} fontSize={11 * k} textAnchor="end" dominantBaseline="middle" stroke="none"
              fontFamily="IBM Plex Mono,monospace" direction="ltr">{fmt(H, 1)} m</text>
          </g>
        );
      })()}
    </svg>
  );
}

function Block({ F, H, floors }: { F: Pt[]; H: number; floors: number }) {
  const m = F.length, fs = signedArea(F) >= 0 ? 1 : -1;
  const faces: { a: Pt; b: Pt; o: Pt; d: number }[] = [];
  for (let i = 0; i < m; i++) {
    const a = F[i], b = F[(i + 1) % m], dx = b[0] - a[0], dy = b[1] - a[1], L = Math.hypot(dx, dy) || 1;
    const o: Pt = [fs * dy / L, -fs * dx / L];
    if (o[0] + o[1] < -1e-6) faces.push({ a, b, o, d: (a[0] + a[1] + b[0] + b[1]) / 2 });
  }
  faces.sort((u, v) => v.d - u.d);
  return (
    <g>
      {faces.map((f, i) => {
        const lines = [];
        for (let k = 1; k < floors; k++) {
          const z = k * FLOOR_HEIGHT_M, p1 = pr(f.a, z), p2 = pr(f.b, z);
          lines.push(<line key={k} x1={p1[0]} y1={p1[1]} x2={p2[0]} y2={p2[1]} stroke="var(--surface)" strokeOpacity={0.55} strokeWidth={1} {...NS} />);
        }
        return (
          <g key={i}>
            <polygon points={P([pr(f.a, 0), pr(f.b, 0), pr(f.b, H), pr(f.a, H)])} fill={f.o[0] < f.o[1] ? 'var(--face1)' : 'var(--face2)'}
              stroke="var(--surface)" strokeWidth={0.8} {...NS} />
            {lines}
          </g>
        );
      })}
      <polygon points={P(F.map(p => pr(p, H)))} fill="var(--top)" stroke="var(--surface)" strokeWidth={0.8} {...NS} />
    </g>
  );
}
