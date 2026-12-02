import type { ZoneRuleRecord } from './types';

/** Row shape of public.zone_rules. */
export interface ZoneRuleRow {
  id?: string;
  municipality_id: string;
  zone_code: string;
  name_ar: string;
  min_area: number | string;
  coverage_pct: number | string;
  max_floors: number;
  setback_front: number | string;
  setback_side: number | string;
  setback_rear: number | string;
  parking_per_unit: number | string;
  source_doc: string | null;
  article: string | null;
  effective_date: string | null;
  verified_by: string | null;
  verified_at: string | null;
  version: number;
  updated_at: string;
}

const num = (v: number | string) => (typeof v === 'number' ? v : parseFloat(v));
const blank = (s: string | null | undefined) => (s && s.trim() ? s.trim() : null);

export function ruleFromRow(r: ZoneRuleRow): ZoneRuleRecord {
  const doc = blank(r.source_doc);
  return {
    id: r.zone_code,
    municipalityId: r.municipality_id,
    name: r.name_ar,
    minArea: num(r.min_area),
    coverage: num(r.coverage_pct),
    maxFloors: r.max_floors,
    setbackFront: num(r.setback_front),
    setbackSide: num(r.setback_side),
    setbackRear: num(r.setback_rear),
    parkingPerUnit: num(r.parking_per_unit),
    source: doc ? {
      doc,
      article: blank(r.article) ?? undefined,
      effectiveDate: r.effective_date ?? undefined,
      verifiedBy: blank(r.verified_by) ?? undefined,
      verifiedAt: r.verified_at ?? undefined,
    } : undefined,
    version: r.version,
    updatedAt: r.updated_at,
  };
}

export function ruleToRow(z: ZoneRuleRecord): Omit<ZoneRuleRow, 'id' | 'version' | 'updated_at'> {
  return {
    municipality_id: z.municipalityId,
    zone_code: z.id,
    name_ar: z.name,
    min_area: z.minArea,
    coverage_pct: z.coverage,
    max_floors: z.maxFloors,
    setback_front: z.setbackFront,
    setback_side: z.setbackSide,
    setback_rear: z.setbackRear,
    parking_per_unit: z.parkingPerUnit,
    source_doc: blank(z.source?.doc),
    article: blank(z.source?.article),
    effective_date: z.source?.effectiveDate || null,
    verified_by: blank(z.source?.verifiedBy),
    verified_at: z.source?.verifiedAt || null,
  };
}

/** Fields whose change makes a new rule version (mirrors bump_rule_version() in SQL). */
export function ruleValuesChanged(a: ZoneRuleRecord, b: ZoneRuleRecord): boolean {
  const ra = ruleToRow(a), rb = ruleToRow(b);
  const keys = ['min_area', 'coverage_pct', 'max_floors', 'setback_front', 'setback_side', 'setback_rear', 'parking_per_unit', 'source_doc', 'article', 'verified_by'] as const;
  return keys.some(k => ra[k] !== rb[k]);
}

/** Validate before saving; returns Arabic error messages. */
export function validateRule(z: ZoneRuleRecord): string[] {
  const e: string[] = [];
  const nonNeg = (v: number) => Number.isFinite(v) && v >= 0;
  if (!z.name.trim()) e.push('اسم التصنيف مطلوب.');
  if (!(z.coverage > 0 && z.coverage <= 100)) e.push('نسبة البناء يجب أن تكون بين 0 و100.');
  if (!(Number.isInteger(z.maxFloors) && z.maxFloors >= 1)) e.push('عدد الطوابق يجب أن يكون عدداً صحيحاً ≥ 1.');
  if (![z.minArea, z.setbackFront, z.setbackSide, z.setbackRear, z.parkingPerUnit].every(nonNeg)) e.push('القيم الرقمية يجب ألا تكون سالبة.');
  if (z.source?.verifiedBy?.trim() && !z.source?.doc?.trim()) e.push('لا يمكن توثيق التحقق بدون ذكر المصدر.');
  return e;
}
