import { useState } from 'react';
import { Link } from 'react-router-dom';
import { call } from '../api/client';

// ═══ Global search (products, customers, invoices) and Create menu. Uses existing list calls only ═══
type Hit = { to: string; text: string; kind: string };
export default function TopTools({ admin }: { admin: boolean }) {
  const [q, setQ] = useState(''); const [all, setAll] = useState<Hit[] | null>(null); const [make, setMake] = useState(false);
  const load = () => Promise.all([call<any[]>('listProducts', {}), call<any[]>('listCustomers', {}), call<any[]>('listSales', {})]).then(([p, c, s]) => setAll([
    ...p.map(x => ({ kind: 'Product', text: x.name + ' · ' + x.sku, to: '/inventory?q=' + encodeURIComponent(x.sku) })),
    ...c.map(x => ({ kind: 'Customer', text: x.name + ' ' + (x.phone || ''), to: '/customers?id=' + x.customerId })),
    ...s.map(x => ({ kind: 'Invoice', text: x.invoiceNo + ' · ' + x.customerName, to: '/sales?q=' + encodeURIComponent(x.invoiceNo) }))])).catch(() => setAll([]));
  const t = q.trim().toLowerCase(), hits = t ? (all || []).filter(h => h.text.toLowerCase().includes(t)).slice(0, 8) : [];
  const links = [['/sell', 'New sale'], ['/customers?new=1', 'Customer'], ...(admin ? [['/inventory?new=1', 'Product'], ['/purchases', 'Purchase'], ['/vendors?new=1', 'Vendor']] : [])];
  const pop = 'absolute z-40 mt-1 rounded-md border border-sky-200 bg-white py-1 shadow-lg';
  return (
    <div className="mr-auto flex flex-wrap items-center gap-2">
      <div className="relative"><input aria-label="Search everything" placeholder="Search everything…" className="w-64 rounded-md border border-slate-300 px-3 py-1.5 text-sm" value={q} onFocus={load} onChange={e => setQ(e.target.value)} />
        {t && <div className={pop + ' w-80'}>{hits.map(h => <Link key={h.kind + h.to} to={h.to} onClick={() => setQ('')} className="block px-3 py-2 text-sm hover:bg-sky-50">{h.text} <span className="text-slate-500">({h.kind})</span></Link>)}
          {!hits.length && <p className="px-3 py-2 text-sm text-slate-500">{all ? 'No matches' : 'Loading…'}</p>}</div>}</div>
      <div className="relative"><button type="button" className="rounded-md bg-slate-900 px-3 py-1.5 text-sm text-white" aria-expanded={make} onClick={() => setMake(!make)}>+ Create</button>
        {make && <div className={pop + ' w-40'}>{links.map(([to, l]) => <Link key={to} to={to} onClick={() => setMake(false)} className="block px-3 py-2 text-sm hover:bg-sky-50">{l}</Link>)}</div>}</div>
    </div>
  );
}
