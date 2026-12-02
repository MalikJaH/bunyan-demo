import { overallStatus, runChecks, runStudy, type Check, type Overall, type StudyResult } from '../engine';
import type { Office, ProjectRecord, ZoneRuleRecord } from '../data';

export const SNAPSHOT_VERSION = 1;

/**
 * Everything a report shows, frozen at export time. Rendering a saved report
 * reads only this object, so it looks the same after rules, office details or
 * the engine change.
 */
export interface ReportSnapshot {
  v: typeof SNAPSHOT_VERSION;
  createdAt: string;
  project: Pick<ProjectRecord, 'id' | 'name' | 'basin' | 'parcel' | 'pts' | 'street' | 'roleOverride' | 'floors' | 'aptSize' | 'finance'> & {
    municipalityName: string;
  };
  office: Pick<Office, 'name' | 'engineerName' | 'engineerLicense' | 'phone'> & { logoDataUrl: string | null };
  rule: ZoneRuleRecord;
  result: StudyResult;
  checks: Check[];
  overall: Overall;
}

export interface SnapshotInput {
  project: ProjectRecord;
  rule: ZoneRuleRecord;
  office: Office;
  municipalityName: string;
  logoDataUrl: string | null;
  now: string;
}

export function buildSnapshot({ project: p, rule, office, municipalityName, logoDataUrl, now }: SnapshotInput): ReportSnapshot {
  const result = runStudy({
    pts: p.pts, street: p.street, roleOverride: p.roleOverride, zone: rule,
    floors: p.floors, aptSize: p.aptSize, finance: p.finance,
  });
  const checks = runChecks(result, rule);
  // deep copy: the snapshot must not share arrays with live editor state
  return structuredClone({
    v: SNAPSHOT_VERSION,
    createdAt: now,
    project: {
      id: p.id, name: p.name, basin: p.basin, parcel: p.parcel, pts: p.pts, street: p.street,
      roleOverride: p.roleOverride, floors: p.floors, aptSize: p.aptSize, finance: p.finance, municipalityName,
    },
    office: { name: office.name, engineerName: office.engineerName, engineerLicense: office.engineerLicense, phone: office.phone, logoDataUrl },
    rule,
    result,
    checks,
    overall: overallStatus(checks),
  } satisfies ReportSnapshot);
}

export function isReportSnapshot(x: unknown): x is ReportSnapshot {
  const s = x as ReportSnapshot | null;
  return !!s && s.v === SNAPSHOT_VERSION && !!s.project && !!s.rule && !!s.result && Array.isArray(s.checks);
}

/** Fetch an image URL and inline it, so the snapshot does not depend on storage links. */
export async function toDataUrl(url: string | null): Promise<string | null> {
  if (!url) return null;
  if (url.startsWith('data:')) return url;
  try {
    const blob = await (await fetch(url)).blob();
    return await new Promise<string>((res, rej) => {
      const rd = new FileReader();
      rd.onload = () => res(String(rd.result));
      rd.onerror = () => rej(rd.error);
      rd.readAsDataURL(blob);
    });
  } catch {
    return null;
  }
}
