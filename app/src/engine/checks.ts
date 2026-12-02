import { PARKING_SPACE_M2, type StudyResult } from './model';
import { isVerified, type ZoneRule } from './rules';

export type CheckStatus = 'ok' | 'warn' | 'bad' | 'info';

export interface Check {
  id: 'minArea' | 'street' | 'coverage' | 'floors' | 'parking' | 'shape' | 'source';
  status: CheckStatus;
  /** Short chip label (Arabic). */
  label: string;
  title: string;
  detail: string;
}

export type Overall = 'compliant' | 'review' | 'blocked';

const fmt = (n: number, d = 0) =>
  (isFinite(n) ? n : 0).toLocaleString('en-US', { minimumFractionDigits: d, maximumFractionDigits: d });

export function runChecks(r: StudyResult, z: ZoneRule): Check[] {
  const L: Check[] = [];

  L.push(r.landArea >= z.minArea - 0.5
    ? { id: 'minArea', status: 'ok', label: 'مطابق', title: 'مساحة القطعة', detail: `${fmt(r.landArea)} م² ≥ الحد الأدنى لتصنيف ${z.name} (${fmt(z.minArea)} م²).` }
    : { id: 'minArea', status: 'warn', label: 'للمراجعة', title: 'مساحة القطعة', detail: `${fmt(r.landArea)} م² أقل من الحد الأدنى لتصنيف ${z.name} (${fmt(z.minArea)} م²). قد تنطبق أحكام القطع القائمة أو تحتاج موافقة لجنة التنظيم.` });

  const fronts = r.edgeRoles.filter(x => x === 'front').length;
  L.push(r.hasStreet || fronts > 0
    ? { id: 'street', status: 'ok', label: 'محدد', title: 'الواجهة على الشارع', detail: `الارتداد الأمامي ${fmt(z.setbackFront, 1)} م على ${fronts} ضلع.` }
    : { id: 'street', status: 'bad', label: 'ناقص', title: 'الواجهة على الشارع', detail: 'لم يُحدَّد أي ضلع على شارع. اضغط على الضلع المطل على الشارع في المخطط.' });

  L.push(r.governs === 'setbacks'
    ? { id: 'coverage', status: 'info', label: 'ملاحظة', title: 'الارتدادات تحدّ مساحة الطابق', detail: `نسبة البناء تسمح بـ ${fmt(r.coverageArea)} م² لكن المساحة داخل الارتدادات ${fmt(r.envelopeArea)} م² فقط.` }
    : r.governs === 'coverage'
      ? { id: 'coverage', status: 'ok', label: 'مطابق', title: 'نسبة البناء', detail: `${z.coverage}% من الأرض = ${fmt(r.coverageArea)} م² وتتسع داخل الارتدادات (${fmt(r.envelopeArea)} م²).` }
      : { id: 'coverage', status: 'bad', label: 'غير ممكن', title: 'المساحة القابلة للبناء', detail: 'الارتدادات لا تترك مساحة للبناء على هذه القطعة.' });

  L.push(r.requestedFloors > z.maxFloors
    ? { id: 'floors', status: 'warn', label: 'تم التقليص', title: 'عدد الطوابق', detail: `الحد الأقصى في التصنيف ${z.maxFloors} طوابق، وتم الحساب على ${z.maxFloors}.` }
    : { id: 'floors', status: 'ok', label: 'مطابق', title: 'عدد الطوابق', detail: `${r.floors} من أصل ${z.maxFloors} طوابق مسموحة.` });

  L.push({ id: 'parking', status: 'info', label: 'للتصميم', title: 'المواقف', detail: `${r.parking} موقف لـ ${r.apartments} شقة. تحتاج حوالي ${fmt(r.parking * PARKING_SPACE_M2)} م² في التسوية أو الطابق الأرضي، وهي غير محسوبة في التكلفة بعد.` });

  if (!r.isConvex)
    L.push({ id: 'shape', status: 'info', label: 'ملاحظة', title: 'شكل القطعة', detail: 'القطعة غير منتظمة (غير محدبة). خط الارتداد محسوب بإزاحة كل ضلع للداخل مع زوايا حادة، ويُنصح بمطابقته على المخطط.' });

  const s = z.source;
  L.push(isVerified(z) && s
    ? { id: 'source', status: 'ok', label: 'موثق', title: 'مصدر الاشتراطات', detail: [s.doc, s.article].filter(Boolean).join(' — ') }
    : { id: 'source', status: 'warn', label: 'بحاجة إلى تحقق', title: 'مصدر الاشتراطات', detail: 'قيم هذا التصنيف لم يُذكر مصدرها أو لم يتم التحقق منها.' });

  return L;
}

/**
 * Never claim compliance on unverified rules or with open problems:
 * any 'bad' → blocked; any 'warn' (incl. unverified source) → review.
 */
export function overallStatus(checks: readonly Check[]): Overall {
  if (checks.some(c => c.status === 'bad')) return 'blocked';
  if (checks.some(c => c.status === 'warn')) return 'review';
  return 'compliant';
}
