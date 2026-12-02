import { useEffect, useState } from 'react';

/**
 * Tiny hash router (#/path). Hash routing keeps static hosting simple and
 * leaves the query string free for Supabase's PKCE `?code=` sign-in redirect.
 */
export type Route =
  | { name: 'projects' }
  | { name: 'study'; id: string }
  | { name: 'report'; id: string; reportId?: string }
  | { name: 'rules' }
  | { name: 'settings' }
  | { name: 'help' }
  | { name: 'notFound' };

export function parseHash(hash: string): Route {
  const parts = hash.replace(/^#\/?/, '').split('/').filter(Boolean).map(decodeURIComponent);
  if (parts.length === 0 || parts[0] === 'projects') return { name: 'projects' };
  if (parts[0] === 'p' && parts[1]) {
    if (parts[2] === 'report') return { name: 'report', id: parts[1], reportId: parts[3] };
    if (parts.length === 2) return { name: 'study', id: parts[1] };
  }
  if (parts[0] === 'rules') return { name: 'rules' };
  if (parts[0] === 'settings') return { name: 'settings' };
  if (parts[0] === 'help') return { name: 'help' };
  return { name: 'notFound' };
}

export const href = {
  projects: () => '#/projects',
  study: (id: string) => `#/p/${encodeURIComponent(id)}`,
  report: (id: string, reportId?: string) => `#/p/${encodeURIComponent(id)}/report${reportId ? `/${encodeURIComponent(reportId)}` : ''}`,
  rules: () => '#/rules',
  settings: () => '#/settings',
  help: () => '#/help',
};

export function navigate(to: string) {
  if (window.location.hash !== to) window.location.hash = to;
}

export function useRoute(): Route {
  const [route, setRoute] = useState(() => parseHash(window.location.hash));
  useEffect(() => {
    const on = () => { setRoute(parseHash(window.location.hash)); window.scrollTo(0, 0); };
    window.addEventListener('hashchange', on);
    return () => window.removeEventListener('hashchange', on);
  }, []);
  return route;
}
