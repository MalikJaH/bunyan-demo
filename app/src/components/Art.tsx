/**
 * Decorative illustrations, drawn in the app's own palette (CSS variables), so
 * they follow light/dark mode and need no image files. All are aria-hidden.
 */

/** Arched window, the signature of Bethlehem stone houses. */
function Arch({ x, y, w, h }: { x: number; y: number; w: number; h: number }) {
  const r = w / 2;
  return <path d={`M${x},${y + h}V${y + r}A${r},${r} 0 0 1 ${x + w},${y + r}V${y + h}Z`} fill="var(--art-win)" />;
}

/** Stone house: lit front face, shaded side face, rows of arched windows. */
function House({ x, y, w, h, side = 10, cols = 3, rows = 2 }: { x: number; y: number; w: number; h: number; side?: number; cols?: number; rows?: number }) {
  const ww = Math.min(9, (w - 8) / cols - 6), wh = ww * 1.7;
  const gx = (w - cols * ww) / (cols + 1), gy = (h - rows * wh) / (rows + 1);
  const wins = [];
  for (let r = 0; r < rows; r++)
    for (let c = 0; c < cols; c++)
      wins.push(<Arch key={`${r}-${c}`} x={x + gx + c * (ww + gx)} y={y + gy + r * (wh + gy)} w={ww} h={wh} />);
  return (
    <g>
      <path d={`M${x + w},${y}l${side},-${side * 0.45}v${h}l-${side},${side * 0.45}z`} fill="var(--art-stone-2)" />
      <path d={`M${x},${y}l${side},-${side * 0.45}h${w}l-${side},${side * 0.45}z`} fill="var(--art-stone-top)" />
      <rect x={x} y={y} width={w} height={h} fill="var(--art-stone)" />
      <rect x={x} y={y} width={w} height={2.5} fill="var(--art-stone-2)" opacity={0.6} />
      {wins}
    </g>
  );
}

function Olive({ x, y, s = 1 }: { x: number; y: number; s?: number }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${s})`}>
      <path d="M0,0c1-8-2-14 1-20M1-14c3-3 5-4 8-4" stroke="var(--art-trunk)" strokeWidth={2.4} fill="none" strokeLinecap="round" />
      <ellipse cx={-6} cy={-24} rx={11} ry={7} fill="var(--art-leaf)" />
      <ellipse cx={8} cy={-26} rx={10} ry={7} fill="var(--art-leaf-2)" />
      <ellipse cx={1} cy={-32} rx={10} ry={6.5} fill="var(--art-leaf)" />
    </g>
  );
}

function Cypress({ x, y, h = 46 }: { x: number; y: number; h?: number }) {
  return (
    <g>
      <path d={`M${x},${y - h}C${x + 8},${y - h * 0.6} ${x + 7},${y - 6} ${x},${y}C${x - 7},${y - 6} ${x - 8},${y - h * 0.6} ${x},${y - h}Z`} fill="var(--art-leaf-2)" />
      <path d={`M${x},${y - h}C${x + 8},${y - h * 0.6} ${x + 7},${y - 6} ${x},${y}Z`} fill="var(--art-leaf)" opacity={0.7} />
    </g>
  );
}

/** Wide hillside scene: Bethlehem stone houses, a bell tower, olive trees and a surveyed plot. */
export function HillsideArt({ className = '' }: { className?: string }) {
  return (
    <svg className={`art ${className}`} viewBox="0 0 640 260" aria-hidden preserveAspectRatio="xMidYMax meet">
      <defs>
        <linearGradient id="art-sky" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="var(--art-sky-1)" />
          <stop offset="1" stopColor="var(--art-sky-2)" />
        </linearGradient>
      </defs>
      <rect width="640" height="260" fill="url(#art-sky)" />
      <circle cx="520" cy="72" r="38" fill="var(--art-sun)" opacity={0.9} />
      <circle cx="520" cy="72" r="56" fill="var(--art-sun)" opacity={0.12} />

      {/* distant ridge */}
      <path d="M0,150C90,118 170,124 260,136S440,104 640,128V260H0Z" fill="var(--art-hill-1)" />

      {/* town on the ridge */}
      <House x={92} y={112} w={46} h={34} cols={3} rows={2} />
      <House x={140} y={98} w={38} h={48} cols={2} rows={3} />
      <g>
        {/* bell tower */}
        <rect x={190} y={62} width={22} height={84} fill="var(--art-stone)" />
        <path d="M212,62l8,-3.6v84l-8,3.6z" fill="var(--art-stone-2)" />
        <path d="M188,62h26l-13,-16z" fill="var(--art-stone-2)" />
        <Arch x={196} y={70} w={10} h={18} />
        <Arch x={197} y={100} w={8} h={13} />
        <Arch x={197} y={122} w={8} h={13} />
      </g>
      <House x={226} y={108} w={54} h={40} cols={3} rows={2} />
      <g>
        {/* domed house */}
        <path d="M296,104a22,22 0 0 1 44,0z" fill="var(--art-stone-top)" />
        <House x={290} y={104} w={56} h={42} cols={3} rows={2} side={8} />
      </g>
      <House x={360} y={118} w={40} h={30} cols={2} rows={2} />
      <Cypress x={86} y={146} h={40} />
      <Cypress x={414} y={146} h={36} />
      <Cypress x={424} y={148} h={28} />

      {/* near hill */}
      <path d="M0,200C120,168 250,186 360,178S560,160 640,176V260H0Z" fill="var(--art-hill-2)" />
      <path d="M0,232C160,206 320,226 470,214S600,208 640,214V260H0Z" fill="var(--art-hill-3)" />

      {/* olive grove */}
      <Olive x={60} y={214} s={1.1} />
      <Olive x={112} y={206} s={0.9} />
      <Olive x={600} y={204} s={1} />
      <Olive x={556} y={210} s={0.8} />

      {/* the surveyed plot: boundary, setback line, corner pegs, dimension */}
      <g transform="translate(300 196)">
        <path d="M0,18L92,0L150,22L58,44Z" fill="var(--art-plot)" stroke="var(--teal)" strokeWidth={1.6} strokeLinejoin="round" />
        <path d="M20,19L90,6L130,21L60,36Z" fill="none" stroke="var(--ochre)" strokeWidth={1.3} strokeDasharray="4 3" />
        {[[0, 18], [92, 0], [150, 22], [58, 44]].map(([x, y]) => (
          <circle key={`${x}`} cx={x} cy={y} r={3.2} fill="var(--surface)" stroke="var(--teal)" strokeWidth={1.4} />
        ))}
        <path d="M2,52L56,62M2,48v8M56,58v8" stroke="var(--muted)" strokeWidth={1} fill="none" opacity={0.8} />
      </g>
    </svg>
  );
}

/** Small blueprint sketch for empty states: a sheet with a plot drawing and a pencil. */
export function BlueprintArt({ className = '' }: { className?: string }) {
  return (
    <svg className={`art ${className}`} viewBox="0 0 200 150" aria-hidden>
      <rect x="28" y="16" width="134" height="112" rx="8" fill="var(--teal-soft)" stroke="var(--teal)" strokeWidth="1.5" />
      <path d="M40,30h110M40,44h110M40,58h110M40,72h110M40,86h110M40,100h110M40,114h110M54,24v98M74,24v98M94,24v98M114,24v98M134,24v98"
        stroke="var(--teal)" strokeWidth="0.5" opacity="0.35" />
      <path d="M58,96L66,46L124,38L138,84L100,104Z" fill="var(--art-plot)" stroke="var(--teal)" strokeWidth="1.8" strokeLinejoin="round" />
      <path d="M72,90L77,56L118,50L127,80L100,93Z" fill="none" stroke="var(--ochre)" strokeWidth="1.4" strokeDasharray="4 3" />
      {[[58, 96], [66, 46], [124, 38], [138, 84], [100, 104]].map(([x, y]) => (
        <circle key={`${x}`} cx={x} cy={y} r="3" fill="var(--surface)" stroke="var(--teal)" strokeWidth="1.4" />
      ))}
      <g transform="rotate(38 160 104)">
        <rect x="150" y="60" width="12" height="62" rx="2" fill="var(--ochre)" />
        <rect x="150" y="60" width="12" height="9" fill="var(--art-stone-2)" />
        <path d="M150,122h12l-6,14z" fill="var(--art-stone)" />
        <path d="M154.2,131.8h3.6l-1.8,4.2z" fill="var(--ink)" />
      </g>
    </svg>
  );
}
