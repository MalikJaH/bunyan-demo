import { useMemo } from 'react';
import { FLOOR_HEIGHT_M, PLACEHOLDER_ZONES, runChecks, runStudy } from './engine';
import { InputsPanel } from './components/InputsPanel';
import { IsoView } from './components/IsoView';
import { PlanView } from './components/PlanView';
import { ChecksPanel, FinancePanel, Tiles } from './components/ResultPanels';
import { fmt } from './lib/format';
import { useStudy } from './state/study';

export default function App() {
  const [s, dispatch] = useStudy();
  // Rules become database-backed in week 3; placeholders until then.
  const zones = PLACEHOLDER_ZONES;
  const zone = zones.find(z => z.id === s.zoneId) ?? zones[0];

  const r = useMemo(() => runStudy({
    pts: s.pts, street: s.street, roleOverride: s.roleOverride, zone,
    floors: s.floors, aptSize: s.aptSize, finance: s.finance,
  }), [s.pts, s.street, s.roleOverride, zone, s.floors, s.aptSize, s.finance]);
  const checks = useMemo(() => runChecks(r, zone), [r, zone]);

  return (
    <div className="wrap">
      <header className="top">
        <div className="brand">
          <h1>بُنيان</h1><span className="latin">BUNYAN</span>
          <p>من الأرض إلى المشروع: دراسة أولية لقطعة أرض</p>
        </div>
        <span className="pill">نسخة تطوير • الاشتراطات والأسعار افتراضية</span>
      </header>

      <main style={{ marginTop: 16 }}>
        <div className="grid-main">
          <InputsPanel s={s} dispatch={dispatch} zones={zones} zone={zone} />
          <div className="stack">
            <div className="views">
              <div className="panel">
                <div className="view-head"><h2>المخطط الأولي</h2>
                  <div className="legend">
                    <span><i style={{ background: 'var(--plot)', border: '1px solid var(--plot-line)' }} />حدود الأرض</span>
                    <span><i style={{ border: '1.5px dashed var(--ochre)' }} />خط الارتداد</span>
                    <span><i style={{ background: 'var(--teal-soft)', border: '1px solid var(--teal)' }} />البناء</span>
                    <span><i style={{ background: 'var(--street)' }} />شارع</span>
                  </div>
                </div>
                <PlanView pts={s.pts} street={s.street} r={r} dispatch={dispatch} />
                <p className="hint">اسحب الزوايا لتعديل شكل الأرض. اضغط على أي ضلع لتحديده كواجهة على شارع. (*) نوع ضلع محدد يدوياً.</p>
              </div>
              <div className="panel">
                <div className="view-head"><h2>الكتلة البنائية</h2>
                  <span className="hint num">{r.floors} × {FLOOR_HEIGHT_M} = {fmt(r.heightM, 1)} m</span></div>
                <IsoView pts={s.pts} street={s.street} r={r} />
                <p className="hint">ارتفاع الطابق المفترض {FLOOR_HEIGHT_M} م. الكتلة توضيحية بمساحة الطابق المسموحة.</p>
              </div>
            </div>
            <Tiles r={r} />
            <ChecksPanel checks={checks} />
          </div>
        </div>
        <FinancePanel r={r} finance={s.finance} dispatch={dispatch} />
      </main>
    </div>
  );
}
