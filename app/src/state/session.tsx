import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import { repo, type Office, type Session } from '../data';

interface SessionCtx {
  session: Session | null;
  loading: boolean;
  error: string | null;
  /** Replace the cached office after an edit. */
  setOffice(o: Office): void;
  refresh(): Promise<void>;
}

const Ctx = createContext<SessionCtx | null>(null);

export function SessionProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    try {
      setSession(await repo.getSession());
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
      setSession(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refresh();
    return repo.onAuthChange(() => { void refresh(); });
  }, [refresh]);

  const setOffice = useCallback((office: Office) => setSession(s => (s ? { ...s, office } : s)), []);

  return <Ctx.Provider value={{ session, loading, error, setOffice, refresh }}>{children}</Ctx.Provider>;
}

// eslint-disable-next-line react-refresh/only-export-components
export function useSession(): SessionCtx {
  const c = useContext(Ctx);
  if (!c) throw new Error('useSession outside SessionProvider');
  return c;
}
