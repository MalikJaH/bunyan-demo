import { isVerified, FLOOR_HEIGHT_M } from '../engine';
import { fmt } from '../lib/format';
import type { ReportSnapshot } from './snapshot';

export type Row = [label: string, value: string];
export interface Section { title: string; rows: Row[] }

export const OVERALL_AR = {
  compliant: 'مطابق مبدئياً للاشتراطات المدخلة',
  review: 'بحاجة إلى مراجعة قبل اعتماد النتيجة',
  blocked: 'لا يمكن تأكيد المطابقة',
} as const;

export const DISCLAIMER =
  'هذا التقرير دراسة أولية استرشادية لتقدير الإمكانيات البنائية والجدوى، ولا يحل محل التصميم الهندسي المعتمد أو موافقات الجهات المختصة. الأسعار والتكاليف افتراضات يحددها المستخدم.';

export const reportDate = (iso: string) =>
  new Date(iso).toLocaleDateString('ar-EG-u-nu-latn', { year: 'numeric', month: 'long', day: 'numeric' });

/** Short human reference for a report (first 8 chars of its id). */
export const reportRef = (id: string) => id.replace(/-/g, '').slice(0, 8).toUpperCase();

/** All tabular sections of a report, shared by the printable page and the plain-text summary. */
export function reportSections(s: ReportSnapshot): Section[] {
  const { project: p, rule: z, result: r } = s;
  const src = z.source;
  return [
    {
      title: 'الموقع',
      rows: [
        ['المحافظة / الهيئة المحلية', p.municipalityName],
        ['الحوض', p.basin || '—'],
        ['رقم القطعة', p.parcel || '—'],
        ['مساحة الأرض', `${fmt(r.landArea)} م²`],
        ['التصنيف التنظيمي', z.name],
      ],
    },
    {
      title: 'الاشتراطات المطبقة',
      rows: [
        ['نسبة البناء', `${z.coverage}%`],
        ['أقصى عدد طوابق', String(z.maxFloors)],
        ['الارتدادات (أمامي / جانبي / خلفي)', `${z.setbackFront} / ${z.setbackSide} / ${z.setbackRear} م`],
        ['أقل مساحة قطعة', `${fmt(z.minArea)} م²`],
        ['مواقف لكل شقة', String(z.parkingPerUnit)],
        ['المصدر', src?.doc ? [src.doc, src.article && `المادة ${src.article}`, src.effectiveDate && `معتمد ${src.effectiveDate}`].filter(Boolean).join(' — ') : 'غير مذكور'],
        ['حالة التحقق', isVerified(z) ? `تم التحقق: ${src?.verifiedBy}${src?.verifiedAt ? ` (${src.verifiedAt})` : ''}` : 'قيم غير موثقة — بحاجة إلى تحقق'],
        ['إصدار الاشتراطات', `v${z.version}`],
      ],
    },
    {
      title: 'الإمكانيات البنائية',
      rows: [
        ['المساحة داخل الارتدادات', `${fmt(r.envelopeArea)} م²`],
        ['مساحة البناء المسموحة بنسبة البناء', `${fmt(r.coverageArea)} م²`],
        ['مساحة الطابق', `${fmt(r.floorArea)} م² (${r.governs === 'coverage' ? 'تحكمها نسبة البناء' : r.governs === 'setbacks' ? 'تحكمها الارتدادات' : 'لا مساحة للبناء'})`],
        ['عدد الطوابق', `${r.floors} (ارتفاع تقديري ${fmt(r.floors * FLOOR_HEIGHT_M, 1)} م)`],
        ['إجمالي مساحة البناء', `${fmt(r.gfa)} م²`],
        ['المساحة القابلة للبيع', `${fmt(r.sellable)} م²`],
        ['عدد الشقق التقديري', `${r.apartments} (${r.aptsPerFloor} في الطابق)`],
        ['مواقف مطلوبة', String(r.parking)],
      ],
    },
    {
      title: 'الجدوى التقديرية',
      rows: [
        ['تكلفة البناء', `${fmt(r.costs.construction)} ₪`],
        ['تكلفة المواقف / التسوية', r.costs.parking > 0 ? `${fmt(r.costs.parking)} ₪ (${fmt(r.costs.parkingArea)} م²)` : 'غير محسوبة'],
        ['تكلفة الأرض', `${fmt(r.costs.land)} ₪`],
        ['رسوم الترخيص وأتعاب التصميم', `${fmt(r.costs.permits + r.costs.engineering)} ₪`],
        ['احتياطي طوارئ', `${fmt(r.costs.contingency)} ₪`],
        ['التكلفة الكلية', `${fmt(r.costs.total)} ₪`],
        ['إيرادات البيع', `${fmt(r.revenue)} ₪`],
        ['صافي الربح المتوقع', `${fmt(r.profit)} ₪`],
        ['هامش الربح / العائد على الاستثمار', `${fmt(r.margin * 100, 1)}% / ${fmt(r.roi * 100, 1)}%`],
        ['سعر التعادل للمتر', `${fmt(r.breakevenPerM2)} ₪`],
      ],
    },
    {
      title: 'الافتراضات',
      rows: [
        ['تكلفة البناء للمتر', `${fmt(p.finance.costPerM2)} ₪`],
        ['سعر بيع المتر', `${fmt(p.finance.pricePerM2)} ₪`],
        ['كفاءة المساحة القابلة للبيع', `${p.finance.efficiencyPct}%`],
        ['سعر متر الأرض', `${fmt(p.finance.landPerM2)} ₪`],
        ['رسوم الترخيص والنقابة', `${fmt(p.finance.permitPerM2)} ₪/م²`],
        ['أتعاب التصميم والإشراف', `${p.finance.engineeringPct}% من الأعمال`],
        ['احتياطي طوارئ', `${p.finance.contingencyPct}% من الأعمال`],
        ['تكلفة متر المواقف / التسوية', p.finance.parkingCostPerM2 ? `${fmt(p.finance.parkingCostPerM2)} ₪` : 'غير محسوبة'],
        ['متوسط مساحة الشقة', `${fmt(p.aptSize)} م²`],
        ['ارتفاع الطابق', `${FLOOR_HEIGHT_M} م`],
      ],
    },
  ];
}

/** Plain-text summary for copy/paste (messages, email). */
export function reportText(s: ReportSnapshot, id: string): string {
  const head = `بُنيان — دراسة أولية لقطعة أرض\n${s.project.name}\n${s.office.name} • ${reportDate(s.createdAt)} • مرجع ${reportRef(id)}\nالنتيجة: ${OVERALL_AR[s.overall]}`;
  const body = reportSections(s).map(sec => `\n${sec.title}\n${sec.rows.map(([k, v]) => `- ${k}: ${v}`).join('\n')}`).join('\n');
  const checks = `\nالمطابقة التنظيمية\n${s.checks.map(c => `- [${c.label}] ${c.title}: ${c.detail}`).join('\n')}`;
  return `${head}\n${body}\n${checks}\n\n${DISCLAIMER}`;
}
