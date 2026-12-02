import { describe, expect, it } from 'vitest';
import { PLACEHOLDER_ZONES } from '../engine';
import type { Office, ProjectRecord, ZoneRuleRecord } from '../data';
import { newProject } from '../state/study';
import { reportRef, reportSections, reportText } from './content';
import { buildSnapshot, isReportSnapshot } from './snapshot';

const rule: ZoneRuleRecord = { ...PLACEHOLDER_ZONES[1], municipalityId: 'bethlehem', version: 3, updatedAt: '2026-12-01T00:00:00Z' };
const office: Office = { id: 'o', name: 'مكتب', logo: null, engineerName: 'م. س', engineerLicense: '1', phone: '', financeDefaults: null };
const project: ProjectRecord = { ...newProject(null, 'قطعة'), id: 'p', createdAt: '', updatedAt: '', basin: '5', parcel: '112', zoneCode: 'B' };
const snap = () => buildSnapshot({ project, rule, office, municipalityName: 'بيت لحم', logoDataUrl: null, now: '2026-12-02T10:00:00Z' });

describe('report snapshot', () => {
  it('freezes inputs, rule and results', () => {
    const s = snap();
    expect(isReportSnapshot(s)).toBe(true);
    expect(s.rule.version).toBe(3);
    expect(s.result.floorArea).toBeGreaterThan(0);
    expect(s.overall).toBe('review'); // placeholder rule is unverified
    expect(s.project).toMatchObject({ name: 'قطعة', basin: '5', parcel: '112', municipalityName: 'بيت لحم' });
  });

  it('does not share data with the live project or rule', () => {
    const p = structuredClone(project), z = { ...rule };
    const s = buildSnapshot({ project: p, rule: z, office, municipalityName: 'بيت لحم', logoDataUrl: null, now: '2026-12-02T10:00:00Z' });
    const before = JSON.stringify(s);
    p.pts[0][0] = 123; p.finance.costPerM2 = 1; z.coverage = 99; p.street[0] = !p.street[0];
    expect(JSON.stringify(s)).toBe(before);
  });

  it('says verified only for sourced, verified rules', () => {
    const verified = { ...rule, source: { doc: 'الوثيقة', article: '9', verifiedBy: 'م. ع' } };
    const s = buildSnapshot({ project, rule: verified, office, municipalityName: 'بيت لحم', logoDataUrl: null, now: '2026-12-02T10:00:00Z' });
    const rows = Object.fromEntries(reportSections(s)[1].rows);
    expect(rows['المصدر']).toContain('الوثيقة');
    expect(rows['المصدر']).toContain('المادة 9');
    expect(rows['حالة التحقق']).toContain('م. ع');
    const rowsU = Object.fromEntries(reportSections(snap())[1].rows);
    expect(rowsU['حالة التحقق']).toContain('غير موثقة');
  });

  it('rejects malformed snapshots', () => {
    expect(isReportSnapshot(null)).toBe(false);
    expect(isReportSnapshot({ v: 1 })).toBe(false);
    expect(isReportSnapshot({ ...snap(), v: 2 })).toBe(false);
  });

  it('produces a plain-text summary with reference, status, checks and disclaimer', () => {
    const t = reportText(snap(), 'abcd1234-ef56');
    expect(t).toContain('ABCD1234');
    expect(t).toContain('بحاجة إلى مراجعة');
    expect(t).toContain('المطابقة التنظيمية');
    expect(t).toContain('لا يحل محل التصميم الهندسي');
    expect(reportRef('8b64d1cb-9938-407a')).toBe('8B64D1CB');
  });
});
