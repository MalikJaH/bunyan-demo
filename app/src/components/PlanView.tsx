import { useId, useMemo, useRef, useState, type Dispatch } from 'react';
import { centroid, signedArea, type Pt, type Region, type StudyResult } from '../engine';
import { fmt, ROLE_AR } from '../lib/format';
import type { Action } from '../state/study';

interface VB { x: number; y: number; w: number; h: number }

/** Fit the plot into a 4:3 box with padding for streets/labels. SVG y = −plan y. */
function fitViewBox(pts: Pt[]): VB {
  const xs = pts.map(p => p[0]), ys = pts.map(p => p[1]);
  const minX = Math.min(...xs), maxX = Math.max(...xs), minY = Math.min(...ys), maxY = Math.max(...ys);
  const w = maxX - minX, h = maxY - minY, pad = Math.max(w, h) * 0.16 + 5;
  let x0 = minX - pad, y0 = -(maxY + pad), W = w + 2 * pad, H = h + 2 * pad;
  if (W / H < 4 / 3) { const nw = (H * 4) / 3; x0 -= (nw - W) / 2; W = nw; }
  else { const nh = (W * 3) / 4; y0 -= (nh - H) / 2; H = nh; }
  return { x: x0, y: y0, w: W, h: H };
}

const pt = (p: Pt) => `${p[0].toFixed(3)},${(-p[1]).toFixed(3)}`;
const ring = (r: Pt[]) => r.map(pt).join(' ');
const STREET_W = 6;
const NS = { vectorEffect: 'non-scaling-stroke' } as const;
const MONO = 'IBM Plex Mono,monospace';
const SANS = 'IBM Plex Sans Arabic,Tahoma';

/** Without `dispatch` the plan is a static drawing (reports, print). */
interface Props { pts: Pt[]; street: boolean[]; r: StudyResult; dispatch?: Dispatch<Action>; label?: string }

export function PlanView({ pts, street, r, dispatch, label = 'مخطط الأرض والارتدادات' }: Props) {
  const svgRef = useRef<SVGSVGElement>(null);
  const hatchId = `hatch${useId().replace(/:/g, '')}`;
  const lastTap = useRef<{ i: number; t: number } | null>(null);
  const [drag, setDrag] = useState<{ i: number; vb: VB } | null>(null);
  const fitted = useMemo(() => fitViewBox(pts), [pts]);
  const vb = drag ? drag.vb : fitted; // freeze framing while dragging
  const k = vb.w / 640; // metres per screen-ish pixel, for label sizes
  const n = pts.length;
  const sgn = signedArea(pts) >= 0 ? 1 : -1;

  const toPlan = (e: React.PointerEvent): Pt => {
    const svg = svgRef.current!, p = svg.createSVGPoint();
    p.x = e.clientX; p.y = e.clientY;
    const q = p.matrixTransform(svg.getScreenCTM()!.inverse());
    return [q.x, -q.y];
  };
  const endDrag = () => { if (drag) { setDrag(null); dispatch?.({ type: 'commitShape' }); } };

  const edge = (i: number) => {
    const a = pts[i], b = pts[(i + 1) % n], dx = b[0] - a[0], dy = b[1] - a[1], L = Math.hypot(dx, dy) || 1;
    return { a, b, dx, dy, L, out: [sgn * dy / L, -sgn * dx / L] as Pt };
  };

  const grid = [];
  for (let x = Math.floor(vb.x / 5) * 5; x <= vb.x + vb.w; x += 5)
    grid.push(<line key={`gx${x}`} x1={x} y1={vb.y} x2={x} y2={vb.y + vb.h} stroke="var(--grid)" strokeWidth={1} {...NS} />);
  for (let y = Math.floor(vb.y / 5) * 5; y <= vb.y + vb.h; y += 5)
    grid.push(<line key={`gy${y}`} x1={vb.x} y1={y} x2={vb.x + vb.w} y2={y} stroke="var(--grid)" strokeWidth={1} {...NS} />);

  const nx = vb.x + vb.w - 26 * k, ny = vb.y + 30 * k, sx = vb.x + 18 * k, sy = vb.y + vb.h - 18 * k;

  return (
    <svg ref={svgRef} className="plan" role="img" aria-label={label}
      viewBox={`${vb.x} ${vb.y} ${vb.w} ${vb.h}`}
      onPointerMove={e => { if (drag) dispatch?.({ type: 'movePt', i: drag.i, p: toPlan(e) }); }}
      onPointerUp={endDrag} onPointerCancel={endDrag}>
      {grid}

      {street.map((on, i) => {
        if (!on) return null;
        const { a, b, dx, dy, L, out: o } = edge(i), e: Pt = [dx / L * 3, dy / L * 3];
        const A: Pt = [a[0] - e[0], a[1] - e[1]], B: Pt = [b[0] + e[0], b[1] + e[1]];
        const off = (p: Pt, d: number): Pt => [p[0] + o[0] * d, p[1] + o[1] * d];
        const m1 = off(A, STREET_W * 0.55 + 0.3), m2 = off(B, STREET_W * 0.55 + 0.3);
        const mid = off([(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], STREET_W * 0.3 + 0.3);
        return (
          <g key={`st${i}`}>
            <polygon points={ring([off(A, 0.6), off(B, 0.6), off(B, STREET_W), off(A, STREET_W)])} fill="var(--street)" />
            <line x1={m1[0]} y1={-m1[1]} x2={m2[0]} y2={-m2[1]} stroke="var(--street-line)" strokeWidth={1.5} strokeDasharray="8 6" {...NS} />
            <text x={mid[0]} y={-mid[1]} fontSize={12 * k} textAnchor="middle" dominantBaseline="middle" fill="var(--ink)" fontFamily={SANS}>شارع</text>
          </g>
        );
      })}

      <defs>
        <pattern id={hatchId} patternUnits="userSpaceOnUse" width={7 * k} height={7 * k} patternTransform="rotate(45)">
          <line x1={0} y1={0} x2={0} y2={7 * k} stroke="var(--hatch)" strokeWidth={2.2 * k} />
        </pattern>
      </defs>
      {/* setback zone = plot minus envelope, shown hatched */}
      <polygon points={ring(pts)} fill="var(--plot)" />
      <polygon points={ring(pts)} fill={`url(#${hatchId})`} stroke="var(--plot-line)" strokeWidth={2} {...NS} />
      {r.envelope.map((e, j) => <polygon key={`env${j}`} points={ring(e)} fill="var(--plot)" stroke="var(--ochre)" strokeWidth={1.8} strokeDasharray="7 5" {...NS} />)}
      {r.footprint.map((f, j) => <polygon key={`fp${j}`} points={ring(f)} fill="var(--teal-soft)" stroke="var(--teal)" strokeWidth={2.2} {...NS} />)}
      <FootprintLabel footprint={r.footprint} area={r.floorArea} pct={r.landArea > 0 ? (r.floorArea / r.landArea) * 100 : 0} k={k} />

      {pts.map((_, i) => {
        const { a, b, dx, dy, out } = edge(i);
        const m: Pt = [(a[0] + b[0]) / 2 - out[0] * 14 * k, (a[1] + b[1]) / 2 - out[1] * 14 * k];
        let ang = (Math.atan2(-dy, dx) * 180) / Math.PI;
        if (ang > 90) ang -= 180; if (ang < -90) ang += 180;
        return (
          <text key={`lb${i}`} x={m[0]} y={-m[1]} transform={`rotate(${ang.toFixed(1)} ${m[0]} ${-m[1]})`} fontSize={10.5 * k}
            textAnchor="middle" dominantBaseline="middle" fill="var(--muted)" fontFamily={SANS}>
            {fmt(r.edgeLengths[i], 1)} م · {ROLE_AR[r.edgeRoles[i]]}{r.edgeRoleManual[i] ? '*' : ''} {fmt(r.edgeSetbacks[i], 1)} م
          </text>
        );
      })}

      {dispatch && pts.map((a, i) => {
        const b = pts[(i + 1) % n];
        return (
          <line key={`hit${i}`} className="edge-hit" x1={a[0]} y1={-a[1]} x2={b[0]} y2={-b[1]} stroke="transparent" strokeWidth={16} {...NS}
            onPointerDown={() => dispatch({ type: 'toggleStreet', i })}>
            <title>اضغط لتبديل: شارع / بدون شارع</title>
          </line>
        );
      })}
      {/* "+" at each edge midpoint: press and drag to create a corner exactly where it's dropped */}
      {dispatch && !drag && pts.map((a, i) => {
        const { b, L } = edge(i);
        if (L < 44 * k) return null; // too short on screen — would crowd the corner handles
        const m: Pt = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
        return (
          <g key={`add${i}`} className="vtx-add"
            onPointerDown={e => {
              e.preventDefault(); e.stopPropagation();
              svgRef.current?.setPointerCapture(e.pointerId);
              dispatch({ type: 'addVertex', edge: i, p: m });
              setDrag({ i: i + 1, vb });
            }}>
            <title>اسحب لإضافة زاوية هنا</title>
            <circle cx={m[0]} cy={-m[1]} r={14 * k} fill="transparent" />
            <circle className="vtx-add-dot" cx={m[0]} cy={-m[1]} r={6 * k} fill="var(--surface)" stroke="var(--teal)" strokeWidth={1.5} {...NS} />
            <path d={`M${m[0] - 3 * k},${-m[1]}h${6 * k}M${m[0]},${-m[1] - 3 * k}v${6 * k}`} stroke="var(--teal)" strokeWidth={1.6} strokeLinecap="round" {...NS} />
          </g>
        );
      })}
      {dispatch && pts.map((p, i) => (
        <g key={`v${i}`} className={`vtx${drag?.i === i ? ' active' : ''}`}
          onPointerDown={e => {
            e.preventDefault();
            // double tap / double click on the same corner deletes it (dblclick events don't reach it under pointer capture)
            const now = e.timeStamp, last = lastTap.current;
            lastTap.current = { i, t: now };
            if (last && last.i === i && now - last.t < 350 && n > 3) { lastTap.current = null; dispatch({ type: 'deleteVertex', i }); return; }
            svgRef.current?.setPointerCapture(e.pointerId); setDrag({ i, vb });
          }}>
          <title>{n > 3 ? 'اسحب لتحريك الزاوية • نقرتان للحذف' : 'اسحب لتحريك الزاوية'}</title>
          {/* large invisible target for fingers, small visible handle */}
          <circle cx={p[0]} cy={-p[1]} r={18 * k} fill="transparent" />
          <circle className="vtx-ring" cx={p[0]} cy={-p[1]} r={13 * k} fill="var(--teal)" opacity={0} />
          <circle className="vtx-dot" cx={p[0]} cy={-p[1]} r={6.5 * k} fill="var(--surface)" stroke="var(--plot-line)" strokeWidth={2} {...NS} />
        </g>
      ))}
      {drag && (() => {
        const p = pts[drag.i];
        return (
          <g style={{ pointerEvents: 'none' }}>
            <rect x={p[0] + 14 * k} y={-p[1] - 30 * k} width={92 * k} height={20 * k} rx={5 * k} fill="var(--ink)" opacity={0.85} />
            <text x={p[0] + 60 * k} y={-p[1] - 20 * k} fontSize={11 * k} textAnchor="middle" dominantBaseline="middle" fill="var(--surface)" fontFamily={MONO} direction="ltr">
              {fmt(p[0], 1)}, {fmt(p[1], 1)}
            </text>
          </g>
        );
      })()}

      <g stroke="var(--ink)" fill="var(--ink)">
        <line x1={nx} y1={ny + 18 * k} x2={nx} y2={ny - 14 * k} strokeWidth={1.4} {...NS} />
        <polygon points={`${nx},${ny - 18 * k} ${nx - 5 * k},${ny - 8 * k} ${nx + 5 * k},${ny - 8 * k}`} stroke="none" />
      </g>
      <text x={nx} y={ny + 30 * k} fontSize={11 * k} textAnchor="middle" fill="var(--ink)" fontFamily={MONO} direction="ltr">N</text>
      <rect x={sx} y={sy - 3 * k} width={5} height={6 * k} fill="var(--ink)" />
      <rect x={sx + 5} y={sy - 3 * k} width={5} height={6 * k} fill="none" stroke="var(--ink)" strokeWidth={1} {...NS} />
      <text x={sx} y={sy - 9 * k} fontSize={10 * k} fill="var(--ink)" fontFamily={MONO} direction="ltr">0</text>
      <text x={sx + 10} y={sy - 9 * k} fontSize={10 * k} textAnchor="middle" fill="var(--ink)" fontFamily={MONO} direction="ltr">10 m</text>
    </svg>
  );
}

function FootprintLabel({ footprint, area, pct, k }: { footprint: Region; area: number; pct: number; k: number }) {
  if (!footprint.length) return null;
  const biggest = footprint.reduce((a, b) => (Math.abs(signedArea(b)) > Math.abs(signedArea(a)) ? b : a));
  const c = centroid(biggest);
  return (
    <g style={{ pointerEvents: 'none' }} fontFamily={MONO} direction="ltr" textAnchor="middle" dominantBaseline="middle">
      <text x={c[0]} y={-c[1] - 7 * k} fontSize={14 * k} fill="var(--teal)" fontWeight={600}>{fmt(area)} m²</text>
      <text x={c[0]} y={-c[1] + 9 * k} fontSize={10.5 * k} fill="var(--muted)">{fmt(pct)}%</text>
    </g>
  );
}
