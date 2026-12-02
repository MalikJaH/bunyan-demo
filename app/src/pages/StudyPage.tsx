import { useEffect, useMemo, useReducer, useRef, useState } from 'react';
import { FLOOR_HEIGHT_M, overallStatus, runChecks, runStudy, type Check, type StudyResult, type ZoneRule } from '../engine';
import { IconRotate } from '../components/Icons';
import { repo, type ProjectRecord, type ZoneRuleRecord } from '../data';
import { InputsPanel } from '../components/InputsPanel';
import { IsoView } from '../components/IsoView';
import { PlanView } from '../components/PlanView';
import { ChecksPanel, FinancePanel, Tiles } from '../components/ResultPanels';
import { fmt } from '../lib/format';
import { href } from '../lib/router';
import { reducer, studyFromProject, studyToPatch, type StudyState } from '../state/study';

type SaveState = 'saved' | 'saving' | 'error';
const SAVE_LABEL: Record<SaveState, string> = { saved: 'محفوظ', saving: 'جارٍ الحفظ…', error: 'تعذّر الحفظ — سيُعاد المحاولة' };
const AUTOSAVE_MS = 600;

/** Loads a project + its municipality's rules, then hands off to the editor. */
export function StudyPage({ id }: { id: string }) {
  const [data, setData] = useState<{ project: ProjectRecord; rules: ZoneRuleRecord[] } | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let live = true;
    (async () => {
      try {
        const project = await repo.getProject(id);
        if (!project) throw new Error('الدراسة غير موجودة أو لا تملك صلاحية الوصول إليها.');
        const rules = await repo.listZoneRules(project.municipalityId);
        if (!rules.length) throw new Error('لا توجد اشتراطات مُدخلة لهذه الهيئة المحلية.');
        if (live) setData({ project, rules });
      } catch (e) {
        if (live) setError(e instanceof Error ? e.message : String(e));
      }
    })();
    return () => { live = false; };
  }, [id]);

  if (error) return <div className="panel empty"><p>{error}</p><a className="btn ghost" href={href.projects()}>العودة إلى الدراسات</a></div>;
  if (!data) return <div className="panel empty"><p>جارٍ التحميل…</p></div>;
  return <StudyEditor key={id} project={data.project} rules={data.rules} />;
}

const RULE_FIELDS: [keyof ZoneRule, string][] = [
  ['minArea', 'أقل مساحة'], ['coverage', 'نسبة البناء'], ['maxFloors', 'أقصى طوابق'], ['setbackFront', 'الارتداد الأمامي'],
  ['setbackSide', 'الارتداد الجانبي'], ['setbackRear', 'الارتداد الخلفي'], ['parkingPerUnit', 'المواقف'],
];

function StudyEditor({ project, rules }: { project: ProjectRecord; rules: ZoneRuleRecord[] }) {
  const [s, dispatch] = useReducer(reducer, project, studyFromProject);
  const [snapshot, setSnapshot] = useState<ZoneRuleRecord | null>(project.zoneSnapshot);
  const [save, setSave] = useState<SaveState>('saved');
  const [turn, setTurn] = useState(0);
  const zone = rules.find(z => z.id === s.zoneId) ?? rules[0];
  const missingZone = !rules.some(z => z.id === s.zoneId);

  // First save, or the user picked a different zone: track the rule they are now using.
  const effectiveSnapshot = !snapshot || snapshot.id !== zone.id ? zone : snapshot;
  const drift = snapshot && snapshot.id === zone.id && snapshot.version !== zone.version ? snapshot : null;

  // ---- autosave (debounced; flushed on unmount / tab close)
  const pending = useRef<{ s: StudyState; snap: ZoneRuleRecord } | null>(null);
  const first = useRef(true);
  const flush = useRef<() => Promise<void>>(async () => {});
  flush.current = async () => {
    const job = pending.current;
    if (!job) return;
    pending.current = null;
    setSave('saving');
    try {
      await repo.updateProject(project.id, { ...studyToPatch(job.s), zoneSnapshot: job.snap });
      setSave(p => (pending.current ? p : 'saved'));
    } catch {
      pending.current = pending.current ?? job; // retry with the newest state
      setSave('error');
    }
  };
  useEffect(() => {
    if (first.current) { first.current = false; if (project.zoneSnapshot) return; }
    pending.current = { s, snap: effectiveSnapshot };
    setSave('saving');
    const t = setTimeout(() => void flush.current(), AUTOSAVE_MS);
    return () => clearTimeout(t);
  }, [s, effectiveSnapshot, project.zoneSnapshot]);
  useEffect(() => {
    const retry = setInterval(() => { if (pending.current) void flush.current(); }, 5000);
    const beforeUnload = (e: BeforeUnloadEvent) => { if (pending.current) { void flush.current(); e.preventDefault(); } };
    window.addEventListener('beforeunload', beforeUnload);
    return () => { clearInterval(retry); window.removeEventListener('beforeunload', beforeUnload); void flush.current(); };
  }, []);

  const r = useMemo(() => runStudy({
    pts: s.pts, street: s.street, roleOverride: s.roleOverride, zone,
    floors: s.floors, aptSize: s.aptSize, finance: s.finance,
  }), [s.pts, s.street, s.roleOverride, zone, s.floors, s.aptSize, s.finance]);
  const checks = useMemo(() => runChecks(r, zone), [r, zone]);

  const onDxfFile = (file: File) => {
    repo.track('dxf_imported', { size: file.size });
    repo.uploadDxf(project.id, file)
      .then(path => repo.updateProject(project.id, { dxfPath: path }))
      .catch(() => { /* the parsed shape is already saved; the original file is a convenience copy */ });
  };

  return (
    <>
      <div className="page-head">
        <div className="title-edit">
          <label htmlFor="pname" className="sr-only">اسم الدراسة</label>
          <input id="pname" className="title-input" value={s.name} maxLength={120}
            onChange={e => dispatch({ type: 'set', patch: { name: e.target.value } })} />
          <span className={`save-state ${save}`} role="status">{SAVE_LABEL[save]}</span>
        </div>
        <div className="actions">
          <a className="btn ghost small" href={href.projects()}>كل الدراسات</a>
          <a className="btn small" href={href.report(project.id)}>التقرير</a>
        </div>
      </div>

      {missingZone && <p className="note warn-note">التصنيف المحفوظ في هذه الدراسة لم يعد موجوداً، وتم الحساب على «{zone.name}». اختر التصنيف الصحيح.</p>}
      {drift && (
        <div className="note warn-note drift" role="alert">
          <div>
            <strong>تم تحديث اشتراطات «{zone.name}»</strong> منذ آخر مراجعة لهذه الدراسة (الإصدار {drift.version} ← {zone.version}). النتائج أدناه محسوبة بالقيم الجديدة.
            <ul>
              {RULE_FIELDS.filter(([k]) => drift[k] !== zone[k]).map(([k, label]) => (
                <li key={k}>{label}: <span className="num">{String(drift[k])} → {String(zone[k])}</span></li>
              ))}
              {(drift.source?.doc ?? '') !== (zone.source?.doc ?? '') && <li>المصدر: {zone.source?.doc ?? '—'}</li>}
            </ul>
          </div>
          <button className="btn small" onClick={() => setSnapshot(zone)}>تم الاطلاع</button>
        </div>
      )}

      <MobileSummary r={r} checks={checks} />

      <div className="grid-main">
        <InputsPanel s={s} dispatch={dispatch} zones={rules} zone={zone} onDxfFile={onDxfFile} />
        <div className="stack">
          <div className="views">
            <div className="panel">
              <div className="view-head"><h2>المخطط الأولي</h2>
                <div className="legend">
                  <span><i style={{ background: 'var(--plot)', border: '1px solid var(--plot-line)' }} />حدود الأرض</span>
                  <span><i className="lg-hatch" />منطقة الارتداد</span>
                  <span><i style={{ border: '1.5px dashed var(--ochre)' }} />خط الارتداد</span>
                  <span><i style={{ background: 'var(--teal-soft)', border: '1px solid var(--teal)' }} />البناء</span>
                  <span><i style={{ background: 'var(--street)' }} />شارع</span>
                </div>
              </div>
              <PlanView pts={s.pts} street={s.street} r={r} dispatch={dispatch} />
              <p className="hint">اسحب الزوايا لتعديل شكل الأرض. لإضافة زاوية اسحب علامة <b>+</b> في منتصف أي ضلع إلى المكان المطلوب، ولحذف زاوية انقر عليها مرتين. اضغط على أي ضلع لتحديده كواجهة على شارع. (*) نوع ضلع محدد يدوياً.</p>
            </div>
            <div className="panel">
              <div className="view-head"><h2>الكتلة البنائية</h2>
                <span className="hint num">{r.floors} × {FLOOR_HEIGHT_M} = {fmt(r.heightM, 1)} m</span></div>
              <div className="view-stage">
                <IsoView pts={s.pts} street={s.street} r={r} turn={turn} />
                <button type="button" className="view-fab" onClick={() => setTurn(t => (t + 1) % 4)} aria-label="تدوير الكتلة 90 درجة" title="تدوير">
                  <IconRotate />
                </button>
              </div>
              <p className="hint">ارتفاع الطابق المفترض {FLOOR_HEIGHT_M} م. الكتلة توضيحية بمساحة الطابق المسموحة.</p>
            </div>
          </div>
          <Tiles r={r} />
          <ChecksPanel checks={checks} />
        </div>
      </div>
      <FinancePanel r={r} finance={s.finance} dispatch={dispatch} />
    </>
  );
}

const STATUS_SHORT = { compliant: 'مطابق مبدئياً', review: 'بحاجة لمراجعة', blocked: 'غير مؤكد' } as const;

/** Compact, sticky key-figures strip shown on narrow screens while editing inputs. */
function MobileSummary({ r, checks }: { r: StudyResult; checks: Check[] }) {
  const o = overallStatus(checks);
  return (
    <div className="m-summary" aria-label="ملخص النتائج">
      <span className={`m-status ${o}`}>{STATUS_SHORT[o]}</span>
      <span><small>الطابق</small><b className="num">{fmt(r.floorArea)}</b></span>
      <span><small>إجمالي</small><b className="num">{fmt(r.gfa)}</b></span>
      <span><small>شقق</small><b className="num">{r.apartments}</b></span>
      <span><small>ربح</small><b className={`num${r.profit < 0 ? ' neg' : ''}`}>{fmt(r.profit / 1000)}k</b></span>
    </div>
  );
}
