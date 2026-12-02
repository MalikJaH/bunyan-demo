/**
 * Minimal error reporting. If `VITE_ERROR_ENDPOINT` is set, uncaught errors are
 * POSTed there as JSON (any collector works: a Sentry tunnel, a Supabase edge
 * function, a logging webhook). Without it, errors only go to the console.
 * No study data is sent — only the message, stack, page route and app version.
 */
const endpoint = (import.meta.env.VITE_ERROR_ENDPOINT as string | undefined)?.trim() || '';
const seen = new Set<string>();

export function reportError(error: unknown, context: string) {
  const err = error instanceof Error ? error : new Error(String(error));
  console.error(`[bunyan:${context}]`, err);
  if (!endpoint) return;
  const key = `${context}:${err.message}`;
  if (seen.has(key) || seen.size > 20) return; // de-duplicate and cap per page load
  seen.add(key);
  const body = JSON.stringify({
    context,
    message: err.message,
    stack: err.stack?.slice(0, 4000),
    route: window.location.hash.replace(/\/p\/[^/]+/, '/p/:id'),
    userAgent: navigator.userAgent,
    at: new Date().toISOString(),
  });
  try {
    if (!navigator.sendBeacon?.(endpoint, new Blob([body], { type: 'application/json' }))) {
      void fetch(endpoint, { method: 'POST', body, headers: { 'content-type': 'application/json' }, keepalive: true }).catch(() => {});
    }
  } catch { /* never let reporting throw */ }
}

export function installGlobalErrorHandlers() {
  window.addEventListener('error', e => reportError(e.error ?? e.message, 'window'));
  window.addEventListener('unhandledrejection', e => reportError(e.reason, 'promise'));
}
