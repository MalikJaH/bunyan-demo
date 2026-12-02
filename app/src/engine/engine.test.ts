import { describe, expect, it } from 'vitest';
import {
  area, importDXF, regionArea, isConvex, largestPolygon, normalizeCCW, overallStatus, PLACEHOLDER_ZONES, runChecks, runStudy,
  type Finance, type Pt, type StudyInput, type ZoneRule,
} from './index';

const zone = (id: string) => PLACEHOLDER_ZONES.find(z => z.id === id)!;
const FIN: Finance = { costPerM2: 1800, pricePerM2: 3000, efficiencyPct: 85, landPerM2: 600, permitPerM2: 50, engineeringPct: 4, contingencyPct: 5, parkingCostPerM2: 0 };
const rect = (w: number, d: number): Pt[] => [[0, 0], [w, 0], [w, d], [0, d]];
const study = (over: Partial<StudyInput> = {}) =>
  runStudy({ pts: rect(30, 25), street: [true, false, false, false], zone: zone('B'), floors: 4, aptSize: 125, finance: FIN, ...over });

describe('geometry', () => {
  it('normalizeCCW reverses clockwise polygons and keeps edge flags on the same edges', () => {
    const cw: Pt[] = [[0, 0], [0, 10], [10, 10], [10, 0]];
    // edge 3 is (10,0)->(0,0), the bottom edge
    const { pts, edgeFlags } = normalizeCCW(cw, ['left', 'top', 'right', 'bottom']);
    expect(pts).toEqual([[10, 0], [10, 10], [0, 10], [0, 0]]);
    // new edge j: pts[j] -> pts[j+1]
    expect(edgeFlags).toEqual(['right', 'top', 'left', 'bottom']);
  });

  it('detects non-convex polygons', () => {
    expect(isConvex(rect(10, 10))).toBe(true);
    expect(isConvex([[0, 0], [20, 0], [20, 10], [10, 10], [10, 20], [0, 20]])).toBe(false);
  });
});

describe('runStudy — rectangular plot, zone B (prototype default case)', () => {
  const r = study();

  it('computes areas and envelope', () => {
    expect(r.landArea).toBeCloseTo(750);
    // 30 − 3 − 3 = 24 wide, 25 − 4 front − 3 rear = 18 deep
    expect(r.envelopeArea).toBeCloseTo(432);
    expect(r.coverageArea).toBeCloseTo(300);
    expect(r.floorArea).toBeCloseTo(300);
    expect(r.governs).toBe('coverage');
    expect(regionArea(r.footprint)).toBeCloseTo(300, 1);
  });

  it('assigns edge roles and setbacks in input order', () => {
    expect(r.edgeRoles).toEqual(['front', 'side', 'rear', 'side']);
    expect(r.edgeSetbacks).toEqual([4, 3, 3, 3]);
    expect(r.edgeLengths).toEqual([30, 25, 30, 25]);
  });

  it('computes yield', () => {
    expect(r.floors).toBe(4);
    expect(r.heightM).toBeCloseTo(12.8);
    expect(r.gfa).toBeCloseTo(1200);
    expect(r.sellable).toBeCloseTo(1020);
    expect(r.aptsPerFloor).toBe(2);
    expect(r.apartments).toBe(8);
    expect(r.parking).toBe(8);
  });

  it('computes feasibility', () => {
    expect(r.costs.construction).toBeCloseTo(2_160_000);
    expect(r.costs.land).toBeCloseTo(450_000);
    expect(r.costs.permits).toBeCloseTo(60_000);
    expect(r.costs.engineering).toBeCloseTo(86_400);
    expect(r.costs.contingency).toBeCloseTo(108_000);
    expect(r.costs.total).toBeCloseTo(2_864_400);
    expect(r.revenue).toBeCloseTo(3_060_000);
    expect(r.profit).toBeCloseTo(195_600);
    expect(r.breakevenPerM2).toBeCloseTo(2_864_400 / 1020);
  });
});

describe('runStudy — edge cases', () => {
  it('gives the same result for clockwise input and maps roles back to input edges', () => {
    const r = study({ pts: [[0, 0], [0, 25], [30, 25], [30, 0]], street: [false, false, false, true] });
    expect(r.envelopeArea).toBeCloseTo(432);
    expect(r.floorArea).toBeCloseTo(300);
    expect(r.edgeRoles).toEqual(['side', 'rear', 'side', 'front']);
  });

  it('lets setbacks govern on a small plot', () => {
    const r = study({ pts: rect(15, 20), zone: zone('C') });
    expect(r.envelopeArea).toBeCloseTo(9 * 14);
    expect(r.coverageArea).toBeCloseTo(144);
    expect(r.governs).toBe('setbacks');
    expect(r.floorArea).toBeCloseTo(126);
  });

  it('treats every edge as side when no street is set', () => {
    const r = study({ street: [false, false, false, false] });
    expect(r.hasStreet).toBe(false);
    expect(r.edgeRoles).toEqual(['side', 'side', 'side', 'side']);
    expect(r.envelopeArea).toBeCloseTo(24 * 19);
  });

  it('handles a plot with no buildable area', () => {
    const r = study({ pts: rect(5, 5) });
    expect(r.envelope).toEqual([]);
    expect(r.footprint).toEqual([]);
    expect(r.floorArea).toBe(0);
    expect(r.governs).toBe('none');
    expect(r.apartments).toBe(0);
  });

  it('caps floors at the zone maximum', () => {
    const r = study({ floors: 6 });
    expect(r.requestedFloors).toBe(6);
    expect(r.floors).toBe(4);
  });

  it('offsets every edge of a non-convex (L-shaped) plot without losing a wing', () => {
    const L: Pt[] = [[0, 0], [40, 0], [40, 20], [20, 20], [20, 40], [0, 40]];
    const r = study({ pts: L, street: [true, false, false, false, false, false] });
    expect(r.isConvex).toBe(false);
    expect(r.edgeRoles).toEqual(['front', 'side', 'rear', 'side', 'rear', 'side']);
    // bottom wing [3,37]×[4,17] + top wing [3,17]×[17,37]
    expect(r.envelopeArea).toBeCloseTo(34 * 13 + 14 * 20, 6);
    expect(r.landArea).toBeCloseTo(1200);
    expect(r.governs).toBe('coverage');
    expect(regionArea(r.footprint)).toBeCloseTo(480, 1);
    expect(runChecks(r, zone('B')).some(c => c.id === 'shape')).toBe(true);
  });

  it('keeps the footprint inside the envelope on irregular plots', () => {
    const P: Pt[] = [[0, 0], [30, 0], [30, 10], [12, 12], [30, 30], [0, 30]];
    const r = study({ pts: P, street: [true, false, false, false, false, false], zone: zone('C') });
    const onEdge = (p: Pt, ring: Pt[]) => ring.some((a, i) => {
      const b = ring[(i + 1) % ring.length], dx = b[0] - a[0], dy = b[1] - a[1];
      const t = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / (dx * dx + dy * dy)));
      return Math.hypot(a[0] + t * dx - p[0], a[1] + t * dy - p[1]) < 1e-6;
    });
    const inside = (p: Pt, ring: Pt[]) => {
      if (onEdge(p, ring)) return true;
      let c = false;
      for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
        const [xi, yi] = ring[i], [xj, yj] = ring[j];
        if ((yi > p[1]) !== (yj > p[1]) && p[0] < ((xj - xi) * (p[1] - yi)) / (yj - yi) + xi) c = !c;
      }
      return c;
    };
    expect(r.footprint.length).toBeGreaterThan(0);
    // also check a coverage-governed case where the footprint is a strict inset
    const small = study({ pts: P, street: [true, false, false, false, false, false], zone: { ...zone('C'), coverage: 20 } });
    expect(small.governs).toBe('coverage');
    for (const ring of small.footprint) for (const p of ring) expect(small.envelope.some(e => inside(p, e))).toBe(true);
    for (const ring of r.footprint) for (const p of ring) expect(r.envelope.some(e => inside(p, e))).toBe(true);
    expect(regionArea(r.footprint)).toBeLessThanOrEqual(r.envelopeArea + 1e-6);
  });

  it('splits the envelope when a narrow neck is consumed by setbacks', () => {
    // two 20×20 lobes joined by a 4 m wide neck; 3 m side setbacks close the neck
    const P: Pt[] = [[0, 0], [20, 0], [20, 8], [30, 8], [30, 0], [50, 0], [50, 20], [30, 20], [30, 12], [20, 12], [20, 20], [0, 20]];
    const r = study({ pts: P, street: P.map(() => false), zone: zone('C') });
    expect(r.envelope).toHaveLength(2);
    expect(r.envelopeArea).toBeCloseTo(2 * 14 * 14, 6);
  });

  it('applies manual edge roles (corner plot)', () => {
    const auto = study({ street: [true, true, false, false] });
    expect(auto.edgeRoles).toEqual(['front', 'front', 'rear', 'side']);
    const r = study({ street: [true, true, false, false], roleOverride: [null, null, 'side', null] });
    expect(r.edgeRoles).toEqual(['front', 'front', 'side', 'side']);
    expect(r.edgeRoleManual).toEqual([false, false, true, false]);
    // x ∈ [3, 26], y ∈ [4, 22]
    expect(r.envelopeArea).toBeCloseTo(23 * 18);
  });

  it('adds parking construction to costs and applies fees/contingency to it', () => {
    const r = study({ finance: { ...FIN, parkingCostPerM2: 1000 } });
    expect(r.costs.parkingArea).toBe(8 * 25);
    expect(r.costs.parking).toBeCloseTo(200_000);
    expect(r.costs.engineering).toBeCloseTo((2_160_000 + 200_000) * 0.04);
    expect(r.costs.total).toBeCloseTo(2_864_400 + 200_000 * 1.09);
    expect(runChecks(r, zone('B')).find(c => c.id === 'parking')!.detail).toContain('محسوبة في التكلفة');
  });

  it('flags self-intersecting outlines as an error', () => {
    const bowtie: Pt[] = [[0, 0], [30, 25], [30, 0], [0, 25]];
    const r = study({ pts: bowtie });
    expect(r.isSimple).toBe(false);
    const checks = runChecks(r, zone('B'));
    expect(checks.find(c => c.id === 'shape')!.status).toBe('bad');
    expect(overallStatus(checks)).toBe('blocked');
    expect(study().isSimple).toBe(true);
  });

  it('rejects polygons with fewer than 3 vertices', () => {
    expect(() => study({ pts: [[0, 0], [1, 0]], street: [true, false] })).toThrow();
  });
});

describe('Arabic counts', () => {
  it('follows number agreement', async () => {
    const { countAr } = await import('./checks');
    const w = { one: 'موقف واحد', two: 'موقفان', plural: 'مواقف', acc: 'موقفاً' };
    expect([0, 1, 2, 3, 10, 11, 25, 103].map(n => countAr(n, w)))
      .toEqual(['0 مواقف', 'موقف واحد', 'موقفان', '3 مواقف', '10 مواقف', '11 موقفاً', '25 موقفاً', '103 مواقف']);
  });
});

describe('checks', () => {
  const verified: ZoneRule = { ...zone('B'), source: { doc: 'Test master plan', article: '12', verifiedBy: 'Eng. Test' } };

  it('never reports compliant on placeholder (unverified) rules', () => {
    const checks = runChecks(study(), zone('B'));
    expect(checks.find(c => c.id === 'source')!.status).toBe('warn');
    expect(overallStatus(checks)).toBe('review');
  });

  it('reports compliant when rules are verified and nothing is open', () => {
    const checks = runChecks(study({ zone: verified }), verified);
    expect(checks.find(c => c.id === 'source')!.detail).toBe('Test master plan — 12');
    expect(overallStatus(checks)).toBe('compliant');
  });

  it('blocks when no street frontage is set', () => {
    const checks = runChecks(study({ zone: verified, street: [false, false, false, false] }), verified);
    expect(checks.find(c => c.id === 'street')!.status).toBe('bad');
    expect(overallStatus(checks)).toBe('blocked');
  });

  it('warns on undersized plot and capped floors', () => {
    const checks = runChecks(study({ pts: rect(15, 20), floors: 6 }), zone('B'));
    expect(checks.find(c => c.id === 'minArea')!.status).toBe('warn');
    expect(checks.find(c => c.id === 'floors')!.status).toBe('warn');
  });
});

describe('DXF import', () => {
  const lw = (pts: Pt[]) => ['0', 'LWPOLYLINE', '90', String(pts.length), '70', '1', ...pts.flatMap(p => ['10', String(p[0]), '20', String(p[1])])];
  const pl = (pts: Pt[]) => ['0', 'POLYLINE', '66', '1', ...pts.flatMap(p => ['0', 'VERTEX', '10', String(p[0]), '20', String(p[1])]), '0', 'SEQEND'];
  const dxf = (...ents: string[][]) => ['0', 'SECTION', '2', 'ENTITIES', ...ents.flat(), '0', 'ENDSEC', '0', 'EOF'].join('\r\n');

  it('picks the largest closed polyline of either kind', () => {
    const txt = dxf(pl([[0, 0], [1, 0], [1, 1]]), lw([[0, 0], [10, 0], [10, 10], [0, 10]]), ['0', 'LINE', '10', '0', '20', '0']);
    expect(area(largestPolygon(txt)!)).toBeCloseTo(100);
  });

  it('reads POLYLINE/VERTEX entities and drops a repeated closing vertex', () => {
    const p = largestPolygon(dxf(pl([[0, 0], [5, 0], [5, 4], [0, 4], [0, 0]])))!;
    expect(p).toHaveLength(4);
    expect(area(p)).toBeCloseTo(20);
  });

  it('converts millimetre drawings, moves to origin and guesses the street', () => {
    const r = importDXF(dxf(lw([[1000, 2000], [31000, 2000], [31000, 27000], [1000, 27000]])))!;
    expect(r.convertedFromMm).toBe(true);
    expect(r.pts).toEqual([[0, 0], [30, 0], [30, 25], [0, 25]]);
    expect(r.street).toEqual([true, false, false, false]);
  });

  it('orients clockwise drawings counter-clockwise and keeps metres', () => {
    const r = importDXF(dxf(lw([[100, 100], [100, 125], [130, 125], [130, 100]])))!;
    expect(r.convertedFromMm).toBe(false);
    expect(area(r.pts)).toBeCloseTo(750);
    const lowIdx = r.street.indexOf(true);
    expect(r.pts[lowIdx][1]).toBe(0);
    expect(r.pts[(lowIdx + 1) % 4][1]).toBe(0);
  });

  it('returns null when there is no polygon', () => {
    expect(importDXF(dxf(['0', 'LINE', '10', '0', '20', '0']))).toBeNull();
  });
});
