
import { useSearchParams } from 'react-router-dom';
import { useEffect, useState } from 'react';
import { call } from '../api/client';
import { ask } from '../lib/ui';
import { useAuth } from '../auth';
import { bdt, qtyFmt } from '../lib/money';
import { downloadPdf } from '../lib/pdf';
import ReturnItems from '../components/ReturnItems';

const input =
  'w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm outline-none focus:border-sky-500 focus:ring-2 focus:ring-sky-100';

const statusStyle: Record<string, string> = {
  PAID: 'bg-green-50 text-green-700 ring-green-200',
  PARTIAL: 'bg-amber-50 text-amber-700 ring-amber-200',
  UNPAID: 'bg-red-50 text-red-700 ring-red-200',
  RETURNED: 'bg-slate-100 text-slate-600 ring-slate-200',
};

const statusOf = (sale: any) =>
  sale.returned && sale.returned >= sale.total
    ? 'RETURNED'
    : sale.payStatus;

function Status({ value }: { value: string }) {
  return (
    <span
      className={
        'inline-flex rounded-full px-2.5 py-1 text-xs font-bold ring-1 ring-inset ' +
        (statusStyle[value] || 'bg-slate-100 text-slate-600 ring-slate-200')
      }
    >
      {value || 'UNKNOWN'}
    </span>
  );
}

export default function Sales() {
  const admin = useAuth().user?.role === 'ADMIN';
  const [url] = useSearchParams();

  const [list, setList] = useState<any[]>([]);
  const [search, setSearch] = useState(url.get('q') || '');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');

  const [selectedId, setSelectedId] = useState('');
  const [d, setD] = useState<any>(null);

  const [loading, setLoading] = useState(true);
  const [detailLoading, setDetailLoading] = useState(false);
  const [err, setErr] = useState('');
  const [pdfBusy, setPdfBusy] = useState(false);

  const [refreshKey, setRefreshKey] = useState(0);

  // Load records after a short pause when the search changes.
  useEffect(() => {
    let active = true;

    const timer = setTimeout(async () => {
      setLoading(true);
      setErr('');

      try {
        const result = await call<any[]>('listSales', {
          search,
          from: from || undefined,
          to: to || undefined,
        });

        if (active) setList(result);
      } catch (e: any) {
        if (active) setErr(e.message || 'Could not load sales.');
      } finally {
        if (active) setLoading(false);
      }
    }, 300);

    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [search, from, to, refreshKey]);

  async function open(id: string) {
    setSelectedId(id);
    setD(null);
    setDetailLoading(true);
    setErr('');

    try {
      const result = await call('getSale', { saleId: id });
      setD(result);
    } catch (e: any) {
      setErr(e.message || 'Could not load this invoice.');
      setSelectedId('');
    } finally {
      setDetailLoading(false);
    }
  }

  function refresh() {
    if (selectedId) open(selectedId);
    setRefreshKey(value => value + 1);
  }

  async function invoice(force = false) {
    if (!d?.sale?.saleId) return;

    setErr('');
    setPdfBusy(true);

    try {
      const result: any = await call('getInvoice', {
        saleId: d.sale.saleId,
        force,
      });

      downloadPdf(result.base64, result.name);
    } catch (e: any) {
      setErr(e.message || 'Could not prepare the invoice PDF.');
    } finally {
      setPdfBusy(false);
    }
  }

  async function reverse() {
    const reason = await ask(
      'Reason for reversing this sale (required):',
    );

    if (!reason || !d?.sale?.txnId) return;

    setErr('');

    try {
      await call('reverseDocument', {
        txnId: d.sale.txnId,
        reason,
      });

      setD(null);
      setSelectedId('');
      setRefreshKey(value => value + 1);
    } catch (e: any) {
      setErr(e.message);
    }
  }

  async function reverseReturn(txnId: string) {
    const reason = await ask(
      'Reason for reversing this return (required):',
    );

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
    (sum, sale) => sum + (Number(sale.total) || 0),
    0,
  );

  const paidCount = list.filter(
    sale => statusOf(sale) === 'PAID',
  ).length;

  const unpaidCount = list.filter(
    sale => statusOf(sale) === 'UNPAID',
  ).length;

  const hasDateError = !!from && !!to && from > to;

  return (
    <div className="space-y-5 pb-6">
      {/* Heading */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="text-sm font-semibold text-sky-700">
            SALES MANAGEMENT
          </div>
          <h2 className="mt-1 text-2xl font-bold tracking-tight text-slate-900">
            Sales & invoices
          </h2>
          <p className="mt-1 text-sm text-slate-500">
            Find transactions, review invoices and manage returns.
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white px-4 py-3 shadow-sm">
          <div className="text-xs text-slate-500">Matching records</div>
          <div className="text-xl font-bold text-slate-900">
            {list.length}
          </div>
        </div>
      </div>

      {/* Error message */}
      {err && (
        <div
          role="alert"
          className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800"
        >
          {err}
        </div>
      )}

      {/* Summary cards */}
      <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <div className="text-xs font-medium text-slate-500">
            Matching sales
          </div>
          <div className="mt-2 text-2xl font-bold text-slate-900">
            {list.length}
          </div>
          <div className="mt-1 text-xs text-slate-400">
            Based on current filters
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <div className="text-xs font-medium text-slate-500">
            Listed sale value
          </div>
          <div className="mt-2 text-xl font-bold text-sky-800">
            {bdt(totalSales)}
          </div>
          <div className="mt-1 text-xs text-slate-400">
            Sum of displayed invoice totals
          </div>
        </div>

        <div className="rounded-2xl border border-green-200 bg-green-50 p-4">
          <div className="text-xs font-medium text-green-700">
            Fully paid
          </div>
          <div className="mt-2 text-2xl font-bold text-green-800">
            {paidCount}
          </div>
          <div className="mt-1 text-xs text-green-700">
            Paid invoices
          </div>
        </div>

        <div className="rounded-2xl border border-amber-200 bg-amber-50 p-4">
          <div className="text-xs font-medium text-amber-700">
            Unpaid
          </div>
          <div className="mt-2 text-2xl font-bold text-amber-800">
            {unpaidCount}
          </div>
          <div className="mt-1 text-xs text-amber-700">
            Unpaid invoices
          </div>
        </div>
      </div>

      {/* Search and filters */}
      <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="font-bold text-slate-800">
              Find a transaction
            </h3>
            <p className="mt-1 text-xs text-slate-500">
              Search by invoice or customer name.
            </p>
          </div>

          <button
            type="button"
            className="text-sm font-semibold text-sky-700 hover:text-sky-900"
            onClick={() => {
              setSearch('');
              setFrom('');
              setTo('');
            }}
          >
            Clear filters
          </button>
        </div>

        <div className="mt-4 grid gap-3 md:grid-cols-[minmax(0,1fr)_180px_180px]">
          <input
            aria-label="Search invoice or customer"
            className={input}
            placeholder="Search invoice or customer..."
            value={search}
            onChange={e => setSearch(e.target.value)}
          />

          <label className="text-xs font-semibold text-slate-600">
            From date
            <input
              aria-label="From date"
              type="date"
              className={input + ' mt-1'}
              value={from}
              max={to || undefined}
              onChange={e => setFrom(e.target.value)}
            />
          </label>

          <label className="text-xs font-semibold text-slate-600">
            To date
            <input
              aria-label="To date"
              type="date"
              className={input + ' mt-1'}
              value={to}
              min={from || undefined}
              onChange={e => setTo(e.target.value)}
            />
          </label>
        </div>

        {hasDateError && (
          <p className="mt-2 text-xs text-red-600">
            The starting date cannot be after the ending date.
          </p>
        )}
      </section>

      {/* Sales list and invoice detail */}
      <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,1fr)_minmax(360px,0.9fr)]">
        {/* Sales records */}
        <section className="min-w-0 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
          <div className="flex items-center justify-between border-b border-slate-100 px-4 py-4">
            <div>
              <h3 className="font-bold text-slate-800">
                Transaction history
              </h3>
              <p className="mt-1 text-xs text-slate-500">
                Select a record to see its invoice.
              </p>
            </div>

            <button
              type="button"
              className="rounded-lg border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-50"
              onClick={() => setRefreshKey(value => value + 1)}
            >
              ↻ Refresh
            </button>
          </div>

          {loading && (
            <div className="p-10 text-center text-sm text-slate-500">
              Loading sales records…
            </div>
          )}

          {!loading && !list.length && (
            <div className="p-10 text-center">
              <div className="text-3xl">📄</div>
              <div className="mt-3 font-semibold text-slate-700">
                No sales found
              </div>
              <p className="mt-1 text-sm text-slate-500">
                Try changing your search or date filters.
              </p>
            </div>
          )}

          {!loading && !!list.length && (
            <div className="divide-y divide-slate-100">
              {list.map(sale => {
                const status = statusOf(sale);
                const selected = selectedId === sale.saleId;

                return (
                  <button
                    key={sale.saleId}
                    type="button"
                    onClick={() => open(sale.saleId)}
                    aria-pressed={selected}
                    className={
                      'block w-full p-4 text-left transition hover:bg-slate-50 ' +
                      (selected
                        ? 'border-l-4 border-l-sky-600 bg-sky-50'
                        : 'border-l-4 border-l-transparent')
                    }
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <div className="truncate font-bold text-slate-900">
                          {sale.invoiceNo}
                        </div>
                        <div className="mt-1 text-xs text-slate-500">
                          {sale.date}
                        </div>
                      </div>

                      <Status value={status} />
                    </div>

                    <div className="mt-3 flex items-end justify-between gap-3">
                      <div className="min-w-0">
                        <div className="truncate text-sm font-medium text-slate-700">
                          {sale.customerName || 'Customer'}
                        </div>

                        {sale.returned > 0 && (
                          <div className="mt-1 text-xs text-slate-500">
                            Returned {bdt(sale.returned)}
                            {sale.returned < sale.total &&
                              ' · Part returned'}
                          </div>
                        )}
                      </div>

                      <div className="shrink-0 text-right">
                        <div className="text-lg font-bold text-slate-900">
                          {bdt(sale.total)}
                        </div>
                        <div className="mt-1 text-xs font-semibold text-sky-700">
                          View invoice →
                        </div>
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </section>

        {/* Invoice details */}
        <section className="min-w-0 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm xl:sticky xl:top-4">
          <div className="border-b border-slate-100 bg-slate-50 px-4 py-4">
            <div className="text-xs font-semibold uppercase tracking-wider text-slate-400">
              Invoice details
            </div>
            <h3 className="mt-1 font-bold text-slate-800">
              {d?.sale?.invoiceNo || 'Select a transaction'}
            </h3>
          </div>

          {detailLoading && (
            <div className="p-10 text-center text-sm text-slate-500">
              Loading invoice details…
            </div>
          )}

          {!detailLoading && !d && (
            <div className="flex flex-col items-center px-6 py-14 text-center">
              <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-sky-50 text-3xl">
                🧾
              </div>
              <h4 className="mt-4 font-bold text-slate-800">
                No invoice selected
              </h4>
              <p className="mt-1 max-w-56 text-sm text-slate-500">
                Choose a transaction from the list to see its products, payments and returns.
              </p>
            </div>
          )}

          {!detailLoading && d && (
            <div className="max-h-[calc(100vh-160px)] space-y-4 overflow-y-auto p-4">
              {/* Invoice header */}
              <div className="rounded-xl bg-slate-50 p-3">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="text-xs text-slate-500">Invoice number</div>
                    <div className="mt-1 font-bold text-slate-900">
                      {d.sale.invoiceNo}
                    </div>
                  </div>

                  <Status value={statusOf(d.sale)} />
                </div>

                <div className="mt-3 grid grid-cols-2 gap-3 text-sm">
                  <div>
                    <div className="text-xs text-slate-500">Date</div>
                    <div className="mt-1 font-medium text-slate-800">
                      {d.sale.date}
                    </div>
                  </div>

                  <div>
                    <div className="text-xs text-slate-500">Customer</div>
                    <div className="mt-1 font-medium text-slate-800">
                      {d.sale.customer?.name || '—'}
                    </div>
                  </div>

                  <div>
                    <div className="text-xs text-slate-500">Due date</div>
                    <div className="mt-1 font-medium text-slate-800">
                      {d.sale.dueDate || '—'}
                    </div>
                  </div>

                  <div>
                    <div className="text-xs text-slate-500">Document status</div>
                    <div className="mt-1 font-medium text-slate-800">
                      {d.sale.status || '—'}
                    </div>
                  </div>
                </div>
              </div>

              {/* Sold products */}
              <div>
                <h4 className="mb-3 font-bold text-slate-800">
                  Products sold
                </h4>

                <div className="space-y-3">
                  {d.items.map((item: any, index: number) => (
                    <div
                      key={index}
                      className="flex items-start justify-between gap-3 border-b border-slate-100 pb-3"
                    >
                      <div className="min-w-0">
                        <div className="text-sm font-semibold text-slate-800">
                          {item.name}
                        </div>
                        <div className="mt-1 text-xs text-slate-500">
                          {qtyFmt(item.qty)} × {bdt(item.unitPrice)}
                        </div>
                      </div>

                      <div className="shrink-0 text-sm font-bold text-slate-900">
                        {bdt(item.lineGross)}
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Financial summary */}
              <div className="space-y-2 rounded-xl bg-slate-50 p-4 text-sm">
                {d.sale.vatTotal > 0 && (
                  <div className="flex justify-between text-slate-600">
                    <span>VAT</span>
                    <span>{bdt(d.sale.vatTotal)}</span>
                  </div>
                )}

                {d.sale.discount > 0 && (
                  <div className="flex justify-between text-slate-600">
                    <span>Discount</span>
                    <span>{bdt(d.sale.discount)}</span>
                  </div>
                )}

                <div className="flex justify-between border-t border-slate-200 pt-3 text-base font-bold text-slate-900">
                  <span>Total</span>
                  <span>{bdt(d.sale.total)}</span>
                </div>

                {d.sale.returned > 0 && (
                  <div className="flex justify-between text-slate-600">
                    <span>Returned</span>
                    <span>{bdt(d.sale.returned)}</span>
                  </div>
                )}

                <div className="flex justify-between text-slate-600">
                  <span>Paid</span>
                  <span>{bdt(d.sale.paid)}</span>
                </div>

                <div className="flex justify-between font-bold text-amber-700">
                  <span>Due</span>
                  <span>{bdt(d.sale.due)}</span>
                </div>
              </div>

              {/* Admin profit information */}
              {admin && d.sale.cogsTotal !== undefined && (
                <div className="rounded-xl border border-slate-200 p-3">
                  <div className="mb-2 text-xs font-bold uppercase tracking-wider text-slate-400">
                    Profit information
                  </div>

                  <div className="flex justify-between text-sm text-slate-600">
                    <span>Cost</span>
                    <span>
                      {bdt(
                        d.sale.cogsTotal -
                          (d.sale.returnedCogs || 0),
                      )}
                    </span>
                  </div>

                  <div className="mt-2 flex justify-between text-sm font-bold text-green-700">
                    <span>Net profit</span>
                    <span>
                      {bdt(
                        d.sale.netTotal -
                          (d.sale.returnedNet || 0) -
                          (d.sale.cogsTotal -
                            (d.sale.returnedCogs || 0)),
                      )}
                    </span>
                  </div>

                  {d.sale.returned > 0 && (
                    <p className="mt-2 text-xs text-slate-400">
                      Profit shown after returns.
                    </p>
                  )}
                </div>
              )}

              {/* Payment history */}
              <div>
                <h4 className="mb-2 font-bold text-slate-800">
                  Payment history
                </h4>

                {!d.payments?.length && (
                  <p className="text-sm text-slate-500">
                    No payment records.
                  </p>
                )}

                <div className="space-y-2">
                  {d.payments?.map((payment: any) => (
                    <div
                      key={payment.paymentId}
                      className="rounded-xl border border-slate-100 p-3"
                    >
                      <div className="flex justify-between gap-2 text-sm">
                        <span className="text-slate-500">
                          {payment.date}
                        </span>
                        <b className="text-slate-900">
                          {bdt(payment.amount)}
                        </b>
                      </div>

                      <div className="mt-2 text-xs text-slate-600">
                        {payment.lines
                          .map(
                            (line: any) =>
                              line.method + ' ' + bdt(line.amount),
                          )
                          .join(' · ')}
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Return history */}
              {!!d.returns?.length && (
                <div>
                  <h4 className="mb-3 font-bold text-slate-800">
                    Returns history
                  </h4>

                  <div className="space-y-3">
                    {d.returns.map((record: any) => (
                      <div
                        key={record.returnId}
                        className={
                          'rounded-xl border p-3 ' +
                          (record.status === 'REVERSED'
                            ? 'border-slate-100 bg-slate-50 text-slate-400'
                            : 'border-amber-100 bg-amber-50/50')
                        }
                      >
                        <div className="flex flex-wrap justify-between gap-2 text-sm">
                          <b>{record.returnId}</b>
                          <b>{bdt(record.total)}</b>
                        </div>

                        <div className="mt-1 text-xs text-slate-500">
                          {record.date}
                          {record.status === 'REVERSED' &&
                            ' · REVERSED'}
                        </div>

                        <div className="mt-2 text-sm text-slate-700">
                          {record.items
                            .map(
                              (item: any) =>
                                item.name + ' × ' + qtyFmt(item.qty),
                            )
                            .join(', ')}
                        </div>

                        <div className="mt-2 space-y-1 text-xs text-slate-500">
                          <div>Applied to due: {bdt(record.credit)}</div>
                          <div>Refunded: {bdt(record.refund)}</div>
                          <div>
                            Stock: {record.saleable
                              ? 'Returned to stock'
                              : 'Not restocked'}
                          </div>
                          <div>Reason: {record.reason}</div>
                        </div>

                        {admin && record.status === 'POSTED' && (
                          <button
                            type="button"
                            className="mt-3 text-xs font-semibold text-red-700 underline"
                            onClick={() =>
                              reverseReturn(record.txnId)
                            }
                          >
                            Reverse this return
                          </button>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Return management */}
              {admin && d.sale.status === 'POSTED' && (
                <div className="rounded-xl border border-slate-200 p-3">
                  <h4 className="mb-3 font-bold text-slate-800">
                    Manage returns
                  </h4>

                  <ReturnItems
                    key={d.sale.saleId}
                    saleId={d.sale.saleId}
                    onDone={refresh}
                  />
                </div>
              )}

              {/* Invoice actions */}
              <div className="space-y-2 border-t border-slate-200 pt-4">
                <button
                  type="button"
                  className="w-full rounded-xl bg-sky-700 px-4 py-3 text-sm font-semibold text-white hover:bg-sky-800 disabled:opacity-50"
                  disabled={pdfBusy}
                  onClick={() => invoice()}
                >
                  {pdfBusy ? 'Preparing invoice…' : '↓ Download invoice PDF'}
                </button>

                {admin && (
                  <button
                    type="button"
                    className="w-full rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
                    disabled={pdfBusy}
                    onClick={() => invoice(true)}
                    title="Rebuild with current business details"
                  >
                    Rebuild PDF
                  </button>
                )}

                {admin && d.sale.status === 'POSTED' && (
                  <button
                    type="button"
                    className="w-full rounded-xl border border-red-200 bg-red-50 px-4 py-2.5 text-sm font-semibold text-red-700 hover:bg-red-100"
                    onClick={reverse}
                  >
                    Reverse this sale
                  </button>
                )}
              </div>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
