import { useEffect, useState, type FormEvent } from 'react';
import { repo, type Invitation, type Member, type Office } from '../data';
import type { Finance } from '../engine';
import { FinanceField } from '../components/ResultPanels';
import { FIN_FIELDS } from '../lib/finance';
import { useSession } from '../state/session';
import { DEFAULT_STUDY } from '../state/study';

type Msg = { kind: 'ok' | 'bad'; text: string } | null;
const errText = (e: unknown) => (e instanceof Error ? e.message : String(e));

export function SettingsPage() {
  const { session } = useSession();
  if (!session) return null;
  const canEdit = session.member.role === 'owner';
  return (
    <>
      <div className="page-head"><h2 className="page-title">الإعدادات</h2></div>
      {!canEdit && <p className="note" style={{ marginBottom: 14 }}>إعدادات المكتب يعدّلها مالك الحساب فقط.</p>}
      <div className="settings-grid">
        <OfficeForm office={session.office} canEdit={canEdit} />
        <LogoCard office={session.office} canEdit={canEdit} />
        <DefaultsForm office={session.office} canEdit={canEdit} />
        <TeamCard me={session.member} isOwner={canEdit} />
      </div>
    </>
  );
}

function OfficeForm({ office, canEdit }: { office: Office; canEdit: boolean }) {
  const { setOffice } = useSession();
  const [d, setD] = useState({ name: office.name, engineerName: office.engineerName, engineerLicense: office.engineerLicense, phone: office.phone });
  const [msg, setMsg] = useState<Msg>(null);
  const [busy, setBusy] = useState(false);
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!d.name.trim()) { setMsg({ kind: 'bad', text: 'اسم المكتب مطلوب.' }); return; }
    setBusy(true);
    try {
      setOffice(await repo.updateOffice({ ...d, name: d.name.trim() }));
      setMsg({ kind: 'ok', text: 'تم الحفظ.' });
    } catch (ex) { setMsg({ kind: 'bad', text: errText(ex) }); } finally { setBusy(false); }
  };
  const field = (k: keyof typeof d, label: string, extra: { dir?: string; placeholder?: string } = {}) => (
    <div className="field"><label htmlFor={`o-${k}`}>{label}</label>
      <input id={`o-${k}`} value={d[k]} disabled={!canEdit} maxLength={120} {...extra} onChange={e => setD({ ...d, [k]: e.target.value })} /></div>
  );
  return (
    <form className="panel stack" style={{ gap: 10 }} onSubmit={submit}>
      <h2>بيانات المكتب</h2>
      <p className="hint">تظهر في رأس كل تقرير.</p>
      {field('name', 'اسم المكتب')}
      {field('engineerName', 'المهندس المسؤول', { placeholder: 'م. ...' })}
      {field('engineerLicense', 'رقم العضوية في نقابة المهندسين', { dir: 'ltr' })}
      {field('phone', 'الهاتف', { dir: 'ltr' })}
      {canEdit && <div className="rule-actions"><button className="btn small" disabled={busy}>حفظ</button>{msg && <span className={msg.kind === 'ok' ? 'ok-text' : 'bad-text'} role="status">{msg.text}</span>}</div>}
    </form>
  );
}

function LogoCard({ office, canEdit }: { office: Office; canEdit: boolean }) {
  const { setOffice } = useSession();
  const [url, setUrl] = useState<string | null>(null);
  const [msg, setMsg] = useState<Msg>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => { let live = true; repo.logoUrl(office).then(u => { if (live) setUrl(u); }, () => {}); return () => { live = false; }; }, [office]);

  const upload = async (file: File | undefined) => {
    if (!file) return;
    setBusy(true);
    try {
      const logo = await repo.uploadLogo(file);
      setOffice(await repo.updateOffice({ logo }));
      setMsg({ kind: 'ok', text: 'تم تحديث الشعار.' });
    } catch (ex) { setMsg({ kind: 'bad', text: errText(ex) }); } finally { setBusy(false); }
  };
  const remove = async () => {
    setBusy(true);
    try { setOffice(await repo.updateOffice({ logo: null })); setMsg(null); }
    catch (ex) { setMsg({ kind: 'bad', text: errText(ex) }); } finally { setBusy(false); }
  };

  return (
    <div className="panel stack" style={{ gap: 10 }}>
      <h2>الشعار</h2>
      <div className="logo-box">{url ? <img src={url} alt="شعار المكتب" /> : <span className="muted">لا يوجد شعار</span>}</div>
      {canEdit && (
        <>
          <label className="upload">رفع شعار<small>PNG / JPG / SVG ≤ 300KB</small>
            <input type="file" accept="image/png,image/jpeg,image/svg+xml,image/webp" disabled={busy} onChange={e => { void upload(e.target.files?.[0]); e.target.value = ''; }} />
          </label>
          {office.logo && <button className="btn ghost small danger" onClick={remove} disabled={busy}>إزالة الشعار</button>}
        </>
      )}
      {msg && <span className={msg.kind === 'ok' ? 'ok-text' : 'bad-text'} role="status">{msg.text}</span>}
    </div>
  );
}

function DefaultsForm({ office, canEdit }: { office: Office; canEdit: boolean }) {
  const { setOffice } = useSession();
  const [d, setD] = useState<Finance>({ ...DEFAULT_STUDY.finance, ...(office.financeDefaults ?? {}) });
  const [msg, setMsg] = useState<Msg>(null);
  const [busy, setBusy] = useState(false);
  const save = async (next: Finance | null) => {
    setBusy(true);
    try {
      setOffice(await repo.updateOffice({ financeDefaults: next }));
      if (!next) setD(DEFAULT_STUDY.finance);
      setMsg({ kind: 'ok', text: next ? 'تم الحفظ. تُطبَّق على الدراسات الجديدة.' : 'تمت الإعادة إلى القيم الافتراضية.' });
    } catch (ex) { setMsg({ kind: 'bad', text: errText(ex) }); } finally { setBusy(false); }
  };
  return (
    <div className="panel stack" style={{ gap: 10 }}>
      <h2>افتراضات الجدوى للمكتب</h2>
      <p className="hint">قيم البداية لكل دراسة جديدة. لا تغيّر الدراسات الموجودة.</p>
      <fieldset className="fin-inputs plain" disabled={!canEdit}>
        {FIN_FIELDS.map(f => <FinanceField key={f.key} idPrefix="def" f={f} value={d[f.key]} onCommit={v => setD(x => ({ ...x, [f.key]: v }))} />)}
      </fieldset>
      {canEdit && (
        <div className="rule-actions">
          <button className="btn small" onClick={() => save(d)} disabled={busy}>حفظ</button>
          {office.financeDefaults && <button className="btn ghost small" onClick={() => save(null)} disabled={busy}>إرجاع الافتراضي</button>}
          {msg && <span className={msg.kind === 'ok' ? 'ok-text' : 'bad-text'} role="status">{msg.text}</span>}
        </div>
      )}
    </div>
  );
}

function TeamCard({ me, isOwner }: { me: Member; isOwner: boolean }) {
  const [members, setMembers] = useState<Member[] | null>(null);
  const [invites, setInvites] = useState<Invitation[]>([]);
  const [email, setEmail] = useState('');
  const [msg, setMsg] = useState<Msg>(null);
  const [busy, setBusy] = useState(false);

  const load = async () => {
    try {
      setMembers(await repo.listMembers());
      if (isOwner && repo.supportsTeams) setInvites(await repo.listInvitations());
    } catch (ex) { setMsg({ kind: 'bad', text: errText(ex) }); }
  };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { void load(); }, []);

  const act = async (fn: () => Promise<unknown>, ok: string) => {
    setBusy(true);
    try { await fn(); setMsg({ kind: 'ok', text: ok }); await load(); }
    catch (ex) { setMsg({ kind: 'bad', text: errText(ex) }); } finally { setBusy(false); }
  };
  const invite = (e: FormEvent) => {
    e.preventDefault();
    const em = email.trim().toLowerCase();
    if (!/^\S+@\S+\.\S+$/.test(em)) { setMsg({ kind: 'bad', text: 'أدخل بريداً إلكترونياً صحيحاً.' }); return; }
    void act(async () => { await repo.invite(em); setEmail(''); }, `تمت الدعوة. اطلب من ${em} تسجيل الدخول بهذا البريد.`);
  };

  return (
    <div className="panel stack" style={{ gap: 10 }}>
      <h2>فريق المكتب</h2>
      {!repo.supportsTeams && <p className="hint">في الوضع المحلي يعمل مستخدم واحد. إضافة مهندسين للمكتب تتطلب ربط المنصة بالخادم.</p>}
      {repo.supportsTeams && (
        <ul className="team-list">
          {members?.map(m => (
            <li key={m.id}>
              <span><strong>{m.fullName || m.email || '—'}</strong> <span className="muted num">{m.fullName ? m.email : ''}</span></span>
              <span className="muted">{m.role === 'owner' ? 'مالك' : 'مهندس'}{m.isAdmin ? ' • مشرف الاشتراطات' : ''}</span>
              {isOwner && m.role === 'engineer' && m.id !== me.id && (
                <button className="btn ghost small danger" disabled={busy}
                  onClick={() => { if (window.confirm(`إزالة ${m.email} من المكتب؟ سيفقد الوصول إلى دراسات المكتب.`)) void act(() => repo.removeMember(m.id), 'تمت الإزالة.'); }}>إزالة</button>
              )}
            </li>
          ))}
        </ul>
      )}
      {repo.supportsTeams && isOwner && (
        <>
          <form className="row3 invite-row" onSubmit={invite}>
            <div className="field"><label htmlFor="inv-email">دعوة مهندس بالبريد</label>
              <input id="inv-email" type="email" dir="ltr" value={email} onChange={e => setEmail(e.target.value)} placeholder="name@example.com" /></div>
            <button className="btn small" disabled={busy}>دعوة</button>
          </form>
          {invites.filter(i => !i.acceptedAt).length > 0 && (
            <ul className="team-list">
              {invites.filter(i => !i.acceptedAt).map(i => (
                <li key={i.id}><span className="num">{i.email}</span><span className="muted">بانتظار أول تسجيل دخول</span>
                  <button className="btn ghost small" disabled={busy} onClick={() => void act(() => repo.revokeInvitation(i.id), 'تم إلغاء الدعوة.')}>إلغاء</button></li>
              ))}
            </ul>
          )}
          <p className="hint">المدعو يسجّل الدخول بنفس البريد فينضم إلى مكتبك تلقائياً. إن كان لديه حساب سابق يظهر له زر «انضمام» أعلى الصفحة.</p>
        </>
      )}
      {msg && <span className={msg.kind === 'ok' ? 'ok-text' : 'bad-text'} role="status">{msg.text}</span>}
    </div>
  );
}
