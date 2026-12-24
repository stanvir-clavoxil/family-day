import { useCallback, useEffect, useState } from 'react';
import { call, errorText, signed } from '../../lib/api';
export function useLoad(fn, args) {
  const [data, setData] = useState(null); const [error, setError] = useState(''); const k = JSON.stringify(args);
  const reload = useCallback(async () => { try { const d = await call(fn, args); setData(d); setError(''); return d; } catch (e) { setError(errorText(e)); } }, [fn, k]); // eslint-disable-line
  useEffect(() => { reload(); }, [reload]); return { data, error, reload, setData };
}
export function useSigned(paths) {
  const [urls, setUrls] = useState({}); const k = paths.filter(Boolean).join('|');
  useEffect(() => { let on = true; if (k) signed(k.split('|')).then((u) => on && setUrls((o) => ({ ...o, ...u }))).catch(() => {}); return () => { on = false; }; }, [k]); return urls;
}
export function useAction() {
  const [busy, setBusy] = useState(false); const [msg, setMsg] = useState(null);
  const run = async (fn, ok) => { setBusy(true); setMsg(null); try { const r = await fn(); if (ok) setMsg({ kind: 'ok', text: typeof ok === 'function' ? ok(r) : ok }); return r ?? true; } catch (e) { setMsg({ kind: 'error', text: errorText(e) }); return undefined; } finally { setBusy(false); } };
  return { busy, msg, setMsg, run };
}
