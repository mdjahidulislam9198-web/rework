import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { call } from '../api/client';
import { useAuth } from '../auth';
import { bdt } from '../lib/money';

const iso = (d: Date) => d.toLocaleDateString('en-CA');
const shift = (day: string, n: number) => { const d = new Date(day + 'T12:00:00'); d.setDate(d.getDate() + n); return iso(d); };
const label = (day: string) => new Date(day.slice(0, 10) + 'T12:00:00').toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' });

async function allRows(action: string, from: string, to: string): Promise<any[]> {
  const out: any[] = [];
  for (let page = 1, pages = 1; page <= pages; page++) {
    const r: any = await call(action, { from, to, page, size: 500, limit: 500 });
    if (Array.isArray(r)) return r;
    out.push(...r.rows); pages = r.pages || 1;
  }
  return out;
}

function Card({ title, value, note, color }: { title: string; value: string | number; note?: string; color: string }) {
  return (
    <div className={'rounded-lg bg-gradient-to-br p-4 text-white shadow ' + color}>
      <p className="text-sm">{title}</p>
      <p className="mt-1 text-2xl font-bold tabular-nums">{value}</p>
      {note && <p className="mt-1 text-xs">{note}</p>}
    </div>
  );
}

const panel = 'rounded-lg border border-slate-200 bg-white p-4';

export default function Dashboard() {
  const { user } = useAuth();
  const admin = user?.role === 'ADMIN';
  const today = iso(new Date());
  const [range, setRange] = useState({ from: today, to: today });
  const [tick, setTick] = useState(0);
  const [data, setData] = useState<any>(null);
  const [errors, setErrors] = useState<string[]>([]);
  const { from, to } = range;

  useEffect(() => {
    let stale = false;
    setData(null); setErrors([]);
    const failed: string[] = [];
    const safe = <T,>(name: string, p: Promise<T>) => p.catch((e: any) => { failed.push(`${name}: ${e.message}`); return null; });
    // A single day is charted with the six days before it, so there is a trend to see.
    const chartFrom = from === to ? shift(to, -6) : from;
    Promise.all([
      safe('Sales', allRows('listSales', chartFrom, to)),
      safe('Products', call<any[]>('listProducts')),
      admin ? safe('Purchases', allRows('listPurchases', chartFrom, to)) : null,
      admin ? safe('Profit', call<any>('profitLoss', { from, to })) : null,
      admin ? safe('Returns', call<any>('salesDashboardAnalytics', { from, to })) : null,
      admin ? safe('Receivables', call<any>('receivablesAging', { asOf: to })) : null,
      admin ? safe('Payables', call<any>('payablesAging', { asOf: to })) : null,
      admin ? safe('Stock value', call<any>('inventoryValuation', { asOf: to })) : null,
    ]).then(([sales, products, purchases, profit, analytics, receivable, payable, stock]) => {
      if (stale) return;
      setData({ sales, products, purchases, profit, analytics, receivable, payable, stock, chartFrom });
      setErrors(failed);
    });
    return () => { stale = true; };
  }, [from, to, admin, tick]);

  const inRange = (r: any) => String(r.date).slice(0, 10) >= from;
  const sum = (rows: any[] | null | undefined) => rows?.filter(inRange).reduce((t, r) => t + Number(r.total || 0), 0);
  const money = (v: any) => (v === undefined || v === null ? '—' : bdt(Number(v)));

  // Chart buckets: by day, or by month for long ranges.
  const buckets = new Map<string, { sales: number; purchases: number }>();
  if (data) {
    const days: string[] = [];
    for (let d = data.chartFrom; d <= to && days.length < 800; d = shift(d, 1)) days.push(d);
    const byMonth = days.length > 31;
    const key = (d: string) => (byMonth ? d.slice(0, 7) : d.slice(0, 10));
    days.forEach(d => buckets.set(key(d), { sales: 0, purchases: 0 }));
    for (const kind of ['sales', 'purchases'] as const)
      (data[kind] || []).forEach((r: any) => { const b = buckets.get(key(String(r.date))); if (b) b[kind] += Number(r.total || 0); });
  }
  const max = Math.max(1, ...[...buckets.values()].flatMap(b => [b.sales, b.purchases]));
  const low = (data?.products || []).filter((p: any) => p.low);
  const top = (data?.analytics?.topProducts || []).slice(0, 5);

  const hour = new Date().getHours();
  const greeting = hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening';
  const presets: [string, string, string][] = [
    ['Today', today, today],
    ['Yesterday', shift(today, -1), shift(today, -1)],
    ['7 days', shift(today, -6), today],
    ['This month', today.slice(0, 8) + '01', today],
  ];

  return (
    <div className="space-y-4">
      <header>
        <h2 className="font-bold">{greeting}, {user?.fullName || user?.username}</h2>
        <p className="text-slate-600">Here is your business overview for {from === to ? label(from) : `${label(from)} to ${label(to)}`}.</p>
      </header>

      <section aria-label="Date filter" className={panel + ' flex flex-wrap items-end gap-2'}>
        {presets.map(([name, f, t]) => (
          <button key={name} type="button" aria-pressed={from === f && to === t} onClick={() => setRange({ from: f, to: t })}
            className={'rounded-md border px-3 font-medium ' + (from === f && to === t ? 'border-accent bg-accent text-white' : 'border-slate-300')}>{name}</button>
        ))}
        <label className="ml-auto text-sm">From<input type="date" className="ml-1 rounded-md border px-2" value={from} max={to} onChange={e => e.target.value && setRange({ from: e.target.value, to })} /></label>
        <label className="text-sm">To<input type="date" className="ml-1 rounded-md border px-2" value={to} min={from} max={today} onChange={e => e.target.value && setRange({ from, to: e.target.value })} /></label>
        <button type="button" className="rounded-md border border-slate-300 px-3" onClick={() => setTick(tick + 1)}>↻ Refresh</button>
        <Link to="/sell" className="rounded-md bg-emerald-700 px-4 py-2 font-semibold text-white">+ New sale</Link>
      </section>

      {errors.length > 0 && <div role="alert" className="rounded-lg border border-red-300 bg-red-50 p-3 text-red-800">{errors.join(' · ')}</div>}
      {data?.stock?.matches === false && <div role="alert" className="rounded-lg border border-amber-400 bg-amber-50 p-3 text-amber-900">Stock value does not match the accounts. Check Accounting before relying on these figures.</div>}
      {!data && <p role="status">Loading…</p>}

      {data && <>
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          <Card title="Sales" value={money(sum(data.sales))} note={`${data.sales?.filter(inRange).length ?? 0} invoice(s)`} color="from-blue-700 to-blue-900" />
          {admin && <>
            <Card title="Purchases" value={money(sum(data.purchases))} note={`${data.purchases?.filter(inRange).length ?? 0} bill(s)`} color="from-teal-700 to-teal-900" />
            <Card title="Net profit" value={money(data.profit?.netProfit)} note={`Gross profit ${money(data.profit?.grossProfit)}`} color={data.profit?.netProfit < 0 ? 'from-red-700 to-red-900' : 'from-emerald-700 to-emerald-900'} />
            <Card title="Expenses" value={money(data.profit?.totalExpenses)} note={`Returns ${money(data.analytics?.totalReturns)}`} color="from-orange-700 to-orange-900" />
            <Card title="Customer receivables" value={money(data.receivable?.total)} note={`As of ${label(to)}`} color="from-violet-700 to-violet-900" />
            <Card title="Vendor payables" value={money(data.payable?.total)} note={`As of ${label(to)}`} color="from-rose-700 to-rose-900" />
            <Card title="Inventory value" value={money(data.stock?.total ?? data.stock?.totalValue)} note={`As of ${label(to)}`} color="from-cyan-700 to-cyan-900" />
          </>}
          <Card title="Low stock items" value={data.products ? low.length : '—'} note={`${data.products?.length ?? 0} products`} color="from-slate-700 to-slate-900" />
        </div>

        <div className="grid gap-4 xl:grid-cols-3">
          <section className={panel + ' xl:col-span-2'}>
            <h3 className="font-semibold">{admin ? 'Sales and purchases trend' : 'Sales trend'}</h3>
            <p className="text-sm text-slate-600"><span className="text-blue-700">■</span> Sales{admin && <> <span className="ml-3 text-teal-600">■</span> Purchases</>}{from === to && ' · last 7 days'}</p>
            <div className="mt-3 flex h-56 items-stretch gap-1 overflow-x-auto">
              {[...buckets].map(([k, b]) => (
                <div key={k} className="flex min-w-10 flex-1 flex-col" title={`${k}: sales ${bdt(b.sales)}${admin ? `, purchases ${bdt(b.purchases)}` : ''}`}>
                  <div className="flex flex-1 items-end justify-center gap-0.5 border-b border-slate-300">
                    <div className="w-1/3 rounded-t bg-blue-700" style={{ height: `${(b.sales / max) * 100}%` }} />
                    {admin && <div className="w-1/3 rounded-t bg-teal-500" style={{ height: `${(b.purchases / max) * 100}%` }} />}
                  </div>
                  <p className="pt-1 text-center text-xs">{k.length === 7 ? k : label(k)}</p>
                </div>
              ))}
            </div>
          </section>

          <section className={panel}>
            <h3 className="font-semibold">{admin ? 'Top products' : 'Low stock'}</h3>
            <ul className="mt-2 divide-y divide-slate-100">
              {(admin ? top : low.slice(0, 5)).map((p: any, i: number) => (
                <li key={i} className="flex justify-between gap-3 py-2">
                  <span>{p.name || p.productName}</span>
                  <b className="tabular-nums">{admin ? money(p.revenue) : Number(p.qty || 0) / 1000}</b>
                </li>
              ))}
            </ul>
            {!(admin ? top : low).length && <p className="text-slate-600">Nothing to show.</p>}
          </section>
        </div>

        <section className={panel}>
          <div className="flex justify-between"><h3 className="font-semibold">Sales in this period</h3><Link to="/sales" className="underline">View all</Link></div>
          <div className="overflow-x-auto">
            <table className="mt-2 w-full text-left text-sm">
              <thead><tr><th>Invoice</th><th>Date</th><th>Customer</th><th className="text-right">Total</th></tr></thead>
              <tbody>
                {(data.sales || []).filter(inRange).slice(0, 8).map((s: any) => (
                  <tr key={s.saleId || s.invoiceNo}><td>{s.invoiceNo}</td><td>{label(String(s.date))}</td><td>{s.customerName}</td><td className="text-right">{money(s.total)}</td></tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      </>}
    </div>
  );
}
