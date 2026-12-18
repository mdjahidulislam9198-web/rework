
import { useSearchParams } from 'react-router-dom';
import { useEffect, useState } from 'react';
import { call } from '../api/client';
import { ask } from '../lib/ui';
import { useAuth } from '../auth';
import { bdt, qtyFmt } from '../lib/money';
import { downloadPdf } from '../lib/pdf';
import ReturnItems from '../components/ReturnItems';

const inputStyle =
  'w-full rounded-lg border border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-700 outline-none transition placeholder:text-slate-400 focus:border-sky-500 focus:ring-2 focus:ring-sky-100';

const buttonPrimary =
  'inline-flex items-center justify-center rounded-lg bg-sky-700 px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-sky-800 disabled:cursor-not-allowed disabled:opacity-50';

const buttonSecondary =
  'inline-flex items-center justify-center rounded-lg border border-slate-200 bg-white px-4 py-2.5 text-sm font-medium text-slate-700 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50';

const badge: Record<string, string> = {
  PAID: 'bg-emerald-50 text-emerald-700 ring-emerald-600/20',
  PARTIAL: 'bg-amber-50 text-amber-700 ring-amber-600/20',
  UNPAID: 'bg-red-50 text-red-700 ring-red-600/20',
  RETURNED: 'bg-slate-100 text-slate-600 ring-slate-500/20',
};

const statusOf = (s: any) =>
  s.returned && s.returned >= s.total ? 'RETURNED' : s.payStatus;

const formatStatus = (status: string) =>
  status ? status.charAt(0) + status.slice(1).toLowerCase() : 'Unknown';

function SectionTitle({
  title,
  description,
}: {
  title: string;
  description?: string;
}) {
  return (
    <div>
      <h3 className="text-sm font-semibold text-slate-800">{title}</h3>
      {description && (
        <p className="mt-0.5 text-xs text-slate-500">{description}</p>
      )}
    </div>
  );
}

function SummaryCard({
  label,
  value,
  detail,
  icon,
}: {
  label: string;
  value: string | number;
  detail: string;
  icon: string;
}) {
  return (
    <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-xs font-medium text-slate-500">{label}</p>
          <p className="mt-2 truncate text-xl font-bold tracking-tight text-slate-900">
            {value}
          </p>
          <p className="mt-1 text-xs text-slate-400">{detail}</p>
        </div>
        <div className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-sky-50 text-lg text-sky-700">
          {icon}
        </div>
      </div>
    </div>
  );
}

export default function Sales() {
  const admin = useAuth().user?.role === 'ADMIN';

  const [list, setList] = useState<any[]>([]);
  const [url] = useSearchParams();

  const [search, setSearch] = useState(url.get('q') || '');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');

  const [d, setD] = useState<any>(null);
  const [err, setErr] = useState('');
  const [loading, setLoading] = useState(true);
  const [detailLoading, setDetailLoading] = useState(false);
  const [pdfBusy, setPdfBusy] = useState(false);

  const load = () => {
    setLoading(true);
    setErr('');

    return call<any[]>('listSales', {
      search: search.trim(),
      from: from || undefined,
      to: to || undefined,
    })
      .then(setList)
      .catch((e) => setErr(e.message))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    load();
  }, [search, from, to]);

  const open = (id: string) => {
    setErr('');
    setDetailLoading(true);

    call('getSale', { saleId: id })
      .then(setD)
      .catch((e: any) => setErr(e.message))
      .finally(() => setDetailLoading(false));
  };

  const closeDetail = () => setD(null);

  const refresh = () => {
    if (d?.sale?.saleId) open(d.sale.saleId);
    load();
  };

  async function invoice(force = false) {
    if (!d?.sale?.saleId) return;

    setErr('');
    setPdfBusy(true);

    try {
      const r: any = await call('getInvoice', {
        saleId: d.sale.saleId,
        force,
      });

      downloadPdf(r.base64, r.name);
    } catch (e: any) {
      setErr(e.message);
    } finally {
      setPdfBusy(false);
    }
  }

  async function reverse() {
    const reason = await ask('Reason for reversing this sale (required):');
    if (!reason) return;

    try {
      await call('reverseDocument', {
        txnId: d.sale.txnId,
        reason,
      });

      setD(null);
      load();
    } catch (e: any) {
      setErr(e.message);
    }
  }

  async function creditNote(returnId: string) {
    setErr('');
    setPdfBusy(true);

    try {
      const r: any = await call('getCreditNote', { returnId });
      downloadPdf(r.base64, r.name);
    } catch (e: any) {
      setErr(e.message);
    } finally {
      setPdfBusy(false);
    }
  }

  async function reverseReturn(txnId: string) {
    const reason = await ask('Reason for reversing this return (required):');
    if (!reason) return;

    setErr('');

    try {
      await call('reverseDocument', { txnId, reason });
      refresh();
    } catch (e: any) {
      setErr(e.message);
    }
  }

  const totalSales = list.reduce(
    (sum, sale) => sum + Number(sale.total || 0),
    0,
  );

  const paidSales = list.filter(
    (sale) => statusOf(sale) === 'PAID',
  ).length;

  const outstanding = list.reduce(
    (sum, sale) => sum + Number(sale.due || 0),
    0,
  );

  const returnedTotal = list.reduce(
    (sum, sale) => sum + Number(sale.returned || 0),
    0,
  );

  return (
    <div className="space-y-6 pb-8">

      {/* Page heading */}
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <div className="flex items-center gap-2">
            <span className="grid h-10 w-10 place-items-center rounded-xl bg-sky-100 text-xl text-sky-800">
              ↗
            </span>
            <div>
              <h2 className="text-2xl font-bold tracking-tight text-slate-900">
                Sales
              </h2>
              <p className="mt-0.5 text-sm text-slate-500">
                Manage invoices, payments and customer returns.
              </p>
            </div>
          </div>
        </div>

        <button
          type="button"
          className={buttonSecondary}
          onClick={load}
          disabled={loading}
        >
          <span className="mr-2">↻</span>
          {loading ? 'Refreshing...' : 'Refresh'}
        </button>
      </div>

      {/* Error message */}
      {err && (
        <div
          role="alert"
          className="flex items-start gap-3 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700"
        >
          <span className="font-bold">!</span>
          <p className="flex-1">{err}</p>
          <button
            type="button"
            className="font-semibold"
            onClick={() => setErr('')}
            aria-label="Dismiss error"
          >
            ×
          </button>
        </div>
      )}

      {/* Summary cards */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <SummaryCard
          label="Total sales"
          value={bdt(totalSales)}
          detail={`${list.length} invoices in current results`}
          icon="৳"
        />

        <SummaryCard
          label="Fully paid"
          value={paidSales}
          detail="Invoices with paid status"
          icon="✓"
        />

        <SummaryCard
          label="Outstanding"
          value={bdt(outstanding)}
          detail="Remaining customer dues"
          icon="◷"
        />

        <SummaryCard
          label="Returned"
          value={bdt(returnedTotal)}
          detail="Total returned value"
          icon="↩"
        />
      </div>

      {/* Search and filters */}
      <section className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
        <div className="mb-3 flex flex-col justify-between gap-2 sm:flex-row sm:items-center">
          <div>
            <h3 className="text-sm font-semibold text-slate-800">
              Find sales
            </h3>
            <p className="mt-0.5 text-xs text-slate-500">
              Search invoices or narrow results by date.
            </p>
          </div>

          {(search || from || to) && (
            <button
              type="button"
              className="text-xs font-semibold text-sky-700 hover:text-sky-900"
              onClick={() => {
                setSearch('');
                setFrom('');
                setTo('');
              }}
            >
              Clear filters
            </button>
          )}
        </div>

        <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-4">
          <div className="xl:col-span-2">
            <label
              htmlFor="sales-search"
              className="mb-1.5 block text-xs font-medium text-slate-600"
            >
              Search
            </label>
            <div className="relative">
              <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400">
                ⌕
              </span>
              <input
                id="sales-search"
                aria-label="Search invoice or customer"
                className={inputStyle + ' pl-9'}
                placeholder="Invoice number or customer name..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>
          </div>

          <div>
            <label
              htmlFor="sales-from"
              className="mb-1.5 block text-xs font-medium text-slate-600"
            >
              From date
            </label>
            <input
              id="sales-from"
              aria-label="From date"
              type="date"
              className={inputStyle}
              value={from}
              max={to || undefined}
              onChange={(e) => setFrom(e.target.value)}
            />
          </div>

          <div>
            <label
              htmlFor="sales-to"
              className="mb-1.5 block text-xs font-medium text-slate-600"
            >
              To date
            </label>
            <input
              id="sales-to"
              aria-label="To date"
              type="date"
              className={inputStyle}
              value={to}
              min={from || undefined}
              onChange={(e) => setTo(e.target.value)}
            />
          </div>
        </div>
      </section>

      {/* Invoice list */}
      <section className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
        <div className="flex flex-col justify-between gap-2 border-b border-slate-100 px-4 py-4 sm:flex-row sm:items-center">
          <div>
            <h3 className="text-sm font-semibold text-slate-900">
              Sales invoices
            </h3>
            <p className="mt-0.5 text-xs text-slate-500">
              Select an invoice to view its complete details.
            </p>
          </div>

          <span className="w-fit rounded-full bg-slate-100 px-3 py-1 text-xs font-semibold text-slate-600">
            {list.length} records
          </span>
        </div>

        {loading ? (
          <div className="flex flex-col items-center justify-center px-4 py-14 text-center">
            <div className="mb-3 h-8 w-8 animate-spin rounded-full border-2 border-sky-100 border-t-sky-700" />
            <p className="text-sm font-medium text-slate-600">
              Loading sales...
            </p>
          </div>
        ) : list.length === 0 ? (
          <div className="px-4 py-14 text-center">
            <div className="mx-auto mb-3 grid h-12 w-12 place-items-center rounded-full bg-slate-100 text-xl text-slate-400">
              ⌕
            </div>
            <h4 className="text-sm font-semibold text-slate-800">
              No sales found
            </h4>
            <p className="mt-1 text-sm text-slate-500">
              Try another search term or adjust the date filters.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[760px] text-left text-sm">
              <thead>
                <tr className="border-b border-slate-100 bg-slate-50 text-xs font-semibold uppercase tracking-wide text-slate-500">
                  <th className="px-4 py-3">Invoice</th>
                  <th className="px-4 py-3">Date</th>
                  <th className="px-4 py-3">Customer</th>
                  <th className="px-4 py-3 text-right">Total</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Details</th>
                </tr>
              </thead>

              <tbody className="divide-y divide-slate-100">
                {list.map((s) => {
                  const status = statusOf(s);
                  const selected = d?.sale?.saleId === s.saleId;

                  return (
                    <tr
                      key={s.saleId}
                      className={
                        'transition hover:bg-sky-50/60 ' +
                        (selected ? 'bg-sky-50' : '')
                      }
                    >
                      <td className="px-4 py-3">
                        <button
                          type="button"
                          className="text-left font-semibold text-sky-800 hover:text-sky-950 hover:underline focus-visible:outline-2 focus-visible:outline-sky-600"
                          onClick={() => open(s.saleId)}
                        >
                          {s.invoiceNo}
                        </button>
                        {s.returned > 0 && s.returned < s.total && (
                          <p className="mt-1 text-xs text-slate-400">
                            Partially returned
                          </p>
                        )}
                      </td>

                      <td className="whitespace-nowrap px-4 py-3 text-slate-600">
                        {s.date}
                      </td>

                      <td className="px-4 py-3 font-medium text-slate-700">
                        {s.customerName || 'Walk-in customer'}
                      </td>

                      <td className="whitespace-nowrap px-4 py-3 text-right font-semibold tabular-nums text-slate-900">
                        {bdt(s.total)}
                      </td>

                      <td className="px-4 py-3">
                        <span
                          className={
                            'inline-flex rounded-full px-2.5 py-1 text-xs font-semibold ring-1 ring-inset ' +
                            (badge[status] || 'bg-slate-100 text-slate-600 ring-slate-500/20')
                          }
                        >
                          {formatStatus(status)}
                        </span>
                      </td>

                      <td className="px-4 py-3 text-right">
                        <button
                          type="button"
                          className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-600 transition hover:border-sky-300 hover:bg-sky-50 hover:text-sky-800"
                          onClick={() => open(s.saleId)}
                          aria-label={`View invoice ${s.invoiceNo}`}
                        >
                          View →
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Loading invoice details */}
      {detailLoading && (
        <div className="rounded-xl border border-slate-200 bg-white p-8 text-center shadow-sm">
          <div className="mx-auto mb-3 h-7 w-7 animate-spin rounded-full border-2 border-sky-100 border-t-sky-700" />
          <p className="text-sm text-slate-500">Loading invoice details...</p>
        </div>
      )}

      {/* Invoice details */}
      {d && (
        <section className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
          {/* Detail header */}
          <div className="flex flex-col justify-between gap-3 border-b border-slate-200 bg-slate-50/80 p-4 sm:flex-row sm:items-center sm:p-5">
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                  Invoice details
                </span>
                <span
                  className={
                    'rounded-full px-2.5 py-1 text-xs font-semibold ring-1 ring-inset ' +
                    (badge[statusOf(d.sale)] || 'bg-slate-100 text-slate-600 ring-slate-500/20')
                  }
                >
                  {formatStatus(statusOf(d.sale))}
                </span>
              </div>

              <h3 className="mt-1 text-xl font-bold tracking-tight text-slate-900">
                {d.sale.invoiceNo}
              </h3>

              <p className="mt-1 text-sm text-slate-500">
                {d.sale.date}
                {' · '}
                {d.sale.customer?.name || 'Walk-in customer'}
                {' · '}
                Due date: {d.sale.dueDate || '—'}
              </p>
            </div>

            <button
              type="button"
              className={buttonSecondary}
              onClick={closeDetail}
            >
              Close details ×
            </button>
          </div>

          <div className="space-y-6 p-4 sm:p-5">

            {/* Items */}
            <div>
              <SectionTitle
                title="Invoice items"
                description="Products and quantities included in this sale."
              />

              <div className="mt-3 overflow-x-auto rounded-lg border border-slate-200">
                <table className="w-full min-w-[480px] text-left text-sm">
                  <thead className="bg-slate-50 text-xs font-semibold uppercase tracking-wide text-slate-500">
                    <tr>
                      <th className="px-3 py-3">Product</th>
                      <th className="px-3 py-3 text-right">Quantity × Price</th>
                      <th className="px-3 py-3 text-right">Amount</th>
                    </tr>
                  </thead>

                  <tbody className="divide-y divide-slate-100">
                    {d.items.map((i: any, k: number) => (
                      <tr key={k}>
                        <td className="px-3 py-3 font-medium text-slate-700">
                          {i.name}
                        </td>
                        <td className="whitespace-nowrap px-3 py-3 text-right text-slate-500">
                          {qtyFmt(i.qty)} × {bdt(i.unitPrice)}
                        </td>
                        <td className="whitespace-nowrap px-3 py-3 text-right font-semibold tabular-nums text-slate-800">
                          {bdt(i.lineGross)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Financial summary */}
            <div className="grid gap-4 lg:grid-cols-2">
              <div className="rounded-xl border border-slate-200 p-4">
                <SectionTitle
                  title="Payment summary"
                  description="Current invoice settlement."
                />

                <div className="mt-4 space-y-3 text-sm">
                  {d.sale.vatTotal > 0 && (
                    <div className="flex justify-between gap-3">
                      <span className="text-slate-500">VAT</span>
                      <span className="font-medium text-slate-700">
                        {bdt(d.sale.vatTotal)}
                      </span>
                    </div>
                  )}

                  {d.sale.discount > 0 && (
                    <div className="flex justify-between gap-3">
                      <span className="text-slate-500">Discount</span>
                      <span className="font-medium text-slate-700">
                        {bdt(d.sale.discount)}
                      </span>
                    </div>
                  )}

                  <div className="flex justify-between gap-3 border-t border-slate-100 pt-3">
                    <span className="font-semibold text-slate-700">
                      Invoice total
                    </span>
                    <span className="font-bold tabular-nums text-slate-900">
                      {bdt(d.sale.total)}
                    </span>
                  </div>

                  {d.sale.returned > 0 && (
                    <div className="flex justify-between gap-3">
                      <span className="text-slate-500">Returned</span>
                      <span className="font-medium text-amber-700">
                        {bdt(d.sale.returned)}
                      </span>
                    </div>
                  )}

                  <div className="flex justify-between gap-3">
                    <span className="text-slate-500">Paid</span>
                    <span className="font-medium text-emerald-700">
                      {bdt(d.sale.paid)}
                    </span>
                  </div>

                  <div className="flex justify-between gap-3 border-t border-slate-100 pt-3">
                    <span className="font-semibold text-slate-700">
                      Outstanding due
                    </span>
                    <span className="font-bold tabular-nums text-red-700">
                      {bdt(d.sale.due)}
                    </span>
                  </div>
                </div>
              </div>

              {/* Admin profitability */}
              {admin && d.sale.cogsTotal !== undefined && (
                <div className="rounded-xl border border-slate-200 p-4">
                  <SectionTitle
                    title="Profitability"
                    description="Cost and net profit after returns."
                  />

                  <div className="mt-4 space-y-3 text-sm">
                    <div className="flex justify-between gap-3">
                      <span className="text-slate-500">Net sales</span>
                      <span className="font-medium text-slate-800">
                        {bdt(d.sale.netTotal - (d.sale.returnedNet || 0))}
                      </span>
                    </div>

                    <div className="flex justify-between gap-3">
                      <span className="text-slate-500">Cost of goods</span>
                      <span className="font-medium text-slate-800">
                        {bdt(d.sale.cogsTotal - (d.sale.returnedCogs || 0))}
                      </span>
                    </div>

                    <div className="flex justify-between gap-3 border-t border-slate-100 pt-3">
                      <span className="font-semibold text-slate-700">
                        Net profit
                      </span>
                      <span className="font-bold text-emerald-700">
                        {bdt(
                          d.sale.netTotal -
                            (d.sale.returnedNet || 0) -
                            (d.sale.cogsTotal - (d.sale.returnedCogs || 0)),
                        )}
                      </span>
                    </div>

                    {d.sale.returned > 0 && (
                      <p className="text-xs text-slate-400">
                        Profit calculated after recorded returns.
                      </p>
                    )}
                  </div>
                </div>
              )}
            </div>

            {/* Payment history */}
            <div>
              <SectionTitle
                title="Payment history"
                description="Payments recorded against this invoice."
              />

              <div className="mt-3 space-y-2">
                {d.payments?.length ? (
                  d.payments.map((p: any) => (
                    <div
                      key={p.paymentId}
                      className="flex flex-col justify-between gap-2 rounded-lg border border-slate-100 bg-slate-50/70 p-3 sm:flex-row sm:items-center"
                    >
                      <div>
                        <p className="text-sm font-semibold text-slate-800">
                          {p.date}
                        </p>
                        <p className="mt-1 text-xs text-slate-500">
                          {p.lines
                            .map((l: any) => l.method + ' ' + bdt(l.amount))
                            .join(' · ')}
                        </p>
                      </div>

                      <p className="text-sm font-bold tabular-nums text-emerald-700">
                        {bdt(p.amount)}
                      </p>
                    </div>
                  ))
                ) : (
                  <p className="rounded-lg bg-slate-50 p-3 text-sm text-slate-500">
                    No payment records found.
                  </p>
                )}
              </div>
            </div>

            {/* Returns history */}
            {!!d.returns?.length && (
              <div>
                <SectionTitle
                  title="Returns history"
                  description="Products returned from this invoice."
                />

                <div className="mt-3 space-y-3">
                  {d.returns.map((r: any) => (
                    <div
                      key={r.returnId}
                      className={
                        'rounded-xl border p-4 ' +
                        (r.status === 'REVERSED'
                          ? 'border-slate-200 bg-slate-50 opacity-70'
                          : 'border-amber-100 bg-amber-50/40')
                      }
                    >
                      <div className="flex flex-col justify-between gap-2 sm:flex-row sm:items-start">
                        <div>
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="text-sm font-semibold text-slate-800">
                              {r.returnId}
                            </span>

                            {r.status === 'REVERSED' && (
                              <span className="rounded-full bg-slate-200 px-2 py-0.5 text-xs font-semibold text-slate-600">
                                Reversed
                              </span>
                            )}
                          </div>

                          <p className="mt-1 text-xs text-slate-500">
                            {r.date}
                          </p>
                        </div>

                        <p className="text-base font-bold text-slate-900">
                          {bdt(r.total)}
                        </p>
                      </div>

                      <div className="mt-3 border-t border-slate-200/70 pt-3">
                        <p className="text-sm text-slate-700">
                          {r.items
                            .map(
                              (i: any) =>
                                i.name + ' × ' + qtyFmt(i.qty),
                            )
                            .join(', ')}
                        </p>

                        <div className="mt-3 grid grid-cols-1 gap-2 text-xs sm:grid-cols-3">
                          <div>
                            <p className="text-slate-400">Applied to due</p>
                            <p className="mt-0.5 font-semibold text-slate-700">
                              {bdt(r.credit)}
                            </p>
                          </div>

                          <div>
                            <p className="text-slate-400">Refunded</p>
                            <p className="mt-0.5 font-semibold text-slate-700">
                              {bdt(r.refund)}
                            </p>
                          </div>

                          <div>
                            <p className="text-slate-400">Stock handling</p>
                            <p className="mt-0.5 font-semibold text-slate-700">
                              {r.saleable ? 'Restocked' : 'Not restocked'}
                            </p>
                          </div>
                        </div>

                        {r.reason && (
                          <p className="mt-3 text-xs text-slate-500">
                            Reason: {r.reason}
                          </p>
                        )}
                      </div>

                      {admin && (
                        <div className="mt-3 flex flex-wrap gap-3 border-t border-slate-200/70 pt-3">
                          <button
                            type="button"
                            className="text-xs font-semibold text-sky-700 hover:text-sky-900 disabled:opacity-50"
                            disabled={pdfBusy}
                            onClick={() => creditNote(r.returnId)}
                          >
                            Credit note (PDF)
                          </button>

                          {r.status === 'POSTED' && (
                            <button
                              type="button"
                              className="text-xs font-semibold text-red-700 hover:text-red-900"
                              onClick={() => reverseReturn(r.txnId)}
                            >
                              Reverse return
                            </button>
                          )}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Return management */}
            {admin && d.sale.status === 'POSTED' && (
              <div className="rounded-xl border border-sky-100 bg-sky-50/50 p-4">
                <SectionTitle
                  title="Process a return"
                  description="Record returned products and determine how they are handled."
                />

                <div className="mt-3">
                  <ReturnItems
                    key={d.sale.saleId}
                    saleId={d.sale.saleId}
                    onDone={refresh}
                  />
                </div>
              </div>
            )}

            {/* Invoice actions */}
            <div className="flex flex-col gap-3 border-t border-slate-200 pt-5">
              <div>
                <h4 className="text-sm font-semibold text-slate-800">
                  Invoice actions
                </h4>
                <p className="mt-0.5 text-xs text-slate-500">
                  Download documents or manage this transaction.
                </p>
              </div>

              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  className={buttonPrimary}
                  disabled={pdfBusy}
                  onClick={() => invoice()}
                >
                  {pdfBusy ? 'Preparing PDF...' : '↓ Download invoice'}
                </button>

                {admin && (
                  <button
                    type="button"
                    className={buttonSecondary}
                    disabled={pdfBusy}
                    onClick={() => invoice(true)}
                    title="Rebuild with the current business details"
                  >
                    Rebuild PDF
                  </button>
                )}

                {admin && d.sale.status === 'POSTED' && (
                  <button
                    type="button"
                    className="inline-flex items-center justify-center rounded-lg border border-red-200 bg-white px-4 py-2.5 text-sm font-medium text-red-700 transition hover:bg-red-50"
                    onClick={reverse}
                  >
                    Reverse sale
                  </button>
                )}
              </div>
            </div>
          </div>
        </section>
      )}
    </div>
  );
}
