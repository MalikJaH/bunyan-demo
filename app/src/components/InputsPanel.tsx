import { useState, type Dispatch } from 'react';
import { area, countAr, importDXF, type EdgeRole, type ZoneRule } from '../engine';
import { fmt } from '../lib/format';
import type { Action, StudyState } from '../state/study';

interface Props {
  s: StudyState;
  dispatch: Dispatch<Action>;
  zones: readonly ZoneRule[];
  zone: ZoneRule;
  /** Called with the original file after a successful parse (for storage). */
  onDxfFile?: (file: File) => void;
}

const DXF_HINT = 'ملف DXF بوحدة المتر، يُقرأ أكبر مضلّع مغلق فيه. ملفات DWG تُصدَّر إلى DXF أولاً.';

export function InputsPanel({ s, dispatch, zones, zone, onDxfFile }: Props) {
  const [dxfMsg, setDxfMsg] = useState(DXF_HINT);
  const [rect, setRect] = useState({ w: 30, d: 25 });
  const n = s.pts.length;

  const onDxf = (file: File | undefined) => {
    if (!file) return;
    const rd = new FileReader();
    rd.onload = () => {
      const data = importDXF(String(rd.result));
      if (!data) { setDxfMsg('لم يُعثر على مضلّع مغلق في الملف. تأكد أن حدود الأرض مرسومة كـ Polyline.'); return; }
      dispatch({ type: 'importDxf', data });
      onDxfFile?.(file);
      setDxfMsg(`تمت قراءة «${file.name}»: ${countAr(data.pts.length, { one: 'زاوية واحدة', two: 'زاويتان', plural: 'زوايا', acc: 'زاوية' })}، ${fmt(area(data.pts))} م²${data.convertedFromMm ? ' (تم التحويل من مم إلى م)' : ''}. حدّد ضلع الشارع إن لزم.`);
    };
    rd.readAsText(file);
  };

  const num = (v: string) => { const x = parseFloat(v); return Number.isFinite(x) ? x : null; };

  return (
    <aside className="panel">
      <h2>بيانات الأرض</h2>
      <label className="upload">رفع مخطط المساحة
        <small>DXF</small>
        <input type="file" accept=".dxf" onChange={e => { onDxf(e.target.files?.[0]); e.target.value = ''; }} />
      </label>
      <p className="hint">{dxfMsg}</p>

      <h3>أو أدخل أبعاد قطعة مستطيلة</h3>
      <div className="row3">
        <div className="field"><label htmlFor="rw">الواجهة (م)</label>
          <input type="number" id="rw" value={rect.w} min={5} step={0.5} onChange={e => setRect({ ...rect, w: parseFloat(e.target.value) })} /></div>
        <div className="field"><label htmlFor="rd">العمق (م)</label>
          <input type="number" id="rd" value={rect.d} min={5} step={0.5} onChange={e => setRect({ ...rect, d: parseFloat(e.target.value) })} /></div>
        <button className="btn ghost small" onClick={() => dispatch({ type: 'applyRect', w: rect.w, d: rect.d })}>تطبيق</button>
      </div>

      <details>
        <summary>الزوايا والأضلاع (م)</summary>
        <table className="vt">
          <thead><tr><th>#</th><th>X</th><th>Y</th><th>شارع</th><th>نوع الضلع</th><th></th></tr></thead>
          <tbody>
            {s.pts.map((p, i) => (
              <tr key={i}>
                <td className="num">{i + 1}</td>
                {/* key on value so edits from dragging refresh the uncontrolled input */}
                <td><input key={`x${i}-${p[0]}`} type="number" step={0.1} defaultValue={p[0]} aria-label={`X ${i + 1}`}
                  onBlur={e => { const v = num(e.target.value); if (v !== null && v !== p[0]) dispatch({ type: 'setCoord', i, axis: 0, v }); }} /></td>
                <td><input key={`y${i}-${p[1]}`} type="number" step={0.1} defaultValue={p[1]} aria-label={`Y ${i + 1}`}
                  onBlur={e => { const v = num(e.target.value); if (v !== null && v !== p[1]) dispatch({ type: 'setCoord', i, axis: 1, v }); }} /></td>
                <td><input type="checkbox" checked={s.street[i]} aria-label={`شارع ${i + 1}`}
                  onChange={e => dispatch({ type: 'setStreet', i, v: e.target.checked })} /></td>
                <td>
                  <select value={s.roleOverride[i] ?? ''} aria-label={`نوع الضلع ${i + 1}`}
                    onChange={e => dispatch({ type: 'setRole', i, role: (e.target.value || null) as EdgeRole | null })}>
                    <option value="">تلقائي</option>
                    <option value="front">أمامي</option>
                    <option value="side">جانبي</option>
                    <option value="rear">خلفي</option>
                  </select>
                </td>
                <td>{n > 3 && <button className="icon-btn" aria-label="حذف" onClick={() => dispatch({ type: 'deleteVertex', i })}>×</button>}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <p className="hint">الضلع رقم ن يمتد من الزاوية ن إلى التالية. «شارع» يرسم الشارع ويجعل الضلع أمامياً تلقائياً. استخدم «نوع الضلع» للقطع الزاوية أو عند الحاجة لتحديد الدور يدوياً.</p>
        <button className="btn ghost small" onClick={() => dispatch({ type: 'addVertex' })}>إضافة زاوية</button>
      </details>

      <h3>الموقع</h3>
      <div className="field"><label htmlFor="muni">المحافظة / الهيئة المحلية</label>
        <select id="muni" value={s.municipality} disabled>
          <option value="bethlehem">بيت لحم</option>
        </select></div>
      <div className="row2" style={{ marginTop: 10 }}>
        <div className="field"><label htmlFor="basin">الحوض</label>
          <input id="basin" placeholder="مثال: 5" value={s.basin} onChange={e => dispatch({ type: 'set', patch: { basin: e.target.value } })} /></div>
        <div className="field"><label htmlFor="parcel">رقم القطعة</label>
          <input id="parcel" placeholder="مثال: 112" value={s.parcel} onChange={e => dispatch({ type: 'set', patch: { parcel: e.target.value } })} /></div>
      </div>

      <h3>المشروع</h3>
      <div className="field"><label htmlFor="zone">التصنيف التنظيمي</label>
        <select id="zone" value={zone.id} onChange={e => {
          const z = zones.find(x => x.id === e.target.value)!;
          dispatch({ type: 'set', patch: { zoneId: z.id, floors: Math.min(s.floors, z.maxFloors) } });
        }}>
          {zones.map(z => <option key={z.id} value={z.id}>{z.name}</option>)}
        </select></div>
      <div className="row2" style={{ marginTop: 10 }}>
        <div className="field"><label htmlFor="floors">عدد الطوابق</label>
          <input type="number" id="floors" min={1} max={zone.maxFloors} step={1} value={s.floors}
            onChange={e => { const v = parseInt(e.target.value); if (v > 0) dispatch({ type: 'set', patch: { floors: v } }); }} /></div>
        <div className="field"><label htmlFor="apt">متوسط مساحة الشقة (م²)</label>
          <input type="number" id="apt" min={50} step={5} value={s.aptSize}
            onChange={e => { const v = parseFloat(e.target.value); if (v > 0) dispatch({ type: 'set', patch: { aptSize: v } }); }} /></div>
      </div>
      <p className="hint">الحد الأقصى في {zone.name}: {zone.maxFloors} طوابق، نسبة البناء {zone.coverage}%.</p>
    </aside>
  );
}
