import { useCallback, useEffect, useState } from 'react';
import { BlueprintArt, HillsideArt } from '../components/Art';
import { repo, type ProjectSummary } from '../data';
import { href, navigate } from '../lib/router';
import { useSession } from '../state/session';
import { newProject } from '../state/study';

const dateFmt = (iso: string) =>
  new Date(iso).toLocaleDateString('ar-EG-u-nu-latn', { year: 'numeric', month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });

export function ProjectsPage() {
  const { session } = useSession();
  const [list, setList] = useState<ProjectSummary[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [q, setQ] = useState('');

  const load = useCallback(async () => {
    try { setList(await repo.listProjects()); setError(null); }
    catch (e) { setError(e instanceof Error ? e.message : String(e)); }
  }, []);
  useEffect(() => { void load(); }, [load]);

  const act = async (fn: () => Promise<void>) => {
    setBusy(true);
    try { await fn(); } catch (e) { setError(e instanceof Error ? e.message : String(e)); } finally { setBusy(false); }
  };

  const create = () => act(async () => {
    const p = await repo.createProject(newProject(session?.office.financeDefaults ?? null));
    repo.track('study_created');
    navigate(href.study(p.id));
  });
  const duplicate = (id: string) => act(async () => {
    const src = await repo.getProject(id);
    if (!src) throw new Error('الدراسة غير موجودة.');
    const { id: _id, createdAt: _c, updatedAt: _u, ...rest } = src;
    void _id; void _c; void _u;
    await repo.createProject({ ...rest, name: `${src.name} (نسخة)`, dxfPath: null });
    repo.track('study_duplicated');
    await load();
  });
  const remove = (p: ProjectSummary) => act(async () => {
    if (!window.confirm(`حذف الدراسة «${p.name}» وكل تقاريرها؟ لا يمكن التراجع عن الحذف.`)) return;
    await repo.deleteProject(p.id);
    await load();
  });

  const needle = q.trim();
  const shown = (list ?? []).filter(p => !needle || [p.name, p.basin, p.parcel].some(x => x.includes(needle)));

  return (
    <>
      <section className="hero">
        <div className="hero-text">
          <p className="eyebrow">{session?.office.name}</p>
          <h2>من قطعة الأرض إلى قرار البناء</h2>
          <p className="lead">الارتدادات والطوابق والمطابقة والجدوى لأي قطعة في بيت لحم، في دراسة واحدة وتقرير جاهز للمالك.</p>
          <div className="hero-cta">
            <button className="btn btn-lg" onClick={create} disabled={busy}>+ دراسة جديدة</button>
            <a className="btn ghost" href={href.help()}>كيف تعمل؟</a>
          </div>
          {list && list.length > 0 && (
            <dl className="hero-stats">
              <div><dt>دراسات</dt><dd className="num">{list.length}</dd></div>
              <div><dt>آخر تعديل</dt><dd>{dateFmt(list[0].updatedAt).split('،')[0]}</dd></div>
            </dl>
          )}
        </div>
        <HillsideArt className="hero-art" />
      </section>

      <div className="page-head">
        <h2 className="page-title">الدراسات</h2>
        <div className="actions">
          {list && list.length > 3 && <input className="search" type="search" placeholder="بحث بالاسم أو الحوض أو القطعة" value={q} onChange={e => setQ(e.target.value)} aria-label="بحث" />}
        </div>
      </div>
      {error && <p className="note warn-note" role="alert">{error}</p>}
      {!list && !error && <div className="panel empty"><p>جارٍ التحميل…</p></div>}
      {list && list.length === 0 && (
        <div className="panel empty">
          <BlueprintArt className="empty-art" />
          <h3>لا توجد دراسات بعد</h3>
          <p>ابدأ دراسة جديدة: ارفع مخطط المساحة (DXF) أو أدخل أبعاد القطعة، واختر التصنيف التنظيمي.</p>
          <button className="btn" onClick={create} disabled={busy}>+ دراسة جديدة</button>
        </div>
      )}
      {list && list.length > 0 && (
        <div className="panel">
          <div className="tbl-wrap">
            <table className="list">
              <thead><tr><th>الدراسة</th><th>الحوض / القطعة</th><th>التصنيف</th><th>آخر تعديل</th><th></th></tr></thead>
              <tbody>
                {shown.map(p => (
                  <tr key={p.id}>
                    <td><a href={href.study(p.id)}><strong>{p.name}</strong></a></td>
                    <td className="num" data-label="الحوض / القطعة">{p.basin || '—'} / {p.parcel || '—'}</td>
                    <td data-label="التصنيف">{p.zoneCode}</td>
                    <td className="muted" data-label="آخر تعديل">{dateFmt(p.updatedAt)}</td>
                    <td className="row-actions">
                      <a className="btn ghost small" href={href.report(p.id)}>التقرير</a>
                      <button className="btn ghost small" onClick={() => duplicate(p.id)} disabled={busy}>نسخ</button>
                      <button className="btn ghost small danger" onClick={() => remove(p)} disabled={busy}>حذف</button>
                    </td>
                  </tr>
                ))}
                {shown.length === 0 && <tr><td colSpan={5} className="muted">لا نتائج مطابقة.</td></tr>}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </>
  );
}
