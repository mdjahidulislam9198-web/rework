
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { call } from '../api/client';
import { useAuth } from '../auth';
import { bdt, qtyFmt } from '../lib/money';

type Sale = {
  saleId: string;
  invoiceNo: string;
  date: string;
  customerName?: string;
  total: number;
  returned?: number;
  paid?: number;
  due?: number;
  payStatus?: string;
};

type Product = {
  productId: string;
  sku: string;
  name: string;
  unit: string;
  qty: number;
  minStock: number;
  low: boolean;
};

type DashboardData = {
  todaySales: number | null;
  todayCount: number | null;
  recentSales: Sale[] | null;
  products: Product[] | null;
  receivables: number | null;
  payables: number | null;
  netProfit: number | null;
  inventoryValue: number | null;
  inventoryMatches: boolean | null;
  errors: string[];
};

type SalesAnalyticsData = {
  from?: string;
  to?: string;
  totalSales?: number;
  grossSales?: number;
  totalReturns?: number;
  invoiceCount?: number;
  averageSale?: number;
  trend?: Array<{
    date: string;
    sales?: number;
    totalSales?: number;
    amount?: number;
  }>;
  topProducts?: Array<{
    productId?: string;
    name?: string;
    productName?: string;
    qty?: number;
    netQty?: number;
    quantity?: number;
    revenue?: number;
    netSales?: number;
  }>;
};

type AnalyticsPeriod = 'daily' | 'weekly' | 'monthly';

const EMPTY: DashboardData = {
  todaySales: null,
  todayCount: null,
  recentSales: null,
  products: null,
  receivables: null,
  payables: null,
  netProfit: null,
  inventoryValue: null,
  inventoryMatches: null,
  errors: [],
};

const card =
  'rounded-xl border border-slate-200 bg-white p-4 shadow-sm';

const linkButton =
  'inline-flex items-center justify-center rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50';

function dhakaToday() {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Dhaka',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(new Date());

  const get = (type: string) =>
    parts.find(part => part.type === type)?.value || '';

  return `${get('year')}-${get('month')}-${get('day')}`;
}

function netSale(sale: Sale) {
  return Math.max(
    0,
    Number(sale.total || 0) - Number(sale.returned || 0)
  );
}

function dateValue(date: Date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');

  return `${year}-${month}-${day}`;
}

function shiftDate(value: string, days: number) {
  const date = new Date(`${value}T12:00:00`);
  date.setDate(date.getDate() + days);
  return dateValue(date);
}

function Metric({
  label,
  value,
  detail,
  href,
}: {
  label: string;
  value: string;
  detail: string;
  href?: string;
}) {
  const content = (
    <>
      <p className="text-sm font-medium text-slate-500">{label}</p>

      <p className="mt-2 text-2xl font-bold tracking-tight text-slate-900">
        {value}
      </p>

      <p className="mt-1 text-xs text-slate-500">{detail}</p>
    </>
  );

  if (href) {
    return (
      <Link
        to={href}
        className={`${card} block transition hover:border-sky-300 hover:shadow-md`}
      >
        {content}
      </Link>
    );
  }

  return <div className={card}>{content}</div>;
}

function SectionTitle({
  title,
  href,
  linkText = 'View all',
}: {
  title: string;
  href: string;
  linkText?: string;
}) {
  return (
    <div className="flex items-center justify-between gap-3">
      <h3 className="font-semibold text-slate-900">{title}</h3>

      <Link
        to={href}
        className="text-sm font-medium text-sky-700 hover:text-sky-900"
      >
        {linkText} →
      </Link>
    </div>
  );
}

/* =========================================================
   SALES ANALYTICS
   Admin-only dashboard analytics component
========================================================= */

function SalesAnalytics() {
  const today = dhakaToday();

  const [from, setFrom] = useState(today);
  const [to, setTo] = useState(today);
  const [period, setPeriod] = useState<AnalyticsPeriod>('daily');
  const [data, setData] = useState<SalesAnalyticsData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [topLimit, setTopLimit] = useState(5);

  useEffect(() => {
    let cancelled = false;

    async function loadAnalytics() {
      setLoading(true);
      setError('');

      try {
        const result = await call<SalesAnalyticsData>(
          'salesDashboardAnalytics',
          { from, to }
        );

        if (!cancelled) {
          setData(result);
        }
      } catch (err: any) {
        if (!cancelled) {
          setData(null);
          setError(
            err?.message || 'Could not load sales analytics.'
          );
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    }

    if (from && to && from <= to && to <= today) {
      loadAnalytics();
    } else {
      setLoading(false);
      setData(null);
      setError('Please select a valid date range.');
    }

    return () => {
      cancelled = true;
    };
  }, [from, to, today]);

  function applyPreset(preset: string) {
    const current = today;
    const date = new Date(`${current}T12:00:00`);

    if (preset === 'today') {
      setFrom(current);
      setTo(current);
      return;
    }

    if (preset === 'yesterday') {
      const yesterday = shiftDate(current, -1);
      setFrom(yesterday);
      setTo(yesterday);
      return;
    }

    if (preset === 'week') {
      const day = date.getDay();
      const mondayOffset = day === 0 ? -6 : 1 - day;

      setFrom(shiftDate(current, mondayOffset));
      setTo(current);
      return;
    }

    if (preset === 'lastWeek') {
      const day = date.getDay();
      const mondayOffset = day === 0 ? -6 : 1 - day;
      const thisMonday = shiftDate(current, mondayOffset);

      setFrom(shiftDate(thisMonday, -7));
      setTo(shiftDate(thisMonday, -1));
      return;
    }

    if (preset === 'month') {
      setFrom(`${current.slice(0, 7)}-01`);
      setTo(current);
      return;
    }

    if (preset === 'lastMonth') {
      const first = new Date(
        date.getFullYear(),
        date.getMonth() - 1,
        1
      );

      const last = new Date(
        date.getFullYear(),
        date.getMonth(),
        0
      );

      setFrom(dateValue(first));
      setTo(dateValue(last));
      return;
    }

    if (preset === '30days') {
      setFrom(shiftDate(current, -29));
      setTo(current);
    }
  }

  const dailyRows = (data?.trend || []).map(item => ({
    date: item.date,
    amount: Number(
      item.sales ?? item.totalSales ?? item.amount ?? 0
    ),
  }));

  function bucketLabel(date: string, mode: AnalyticsPeriod) {
    if (mode === 'daily') {
      return date.slice(5);
    }

    const parsed = new Date(`${date}T12:00:00`);

    if (mode === 'monthly') {
      return parsed.toLocaleDateString('en', {
        month: 'short',
        year: '2-digit',
      });
    }

    const day = parsed.getDay();
    const mondayOffset = day === 0 ? -6 : 1 - day;

    parsed.setDate(parsed.getDate() - mondayOffset);

    return `Week ${dateValue(parsed).slice(5)}`;
  }

  const chartRows = (() => {
    const grouped = new Map<string, number>();

    dailyRows.forEach(item => {
      const label = bucketLabel(item.date, period);

      grouped.set(
        label,
        (grouped.get(label) || 0) + item.amount
      );
    });

    return Array.from(grouped.entries()).map(
      ([label, amount]) => ({
        label,
        amount,
      })
    );
  })();

  const maxAmount = Math.max(
    1,
    ...chartRows.map(item => item.amount)
  );

  const products = (data?.topProducts || [])
    .map((product, index) => ({
      id:
        product.productId ||
        `${product.name || product.productName}-${index}`,

      name:
        product.name ||
        product.productName ||
        'Unnamed product',

      qty: Number(
        product.netQty ??
        product.qty ??
        product.quantity ??
        0
      ),

      revenue: Number(
        product.revenue ??
        product.netSales ??
        0
      ),
    }))
    .filter(product => product.qty > 0)
    .sort((a, b) => b.qty - a.qty)
    .slice(0, topLimit);

  const analyticsCard =
    'rounded-xl border border-slate-200 bg-white p-4 shadow-sm';

  return (
    <section className="space-y-4">

      {/* Analytics heading */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-sm font-medium text-sky-700">
            BUSINESS PERFORMANCE
          </p>

          <h3 className="mt-1 text-xl font-bold text-slate-900">
            Sales analytics
          </h3>

          <p className="mt-1 text-sm text-slate-500">
            Understand your sales performance and best-selling products.
          </p>
        </div>

        {loading && (
          <span className="text-xs text-slate-400">
            Updating analytics…
          </span>
        )}
      </div>

      {/* Date filters */}
      <div className={analyticsCard}>
        <div className="flex flex-wrap gap-2">
          {[
            ['today', 'Today'],
            ['yesterday', 'Yesterday'],
            ['week', 'This week'],
            ['lastWeek', 'Last week'],
            ['month', 'This month'],
            ['lastMonth', 'Last month'],
            ['30days', 'Last 30 days'],
          ].map(([value, label]) => (
            <button
              key={value}
              type="button"
              onClick={() => applyPreset(value)}
              className="rounded-lg border border-slate-200 px-3 py-2 text-xs font-medium text-slate-700 hover:border-sky-300 hover:bg-sky-50"
            >
              {label}
            </button>
          ))}
        </div>

        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          <label className="text-sm text-slate-600">
            From date

            <input
              type="date"
              value={from}
              max={to}
              onChange={event => setFrom(event.target.value)}
              className="mt-1 block w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
            />
          </label>

          <label className="text-sm text-slate-600">
            To date

            <input
              type="date"
              value={to}
              min={from}
              max={today}
              onChange={event => setTo(event.target.value)}
              className="mt-1 block w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
            />
          </label>
        </div>

        <p className="mt-3 text-xs text-slate-400">
          Showing results from {from} to {to}
        </p>
      </div>

      {/* Error message */}
      {error && (
        <div
          role="alert"
          className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-800"
        >
          {error}
        </div>
      )}

      {/* Analytics summary cards */}
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {[
          {
            label: 'Net sales',
            value: data
              ? bdt(Number(data.totalSales || 0))
              : '—',
            detail: 'After sales returns',
          },
          {
            label: 'Invoices',
            value: data
              ? Number(data.invoiceCount || 0).toLocaleString()
              : '—',
            detail: 'Sales transactions',
          },
          {
            label: 'Average sale',
            value: data
              ? bdt(Number(data.averageSale || 0))
              : '—',
            detail: 'Average per invoice',
          },
          {
            label: 'Sales returns',
            value: data
              ? bdt(Number(data.totalReturns || 0))
              : '—',
            detail: 'Returns in selected period',
          },
        ].map(metric => (
          <div key={metric.label} className={analyticsCard}>
            <p className="text-sm font-medium text-slate-500">
              {metric.label}
            </p>

            <p className="mt-2 text-xl font-bold tracking-tight text-slate-900">
              {loading && !data ? '…' : metric.value}
            </p>

            <p className="mt-1 text-xs text-slate-400">
              {metric.detail}
            </p>
          </div>
        ))}
      </div>

      {/* Sales trend chart */}
      <div className={analyticsCard}>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h4 className="font-semibold text-slate-900">
              Sales trend
            </h4>

            <p className="mt-1 text-xs text-slate-500">
              Sales movement across your selected date range.
            </p>
          </div>

          <div className="flex rounded-lg bg-slate-100 p-1">
            {(
              ['daily', 'weekly', 'monthly'] as AnalyticsPeriod[]
            ).map(mode => (
              <button
                key={mode}
                type="button"
                onClick={() => setPeriod(mode)}
                className={`rounded-md px-3 py-1.5 text-xs font-medium capitalize ${
                  period === mode
                    ? 'bg-white text-sky-700 shadow-sm'
                    : 'text-slate-500 hover:text-slate-900'
                }`}
              >
                {mode}
              </button>
            ))}
          </div>
        </div>

        {chartRows.length > 0 ? (
          <div className="mt-6 flex h-52 items-end gap-2 overflow-x-auto pb-2">
            {chartRows.slice(-30).map((item, index) => (
              <div
                key={`${item.label}-${index}`}
                className="flex h-full min-w-8 flex-1 flex-col items-center justify-end gap-2"
                title={`${item.label}: ${bdt(item.amount)}`}
              >
                <div className="flex h-full w-full items-end">
                  <div
                    className="w-full rounded-t-md bg-sky-500 transition-all hover:bg-sky-600"
                    style={{
                      height: `${Math.max(
                        item.amount > 0 ? 4 : 0,
                        (item.amount / maxAmount) * 100
                      )}%`,
                    }}
                  />
                </div>

                <span className="max-w-full truncate text-[10px] text-slate-500">
                  {item.label}
                </span>
              </div>
            ))}
          </div>
        ) : (
          <p className="py-12 text-center text-sm text-slate-500">
            {loading
              ? 'Loading sales trend…'
              : 'No sales data for this date range.'}
          </p>
        )}

        {chartRows.length > 30 && (
          <p className="mt-2 text-xs text-slate-400">
            Showing the latest 30 chart periods.
          </p>
        )}
      </div>

      {/* Top-selling products */}
      <div className={analyticsCard}>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h4 className="font-semibold text-slate-900">
              Top-selling products
            </h4>

            <p className="mt-1 text-xs text-slate-500">
              Ranked by net quantity sold after returns.
            </p>
          </div>

          <div className="flex rounded-lg bg-slate-100 p-1">
            {[5, 10].map(limit => (
              <button
                key={limit}
                type="button"
                onClick={() => setTopLimit(limit)}
                className={`rounded-md px-3 py-1.5 text-xs font-medium ${
                  topLimit === limit
                    ? 'bg-white text-sky-700 shadow-sm'
                    : 'text-slate-500'
                }`}
              >
                Top {limit}
              </button>
            ))}
          </div>
        </div>

        {products.length > 0 ? (
          <div className="mt-4 space-y-4">
            {products.map((product, index) => (
              <div key={product.id}>
                <div className="mb-1 flex items-center justify-between gap-3">
                  <div className="flex min-w-0 items-center gap-2">
                    <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-slate-100 text-xs font-semibold text-slate-600">
                      {index + 1}
                    </span>

                    <span className="truncate text-sm font-medium text-slate-800">
                      {product.name}
                    </span>
                  </div>

                  <div className="shrink-0 text-right">
                    <p className="text-sm font-semibold text-slate-900">
                      {qtyFmt(product.qty)}
                    </p>

                    <p className="text-xs text-slate-400">
                      {bdt(product.revenue)}
                    </p>
                  </div>
                </div>

                <div className="h-2 overflow-hidden rounded-full bg-slate-100">
                  <div
                    className="h-full rounded-full bg-sky-500"
                    style={{
                      width: `${Math.max(
                        3,
                        (product.qty / products[0].qty) * 100
                      )}%`,
                    }}
                  />
                </div>
              </div>
            ))}
          </div>
        ) : (
          <p className="py-10 text-center text-sm text-slate-500">
            {loading
              ? 'Loading top products…'
              : 'No product sales found for this period.'}
          </p>
        )}
      </div>
    </section>
  );
}


/* =========================================================
   MAIN DASHBOARD
========================================================= */

export default function Dashboard() {
  const { user } = useAuth();
  const admin = user?.role === 'ADMIN';

  const [data, setData] = useState<DashboardData>(EMPTY);
  const [loading, setLoading] = useState(true);
  const [reload, setReload] = useState(0);

  const today = dhakaToday();
  const monthStart = `${today.slice(0, 7)}-01`;

  useEffect(() => {
    let cancelled = false;

    async function loadDashboard() {
      setLoading(true);

      // These actions are available to both Admin and Staff.
      const requests: Promise<any>[] = [
        call<any[]>('listSales', {
          from: today,
          to: today,
          limit: 500,
        }),

        call<Sale[]>('listSales', {
          limit: 8,
        }),

        call<Product[]>('listProducts'),
      ];

      // Financial and valuation information is Admin-only.
      if (admin) {
        requests.push(
          call<any>('receivablesAging', { asOf: today }),

          call<any>('payablesAging', { asOf: today }),

          call<any>('profitLoss', {
            from: monthStart,
            to: today,
          }),

          call<any>('inventoryValuation', {
            asOf: today,
          }),

          // Same source as the analytics panel, so both "net sales" figures agree.
          call<SalesAnalyticsData>('salesDashboardAnalytics', {
            from: today,
            to: today,
          })
        );
      }

      // One failed widget should not prevent other widgets from loading.
      const results = await Promise.all(
        requests.map(promise =>
          promise
            .then(value => ({ value }))
            .catch(error => ({ error }))
        )
      );

      if (cancelled) return;

      const errors: string[] = [];

      function read(index: number, label: string): any {
        const result = results[index];

        if (!result || 'error' in result) {
          const error =
            result && 'error' in result
              ? result.error
              : null;

          errors.push(
            `${label}: ${error?.message || 'Could not load data.'}`
          );

          return null;
        }

        return result.value;
      }

      const todayRows = read(0, 'Today sales');
      const recentRows = read(1, 'Recent sales');
      const products = read(2, 'Inventory');

      let receivables: number | null = null;
      let payables: number | null = null;
      let netProfit: number | null = null;
      let inventoryValue: number | null = null;
      let inventoryMatches: boolean | null = null;

      if (admin) {
        const receivableData = read(3, 'Receivables');
        const payableData = read(4, 'Payables');
        const profitData = read(5, 'Profit and loss');
        const valuationData = read(6, 'Inventory valuation');

        if (receivableData) {
          receivables = Number(receivableData.total || 0);
        }

        if (payableData) {
          payables = Number(payableData.total || 0);
        }

        if (profitData) {
          netProfit = Number(profitData.netProfit || 0);
        }

        if (valuationData) {
          inventoryValue = Number(
            valuationData.totalValue || 0
          );

          inventoryMatches = Boolean(
            valuationData.matches
          );
        }
      }

      // Opening dues brought forward are not sales.
      const validTodayRows = Array.isArray(todayRows)
        ? (todayRows as (Sale & { docType?: string })[]).filter(sale => sale.docType !== 'OPENING')
        : null;

      const todayAnalytics: SalesAnalyticsData | null = admin
        ? read(7, 'Today net sales')
        : null;

      setData({
        todaySales: admin
          ? todayAnalytics ? Number(todayAnalytics.totalSales || 0) : null
          : validTodayRows
            ? validTodayRows.reduce((sum, sale) => sum + netSale(sale), 0)
            : null,

        todayCount: admin
          ? todayAnalytics ? Number(todayAnalytics.invoiceCount || 0) : null
          : validTodayRows
            ? validTodayRows.length
            : null,

        recentSales: Array.isArray(recentRows)
          ? recentRows as Sale[]
          : null,

        products: Array.isArray(products)
          ? products as Product[]
          : null,

        receivables,
        payables,
        netProfit,
        inventoryValue,
        inventoryMatches,
        errors,
      });

      setLoading(false);
    }

    loadDashboard();

    return () => {
      cancelled = true;
    };
  }, [admin, today, monthStart, reload]);

  const lowStock = (data.products || [])
    .filter(product => product.low)
    .sort((a, b) => a.qty - b.qty);

  const metrics = [
    {
      label: 'Net sales today',
      value:
        data.todaySales === null
          ? '—'
          : bdt(data.todaySales),

      detail:
        data.todayCount === null
          ? 'Sales data unavailable'
          : `${data.todayCount} invoice(s) today`,

      href: '/sales',
    },

    {
      label: 'Products',
      value:
        data.products === null
          ? '—'
          : data.products.length.toLocaleString(),

      detail: 'Active inventory items',
      href: '/inventory',
    },

    {
      label: 'Low stock items',
      value:
        data.products === null
          ? '—'
          : lowStock.length.toLocaleString(),

      detail: 'Products at or below minimum stock',
      href: '/inventory',
    },
  ];

  if (admin) {
    metrics.push(
      {
        label: 'Customer receivables',
        value:
          data.receivables === null
            ? '—'
            : bdt(data.receivables),

        detail: 'Outstanding customer balances',
        href: '/receivables',
      },

      {
        label: 'Vendor payables',
        value:
          data.payables === null
            ? '—'
            : bdt(data.payables),

        detail: 'Outstanding vendor balances',
        href: '/payables',
      },

      {
        label: 'Net profit this month',
        value:
          data.netProfit === null
            ? '—'
            : bdt(data.netProfit),

        detail: `From ${monthStart} to ${today}`,
        href: '/accounting',
      },

      {
        label: 'Inventory value',
        value:
          data.inventoryValue === null
            ? '—'
            : bdt(data.inventoryValue),

        detail:
          data.inventoryMatches === null
            ? 'Valuation unavailable'
            : data.inventoryMatches
              ? 'Stock and ledger are matched'
              : 'Stock and ledger need review',

        href: '/inventory',
      }
    );
  }

  return (
    <div className="space-y-6">

      {/* Page heading */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="text-sm font-medium text-sky-700">
            UNIO OVERVIEW
          </p>

          <h2 className="mt-1 text-2xl font-bold tracking-tight text-slate-900">
            Welcome, {user?.fullName || user?.username || 'User'}
          </h2>

          <p className="mt-1 text-sm text-slate-500">
            Here's what's happening in your business today.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <span className="hidden text-sm text-slate-500 sm:inline">
            {today}
          </span>

          <button
            type="button"
            className={linkButton}
            onClick={() => setReload(value => value + 1)}
            disabled={loading}
          >
            {loading ? 'Refreshing…' : '↻ Refresh'}
          </button>
        </div>
      </div>

      {/* Admin-only sales analytics */}
      {admin && <SalesAnalytics />}

      {/* Partial loading errors */}
      {data.errors.length > 0 && (
        <div
          role="status"
          className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-800"
        >
          Some dashboard information could not be loaded.
          Other available information is still displayed.

          <ul className="mt-2 list-inside list-disc">
            {data.errors.map((error, index) => (
              <li key={index}>{error}</li>
            ))}
          </ul>
        </div>
      )}

      {/* Summary cards */}
      <section>
        <div className="mb-3 flex items-center justify-between">
          <h3 className="font-semibold text-slate-900">
            Business summary
          </h3>

          {loading && (
            <span className="text-xs text-slate-400">
              Updating…
            </span>
          )}
        </div>

        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {metrics.map(metric => (
            <Metric
              key={metric.label}
              label={metric.label}
              value={metric.value}
              detail={metric.detail}
              href={metric.href}
            />
          ))}
        </div>
      </section>

      {/* Recent sales and stock alerts */}
      <section className="grid gap-4 lg:grid-cols-2">

        {/* Recent sales */}
        <div className={`${card} min-w-0`}>
          <SectionTitle
            title="Recent sales"
            href="/sales"
          />

          <div className="mt-4 overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-slate-200 text-xs text-slate-500">
                  <th className="pb-2 pr-3">Invoice</th>
                  <th className="pb-2 pr-3">Customer</th>
                  <th className="pb-2 text-right">Total</th>
                </tr>
              </thead>

              <tbody>
                {(data.recentSales || []).map(sale => (
                  <tr
                    key={sale.saleId}
                    className="border-b border-slate-100 last:border-0"
                  >
                    <td className="py-3 pr-3 font-medium text-slate-800">
                      {sale.invoiceNo}

                      <p className="text-xs font-normal text-slate-400">
                        {sale.date}
                      </p>
                    </td>

                    <td className="py-3 pr-3 text-slate-600">
                      {sale.customerName || 'Walk-in'}
                    </td>

                    <td className="py-3 text-right font-medium tabular-nums">
                      {bdt(netSale(sale))}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>

            {data.recentSales?.length === 0 && (
              <p className="py-6 text-center text-sm text-slate-500">
                No sales have been recorded yet.
              </p>
            )}

            {data.recentSales === null && !loading && (
              <p className="py-6 text-center text-sm text-slate-500">
                Recent sales could not be loaded.
              </p>
            )}

            {data.recentSales === null && loading && (
              <p className="py-6 text-center text-sm text-slate-500">
                Loading recent sales…
              </p>
            )}
          </div>
        </div>

        {/* Stock alerts */}
        <div className={`${card} min-w-0`}>
          <SectionTitle
            title="Stock alerts"
            href="/inventory"
            linkText="Open inventory"
          />

          <div className="mt-4 overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-slate-200 text-xs text-slate-500">
                  <th className="pb-2 pr-3">Product</th>
                  <th className="pb-2 pr-3 text-right">In stock</th>
                  <th className="pb-2 text-right">Minimum</th>
                </tr>
              </thead>

              <tbody>
                {lowStock.slice(0, 6).map(product => (
                  <tr
                    key={product.productId}
                    className="border-b border-slate-100 last:border-0"
                  >
                    <td className="py-3 pr-3">
                      <p className="font-medium text-slate-800">
                        {product.name}
                      </p>

                      <p className="text-xs text-slate-400">
                        {product.sku}
                      </p>
                    </td>

                    <td className="py-3 pr-3 text-right font-semibold text-amber-700">
                      {qtyFmt(product.qty)} {product.unit}
                    </td>

                    <td className="py-3 text-right text-slate-600">
                      {qtyFmt(product.minStock)} {product.unit}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>

            {data.products === null && !loading && (
              <p className="py-6 text-center text-sm text-slate-500">
                Stock information could not be loaded.
              </p>
            )}

            {data.products === null && loading && (
              <p className="py-6 text-center text-sm text-slate-500">
                Loading stock information…
              </p>
            )}

            {data.products !== null && lowStock.length === 0 && (
              <p className="py-6 text-center text-sm text-slate-500">
                No products are currently below their minimum stock level.
              </p>
            )}
          </div>
        </div>
      </section>

      {/* Quick actions */}
      <section className={card}>
        <h3 className="font-semibold text-slate-900">
          Quick actions
        </h3>

        <p className="mt-1 text-sm text-slate-500">
          Go directly to the tasks you use most.
        </p>

        <div className="mt-4 flex flex-wrap gap-2">
          <Link to="/sell" className={linkButton}>
            + New sale
          </Link>

          <Link to="/sales" className={linkButton}>
            Sales history
          </Link>

          <Link to="/inventory" className={linkButton}>
            Inventory
          </Link>

          <Link to="/customers" className={linkButton}>
            Customers
          </Link>

          {admin && (
            <>
              <Link to="/purchases" className={linkButton}>
                Purchases
              </Link>

              <Link to="/receivables" className={linkButton}>
                Receivables
              </Link>

              <Link to="/payables" className={linkButton}>
                Payables
              </Link>

              <Link to="/accounting" className={linkButton}>
                Accounting
              </Link>
            </>
          )}
        </div>
      </section>

      <p className="text-center text-xs text-slate-400">
        Dashboard figures are calculated by your UNIO backend.
        Money is displayed in BDT.
      </p>
    </div>
  );
}
