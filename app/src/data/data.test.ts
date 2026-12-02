import { describe, expect, it } from 'vitest';
import { createLocalRepo, type KV } from './localRepo';
import { ruleFromRow, ruleToRow, ruleValuesChanged, validateRule } from './rulesMap';
import { newProject } from '../state/study';
import type { ZoneRuleRecord } from './types';

const memKV = (): KV & { data: Map<string, string> } => {
  const data = new Map<string, string>();
  return { data, getItem: k => data.get(k) ?? null, setItem: (k, v) => void data.set(k, v) };
};
let tick = 0;
const clock = () => new Date(Date.UTC(2026, 11, 2, 12, 0, tick++)).toISOString();

describe('local repo', () => {
  it('creates, lists (newest first), updates, duplicates and deletes projects', async () => {
    const kv = memKV(), repo = createLocalRepo(kv, clock);
    const a = await repo.createProject(newProject(null, 'أ'));
    const b = await repo.createProject(newProject(null, 'ب'));
    expect((await repo.listProjects()).map(p => p.name)).toEqual(['ب', 'أ']);
    await repo.updateProject(a.id, { basin: '5', parcel: '112' });
    expect((await repo.listProjects())[0]).toMatchObject({ name: 'أ', basin: '5', parcel: '112' });
    await repo.createReport(b.id, { hello: 1 });
    await repo.deleteProject(b.id);
    expect(await repo.getProject(b.id)).toBeNull();
    expect(await repo.listReports(b.id)).toEqual([]);
  });

  it('persists across instances using the same storage', async () => {
    const kv = memKV();
    const p = await createLocalRepo(kv, clock).createProject(newProject(null, 'ثابتة'));
    expect((await createLocalRepo(kv, clock).getProject(p.id))?.name).toBe('ثابتة');
  });

  it('returns copies, so callers cannot mutate stored data', async () => {
    const repo = createLocalRepo(memKV(), clock);
    const p = await repo.createProject(newProject(null));
    const got = (await repo.getProject(p.id))!;
    got.pts[0][0] = 999;
    expect((await repo.getProject(p.id))!.pts[0][0]).toBe(0);
  });

  it('bumps rule versions only when values change', async () => {
    const repo = createLocalRepo(memKV(), clock);
    const [a] = await repo.listZoneRules('bethlehem');
    expect(a.version).toBe(1);
    const same = await repo.saveZoneRule({ ...a, name: a.name });
    expect(same.version).toBe(1);
    const changed = await repo.saveZoneRule({ ...a, coverage: a.coverage + 1 });
    expect(changed.version).toBe(2);
    const sourced = await repo.saveZoneRule({ ...changed, source: { doc: 'Doc', verifiedBy: 'Eng' } });
    expect(sourced.version).toBe(3);
  });

  it('uses office finance defaults for new studies', async () => {
    const p = newProject({ costPerM2: 2000, pricePerM2: 3500, efficiencyPct: 80, landPerM2: 500, permitPerM2: 40, engineeringPct: 3, contingencyPct: 5, parkingCostPerM2: 1200 });
    expect(p.finance.costPerM2).toBe(2000);
  });

  it('keeps parking uncosted for studies saved before parking cost existed', async () => {
    const { studyFromProject } = await import('../state/study');
    const repo = createLocalRepo(memKV(), clock);
    const p = await repo.createProject(newProject(null));
    const legacy = { ...p, finance: { ...p.finance } } as typeof p;
    delete (legacy.finance as Partial<typeof p.finance>).parkingCostPerM2;
    expect(studyFromProject(legacy).finance.parkingCostPerM2).toBe(0);
    expect(studyFromProject(p).finance.parkingCostPerM2).toBe(1500);
  });

  it('rejects reports for unknown projects', async () => {
    await expect(createLocalRepo(memKV(), clock).createReport('nope', {})).rejects.toThrow();
  });

  it('starts fresh when stored data is corrupt', async () => {
    const kv = memKV();
    kv.setItem('bunyan-local-db-v1', '{not json');
    expect(await createLocalRepo(kv, clock).listProjects()).toEqual([]);
  });
});

describe('rule mapping', () => {
  const row = {
    municipality_id: 'bethlehem', zone_code: 'B', name_ar: 'سكن ب', min_area: '750', coverage_pct: '40', max_floors: 4,
    setback_front: '4', setback_side: '3', setback_rear: '3', parking_per_unit: '1',
    source_doc: '  ', article: null, effective_date: null, verified_by: null, verified_at: null, version: 2, updated_at: '2026-12-02T00:00:00Z',
  };

  it('parses numeric strings and treats a blank source as missing', () => {
    const r = ruleFromRow(row);
    expect(r).toMatchObject({ id: 'B', minArea: 750, coverage: 40, setbackFront: 4, version: 2 });
    expect(r.source).toBeUndefined();
  });

  it('round-trips through the row shape', () => {
    const r: ZoneRuleRecord = { ...ruleFromRow(row), source: { doc: 'Doc', article: '12', verifiedBy: 'Eng' } };
    const back = ruleFromRow({ ...ruleToRow(r), version: 2, updated_at: row.updated_at });
    expect(back).toEqual(r);
    expect(ruleValuesChanged(r, back)).toBe(false);
  });

  it('validates rule values', () => {
    const r = ruleFromRow(row);
    expect(validateRule(r)).toEqual([]);
    expect(validateRule({ ...r, coverage: 0 })).toHaveLength(1);
    expect(validateRule({ ...r, maxFloors: 2.5 })).toHaveLength(1);
    expect(validateRule({ ...r, setbackSide: -1 })).toHaveLength(1);
    expect(validateRule({ ...r, source: { doc: '', verifiedBy: 'Eng' } })).toHaveLength(1);
  });
});
