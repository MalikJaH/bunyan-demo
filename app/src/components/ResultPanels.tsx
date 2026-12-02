import type { Dispatch, ReactNode } from 'react';
import { overallStatus, PARKING_SPACE_M2, type Check, type Finance, type StudyResult } from '../engine';
import { fmt } from '../lib/format';
import type { Action } from '../state/study';

export function Tiles({ r }: { r: StudyResult }) {
  const gov = r.governs === 'coverage' ? <span className="chip info">تحكمها نسبة البناء</span>
    : r.governs === 'setbacks' ? <span className="chip warn">تحكمها الارتدادات</span>
      : <span className="chip bad">لا مساحة للبناء</span>;
  const tiles: [string, ReactNode, string, ReactNode?, boolean?][] = [
    ['مساحة الأرض', fmt(r.landArea), 'م²'],
    ['المساحة داخل الارتدادات', fmt(r.envelopeArea), 'م²', r.envelope.length > 1 ? <span className="hint">{r.envelope.length} أجزاء منفصلة</span> : undefined],
    ['مساحة الطابق', fmt(r.floorArea), 'م²', gov, true],
    ['عدد الطوابق', r.floors, ''],
    ['إجمالي البناء', fmt(r.gfa), 'م²', undefined, true],
    ['المساحة القابلة للبيع', fmt(r.sellable), 'م²'],
    ['عدد الشقق التقديري', r.apartments, '', <span className="hint num">{r.aptsPerFloor} × {r.floors}</span>],
    ['مواقف مطلوبة', r.parking, '', <span className="hint">≈ {fmt(r.parking * PARKING_SPACE_M2)} م² مواقف</span>],
  ];
  return (
    <div className="tiles">
      {tiles.map(([k, v, u, extra, key]) => (
        <div key={k} className={`tile${key ? ' key' : ''}`}>
          <div className="k">{k}</div>
          <div className="v">{v} <small>{u}</small></div>
          {extra && <div>{extra}</div>}
        </div>
      ))}
    </div>
  );
}

const OVERALL = {
  compliant: 'مطابق مبدئياً للاشتراطات المدخلة',
  review: 'بحاجة إلى مراجعة قبل اعتماد النتيجة',
  blocked: 'لا يمكن تأكيد المطابقة',
} as const;

export function ChecksPanel({ checks }: { checks: Check[] }) {
  const o = overallStatus(checks);
  return (
    <div className="panel">
      <h2>المطابقة التنظيمية</h2>
      <div className={`status-banner ${o}`} role="status">{OVERALL[o]}</div>
      <ul className="checks">
        {checks.map(c => (
          <li key={c.id}>
            <span className={`chip ${c.status}`}>{c.label}</span>
            <div><div className="t">{c.title}</div><div className="d">{c.detail}</div></div>
          </li>
        ))}
      </ul>
    </div>
  );
}

const FIN_FIELDS: { key: keyof Finance; label: string; step: number }[] = [
  { key: 'costPerM2', label: 'تكلفة البناء للمتر (شيكل)', step: 50 },
  { key: 'pricePerM2', label: 'سعر بيع المتر (شيكل)', step: 50 },
  { key: 'efficiencyPct', label: 'كفاءة المساحة القابلة للبيع (%)', step: 1 },
  { key: 'landPerM2', label: 'سعر متر الأرض (شيكل)', step: 50 },
  { key: 'permitPerM2', label: 'رسوم الترخيص والنقابة (شيكل/م² بناء)', step: 5 },
  { key: 'engineeringPct', label: 'أتعاب التصميم والإشراف (% من البناء)', step: 0.5 },
  { key: 'contingencyPct', label: 'احتياطي طوارئ (% من البناء)', step: 0.5 },
];

export function FinancePanel({ r, finance, dispatch }: { r: StudyResult; finance: Finance; dispatch: Dispatch<Action> }) {
  const c = r.costs, max = Math.max(c.total, r.revenue) || 1, w = (v: number) => `${((v / max) * 100).toFixed(2)}%`;
  return (
    <div className="panel" style={{ marginTop: 16 }}>
      <h2>حاسبة الجدوى</h2>
      <div className="fin">
        <div>
          <div className="fin-inputs">
            {FIN_FIELDS.map(f => (
              <div className="field" key={f.key}>
                <label htmlFor={`f-${f.key}`}>{f.label}</label>
                <input type="number" id={`f-${f.key}`} step={f.step} value={finance[f.key]}
                  onChange={e => { const v = parseFloat(e.target.value); if (Number.isFinite(v)) dispatch({ type: 'setFinance', key: f.key, v }); }} />
              </div>
            ))}
          </div>
          <p className="note" style={{ marginTop: 12 }}>كل الأسعار هنا أمثلة للتجربة وليست أسعار سوق. التمويل والضرائب وتكلفة القبو والمواقف غير محسوبة بعد.</p>
        </div>
        <div className="stack" style={{ gap: 14 }}>
          <div className="bars">
            <div className="bar-row">
              <div className="lbl"><span>التكلفة الكلية</span><span className="num">{fmt(c.total)} ₪</span></div>
              <div className="bar">
                <span className="seg-build" style={{ width: w(c.construction) }} />
                <span className="seg-land" style={{ width: w(c.land) }} />
                <span className="seg-fees" style={{ width: w(c.permits + c.engineering) }} />
                <span className="seg-cont" style={{ width: w(c.contingency) }} />
              </div>
            </div>
            <div className="bar-legend">
              <span><i className="seg-build" />البناء {fmt(c.construction)}</span>
              <span><i className="seg-land" />الأرض {fmt(c.land)}</span>
              <span><i className="seg-fees" />رسوم وأتعاب {fmt(c.permits + c.engineering)}</span>
              <span><i className="seg-cont" />طوارئ {fmt(c.contingency)}</span>
            </div>
            <div className="bar-row">
              <div className="lbl"><span>إيرادات البيع</span><span className="num">{fmt(r.revenue)} ₪</span></div>
              <div className="bar"><span className="seg-rev" style={{ width: w(r.revenue) }} /></div>
            </div>
          </div>
          <div className={`profit${r.profit < 0 ? ' neg' : ''}`}>
            <div><div className="k">الفائض قبل الأرض والرسوم</div><div className="v">{fmt(r.surplus)} ₪</div></div>
            <div><div className="k">صافي الربح المتوقع</div><div className="v">{fmt(r.profit)} ₪</div></div>
            <div><div className="k">هامش الربح / العائد على الاستثمار</div><div className="v">{fmt(r.margin * 100, 1)}% / {fmt(r.roi * 100, 1)}%</div></div>
            <div><div className="k">سعر التعادل للمتر</div><div className="v">{fmt(r.breakevenPerM2)} ₪</div></div>
          </div>
        </div>
      </div>
    </div>
  );
}
