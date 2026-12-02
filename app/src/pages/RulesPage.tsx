import { useEffect, useState } from 'react';
import { isVerified } from '../engine';
import { repo, type Municipality, type ZoneRuleRecord } from '../data';
import { validateRule } from '../data/rulesMap';
import { useSession } from '../state/session';

const NUM_FIELDS: { key: 'minArea' | 'coverage' | 'maxFloors' | 'setbackFront' | 'setbackSide' | 'setbackRear' | 'parkingPerUnit'; label: string; step: number }[] = [
  { key: 'minArea', label: 'أقل مساحة قطعة (م²)', step: 10 },
  { key: 'coverage', label: 'نسبة البناء %', step: 1 },
  { key: 'maxFloors', label: 'أقصى طوابق', step: 1 },
  { key: 'setbackFront', label: 'ارتداد أمامي (م)', step: 0.5 },
  { key: 'setbackSide', label: 'ارتداد جانبي (م)', step: 0.5 },
  { key: 'setbackRear', label: 'ارتداد خلفي (م)', step: 0.5 },
  { key: 'parkingPerUnit', label: 'مواقف لكل شقة', step: 0.5 },
];

export function RulesPage() {
  const { session } = useSession();
  const isAdmin = !!session?.member.isAdmin;
  const [munis, setMunis] = useState<Municipality[]>([]);
  const [rules, setRules] = useState<ZoneRuleRecord[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    (async () => {
      try {
        const m = await repo.listMunicipalities();
        setMunis(m);
        setRules(await repo.listZoneRules('bethlehem'));
      } catch (e) { setError(e instanceof Error ? e.message : String(e)); }
    })();
  }, []);

  const muniName = munis.find(m => m.id === 'bethlehem')?.name ?? 'بيت لحم';

  return (
    <>
      <div className="page-head"><h2 className="page-title">الاشتراطات التنظيمية – {muniName}</h2></div>
      <p className="hint" style={{ marginBottom: 12 }}>
        {isAdmin
          ? 'لكل تصنيف: القيم من نظام الأبنية والتنظيم والمخطط الهيكلي المعتمد، مع المصدر والمادة واسم المهندس الذي تحقق منها. أي تعديل يرفع رقم الإصدار، وتُنبَّه الدراسات المفتوحة بالتغيير.'
          : 'هذه الاشتراطات تُدار مركزياً. لا تُعتبر الدراسة مطابقة إلا إذا كان للتصنيف مصدر موثق وتم التحقق منه.'}
      </p>
      {error && <p className="note warn-note" role="alert">{error}</p>}
      {!rules && !error && <div className="panel empty"><p>جارٍ التحميل…</p></div>}
      <div className="rule-cards">
        {rules?.map(r => (
          <RuleCard key={r.id} rule={r} editable={isAdmin}
            onSaved={saved => setRules(rs => rs!.map(x => (x.id === saved.id ? saved : x)))}
            onDeleted={() => setRules(rs => rs!.filter(x => x.id !== r.id))} />
        ))}
      </div>
      {isAdmin && rules && <AddZone existing={rules.map(r => r.id)} onAdded={r => setRules(rs => [...(rs ?? []), r])} />}
      <p className="note" style={{ marginTop: 14 }}>الحسابات محرّك قواعد ثابتة. المنصة لا تؤكد المطابقة إذا كانت البيانات ناقصة أو غير موثقة، والذكاء الاصطناعي لا يفسّر القانون.</p>
    </>
  );
}

function RuleCard({ rule, editable, onSaved, onDeleted }: { rule: ZoneRuleRecord; editable: boolean; onSaved: (r: ZoneRuleRecord) => void; onDeleted: () => void }) {
  const [d, setD] = useState(rule);
  const [msg, setMsg] = useState<{ kind: 'ok' | 'bad'; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const dirty = JSON.stringify(d) !== JSON.stringify(rule);
  const src = d.source ?? { doc: '' };
  const setSrc = (patch: Partial<NonNullable<ZoneRuleRecord['source']>>) => setD({ ...d, source: { ...src, ...patch } });

  const saveRule = async () => {
    const errs = validateRule(d);
    if (errs.length) { setMsg({ kind: 'bad', text: errs.join(' ') }); return; }
    setBusy(true);
    try {
      const saved = await repo.saveZoneRule(d);
      repo.track('rule_updated', { zone: saved.id, version: saved.version });
      onSaved(saved);
      setD(saved);
      setMsg({ kind: 'ok', text: `تم الحفظ (الإصدار ${saved.version}).` });
    } catch (e) {
      setMsg({ kind: 'bad', text: e instanceof Error ? e.message : String(e) });
    } finally { setBusy(false); }
  };

  const removeRule = async () => {
    if (!window.confirm(`حذف التصنيف «${rule.name}»؟ الدراسات التي تستخدمه ستطلب اختيار تصنيف آخر. لا يمكن التراجع.`)) return;
    setBusy(true);
    try { await repo.deleteZoneRule(rule.municipalityId, rule.id); onDeleted(); }
    catch (e) { setMsg({ kind: 'bad', text: e instanceof Error ? e.message : String(e) }); setBusy(false); }
  };

  return (
    <div className="panel rule-card">
      <div className="view-head">
        <h3 className="rule-title">{rule.name} <span className="muted num">({rule.id})</span></h3>
        <span>
          {isVerified(rule) ? <span className="chip ok">موثق</span> : <span className="chip warn">بحاجة إلى تحقق</span>}
          <span className="muted num" style={{ marginInlineStart: 8 }}>v{rule.version}</span>
        </span>
      </div>
      <div className="rule-grid">
        {editable && (
          <div className="field"><label htmlFor={`${rule.id}-name`}>اسم التصنيف</label>
            <input id={`${rule.id}-name`} value={d.name} onChange={e => setD({ ...d, name: e.target.value })} /></div>
        )}
        {NUM_FIELDS.map(f => (
          <div className="field" key={f.key}>
            <label htmlFor={`${rule.id}-${f.key}`}>{f.label}</label>
            <input id={`${rule.id}-${f.key}`} type="number" step={f.step} value={d[f.key]} disabled={!editable}
              onChange={e => setD({ ...d, [f.key]: f.key === 'maxFloors' ? parseInt(e.target.value) : parseFloat(e.target.value) })} />
          </div>
        ))}
      </div>
      <div className="rule-grid src-grid">
        <div className="field wide"><label htmlFor={`${rule.id}-doc`}>المصدر (الوثيقة)</label>
          <input id={`${rule.id}-doc`} value={src.doc} disabled={!editable} placeholder="مثال: المخطط الهيكلي المعتمد لمدينة بيت لحم" onChange={e => setSrc({ doc: e.target.value })} /></div>
        <div className="field"><label htmlFor={`${rule.id}-art`}>المادة / البند</label>
          <input id={`${rule.id}-art`} value={src.article ?? ''} disabled={!editable} onChange={e => setSrc({ article: e.target.value })} /></div>
        <div className="field"><label htmlFor={`${rule.id}-eff`}>تاريخ الاعتماد</label>
          <input id={`${rule.id}-eff`} type="date" value={src.effectiveDate ?? ''} disabled={!editable} onChange={e => setSrc({ effectiveDate: e.target.value })} /></div>
        <div className="field"><label htmlFor={`${rule.id}-vb`}>تحقق منها (المهندس)</label>
          <input id={`${rule.id}-vb`} value={src.verifiedBy ?? ''} disabled={!editable} onChange={e => setSrc({ verifiedBy: e.target.value })} /></div>
        <div className="field"><label htmlFor={`${rule.id}-va`}>تاريخ التحقق</label>
          <input id={`${rule.id}-va`} type="date" value={src.verifiedAt ?? ''} disabled={!editable} onChange={e => setSrc({ verifiedAt: e.target.value })} /></div>
      </div>
      {editable && (
        <div className="rule-actions">
          <button className="btn small" onClick={saveRule} disabled={!dirty || busy}>حفظ</button>
          {dirty && <button className="btn ghost small" onClick={() => { setD(rule); setMsg(null); }} disabled={busy}>تراجع</button>}
          {msg && <span className={msg.kind === 'ok' ? 'ok-text' : 'bad-text'} role="status">{msg.text}</span>}
          <button className="btn ghost small danger push-end" onClick={removeRule} disabled={busy}>حذف التصنيف</button>
        </div>
      )}
    </div>
  );
}

function AddZone({ existing, onAdded }: { existing: string[]; onAdded: (r: ZoneRuleRecord) => void }) {
  const [code, setCode] = useState('');
  const [name, setName] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);

  const add = async () => {
    const c = code.trim();
    if (!/^[\p{L}\p{N}_-]{1,12}$/u.test(c)) { setErr('رمز التصنيف: حتى 12 حرفاً أو رقماً بدون مسافات.'); return; }
    if (existing.includes(c)) { setErr('هذا الرمز مستخدم.'); return; }
    if (!name.trim()) { setErr('اسم التصنيف مطلوب.'); return; }
    const draft: ZoneRuleRecord = {
      id: c, name: name.trim(), municipalityId: 'bethlehem', minArea: 0, coverage: 40, maxFloors: 4,
      setbackFront: 3, setbackSide: 3, setbackRear: 3, parkingPerUnit: 1, version: 1, updatedAt: '',
    };
    setBusy(true);
    try {
      const saved = await repo.saveZoneRule(draft);
      onAdded(saved);
      setCode(''); setName(''); setErr('');
    } catch (e) { setErr(e instanceof Error ? e.message : String(e)); }
    finally { setBusy(false); }
  };

  return (
    <div className="panel add-zone">
      <h3 className="rule-title">إضافة تصنيف</h3>
      <div className="row3">
        <div className="field"><label htmlFor="nz-code">الرمز</label><input id="nz-code" dir="ltr" value={code} onChange={e => setCode(e.target.value)} placeholder="R1" /></div>
        <div className="field"><label htmlFor="nz-name">الاسم</label><input id="nz-name" value={name} onChange={e => setName(e.target.value)} placeholder="سكن أ خاص" /></div>
        <button className="btn small" onClick={add} disabled={busy}>إضافة</button>
      </div>
      <p className="hint">يُضاف بقيم مبدئية غير موثقة؛ عدّل القيم وأدخل المصدر ثم احفظ.</p>
      {err && <p className="bad-text" role="alert">{err}</p>}
    </div>
  );
}
