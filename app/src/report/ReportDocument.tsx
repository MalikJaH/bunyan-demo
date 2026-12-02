import { IsoView } from '../components/IsoView';
import { PlanView } from '../components/PlanView';
import { fmt } from '../lib/format';
import { DISCLAIMER, OVERALL_AR, reportDate, reportRef, reportSections } from './content';
import type { ReportSnapshot } from './snapshot';

/** The printable A4 report. Pure function of the snapshot. */
export function ReportDocument({ s, id }: { s: ReportSnapshot; id: string | null }) {
  const sections = reportSections(s);
  const [site, rules, yieldSec, finance, assumptions] = sections;
  const r = s.result;

  return (
    <article className="paper" dir="rtl" lang="ar">
      {!id && <div className="draft-mark" aria-hidden="true">مسودة</div>}
      <header className="paper-head">
        <div className="paper-office">
          {s.office.logoDataUrl && <img src={s.office.logoDataUrl} alt="" className="paper-logo" />}
          <div>
            <div className="paper-office-name">{s.office.name}</div>
            {s.office.engineerName && <div className="paper-sub">{s.office.engineerName}{s.office.engineerLicense && <> • رقم العضوية <span className="num">{s.office.engineerLicense}</span></>}</div>}
            {s.office.phone && <div className="paper-sub num">{s.office.phone}</div>}
          </div>
        </div>
        <div className="paper-meta">
          <div>{reportDate(s.createdAt)}</div>
          <div>مرجع: <span className="num">{id ? reportRef(id) : '—'}</span></div>
        </div>
      </header>

      <h1 className="paper-title">دراسة أولية لقطعة أرض</h1>
      <p className="paper-project">{s.project.name} — {s.project.municipalityName}{s.project.basin && `، حوض ${s.project.basin}`}{s.project.parcel && `، قطعة ${s.project.parcel}`}</p>

      <div className={`paper-status ${s.overall}`}>{OVERALL_AR[s.overall]}</div>

      <div className="paper-kpis">
        <Kpi k="مساحة الأرض" v={`${fmt(r.landArea)} م²`} />
        <Kpi k="مساحة الطابق" v={`${fmt(r.floorArea)} م²`} />
        <Kpi k="إجمالي البناء" v={`${fmt(r.gfa)} م²`} />
        <Kpi k="عدد الشقق" v={String(r.apartments)} />
        <Kpi k="صافي الربح" v={`${fmt(r.profit)} ₪`} neg={r.profit < 0} />
      </div>

      <div className="paper-figs">
        <figure>
          <PlanView pts={s.project.pts} street={s.project.street} r={r} label="مخطط الأرض والارتدادات" />
          <figcaption>المخطط: حدود الأرض، خط الارتداد (متقطع)، ومساحة البناء.</figcaption>
        </figure>
        <figure>
          <IsoView pts={s.project.pts} street={s.project.street} r={r} />
          <figcaption>الكتلة البنائية التوضيحية: {r.floors} طوابق.</figcaption>
        </figure>
      </div>

      <div className="paper-cols">
        <SectionTable sec={site} />
        <SectionTable sec={rules} />
      </div>
      <div className="paper-cols">
        <SectionTable sec={yieldSec} />
        <SectionTable sec={finance} />
      </div>

      <section className="paper-sec avoid-break">
        <h2>المطابقة التنظيمية</h2>
        <ul className="paper-checks">
          {s.checks.map(c => (
            <li key={c.id}><span className={`chip ${c.status}`}>{c.label}</span> <strong>{c.title}:</strong> {c.detail}</li>
          ))}
        </ul>
      </section>

      <SectionTable sec={assumptions} />

      <p className="paper-disclaimer">{DISCLAIMER}</p>

      <footer className="paper-sign avoid-break">
        <div>
          <div className="sign-label">المهندس المسؤول</div>
          <div>{s.office.engineerName || '..............................'}</div>
        </div>
        <div>
          <div className="sign-label">التوقيع والختم</div>
          <div className="sign-line" />
        </div>
      </footer>
      <div className="paper-foot">أُعدّ بواسطة بُنيان • اشتراطات الإصدار v{s.rule.version}</div>
    </article>
  );
}

function Kpi({ k, v, neg }: { k: string; v: string; neg?: boolean }) {
  return <div className={`kpi${neg ? ' neg' : ''}`}><div className="k">{k}</div><div className="v num">{v}</div></div>;
}

function SectionTable({ sec }: { sec: { title: string; rows: [string, string][] } }) {
  return (
    <section className="paper-sec avoid-break">
      <h2>{sec.title}</h2>
      <table>
        <tbody>{sec.rows.map(([k, v]) => <tr key={k}><td>{k}</td><td>{v}</td></tr>)}</tbody>
      </table>
    </section>
  );
}
