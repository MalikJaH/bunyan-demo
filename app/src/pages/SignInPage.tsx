import { useState, type FormEvent } from 'react';
import { HillsideArt } from '../components/Art';
import { repo } from '../data';

export function SignInPage() {
  const [email, setEmail] = useState('');
  const [office, setOffice] = useState('');
  const [state, setState] = useState<'idle' | 'sending' | 'sent' | 'error'>('idle');
  const [err, setErr] = useState('');

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!/^\S+@\S+\.\S+$/.test(email)) { setState('error'); setErr('أدخل بريداً إلكترونياً صحيحاً.'); return; }
    setState('sending');
    try {
      await repo.signIn(email.trim(), office.trim() || undefined);
      setState('sent');
    } catch (ex) {
      setState('error');
      setErr(ex instanceof Error ? ex.message : String(ex));
    }
  };

  return (
    <div className="signin-wrap">
    <aside className="signin-art">
      <HillsideArt />
      <div className="signin-copy">
        <h2>بُنيان</h2>
        <p>دراسة أولية لقطعة الأرض في دقائق: كم تبني، وهل يستحق.</p>
      </div>
    </aside>
    <div className="signin panel">
      <h2>تسجيل الدخول</h2>
      {state === 'sent' ? (
        <p>أرسلنا رابط الدخول إلى <strong className="num">{email}</strong>. افتح البريد واضغط الرابط من هذا الجهاز.</p>
      ) : (
        <form onSubmit={submit} className="stack" style={{ gap: 12 }}>
          <div className="field"><label htmlFor="email">البريد الإلكتروني</label>
            <input id="email" type="email" dir="ltr" autoComplete="email" required value={email} onChange={e => setEmail(e.target.value)} /></div>
          <div className="field"><label htmlFor="office">اسم المكتب الهندسي (للتسجيل لأول مرة)</label>
            <input id="office" value={office} onChange={e => setOffice(e.target.value)} placeholder="مثال: مكتب النور للهندسة" /></div>
          <button className="btn" type="submit" disabled={state === 'sending'}>{state === 'sending' ? 'جارٍ الإرسال…' : 'أرسل رابط الدخول'}</button>
          {state === 'error' && <p className="bad-text" role="alert">{err}</p>}
          <p className="hint">لا نستخدم كلمات مرور. يصلك رابط دخول لمرة واحدة على بريدك.</p>
        </form>
      )}
    </div>
    </div>
  );
}
