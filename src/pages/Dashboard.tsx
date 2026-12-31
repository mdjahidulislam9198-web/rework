import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { call } from '../api/client';
import { useAuth } from '../auth';
import { bdt } from '../lib/money';

const iso = (d: Date) => d.toLocaleDateString('en-CA');
const shift = (day: string, n: number) => {
  const d = new Date(day + 'T12:00:00');
  d.setDate(d.getDate() + n);
  return iso(d);
};
const shortDate = (day: string) =>
  new Date(day.slice(0, 10) + 'T12:00:00').toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
const longDate = (day: string) =>
  new Date(day.slice(0, 10) + 'T12:00:00').toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' });

async function allRows(action: string, from: string, to: string): Promise<any[]> {
  const out: any[] = [];
  for (let page = 1, pages = 1; page <= pages; page++) {
    const r: any = await call(action, { from, to, page, size: 500, limit: 500 });
    if (Array.isArray(r)) return r;
    out.push(...(Array.isArray(r?.rows) ? r.rows : []));
    pages = Math.max(1, Number(r?.pages || 1));
  }
  return out;
}

function Glyph({ name, className = 'h-5 w-5' }: { name: string; className?: string }) {
  const common = { className, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 1.8, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const, 'aria-hidden': true as const };
  const paths: Record<string, React.ReactNode> = {
    sales: <><path d="M4 19V5M4 19h17" /><path d="m7 15 4-4 3 2 5-6" /></>,
    purchase: <><path d="M3 7h18l-2 13H5L3 7Z" /><path d="M8 7a4 4 0 0 1 8 0" /></>,
    profit: <><path d="M12 2v20M17 6H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6" /></>,
    expense: <><rect x="3" y="5" width="18" height="14" rx="2" /><path d="M7 9h10M7 13h6" /></>,
    receivable: <><circle cx="12" cy="8" r="4" /><path d="M4 21a8 8 0 0 1 16 0" /></>,
    payable: <><path d="M3 21h18M5 21V7l7-4 7 4v14" /><path d="M9 11h.01M15 11h.01M10 21v-5h4v5" /></>,
    stock: <><path d="m12 3 9 5-9 5-9-5 9-5Z" /><path d="m3 12 9 5 9-5M3 16l9 5 9-5" /></>,
    alert: <><path d="M12 3 2.8 20h18.4L12 3Z" /><path d="M12 9v4M12 17h.01" /></>,
  };
  return <svg {...common}>{paths[name] || <circle cx="12" cy="12" r="9" />}</svg>;
}

function Metric({ title, value, note, tone, icon, surface = 'bg-white', featured = false }: {
  title: string; value: string | number; note: string; tone: string; icon: string; surface?: string; featured?: boolean;
}) {
  return (
    <article className={(featured
      ? 'relative overflow-hidden rounded-2xl bg-[#103B4A] p-5 text-white shadow-[0_12px_30px_rgba(16,59,74,.16)]'
      : 'rounded-2xl border border-slate-200/80 p-5 shadow-[0_3px_12px_rgba(15,35,45,.035)] hover:-translate-y-0.5 hover:shadow-[0_12px_28px_rgba(15,35,45,.08)] ' + surface) + ' transition-all duration-200'}>
      {featured && <div className="pointer-events-none absolute -right-8 -top-12 h-36 w-36 rounded-full border-[22px] border-white/[0.06]" />}
      <div className="relative flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className={'text-[11px] font-bold uppercase tracking-[.13em] ' + (featured ? 'text-teal-100/75' : 'text-slate-500')}>{title}</p>
          <p className={'mt-3 break-words text-[clamp(1.15rem,2vw,1.7rem)] font-bold tracking-tight tabular-nums ' + (featured ? 'text-white' : 'text-[#142F3A]')}>{value}</p>
          <p className={'mt-2 text-xs ' + (featured ? 'text-teal-100/70' : 'text-slate-500')}>{note}</p>
        </div>
        <span className={'grid h-10 w-10 shrink-0 place-items-center rounded-xl ' + (featured ? 'bg-white/10 text-teal-100' : tone)}>
          <Glyph name={icon} />
        </span>
      </div>
    </article>
  );
}

const panel = 'rounded-2xl border border-slate-200/80 bg-white shadow-[0_3px_14px_rgba(15,35,45,.035)]';

export default function Dashboard() {
  const { user } = useAuth();
  const admin = user?.role === 'ADMIN';
  const today = iso(new Date());
  const [range, setRange] = useState({ from: today, to: today });
  const [refresh, setRefresh] = useState(0);
  const [data, setData] = useState<any>(null);
  const [errors, setErrors] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const { from, to } = range;

  useEffect(() => {
    let stale = false;
    setLoading(true);
    setErrors([]);
    const failures: string[] = [];
    const safe = <T,>(name: string, promise: Promise<T>): Promise<T | null> =>
      promise.catch((e: any) => { failures.push(name + ': ' + (e?.message || 'Unable to load')); return null; });
    const chartFrom = from === to ? shift(to, -6) : from;
    Promise.all([
      safe('Sales', allRows('listSales', chartFrom, to)),
      safe('Products', call<any[]>('listProducts')),
      admin ? safe('Purchases', allRows('listPurchases', chartFrom, to)) : Promise.resolve(null),
      admin ? safe('Profit', call<any>('profitLoss', { from, to })) : Promise.resolve(null),
      admin ? safe('Returns', call<any>('salesDashboardAnalytics', { from, to })) : Promise.resolve(null),
      admin ? safe('Receivables', call<any>('receivablesAging', { asOf: to })) : Promise.resolve(null),
      admin ? safe('Payables', call<any>('payablesAging', { asOf: to })) : Promise.resolve(null),
      admin ? safe('Stock value', call<any>('inventoryValuation', { asOf: to })) : Promise.resolve(null),
    ]).then(([sales, products, purchases, profit, analytics, receivable, payable, stock]) => {
      if (stale) return;
      setData({ sales, products, purchases, profit, analytics, receivable, payable, stock, chartFrom });
      setErrors(failures);
      setLoading(false);
    });
    return () => { stale = true; };
  }, [from, to, admin, refresh]);

  const inRange = (row: any) => {
    const date = String(row.date ?? '').slice(0, 10);
    return date >= from && date <= to;
  };
  const money = (value: any) => value === undefined || value === null ? '—' : bdt(Number(value));
  const sum = (rows: any[] | null | undefined) => rows?.filter(inRange).reduce((total, row) => total + Number(row.total || 0), 0);
  const sales = useMemo(() => (data?.sales || []).filter(inRange), [data, from, to]);
  const purchases = useMemo(() => (data?.purchases || []).filter(inRange), [data, from, to]);
  const low = useMemo(() => (data?.products || []).filter((p: any) => p.low), [data]);
  const top = useMemo(() => (data?.analytics?.topProducts || []).slice(0, 5), [data]);

  const chart = useMemo(() => {
    const buckets = new Map<string, { sales: number; purchases: number }>();
    if (!data) return [];
    const days: string[] = [];
    for (let d = data.chartFrom; d <= to && days.length < 800; d = shift(d, 1)) days.push(d);
    const monthly = days.length > 31;
    const keyOf = (d: string) => monthly ? d.slice(0, 7) : d.slice(0, 10);
    days.forEach(d => buckets.set(keyOf(d), { sales: 0, purchases: 0 }));
    (data.sales || []).forEach((r: any) => {
      const key = keyOf(String(r.date ?? '').slice(0, 10));
      const bucket = buckets.get(key);
      if (bucket) bucket.sales += Number(r.total || 0);
    });
    (data.purchases || []).forEach((r: any) => {
      const key = keyOf(String(r.date ?? '').slice(0, 10));
      const bucket = buckets.get(key);
      if (bucket) bucket.purchases += Number(r.total || 0);
    });
    return [...buckets.entries()].map(([key, value]) => ({ key, ...value }));
  }, [data, to]);
  const peak = Math.max(1, ...chart.flatMap(x => [x.sales, x.purchases]));
  const totalSales = Number(sum(data?.sales) || 0);
  const totalPurchases = Number(sum(data?.purchases) || 0);
  const greeting = new Date().getHours() < 12 ? 'Good morning' : new Date().getHours() < 17 ? 'Good afternoon' : 'Good evening';
  const presets: [string, string, string][] = [
    ['Today', today, today],
    ['Yesterday', shift(today, -1), shift(today, -1)],
    ['Last 7 days', shift(today, -6), today],
    ['This month', today.slice(0, 8) + '01', today],
  ];

  return (
    <div className="mx-auto max-w-[1600px] space-y-6 pb-8">
      <header className="relative overflow-hidden rounded-[22px] bg-[#103B4A] px-6 py-6 text-white shadow-[0_16px_36px_rgba(16,59,74,.14)] sm:px-8 sm:py-7">
        <div className="pointer-events-none absolute -right-12 -top-24 h-64 w-64 rounded-full border-[38px] border-white/[0.045]" />
        <div className="pointer-events-none absolute right-36 -bottom-32 h-64 w-64 rounded-full border-[30px] border-teal-300/[0.06]" />
        <div className="relative flex flex-col justify-between gap-5 md:flex-row md:items-end">
          <div>
            <div className="flex items-center gap-2 text-[10px] font-bold uppercase tracking-[.2em] text-teal-200">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-300 shadow-[0_0_0_4px_rgba(110,231,183,.12)]" />
              UNIO intelligence · Business overview
            </div>
            <h1 style={{ color: "#FFFFFF" }} className="mt-3 text-2xl font-semibold tracking-tight text-white sm:text-3xl">{greeting}, {user?.fullName || user?.username || 'there'}.</h1>
            <p className="mt-2 max-w-xl text-sm leading-6 text-slate-200/75">
              Your business at a glance. Review performance, monitor cash exposure and spot what needs attention.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="rounded-xl border border-white/15 bg-white/[0.07] px-3 py-2 text-xs text-teal-50/80">
              {from === to ? longDate(from) : shortDate(from) + ' — ' + shortDate(to)}
            </span>
            <Link to="/sell" className="inline-flex min-h-10 items-center gap-2 rounded-xl bg-[#B9F2E8] px-4 text-sm font-bold text-[#103B4A] shadow-sm transition hover:bg-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white">
              <span className="text-lg leading-none">＋</span> Create sale
            </Link>
          </div>
        </div>
      </header>

      <section className={panel + ' p-4 sm:px-5'}>
        <div className="flex flex-col gap-4 xl:flex-row xl:items-center xl:justify-between">
          <div>
            <p className="text-xs font-bold uppercase tracking-[.13em] text-slate-700">Reporting period</p>
            <div className="mt-3 flex flex-wrap gap-2">
              {presets.map(([name, f, t]) => (
                <button key={name} type="button" aria-pressed={from === f && to === t} onClick={() => setRange({ from: f, to: t })}
                  className={'rounded-lg px-3 py-2 text-xs font-semibold transition ' + (from === f && to === t ? 'bg-[#103B4A] text-white shadow-sm' : 'border border-slate-200 bg-white text-slate-600 hover:border-[#6CA9A8] hover:bg-teal-50/50')}>
                  {name}
                </button>
              ))}
            </div>
          </div>
          <div className="flex flex-wrap items-end gap-3">
            <label className="flex flex-col gap-1 text-[10px] font-bold uppercase tracking-wider text-slate-500">From
              <input type="date" value={from} max={to} onChange={e => e.target.value && setRange({ from: e.target.value, to })}
                className="min-h-10 rounded-lg border border-slate-200 bg-slate-50 px-3 text-sm font-medium normal-case tracking-normal text-slate-800 outline-none focus:border-teal-700 focus:ring-2 focus:ring-teal-700/10" />
            </label>
            <label className="flex flex-col gap-1 text-[10px] font-bold uppercase tracking-wider text-slate-500">To
              <input type="date" value={to} min={from} max={today} onChange={e => e.target.value && setRange({ from, to: e.target.value })}
                className="min-h-10 rounded-lg border border-slate-200 bg-slate-50 px-3 text-sm font-medium normal-case tracking-normal text-slate-800 outline-none focus:border-teal-700 focus:ring-2 focus:ring-teal-700/10" />
            </label>
            <button type="button" disabled={loading} onClick={() => setRefresh(v => v + 1)}
              className="inline-flex min-h-10 items-center gap-2 rounded-lg border border-slate-200 px-3 text-xs font-semibold text-slate-600 transition hover:bg-slate-50 disabled:opacity-50">
              <span className={loading ? 'animate-spin' : ''}>↻</span> Refresh
            </button>
          </div>
        </div>
      </section>

      {errors.length > 0 && <div role="alert" className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
        <p className="font-semibold">Some dashboard information could not be loaded.</p>
        <p className="mt-1 text-xs">{errors.join(' · ')}</p>
        <button type="button" onClick={() => setRefresh(v => v + 1)} className="mt-2 text-xs font-bold underline">Retry loading</button>
      </div>}
      {data?.stock?.matches === false && <div role="alert" className="rounded-xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-900">
        <p className="font-bold">Inventory valuation needs attention</p>
        <p className="mt-1 text-xs">Stock value does not match the accounts. Review the reconciliation before relying on this figure.</p>
        <Link to="/accounting" className="mt-2 inline-block text-xs font-bold underline">Review accounting →</Link>
      </div>}

      {loading && <div role="status" aria-live="polite" className="rounded-2xl border border-slate-200 bg-white px-5 py-12 text-center">
        <span className="mx-auto block h-7 w-7 animate-spin rounded-full border-[3px] border-slate-200 border-t-teal-700" />
        <p className="mt-3 text-sm font-medium text-slate-500">Preparing your business overview…</p>
      </div>}

      {data && !loading && <>
        <section>
          <div className="mb-3 flex items-end justify-between gap-3">
            <div><p className="text-[10px] font-bold uppercase tracking-[.18em] text-teal-700">Performance snapshot</p><h2 className="mt-1 text-lg font-bold tracking-tight text-[#173541]">Key figures</h2></div>
            <span className="text-[11px] text-slate-400">{from === to ? 'Selected day' : 'Selected period'}</span>
          </div>
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            <Metric title="Sales revenue" value={money(totalSales)} note={sales.length + ' invoices in period'} tone="bg-blue-100 text-blue-700" surface="bg-gradient-to-br from-blue-50 to-white border-blue-100" icon="sales" featured />
            {admin && <>
              <Metric title="Purchases" value={money(totalPurchases)} note={purchases.length + ' bills in period'} tone="bg-teal-100 text-teal-700" surface="bg-gradient-to-br from-teal-50 to-white border-teal-100" icon="purchase" />
              <Metric title="Net profit" value={money(data.profit?.netProfit)} note={'Gross profit ' + money(data.profit?.grossProfit)} tone="bg-emerald-100 text-emerald-700" surface="bg-gradient-to-br from-emerald-50 to-white border-emerald-100" icon="profit" />
              <Metric title="Expenses" value={money(data.profit?.totalExpenses)} note={'Returns ' + money(data.analytics?.totalReturns)} tone="bg-orange-100 text-orange-700" surface="bg-gradient-to-br from-orange-50 to-white border-orange-100" icon="expense" />
              <Metric title="Receivables" value={money(data.receivable?.total)} note={'Outstanding · as of ' + shortDate(to)} tone="bg-violet-100 text-violet-700" surface="bg-gradient-to-br from-violet-50 to-white border-violet-100" icon="receivable" />
              <Metric title="Payables" value={money(data.payable?.total)} note={'Outstanding · as of ' + shortDate(to)} tone="bg-rose-100 text-rose-700" surface="bg-gradient-to-br from-rose-50 to-white border-rose-100" icon="payable" />
              <Metric title="Inventory value" value={money(data.stock?.total ?? data.stock?.totalValue)} note={'Valuation · as of ' + shortDate(to)} tone="bg-cyan-100 text-cyan-700" surface="bg-gradient-to-br from-cyan-50 to-white border-cyan-100" icon="stock" />
            </>}
            <Metric title="Low stock items" value={data.products ? low.length : '—'} note={(data.products?.length ?? 0) + ' products tracked'} tone="bg-amber-100 text-amber-700" surface="bg-gradient-to-br from-amber-50 to-white border-amber-100" icon="alert" />
          </div>
        </section>

        <section className="grid gap-4 xl:grid-cols-[minmax(0,1.65fr)_minmax(300px,.85fr)]">
          <div className={panel + ' min-w-0 p-5 sm:p-6'}>
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div><p className="text-[10px] font-bold uppercase tracking-[.16em] text-teal-700">Trend analysis</p><h2 className="mt-1 text-lg font-bold text-[#173541]">{admin ? 'Sales & purchase movement' : 'Sales movement'}</h2><p className="mt-1 text-xs text-slate-500">{from === to ? 'Daily activity · previous 7 days' : 'Activity across your selected period'}</p></div>
              <div className="flex items-center gap-3 text-[11px] font-semibold text-slate-500"><span className="flex items-center gap-1.5"><i className="h-2 w-2 rounded-full bg-[#167D91]" />Sales</span>{admin && <span className="flex items-center gap-1.5"><i className="h-2 w-2 rounded-full bg-[#A8D9CE]" />Purchases</span>}</div>
            </div>
            {chart.length ? <div className="mt-6">
              <div className="flex h-52 items-end gap-1 border-b border-slate-100 pb-0 sm:gap-2">
                {chart.map(item => <div key={item.key} className="group flex h-full min-w-0 flex-1 flex-col justify-end">
                  <div className="relative flex h-full items-end justify-center gap-1 border-b border-dashed border-slate-100">
                    <div title={'Sales: ' + bdt(item.sales)} className="w-[38%] min-w-[4px] rounded-t-[5px] bg-gradient-to-t from-[#0E6578] to-[#39A5A8] transition-all duration-300 group-hover:brightness-110" style={{ height: Math.max(item.sales ? 3 : 0, item.sales / peak * 100) + '%' }} />
                    {admin && <div title={'Purchases: ' + bdt(item.purchases)} className="w-[38%] min-w-[4px] rounded-t-[5px] bg-[#B8DDD5] transition-all duration-300 group-hover:brightness-95" style={{ height: Math.max(item.purchases ? 3 : 0, item.purchases / peak * 100) + '%' }} />}
                  </div>
                  <span className="mt-2 truncate text-center text-[9px] font-medium text-slate-400 sm:text-[10px]">{item.key.length === 7 ? item.key : shortDate(item.key)}</span>
                </div>)}
              </div>
              <div className="mt-4 flex flex-wrap gap-x-6 gap-y-2 border-t border-slate-100 pt-4">
                <div><p className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">Sales total</p><p className="mt-1 text-sm font-bold tabular-nums text-[#173541]">{money(totalSales)}</p></div>
                {admin && <div><p className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">Purchases total</p><p className="mt-1 text-sm font-bold tabular-nums text-[#173541]">{money(totalPurchases)}</p></div>}
                {admin && <div><p className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">Net profit</p><p className="mt-1 text-sm font-bold tabular-nums text-emerald-700">{money(data.profit?.netProfit)}</p></div>}
              </div>
            </div> : <p className="py-14 text-center text-sm text-slate-400">No trend data is available for this period.</p>}
          </div>

          <div className={panel + ' p-5 sm:p-6'}>
            <div className="flex items-start justify-between gap-3"><div><p className="text-[10px] font-bold uppercase tracking-[.16em] text-teal-700">Merchandising</p><h2 className="mt-1 text-lg font-bold text-[#173541]">{admin ? 'Top products' : 'Stock watch'}</h2><p className="mt-1 text-xs text-slate-500">{admin ? 'Highest revenue contributors' : 'Items marked for replenishment'}</p></div><Link to="/inventory" className="mt-1 text-xs font-bold text-teal-700 hover:underline">Inventory ↗</Link></div>
            <div className="mt-4 divide-y divide-slate-100">
              {(admin ? top : low.slice(0, 5)).map((p: any, i: number) => {
                const amount = Number(p.revenue || 0);
                const share = admin && totalSales > 0 ? Math.min(100, amount / totalSales * 100) : 0;
                return <div key={p.productId || p.sku || p.name || i} className="py-3">
                  <div className="flex items-center gap-3"><span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-[#EDF5F4] text-xs font-bold text-[#236B70]">{String(i + 1).padStart(2, '0')}</span><div className="min-w-0 flex-1"><p className="truncate text-sm font-semibold text-slate-700">{p.name || p.productName || 'Unnamed product'}</p><p className="mt-0.5 text-[10px] text-slate-400">{admin ? 'Revenue contribution' : 'Current stock'}</p></div><strong className="shrink-0 text-xs tabular-nums text-[#173541]">{admin ? money(amount) : Number(p.qty || 0) / 1000}</strong></div>
                  {admin && <div className="ml-11 mt-2 h-1 overflow-hidden rounded-full bg-slate-100"><div className="h-full rounded-full bg-gradient-to-r from-[#167D91] to-[#83CFC1]" style={{ width: share + '%' }} /></div>}
                </div>;
              })}
              {!(admin ? top : low).length && <div className="py-10 text-center"><span className="mx-auto grid h-10 w-10 place-items-center rounded-full bg-emerald-50 text-emerald-700"><Glyph name="stock" /></span><p className="mt-3 text-sm font-semibold text-slate-700">All clear for now</p><p className="mt-1 text-xs text-slate-400">No items need attention in this list.</p></div>}
            </div>
          </div>
        </section>

        <section className={panel + ' overflow-hidden'}>
          <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-5 sm:px-6">
            <div><p className="text-[10px] font-bold uppercase tracking-[.16em] text-teal-700">Latest activity</p><h2 className="mt-1 text-lg font-bold text-[#173541]">Recent sales</h2><p className="mt-1 text-xs text-slate-500">Invoices recorded in the selected reporting period</p></div>
            <Link to="/sales" className="rounded-lg border border-slate-200 px-3 py-2 text-xs font-bold text-slate-600 transition hover:border-teal-300 hover:bg-teal-50 hover:text-teal-800">View all sales ↗</Link>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[620px] text-left text-sm">
              <thead className="bg-[#F5F8F8] text-[10px] font-bold uppercase tracking-[.12em] text-slate-500"><tr><th className="px-6 py-3">Invoice</th><th className="px-4 py-3">Date</th><th className="px-4 py-3">Customer</th><th className="px-6 py-3 text-right">Amount</th></tr></thead>
              <tbody className="divide-y divide-slate-100">
                {sales.slice(0, 8).map((sale: any) => <tr key={sale.saleId || sale.invoiceNo} className="transition hover:bg-[#F8FBFA]"><td className="whitespace-nowrap px-6 py-3.5 font-bold text-[#176D7B]">{sale.invoiceNo || '—'}</td><td className="whitespace-nowrap px-4 py-3.5 text-xs text-slate-500">{shortDate(String(sale.date || ''))}</td><td className="px-4 py-3.5 text-slate-700">{sale.customerName || 'Walk-in customer'}</td><td className="whitespace-nowrap px-6 py-3.5 text-right font-bold tabular-nums text-[#173541]">{money(sale.total)}</td></tr>)}
                {!sales.length && <tr><td colSpan={4} className="px-6 py-12 text-center"><p className="text-sm font-semibold text-slate-700">No sales in this period</p><p className="mt-1 text-xs text-slate-400">When a sale is recorded, it will appear here.</p><Link to="/sell" className="mt-3 inline-block text-xs font-bold text-teal-700 hover:underline">Create a sale →</Link></td></tr>}
              </tbody>
            </table>
          </div>
          {sales.length > 8 && <div className="border-t border-slate-100 px-6 py-3 text-xs text-slate-400">Showing 8 of {sales.length} invoices · <Link to="/sales" className="font-semibold text-teal-700 hover:underline">See all</Link></div>}
        </section>
      </>}
    </div>
  );
}
