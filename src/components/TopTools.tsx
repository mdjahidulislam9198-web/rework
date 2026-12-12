import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { call } from '../api/client';

// ═══ Global search (products, customers, invoices). Uses existing list calls only.
//     The "+ Create" button was removed on request; creating things now lives in the menus. ═══
type Hit = { to: string; text: string; kind: 'Product' | 'Customer' | 'Invoice' };
const BADGE: Record<Hit['kind'], string> = { Product: 'bg-sky-100 text-sky-800', Customer: 'bg-emerald-100 text-emerald-800', Invoice: 'bg-amber-100 text-amber-800' };
const FRESH_MS = 60_000;   // reuse the loaded lists for a minute instead of refetching on every focus

export default function TopTools() {
  const [q, setQ] = useState(''); const [all, setAll] = useState<Hit[] | null>(null); const [failed, setFailed] = useState(false);
  const [focus, setFocus] = useState(false); const [pick, setPick] = useState(0);
  const loadedAt = useRef(0); const input = useRef<HTMLInputElement>(null); const nav = useNavigate();

  const load = () => {
    if (all && Date.now() - loadedAt.current < FRESH_MS) return;
    setFailed(false);
    Promise.all([call<any[]>('listProducts', {}), call<any[]>('listCustomers', {}), call<any[]>('listSales', {})]).then(([p, c, s]) => {
      loadedAt.current = Date.now();
      setAll([
        ...p.map((x): Hit => ({ kind: 'Product', text: x.name + ' · ' + x.sku, to: '/inventory?q=' + encodeURIComponent(x.sku) })),
        ...c.map((x): Hit => ({ kind: 'Customer', text: x.name + ' ' + (x.phone || ''), to: '/customers?id=' + x.customerId })),
        ...s.map((x): Hit => ({ kind: 'Invoice', text: x.invoiceNo + ' · ' + x.customerName, to: '/sales?q=' + encodeURIComponent(x.invoiceNo) }))]);
    }).catch(() => { setFailed(true); setAll(a => a ?? []); });
  };

  // Press "/" anywhere (outside a form field) to jump to search.
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement;
      if (e.key === '/' && !/^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName) && !t.isContentEditable) { e.preventDefault(); input.current?.focus(); }
    };
    document.addEventListener('keydown', key);
    return () => document.removeEventListener('keydown', key);
  }, []);

  const t = q.trim().toLowerCase(), hits = t ? (all || []).filter(h => h.text.toLowerCase().includes(t)).slice(0, 8) : [];
  const done = () => { setQ(''); input.current?.blur(); };

  return (
    <div className="relative w-full max-w-xl">
      <input ref={input} aria-label="Search products, customers and invoices" placeholder="Search products, customers, invoices…"
        className="peer w-full rounded-md border border-transparent bg-white/15 py-1.5 pl-9 pr-8 text-sm text-white placeholder-sky-100 focus:bg-white focus:text-slate-900 focus:placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-sky-300"
        value={q} onFocus={() => { setFocus(true); load(); }} onBlur={() => setFocus(false)} onChange={e => { setQ(e.target.value); setPick(0); }}
        onKeyDown={e => {
          if (e.key === 'Escape') done();
          else if (e.key === 'ArrowDown') { e.preventDefault(); setPick(Math.min(pick + 1, hits.length - 1)); }
          else if (e.key === 'ArrowUp') { e.preventDefault(); setPick(Math.max(pick - 1, 0)); }
          else if (e.key === 'Enter' && hits[pick]) { nav(hits[pick].to); done(); }
        }} />
      <svg aria-hidden="true" viewBox="0 0 24 24" className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-sky-100 peer-focus:text-slate-400" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><circle cx="11" cy="11" r="7" /><path d="M20 20l-3.5-3.5" /></svg>
      <kbd aria-hidden="true" className="pointer-events-none absolute right-2 top-1/2 hidden -translate-y-1/2 rounded border border-white/40 px-1.5 text-xs text-sky-100 sm:block peer-focus:hidden">/</kbd>
      {focus && t && <div className="absolute inset-x-0 top-full z-50 mt-1 max-h-96 overflow-y-auto rounded-lg border border-sky-200 bg-white py-1 text-slate-800 shadow-xl" onMouseDown={e => e.preventDefault()}>
        {hits.map((h, n) => <Link key={h.kind + h.to} to={h.to} onClick={done} onMouseEnter={() => setPick(n)} className={'flex items-center justify-between gap-3 px-3 py-2 text-sm ' + (n === pick ? 'bg-sky-50' : '')}>
          <span className="truncate">{h.text}</span><span className={'shrink-0 rounded-full px-2 py-0.5 text-xs font-medium ' + BADGE[h.kind]}>{h.kind}</span></Link>)}
        {!hits.length && <p className="px-3 py-2 text-sm text-slate-500">{failed ? 'Search is unavailable right now. Check your connection and try again.' : all ? 'No matches' : 'Loading…'}</p>}
      </div>}
    </div>
  );
}
