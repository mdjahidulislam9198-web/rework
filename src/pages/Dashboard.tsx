
import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { call } from '../api/client';
import { useAuth } from '../auth';
import { bdt } from '../lib/money';

// ---------------------------------------------------------
// DATE HELPERS
// ---------------------------------------------------------

const iso = (d: Date) => d.toLocaleDateString('en-CA');

const shift = (day: string, n: number) => {
  const d = new Date(day + 'T12:00:00');
  d.setDate(d.getDate() + n);
  return iso(d);
};

const label = (day: string) =>
  new Date(day.slice(0, 10) + 'T12:00:00').toLocaleDateString(
    'en-GB',
    {
      weekday: 'short',
      day: 'numeric',
      month: 'short',
    }
  );

const longLabel = (day: string) =>
  new Date(day.slice(0, 10) + 'T12:00:00').toLocaleDateString(
    'en-GB',
    {
      day: 'numeric',
      month: 'long',
      year: 'numeric',
    }
  );

// ---------------------------------------------------------
// DATA LOADER
// ---------------------------------------------------------

async function allRows(
  action: string,
  from: string,
  to: string
): Promise<any[]> {
  const out: any[] = [];

  for (let page = 1, pages = 1; page <= pages; page++) {
    const r: any = await call(action, {
      from,
      to,
      page,
      size: 500,
      limit: 500,
    });

    if (Array.isArray(r)) return r;

    const rows = Array.isArray(r?.rows) ? r.rows : [];

    out.push(...rows);
    pages = Math.max(1, Number(r?.pages || 1));
  }

  return out;
}

// ---------------------------------------------------------
// REUSABLE KPI CARD
// ---------------------------------------------------------

function Card({
  title,
  value,
  note,
  color,
  icon,
}: {
  title: string;
  value: string | number;
  note?: string;
  color: string;
  icon: React.ReactNode;
}) {
  return (
    <article
      className={
        'group relative overflow-hidden rounded-2xl border border-slate-200 bg-white p-4 shadow-sm transition-all duration-200 hover:-translate-y-0.5 hover:shadow-md sm:p-5'
      }
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-sm font-medium text-slate-500">
            {title}
          </p>

          <p className="mt-2 break-words text-xl font-bold tracking-tight text-slate-900 tabular-nums sm:text-2xl">
            {value}
          </p>
        </div>

        <span
          className={
            'grid h-10 w-10 shrink-0 place-items-center rounded-xl ' +
            color
          }
        >
          {icon}
        </span>
      </div>

      {note && (
        <p className="mt-3 border-t border-slate-100 pt-3 text-xs text-slate-500">
          {note}
        </p>
      )}
    </article>
  );
}

// ---------------------------------------------------------
// REUSABLE PANEL
// ---------------------------------------------------------

const panel =
  'rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5';

// ---------------------------------------------------------
// SMALL ICONS
// ---------------------------------------------------------

function Icon({
  type,
  className = 'h-5 w-5',
}: {
  type: string;
  className?: string;
}) {
  const common = {
    className,
    viewBox: '0 0 24 24',
    fill: 'none',
    stroke: 'currentColor',
    strokeWidth: 1.8,
    strokeLinecap: 'round' as const,
    strokeLinejoin: 'round' as const,
    'aria-hidden': true as const,
  };

  switch (type) {
    case 'sales':
      return (
        <svg {...common}>
          <path d="M4 19V5M4 19h17" />
          <path d="m7 15 4-4 3 2 5-6" />
        </svg>
      );

    case 'purchase':
      return (
        <svg {...common}>
          <path d="M3 7h18l-2 13H5L3 7Z" />
          <path d="M8 7a4 4 0 0 1 8 0" />
        </svg>
      );

    case 'profit':
      return (
        <svg {...common}>
          <path d="M12 2v20M17 6H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6" />
        </svg>
      );

    case 'expense':
      return (
        <svg {...common}>
          <path d="M4 5h16v14H4z" />
          <path d="M8 9h8M8 13h5" />
          <path d="m15 17 2 2 3-3" />
        </svg>
      );

    case 'customer':
      return (
        <svg {...common}>
          <circle cx="12" cy="8" r="4" />
          <path d="M4 21a8 8 0 0 1 16 0" />
        </svg>
      );

    case 'vendor':
      return (
        <svg {...common}>
          <path d="M3 21h18M5 21V7l7-4 7 4v14" />
          <path d="M9 10h.01M15 10h.01M9 14h.01M15 14h.01M10 21v-4h4v4" />
        </svg>
      );

    case 'inventory':
      return (
        <svg {...common}>
          <path d="m12 3 9 5-9 5-9-5 9-5Z" />
          <path d="m3 12 9 5 9-5M3 16l9 5 9-5" />
        </svg>
      );

    case 'alert':
      return (
        <svg {...common}>
          <path d="M12 3 2.8 20h18.4L12 3Z" />
          <path d="M12 9v4M12 17h.01" />
        </svg>
      );

    default:
      return (
        <svg {...common}>
          <circle cx="12" cy="12" r="9" />
        </svg>
      );
  }
}

// ---------------------------------------------------------
// DASHBOARD
// ---------------------------------------------------------

export default function Dashboard() {
  const { user } = useAuth();
  const admin = user?.role === 'ADMIN';

  const today = iso(new Date());

  const [range, setRange] = useState({
    from: today,
    to: today,
  });

  const [tick, setTick] = useState(0);
  const [data, setData] = useState<any>(null);
  const [errors, setErrors] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);

  const { from, to } = range;

  // -------------------------------------------------------
  // LOAD DASHBOARD DATA
  // -------------------------------------------------------

  useEffect(() => {
    let stale = false;

    setLoading(true);
    setData(null);
    setErrors([]);

    const failed: string[] = [];

    const safe = <T,>(
      name: string,
      promise: Promise<T>
    ): Promise<T | null> =>
      promise.catch((e: any) => {
        failed.push(
          `${name}: ${e?.message || 'Unable to load data'}`
        );
        return null;
      });

    // For a single selected day, show the previous six days
    // in the trend chart while keeping KPI totals on that day.
    const chartFrom =
      from === to ? shift(to, -6) : from;

    Promise.all([
      safe('Sales', allRows('listSales', chartFrom, to)),
      safe('Products', call<any[]>('listProducts')),

      admin
        ? safe(
            'Purchases',
            allRows('listPurchases', chartFrom, to)
          )
        : Promise.resolve(null),

      admin
        ? safe(
            'Profit',
            call<any>('profitLoss', { from, to })
          )
        : Promise.resolve(null),

      admin
        ? safe(
            'Returns',
            call<any>('salesDashboardAnalytics', {
              from,
              to,
            })
          )
        : Promise.resolve(null),

      admin
        ? safe(
            'Receivables',
            call<any>('receivablesAging', {
              asOf: to,
            })
          )
        : Promise.resolve(null),

      admin
        ? safe(
            'Payables',
            call<any>('payablesAging', {
              asOf: to,
            })
          )
        : Promise.resolve(null),

      admin
        ? safe(
            'Stock value',
            call<any>('inventoryValuation', {
              asOf: to,
            })
          )
        : Promise.resolve(null),
    ]).then(
      ([
        sales,
        products,
        purchases,
        profit,
        analytics,
        receivable,
        payable,
        stock,
      ]) => {
        if (stale) return;

        setData({
          sales,
          products,
          purchases,
          profit,
          analytics,
          receivable,
          payable,
          stock,
          chartFrom,
        });

        setErrors(failed);
        setLoading(false);
      }
    );

    return () => {
      stale = true;
    };
  }, [from, to, admin, tick]);

  // -------------------------------------------------------
  // FINANCIAL HELPERS
  // -------------------------------------------------------

  const inRange = (r: any) => {
    const date = String(r.date ?? '').slice(0, 10);

    return date >= from && date <= to;
  };

  const sum = (rows: any[] | null | undefined) =>
    rows
      ?.filter(inRange)
      .reduce(
        (total, row) =>
          total + Number(row.total || 0),
        0
      );

  const money = (value: any) =>
    value === undefined || value === null
      ? '—'
      : bdt(Number(value));

  const periodSales = useMemo(
    () => (data?.sales || []).filter(inRange),
    [data, from, to]
  );

  const low = useMemo(
    () =>
      (data?.products || []).filter(
        (product: any) => product.low
      ),
    [data]
  );

  const top = useMemo(
    () => (data?.analytics?.topProducts || []).slice(0, 5),
    [data]
  );

  // -------------------------------------------------------
  // CHART DATA
  // -------------------------------------------------------

  const buckets = useMemo(() => {
    const result = new Map<
      string,
      { sales: number; purchases: number }
    >();

    if (!data) return result;

    const days: string[] = [];

    for (
      let d = data.chartFrom;
      d <= to && days.length < 800;
      d = shift(d, 1)
    ) {
      days.push(d);
    }

    const byMonth = days.length > 31;

    const key = (date: string) =>
      byMonth
        ? date.slice(0, 7)
        : date.slice(0, 10);

    days.forEach(day => {
      result.set(key(day), {
        sales: 0,
        purchases: 0,
      });
    });

    for (const kind of ['sales', 'purchases'] as const) {
      (data[kind] || []).forEach((row: any) => {
        const bucket = result.get(
          key(String(row.date ?? ''))
        );

        if (bucket) {
          bucket[kind] += Number(row.total || 0);
        }
      });
    }

    return result;
  }, [data, to]);

  const max = Math.max(
    1,
    ...[...buckets.values()].flatMap(bucket => [
      bucket.sales,
      bucket.purchases,
    ])
  );

  // -------------------------------------------------------
  // GREETING AND FILTER PRESETS
  // -------------------------------------------------------

  const hour = new Date().getHours();

  const greeting =
    hour < 12
      ? 'Good morning'
      : hour < 17
        ? 'Good afternoon'
        : 'Good evening';

  const presets: [string, string, string][] = [
    ['Today', today, today],
    ['Yesterday', shift(today, -1), shift(today, -1)],
    ['7 days', shift(today, -6), today],
    ['This month', today.slice(0, 8) + '01', today],
  ];

  // -------------------------------------------------------
  // UI
  // -------------------------------------------------------

  return (
    <div className="mx-auto max-w-[1600px] space-y-6">

      {/* DASHBOARD HEADING */}

      <header className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <div className="flex items-center gap-2">
            <span className="h-2 w-2 rounded-full bg-emerald-500" />
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              Business overview
            </span>
          </div>

          <h1 className="mt-1 text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
            {greeting},{' '}
            {user?.fullName || user?.username}
          </h1>

          <p className="mt-1 text-sm text-slate-500">
            Here is your business performance for{' '}
            {from === to
              ? longLabel(from)
              : `${label(from)} – ${label(to)}`}
            .
          </p>
        </div>

        <Link
          to="/sell"
          className="
            inline-flex min-h-11 items-center
            justify-center gap-2 self-start
            rounded-xl bg-brand px-4 py-2.5
            text-sm font-semibold text-white
            shadow-sm transition-all
            hover:brightness-110 hover:shadow-md
            focus-visible:outline
            focus-visible:outline-2
            focus-visible:outline-offset-2
            focus-visible:outline-brand
            sm:self-auto
          "
        >
          <span className="text-lg leading-none">+</span>
          New sale
        </Link>
      </header>

      {/* DATE FILTER */}

      <section
        aria-label="Dashboard date filter"
        className={panel}
      >
        <div className="flex flex-col gap-4 xl:flex-row xl:items-end xl:justify-between">

          <div>
            <p className="text-sm font-semibold text-slate-800">
              Reporting period
            </p>

            <p className="mt-1 text-xs text-slate-500">
              Choose a period to update your dashboard figures.
            </p>

            <div className="mt-3 flex flex-wrap gap-2">
              {presets.map(([name, f, t]) => (
                <button
                  key={name}
                  type="button"
                  aria-pressed={
                    from === f && to === t
                  }
                  onClick={() =>
                    setRange({
                      from: f,
                      to: t,
                    })
                  }
                  className={
                    'rounded-lg border px-3 py-2 text-sm font-medium transition-colors ' +
                    (
                      from === f && to === t
                        ? 'border-brand bg-brand text-white shadow-sm'
                        : 'border-slate-200 bg-white text-slate-600 hover:border-slate-400 hover:bg-slate-50'
                    )
                  }
                >
                  {name}
                </button>
              ))}
            </div>
          </div>

          <div className="flex flex-wrap items-end gap-3">
            <label className="flex flex-col gap-1 text-xs font-medium text-slate-500">
              From
              <input
                type="date"
                value={from}
                max={to}
                onChange={e =>
                  e.target.value &&
                  setRange({
                    from: e.target.value,
                    to,
                  })
                }
                className="min-h-10 rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-800 outline-none focus:border-brand focus:ring-2 focus:ring-brand/10"
              />
            </label>

            <label className="flex flex-col gap-1 text-xs font-medium text-slate-500">
              To
              <input
                type="date"
                value={to}
                min={from}
                max={today}
                onChange={e =>
                  e.target.value &&
                  setRange({
                    from,
                    to: e.target.value,
                  })
                }
                className="min-h-10 rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-800 outline-none focus:border-brand focus:ring-2 focus:ring-brand/10"
              />
            </label>

            <button
              type="button"
              disabled={loading}
              onClick={() =>
                setTick(current => current + 1)
              }
              className="
                inline-flex min-h-10 items-center
                gap-2 rounded-lg border
                border-slate-200 bg-white
                px-3 text-sm font-semibold
                text-slate-600 transition-colors
                hover:bg-slate-50
                disabled:cursor-not-allowed
                disabled:opacity-50
              "
            >
              <svg
                aria-hidden="true"
                viewBox="0 0 24 24"
                className={
                  'h-4 w-4 ' +
                  (loading ? 'animate-spin' : '')
                }
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <path d="M20 7v5h-5M4 17v-5h5" />
                <path d="M5.6 9A7 7 0 0 1 18 6l2 1M4 17l2 1a7 7 0 0 0 12.4-3" />
              </svg>

              Refresh
            </button>
          </div>
        </div>
      </section>

      {/* ERROR STATES */}

      {errors.length > 0 && (
        <div
          role="alert"
          className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-800"
        >
          <div className="flex items-start gap-3">
            <Icon type="alert" className="mt-0.5 h-5 w-5 shrink-0" />

            <div>
              <p className="font-semibold">
                Some dashboard information could not be loaded.
              </p>

              <p className="mt-1 text-red-700">
                {errors.join(' · ')}
              </p>

              <button
                type="button"
                onClick={() =>
                  setTick(current => current + 1)
                }
                className="mt-2 font-semibold underline underline-offset-2"
              >
                Try loading again
              </button>
            </div>
          </div>
        </div>
      )}

      {data?.stock?.matches === false && (
        <div
          role="alert"
          className="rounded-xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-900"
        >
          <div className="flex items-start gap-3">
            <Icon type="alert" className="mt-0.5 h-5 w-5 shrink-0" />

            <div>
              <p className="font-semibold">
                Inventory valuation warning
              </p>

              <p className="mt-1">
                Stock value does not match the accounts.
                Check Accounting before relying on these figures.
              </p>

              <Link
                to="/accounting"
                className="mt-2 inline-block font-semibold underline underline-offset-2"
              >
                Open Accounting
              </Link>
            </div>
          </div>
        </div>
      )}

      {/* LOADING */}

      {loading && (
        <div
          role="status"
          aria-live="polite"
          className="rounded-2xl border border-slate-200 bg-white p-8 text-center shadow-sm"
        >
          <span
            aria-hidden="true"
            className="mx-auto block h-7 w-7 animate-spin rounded-full border-[3px] border-slate-200 border-t-teal-700"
          />

          <p className="mt-3 text-sm font-medium text-slate-600">
            Loading business overview…
          </p>
        </div>
      )}

      {/* DASHBOARD CONTENT */}

      {data && !loading && (
        <>
          {/* KPI CARDS */}

          <section aria-label="Business key figures">
            <div className="mb-3 flex items-center justify-between">
              <h2 className="text-base font-bold text-slate-900">
                Key figures
              </h2>

              <span className="text-xs text-slate-500">
                {from === to
                  ? 'Selected day'
                  : 'Selected period'}
              </span>
            </div>

            <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">

              <Card
                title="Sales"
                value={money(sum(data.sales))}
                note={`${periodSales.length} invoice(s)`}
                color="bg-blue-50 text-blue-700"
                icon={<Icon type="sales" />}
              />

              {admin && (
                <>
                  <Card
                    title="Purchases"
                    value={money(sum(data.purchases))}
                    note={`${(data.purchases || []).filter(inRange).length} bill(s)`}
                    color="bg-teal-50 text-teal-700"
                    icon={<Icon type="purchase" />}
                  />

                  <Card
                    title="Net profit"
                    value={money(data.profit?.netProfit)}
                    note={`Gross profit ${money(data.profit?.grossProfit)}`}
                    color={
                      Number(data.profit?.netProfit) < 0
                        ? 'bg-red-50 text-red-700'
                        : 'bg-emerald-50 text-emerald-700'
                    }
                    icon={<Icon type="profit" />}
                  />

                  <Card
                    title="Expenses"
                    value={money(data.profit?.totalExpenses)}
                    note={`Returns ${money(data.analytics?.totalReturns)}`}
                    color="bg-orange-50 text-orange-700"
                    icon={<Icon type="expense" />}
                  />

                  <Card
                    title="Customer receivables"
                    value={money(data.receivable?.total)}
                    note={`As of ${label(to)}`}
                    color="bg-violet-50 text-violet-700"
                    icon={<Icon type="customer" />}
                  />

                  <Card
                    title="Vendor payables"
                    value={money(data.payable?.total)}
                    note={`As of ${label(to)}`}
                    color="bg-rose-50 text-rose-700"
                    icon={<Icon type="vendor" />}
                  />

                  <Card
                    title="Inventory value"
                    value={money(
                      data.stock?.total ??
                      data.stock?.totalValue
                    )}
                    note={`As of ${label(to)}`}
                    color="bg-cyan-50 text-cyan-700"
                    icon={<Icon type="inventory" />}
                  />
                </>
              )}

              <Card
                title="Low stock items"
                value={
                  data.products
                    ? low.length
                    : '—'
                }
                note={`${data.products?.length ?? 0} products`}
                color="bg-slate-100 text-slate-700"
                icon={<Icon type="alert" />}
              />
            </div>
          </section>

          {/* CHART AND PRODUCT SUMMARY */}

          <section className="grid gap-4 xl:grid-cols-3">

            {/* SALES TREND */}

            <div className={panel + ' min-w-0 xl:col-span-2'}>
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <h2 className="font-bold text-slate-900">
                    {admin
                      ? 'Sales and purchases'
                      : 'Sales performance'}
                  </h2>

                  <p className="mt-1 text-xs text-slate-500">
                    {from === to
                      ? 'Daily trend · previous 7 days'
                      : 'Performance across the selected period'}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-3 text-xs font-medium">
                  <span className="flex items-center gap-1.5 text-blue-700">
                    <span className="h-2.5 w-2.5 rounded-sm bg-blue-700" />
                    Sales
                  </span>

                  {admin && (
                    <span className="flex items-center gap-1.5 text-teal-700">
                      <span className="h-2.5 w-2.5 rounded-sm bg-teal-500" />
                      Purchases
                    </span>
                  )}
                </div>
              </div>

              {buckets.size > 0 ? (
                <div className="mt-5">
                  <div className="flex h-52 items-stretch gap-1 overflow-x-auto border-b border-slate-100 pb-1 sm:gap-2">
                    {[...buckets].map(([key, bucket]) => (
                      <div
                        key={key}
                        className="flex min-w-9 flex-1 flex-col"
                        title={`${key}: Sales ${bdt(bucket.sales)}${admin ? `, Purchases ${bdt(bucket.purchases)}` : ''}`}
                      >
                        <div className="flex flex-1 items-end justify-center gap-1 border-b border-slate-200">
                          <div
                            className="w-2/5 min-h-0 rounded-t-md bg-blue-700 transition-all"
                            style={{
                              height: `${Math.max(0, (bucket.sales / max) * 100)}%`,
                            }}
                          />

                          {admin && (
                            <div
                              className="w-2/5 min-h-0 rounded-t-md bg-teal-500 transition-all"
                              style={{
                                height: `${Math.max(0, (bucket.purchases / max) * 100)}%`,
                              }}
                            />
                          )}
                        </div>

                        <p className="mt-2 whitespace-nowrap text-center text-[10px] font-medium text-slate-500 sm:text-xs">
                          {key.length === 7
                            ? key
                            : label(key)}
                        </p>
                      </div>
                    ))}
                  </div>

                  <p className="mt-3 text-xs text-slate-400">
                    Hover over a bar to view its exact amount.
                  </p>
                </div>
              ) : (
                <p className="py-12 text-center text-sm text-slate-500">
                  No trend information is available.
                </p>
              )}
            </div>

            {/* TOP PRODUCTS / LOW STOCK */}

            <div className={panel}>
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h2 className="font-bold text-slate-900">
                    {admin ? 'Top products' : 'Low stock'}
                  </h2>

                  <p className="mt-1 text-xs text-slate-500">
                    {admin
                      ? 'Best-performing products'
                      : 'Products requiring attention'}
                  </p>
                </div>

                <Link
                  to="/inventory"
                  className="text-xs font-semibold text-brand hover:underline"
                >
                  Inventory
                </Link>
              </div>

              <div className="mt-4 divide-y divide-slate-100">
                {(admin ? top : low.slice(0, 5)).map(
                  (product: any, index: number) => (
                    <div
                      key={
                        product.productId ||
                        product.sku ||
                        product.name ||
                        index
                      }
                      className="flex items-center justify-between gap-3 py-3"
                    >
                      <div className="flex min-w-0 items-center gap-3">
                        <span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-slate-100 text-xs font-bold text-slate-500">
                          {index + 1}
                        </span>

                        <span className="min-w-0">
                          <span className="block truncate text-sm font-medium text-slate-800">
                            {product.name || product.productName || 'Unnamed product'}
                          </span>

                          {!admin && (
                            <span className="text-xs text-slate-500">
                              Stock quantity
                            </span>
                          )}
                        </span>
                      </div>

                      <strong className="shrink-0 text-sm tabular-nums text-slate-700">
                        {admin
                          ? money(product.revenue)
                          : Number(product.qty || 0) / 1000}
                      </strong>
                    </div>
                  )
                )}

                {!(admin ? top : low).length && (
                  <div className="py-10 text-center">
                    <span className="mx-auto grid h-10 w-10 place-items-center rounded-full bg-emerald-50 text-emerald-700">
                      <svg
                        aria-hidden="true"
                        viewBox="0 0 24 24"
                        className="h-5 w-5"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="2"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      >
                        <path d="m5 12 4 4L19 6" />
                      </svg>
                    </span>

                    <p className="mt-3 text-sm font-medium text-slate-700">
                      Nothing to show
                    </p>

                    <p className="mt-1 text-xs text-slate-500">
                      No items are available in this section.
                    </p>
                  </div>
                )}
              </div>
            </div>
          </section>

          {/* RECENT SALES */}

          <section className={panel}>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="font-bold text-slate-900">
                  Sales in this period
                </h2>

                <p className="mt-1 text-xs text-slate-500">
                  Latest invoices within the selected date range
                </p>
              </div>

              <Link
                to="/sales"
                className="
                  inline-flex items-center gap-1
                  rounded-lg border border-slate-200
                  px-3 py-2 text-xs font-semibold
                  text-slate-700 transition-colors
                  hover:bg-slate-50
                "
              >
                View all sales
                <span aria-hidden="true">→</span>
              </Link>
            </div>

            <div className="mt-4 overflow-x-auto rounded-xl border border-slate-100">
              <table className="w-full min-w-[600px] text-left text-sm">
                <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
                  <tr>
                    <th className="px-4 py-3 font-semibold">
                      Invoice
                    </th>

                    <th className="px-4 py-3 font-semibold">
                      Date
                    </th>

                    <th className="px-4 py-3 font-semibold">
                      Customer
                    </th>

                    <th className="px-4 py-3 text-right font-semibold">
                      Total
                    </th>
                  </tr>
                </thead>

                <tbody className="divide-y divide-slate-100">
                  {periodSales.slice(0, 8).map((sale: any) => (
                    <tr
                      key={sale.saleId || sale.invoiceNo}
                      className="transition-colors hover:bg-slate-50"
                    >
                      <td className="whitespace-nowrap px-4 py-3 font-semibold text-brand">
                        {sale.invoiceNo}
                      </td>

                      <td className="whitespace-nowrap px-4 py-3 text-slate-600">
                        {label(String(sale.date))}
                      </td>

                      <td className="px-4 py-3 text-slate-700">
                        {sale.customerName || '—'}
                      </td>

                      <td className="whitespace-nowrap px-4 py-3 text-right font-semibold tabular-nums text-slate-900">
                        {money(sale.total)}
                      </td>
                    </tr>
                  ))}

                  {!periodSales.length && (
                    <tr>
                      <td
                        colSpan={4}
                        className="px-4 py-12 text-center"
                      >
                        <p className="font-medium text-slate-700">
                          No sales found
                        </p>

                        <p className="mt-1 text-xs text-slate-500">
                          There are no invoices in this reporting period.
                        </p>

                        <Link
                          to="/sell"
                          className="mt-3 inline-block text-sm font-semibold text-brand hover:underline"
                        >
                          Create a new sale
                        </Link>
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </section>
        </>
      )}
    </div>
  );
}
