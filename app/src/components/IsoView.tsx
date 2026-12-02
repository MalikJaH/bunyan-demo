import { FLOOR_HEIGHT_M, signedArea, type Pt, type StudyResult } from '../engine';

const C30 = Math.cos(Math.PI / 6), S30 = 0.5;
/** Isometric projection: viewer looks from −x, −y. */
const pr = (p: Pt, z: number): Pt => [(p[0] - p[1]) * C30, -(p[0] + p[1]) * S30 - z];
const P = (arr: Pt[]) => arr.map(q => `${q[0].toFixed(3)},${q[1].toFixed(3)}`).join(' ');
const NS = { vectorEffect: 'non-scaling-stroke' } as const;

interface Props { pts: Pt[]; street: boolean[]; r: StudyResult }

export function IsoView({ pts, street, r }: Props) {
  const H = r.floors * FLOOR_HEIGHT_M;
  const all: Pt[] = [...pts.map(p => pr(p, 0)), ...r.footprint.flat().map(p => pr(p, H))];
  const xs = all.map(p => p[0]), ys = all.map(p => p[1]);
  let x0 = Math.min(...xs), y0 = Math.min(...ys), w = Math.max(...xs) - x0, h = Math.max(...ys) - y0;
  const pad = Math.max(w, h) * 0.1 + 2;
  x0 -= pad; y0 -= pad; w += 2 * pad; h += 2 * pad;
  if (w / h < 4 / 3) { const nw = (h * 4) / 3; x0 -= (nw - w) / 2; w = nw; } else { const nh = (w * 3) / 4; y0 -= (nh - h) / 2; h = nh; }

  const n = pts.length, sgn = signedArea(pts) >= 0 ? 1 : -1;

  // Painter's order: farthest pieces (largest x+y) first.
  const depth = (ring: Pt[]) => ring.reduce((s, p) => s + p[0] + p[1], 0) / ring.length;
  const pieces = r.footprint.slice().sort((a, b) => depth(b) - depth(a));

  return (
      <svg className="iso" role="img" aria-label="الكتلة البنائية ثلاثية الأبعاد" viewBox={`${x0} ${y0} ${w} ${h}`}>
        {street.map((on, i) => {
          if (!on) return null;
          const a = pts[i], b = pts[(i + 1) % n], dx = b[0] - a[0], dy = b[1] - a[1], L = Math.hypot(dx, dy) || 1;
          const o: Pt = [sgn * dy / L, -sgn * dx / L], off = (p: Pt, d: number): Pt => [p[0] + o[0] * d, p[1] + o[1] * d];
          return <polygon key={i} points={P([pr(off(a, 0.6), 0), pr(off(b, 0.6), 0), pr(off(b, 6), 0), pr(off(a, 6), 0)])} fill="var(--street)" />;
        })}
        <polygon points={P(pts.map(p => pr(p, 0)))} fill="var(--plot)" stroke="var(--plot-line)" strokeWidth={1.5} {...NS} />
        {r.envelope.map((e, j) => <polygon key={j} points={P(e.map(p => pr(p, 0)))} fill="none" stroke="var(--ochre)" strokeWidth={1.3} strokeDasharray="6 4" {...NS} />)}
        {pieces.map((F, j) => <Block key={j} F={F} H={H} floors={r.floors} />)}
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

