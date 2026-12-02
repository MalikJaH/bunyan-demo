import { createLocalRepo } from './localRepo';
import { createSupabaseRepo } from './supabaseRepo';
import type { Repo } from './types';

export * from './types';

/** Supabase when configured via env, otherwise browser-local storage. */
function makeRepo(): Repo {
  const url = import.meta.env.VITE_SUPABASE_URL as string | undefined;
  const key = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined;
  return url && key ? createSupabaseRepo(url, key) : createLocalRepo();
}

export const repo: Repo = makeRepo();
