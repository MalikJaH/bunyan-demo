import { ErrorBoundary } from './components/ErrorBoundary';
import { BrandMark, IconHelp, IconRules, IconSettings, IconStudies } from './components/Icons';
import { useState, type ReactElement } from 'react';
import { repo } from './data';
import { href, useRoute, type Route } from './lib/router';
import { HelpPage } from './pages/HelpPage';
import { ProjectsPage } from './pages/ProjectsPage';
import { ReportPage } from './pages/ReportPage';
import { RulesPage } from './pages/RulesPage';
import { SettingsPage } from './pages/SettingsPage';
import { SignInPage } from './pages/SignInPage';
import { StudyPage } from './pages/StudyPage';
import { useSession } from './state/session';

const NAV: { name: Route['name']; label: string; to: string; Icon: () => ReactElement }[] = [
  { name: 'projects', label: 'الدراسات', to: href.projects(), Icon: IconStudies },
  { name: 'rules', label: 'الاشتراطات', to: href.rules(), Icon: IconRules },
  { name: 'settings', label: 'الإعدادات', to: href.settings(), Icon: IconSettings },
  { name: 'help', label: 'المساعدة', to: href.help(), Icon: IconHelp },
];

export default function App() {
  const route = useRoute();
  const { session, loading, error } = useSession();

  let body;
  if (loading) body = <div className="panel empty"><p>جارٍ التحميل…</p></div>;
  else if (error) body = (
    <div className="panel empty" role="alert">
      <p className="bad-text">{error}</p>
      <div className="actions">
        <button className="btn ghost small" onClick={() => window.location.reload()}>إعادة المحاولة</button>
        {repo.mode === 'supabase' && <button className="btn ghost small" onClick={() => void repo.signOut().then(() => window.location.reload())}>تسجيل الخروج</button>}
      </div>
    </div>
  );
  else if (!session) body = <SignInPage />;
  else body = <Page route={route} />;

  const active = route.name === 'study' || route.name === 'report' ? 'projects' : route.name;

  return (
    <div className="wrap">
      <header className="top">
        <div className="brand">
          <h1><a href={href.projects()}><BrandMark />بُنيان</a></h1><span className="latin">BUNYAN</span>
          <p>من الأرض إلى المشروع: دراسة أولية لقطعة أرض</p>
        </div>
        {session && (
          <div className="account">
            <span className="office-name">{session.office.name}</span>
            {repo.mode === 'supabase' && <button className="btn ghost small" onClick={() => void repo.signOut()}>خروج</button>}
          </div>
        )}
      </header>
      {session && (
        <nav className="tabs" aria-label="الأقسام">
          {NAV.map(n => <a key={n.name} href={n.to} aria-current={active === n.name ? 'page' : undefined}><n.Icon /><span>{n.label}</span></a>)}
        </nav>
      )}
      {repo.mode === 'local' && session && (
        <p className="mode-note">وضع محلي: البيانات محفوظة في هذا المتصفح فقط. الاشتراطات الحالية قيم تجريبية غير موثقة.</p>
      )}
      {session?.invitation && <InvitationBanner orgName={session.invitation.orgName} />}
      <main><ErrorBoundary resetKey={window.location.hash}>{body}</ErrorBoundary></main>
    </div>
  );
}

function Page({ route }: { route: Route }) {
  switch (route.name) {
    case 'projects': return <ProjectsPage />;
    case 'study': return <StudyPage id={route.id} />;
    case 'report': return <ReportPage key={`${route.id}/${route.reportId ?? ''}`} id={route.id} reportId={route.reportId} />;
    case 'rules': return <RulesPage />;
    case 'settings': return <SettingsPage />;
    case 'help': return <HelpPage />;
    default:
      return <div className="panel empty"><p>الصفحة غير موجودة.</p><a className="btn ghost" href={href.projects()}>العودة إلى الدراسات</a></div>;
  }
}

function InvitationBanner({ orgName }: { orgName: string }) {
  const { refresh } = useSession();
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const accept = async () => {
    if (!window.confirm(`الانضمام إلى «${orgName}» كمهندس؟ ستعمل على دراسات ذلك المكتب بدلاً من مكتبك الحالي.`)) return;
    setBusy(true); setErr('');
    try { await repo.acceptInvitation(); await refresh(); window.location.hash = href.projects(); }
    catch (e) { setErr(e instanceof Error ? e.message : String(e)); }
    finally { setBusy(false); }
  };
  return (
    <div className="note invite-banner" role="status">
      <span>دعاك مكتب «{orgName}» للانضمام إليه.</span>
      <button className="btn small" onClick={accept} disabled={busy}>انضمام</button>
      {err && <span className="bad-text">{err}</span>}
    </div>
  );
}
