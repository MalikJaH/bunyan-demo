import { useEffect, useState } from 'react';
import { repo, type ProjectRecord, type ReportRecord } from '../data';
import { href, navigate } from '../lib/router';
import { reportDate, reportRef, reportText } from '../report/content';
import { ReportDocument } from '../report/ReportDocument';
import { buildSnapshot, isReportSnapshot, toDataUrl, type ReportSnapshot } from '../report/snapshot';
import { useSession } from '../state/session';

interface Loaded {
  project: ProjectRecord;
  reports: ReportRecord[];
  /** The report shown: a saved one, or a live draft when none is selected. */
  shown: { id: string | null; snapshot: ReportSnapshot } | null;
  problem: string | null;
}

export function ReportPage({ id, reportId }: { id: string; reportId?: string }) {
  const { session } = useSession();
  const [data, setData] = useState<Loaded | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [copyMsg, setCopyMsg] = useState('');
  const [fallbackText, setFallbackText] = useState<string | null>(null);

  useEffect(() => {
    if (!session) return;
    let live = true;
    (async () => {
      try {
        const project = await repo.getProject(id);
        if (!project) throw new Error('الدراسة غير موجودة أو لا تملك صلاحية الوصول إليها.');
        const reports = await repo.listReports(id);
        let shown: Loaded['shown'] = null, problem: string | null = null;
        if (reportId) {
          const rec = reports.find(r => r.id === reportId) ?? await repo.getReport(reportId);
          if (rec && isReportSnapshot(rec.snapshot)) shown = { id: rec.id, snapshot: rec.snapshot };
          else problem = 'تعذّر عرض هذا التقرير.';
        } else {
          const [rules, munis, logo] = await Promise.all([
            repo.listZoneRules(project.municipalityId),
            repo.listMunicipalities(),
            repo.logoUrl(session.office).then(toDataUrl),
          ]);
          const rule = rules.find(z => z.id === project.zoneCode);
          if (!rule) problem = 'التصنيف التنظيمي لهذه الدراسة غير موجود. افتح الدراسة واختر التصنيف.';
          else shown = {
            id: null,
            snapshot: buildSnapshot({
              project, rule, office: session.office, logoDataUrl: logo, now: new Date().toISOString(),
              municipalityName: munis.find(m => m.id === project.municipalityId)?.name ?? project.municipalityId,
            }),
          };
        }
        if (live) setData({ project, reports, shown, problem });
      } catch (e) {
        if (live) setError(e instanceof Error ? e.message : String(e));
      }
    })();
    return () => { live = false; };
  }, [id, reportId, session]);

  useEffect(() => {
    if (!data?.shown) return;
    const prev = document.title;
    // the browser offers the page title as the PDF file name
    document.title = `بنيان - ${data.project.name}${data.shown.id ? ` - ${reportRef(data.shown.id)}` : ''}`;
    return () => { document.title = prev; };
  }, [data]);

  if (error) return <div className="panel empty"><p>{error}</p><a className="btn ghost" href={href.projects()}>العودة إلى الدراسات</a></div>;
  if (!data) return <div className="panel empty"><p>جارٍ التحميل…</p></div>;

  const { project, reports, shown, problem } = data;

  const issue = async () => {
    if (!shown || shown.id) return;
    setBusy(true);
    try {
      const snap = { ...shown.snapshot, createdAt: new Date().toISOString() };
      const rec = await repo.createReport(project.id, snap);
      repo.track('report_exported', { overall: snap.overall });
      navigate(href.report(project.id, rec.id));
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally { setBusy(false); }
  };

  const copy = async () => {
    if (!shown) return;
    const text = reportText(shown.snapshot, shown.id ?? '');
    try { await navigator.clipboard.writeText(text); setCopyMsg('تم نسخ الملخص.'); setFallbackText(null); }
    catch { setFallbackText(text); setCopyMsg('انسخ النص من المربع أدناه.'); }
  };

  return (
    <div className="report-layout">
      <div className="page-head no-print">
        <h2 className="page-title">التقرير — {project.name}</h2>
        <div className="actions">
          <a className="btn ghost small" href={href.study(project.id)}>العودة إلى الدراسة</a>
          {shown && !shown.id && <button className="btn" onClick={issue} disabled={busy}>{busy ? 'جارٍ الحفظ…' : 'إصدار التقرير وحفظه'}</button>}
          {shown?.id && <button className="btn" onClick={() => window.print()}>طباعة / حفظ PDF</button>}
          {shown && <button className="btn ghost small" onClick={copy}>نسخ الملخص</button>}
          {copyMsg && <span className="ok-text" role="status">{copyMsg}</span>}
        </div>
      </div>
      {fallbackText && <textarea className="copy-fallback no-print" readOnly value={fallbackText} onFocus={e => e.currentTarget.select()} />}

      <div className="report-grid">
        <aside className="panel no-print report-list">
          <h3>التقارير الصادرة</h3>
          {reports.length === 0 && <p className="hint">لم يصدر أي تقرير لهذه الدراسة بعد.</p>}
          <ul>
            <li><a href={href.report(project.id)} aria-current={!shown?.id ? 'page' : undefined}>مسودة من القيم الحالية</a></li>
            {reports.map(r => (
              <li key={r.id}>
                <a href={href.report(project.id, r.id)} aria-current={shown?.id === r.id ? 'page' : undefined}>
                  <span className="num">{reportRef(r.id)}</span> — {reportDate(r.createdAt)}
                </a>
              </li>
            ))}
          </ul>
          <p className="hint">التقرير الصادر نسخة ثابتة: لا يتغير إذا تغيّرت الدراسة أو الاشتراطات لاحقاً.</p>
          {shown && !shown.id && <p className="hint">هذه مسودة. اضغط «إصدار التقرير وحفظه» ثم «طباعة / حفظ PDF» واختر «حفظ كـ PDF» من نافذة الطباعة.</p>}
        </aside>
        <div className="paper-wrap">
          {problem && <p className="note warn-note">{problem}</p>}
          {shown && <ReportDocument s={shown.snapshot} id={shown.id} />}
        </div>
      </div>
    </div>
  );
}
