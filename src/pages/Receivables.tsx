import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { call } from '../api/client';
import { bdt } from '../lib/money';
import { downloadCsv } from '../lib/ui';

type Invoice = {
  invoiceNo: string;
  date: string;
  dueDate: string;
  open: number;
  daysPastDue: number;
  bucket: string;
};

type CustomerRow = {
  customerId: string;
  name: string;
  phone: string;
  buckets: number[];
  total: number;
  invoices: Invoice[];
};

type Report = {
  asOf: string;
  labels: string[];
  totals: number[];
  total: number;
  ledgerValue: number;
  matches: boolean;
  rows: CustomerRow[];
};

const panel = 'rounded-2xl border border-slate-200 bg-white shadow-sm';
const input =
  'rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm outline-none focus:border-sky-500 focus:ring-2 focus:ring-sky-100';
const primary =
  'rounded-xl bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-slate-700 disabled:cursor-not-allowed disabled:opacity-50';

function money(value: number) {
  return bdt(value || 0);
}

function Metric({
  label,
  value,
  description,
  tone = 'blue',
}: {
  label: string;
  value: string;
  description: string;
  tone?: 'blue' | 'green' | 'amber' | 'red';
}) {
  const colors = {
    blue: 'bg-sky-50 text-sky-700',
    green: 'bg-emerald-50 text-emerald-700',
    amber: 'bg-amber-50 text-amber-700',
    red: 'bg-red-50 text-red-700',
  };

  return (
    <div className={`${panel} p-4`}>
      <div className="flex items-center justify-between gap-2">
        <p className="text-sm font-medium text-slate-500">{label}</p>
        <span className={`rounded-lg px-2 py-1 text-xs font-semibold ${colors[tone]}`}>
          {description}
        </span>
      </div>
      <p className="mt-3 text-2xl font-bold tracking-tight text-slate-900">
        {value}
      </p>
    </div>
  );
}

export default function Receivables() {
  const [asOf, setAsOf] = useState('');
  const [report, setReport] = useState<Report | null>(null);
  const [expanded, setExpanded] = useState<string[]>([]);
  const [search, setSearch] = useState('');
  const [showOwingOnly, setShowOwingOnly] = useState(false);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const requestRef = useRef(0);

  const run = useCallback(async () => {
    const requestId = ++requestRef.current;
    setLoading(true);
    setError('');

    try {
      const result = await call<Report>(
        'receivablesAging',
        asOf ? { asOf } : {},
      );

      if (requestId !== requestRef.current) return;
      setReport(result);
      setExpanded([]);
    } catch (e: any) {
      if (requestId === requestRef.current) {
        setError(e.message || 'Could not load the receivables report.');
      }
    } finally {
      if (requestId === requestRef.current) setLoading(false);
    }
  }, [asOf]);

  useEffect(() => {
    void run();
    return () => {
      requestRef.current += 1;
    };
  }, [run]);

  const rows = useMemo(() => {
    if (!report) return [];

    const query = search.trim().toLowerCase();

    return report.rows.filter(customer => {
      const matchesSearch =
        !query ||
        customer.name.toLowerCase().includes(query) ||
        (customer.phone || '').toLowerCase().includes(query);

      const matchesBalance = !showOwingOnly || customer.total > 0;

      return matchesSearch && matchesBalance;
    });
  }, [report, search, showOwingOnly]);

  const customerCount = report?.rows.length || 0;
  const owingCount = report?.rows.filter(c => c.total > 0).length || 0;
  const settledCount = customerCount - owingCount;

  function toggleCustomer(id: string) {
    setExpanded(current =>
      current.includes(id)
        ? current.filter(item => item !== id)
        : [...current, id],
    );
  }

  function exportCsv() {
    if (!report) return;

    const header = [
      'Customer',
      'Phone',
      ...report.labels,
      'Total outstanding',
    ];

    const customerRows = report.rows.map(customer => [
      customer.name,
      customer.phone || '',
      ...report.labels.map((_, index) => (customer.buckets[index] || 0) / 100),
      customer.total / 100,
    ]);

    const invoiceRows = report.rows.flatMap(customer =>
      customer.invoices.map(invoice => [
        `${customer.name} - ${invoice.invoiceNo}`,
        customer.phone || '',
        invoice.date,
        invoice.dueDate,
        invoice.daysPastDue,
        invoice.bucket,
        invoice.open / 100,
      ]),
    );

    downloadCsv('receivables-aging.csv', [
      header,
      ...customerRows,
      [],
      ['Invoice details'],
      [
        'Customer / Invoice',
        'Phone',
        'Invoice date',
        'Due date',
        'Days overdue',
        'Aging category',
        'Outstanding',
      ],
      ...invoiceRows,
      [],
      ['Total outstanding', report.total / 100],
      ['Accounts Receivable ledger', report.ledgerValue / 100],
      ['Ledger matches', report.matches ? 'Yes' : 'No'],
    ]);
  }

  function expandAll() {
    if (!report) return;

    if (expanded.length === report.rows.length) {
      setExpanded([]);
    } else {
      setExpanded(report.rows.map(customer => customer.customerId));
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="text-xs font-bold uppercase tracking-[0.18em] text-sky-600">
            Credit control
          </p>
          <h1 className="mt-1 text-2xl font-bold tracking-tight text-slate-900">
            Receivables
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            See who owes money, how overdue it is, and whether the ledger agrees.
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          {report && (
            <button
              type="button"
              className="rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50"
              onClick={exportCsv}
            >
              ↓ Export CSV
            </button>
          )}

          <button
            type="button"
            className={primary}
            onClick={() => void run()}
            disabled={loading}
          >
            {loading ? 'Refreshing…' : '↻ Refresh report'}
          </button>
        </div>
      </div>

      <section className={`${panel} p-4`}>
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h2 className="font-bold text-slate-900">Report date</h2>
            <p className="mt-1 text-sm text-slate-500">
              Review outstanding balances as they stood on a particular date.
            </p>
          </div>

          <div className="flex flex-wrap items-end gap-2">
            <label className="text-xs font-semibold text-slate-500">
              AS OF
              <input
                type="date"
                className={`${input} mt-1 block`}
                value={asOf}
                onChange={e => setAsOf(e.target.value)}
              />
            </label>

            <button
              type="button"
              className={primary}
              onClick={() => void run()}
              disabled={loading}
            >
              {loading ? 'Loading…' : 'Apply date'}
            </button>

            {asOf && (
              <button
                type="button"
                className="rounded-xl px-3 py-2.5 text-sm font-semibold text-slate-600 hover:bg-slate-100"
                onClick={() => setAsOf('')}
              >
                Clear date
              </button>
            )}
          </div>
        </div>
      </section>

      {error && (
        <div
          role="alert"
          className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700"
        >
          {error}
        </div>
      )}

      {loading && !report && (
        <div className={`${panel} p-12 text-center`}>
          <p className="font-semibold text-slate-700">Preparing receivables report…</p>
          <p className="mt-1 text-sm text-slate-500">
            Retrieving outstanding invoices and aging information.
          </p>
        </div>
      )}

      {report && (
        <>
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            <Metric
              label="Total outstanding"
              value={money(report.total)}
              description="Receivable"
              tone="blue"
            />
            <Metric
              label="Customers owing"
              value={String(owingCount)}
              description="Unsettled"
              tone="amber"
            />
            <Metric
              label="Settled customers"
              value={String(settledCount)}
              description="Clear"
              tone="green"
            />
            <Metric
              label="Ledger difference"
              value={money(Math.abs(report.total - report.ledgerValue))}
              description={report.matches ? 'Matched' : 'Needs review'}
              tone={report.matches ? 'green' : 'red'}
            />
          </div>

          <section
            className={`rounded-2xl border p-4 ${
              report.matches
                ? 'border-emerald-200 bg-emerald-50'
                : 'border-red-200 bg-red-50'
            }`}
          >
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className={`font-bold ${
                  report.matches ? 'text-emerald-800' : 'text-red-800'
                }`}>
                  {report.matches
                    ? '✓ Receivables ledger matches'
                    : '⚠ Receivables ledger does not match'}
                </p>
                <p className={`mt-1 text-sm ${
                  report.matches ? 'text-emerald-700' : 'text-red-700'
                }`}>
                  Customer balances: {money(report.total)} · Ledger balance:{' '}
                  {money(report.ledgerValue)}
                </p>
              </div>

              {!report.matches && (
                <span className="rounded-lg bg-white/70 px-3 py-2 text-xs font-semibold text-red-700">
                  Review using Check books
                </span>
              )}
            </div>
          </section>

          <section className={`${panel} overflow-hidden`}>
            <div className="border-b border-slate-100 p-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="font-bold text-slate-900">
                    Aging breakdown
                  </h2>
                  <p className="mt-1 text-sm text-slate-500">
                    Outstanding balances grouped by overdue period.
                  </p>
                </div>

                <span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-semibold text-slate-600">
                  As of {report.asOf}
                </span>
              </div>

              <div className="mt-4 grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
                {report.labels.map((label, index) => (
                  <div
                    key={label}
                    className="rounded-xl bg-slate-50 p-3"
                  >
                    <p className="text-xs font-semibold text-slate-500">
                      {label}
                    </p>
                    <p className="mt-2 text-lg font-bold text-slate-900">
                      {money(report.totals[index] || 0)}
                    </p>
                  </div>
                ))}
              </div>
            </div>

            <div className="border-b border-slate-100 bg-slate-50/70 p-4">
              <div className="grid gap-3 md:grid-cols-[minmax(0,1fr)_auto_auto]">
                <input
                  className={input}
                  placeholder="Search customer name or phone…"
                  aria-label="Search customers"
                  value={search}
                  onChange={e => setSearch(e.target.value)}
                />

                <label className="flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-700">
                  <input
                    type="checkbox"
                    checked={showOwingOnly}
                    onChange={e => setShowOwingOnly(e.target.checked)}
                  />
                  Owing only
                </label>

                <button
                  type="button"
                  className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50"
                  onClick={expandAll}
                >
                  {expanded.length === report.rows.length
                    ? 'Collapse all'
                    : 'Expand all'}
                </button>
              </div>
            </div>

            <div className="flex items-center justify-between gap-3 px-4 py-3">
              <p className="text-xs text-slate-500">
                {rows.length} of {report.rows.length} customers
              </p>
              <p className="text-xs text-slate-500">
                Select a customer to view their invoices.
              </p>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full min-w-[750px] text-left text-sm">
                <thead>
                  <tr>
                    <th className="w-10"><span className="sr-only">Expand</span></th>
                    <th>Customer</th>
                    {report.labels.map(label => (
                      <th key={label} className="text-right">
                        {label}
                      </th>
                    ))}
                    <th className="text-right">Total owed</th>
                  </tr>
                </thead>

                <tbody>
                  {rows.map(customer => {
                    const isOpen = expanded.includes(customer.customerId);

                    return (
                      <>
                        <tr
                          key={customer.customerId}
                          className="cursor-pointer transition hover:bg-sky-50"
                          onClick={() => toggleCustomer(customer.customerId)}
                        >
                          <td>
                            <button
                              type="button"
                              aria-label={`${isOpen ? 'Collapse' : 'Expand'} ${customer.name}`}
                              aria-expanded={isOpen}
                              className="grid h-7 w-7 place-items-center rounded-lg text-slate-500 hover:bg-slate-100"
                              onClick={e => {
                                e.stopPropagation();
                                toggleCustomer(customer.customerId);
                              }}
                            >
                              {isOpen ? '−' : '+'}
                            </button>
                          </td>

                          <td>
                            <p className="font-semibold text-slate-800">
                              {customer.name}
                            </p>
                            <p className="mt-1 text-xs text-slate-500">
                              {customer.phone || 'No phone number'}
                            </p>
                          </td>

                          {report.labels.map((label, index) => (
                            <td
                              key={label}
                              className="text-right tabular-nums text-slate-600"
                            >
                              {customer.buckets[index]
                                ? money(customer.buckets[index])
                                : '—'}
                            </td>
                          ))}

                          <td className="text-right font-bold tabular-nums text-slate-900">
                            {money(customer.total)}
                          </td>
                        </tr>

                        {isOpen && (
                          <tr key={`${customer.customerId}-details`}>
                            <td
                              colSpan={report.labels.length + 3}
                              className="bg-slate-50 p-3 sm:p-4"
                            >
                              <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
                                <div className="border-b border-slate-100 px-4 py-3">
                                  <p className="font-bold text-slate-800">
                                    Outstanding invoices
                                  </p>
                                  <p className="mt-1 text-xs text-slate-500">
                                    {customer.invoices.length} invoice
                                    {customer.invoices.length === 1 ? '' : 's'}
                                  </p>
                                </div>

                                {customer.invoices.length ? (
                                  <div className="overflow-x-auto">
                                    <table className="w-full min-w-[600px] text-left text-sm">
                                      <thead>
                                        <tr>
                                          <th>Invoice</th>
                                          <th>Invoice date</th>
                                          <th>Due date</th>
                                          <th>Status</th>
                                          <th className="text-right">Outstanding</th>
                                        </tr>
                                      </thead>
                                      <tbody>
                                        {customer.invoices.map(invoice => (
                                          <tr key={invoice.invoiceNo}>
                                            <td className="font-semibold">
                                              {invoice.invoiceNo}
                                            </td>
                                            <td>{invoice.date}</td>
                                            <td>{invoice.dueDate || '—'}</td>
                                            <td>
                                              {invoice.daysPastDue > 0 ? (
                                                <span className="rounded-full bg-red-50 px-2 py-1 text-xs font-semibold text-red-700">
                                                  {invoice.daysPastDue} days overdue
                                                </span>
                                              ) : (
                                                <span className="rounded-full bg-emerald-50 px-2 py-1 text-xs font-semibold text-emerald-700">
                                                  Not overdue
                                                </span>
                                              )}
                                            </td>
                                            <td className="text-right font-bold">
                                              {money(invoice.open)}
                                            </td>
                                          </tr>
                                        ))}
                                      </tbody>
                                    </table>
                                  </div>
                                ) : (
                                  <p className="p-4 text-sm text-slate-500">
                                    No invoice details available.
                                  </p>
                                )}
                              </div>
                            </td>
                          </tr>
                        )}
                      </>
                    );
                  })}
                </tbody>

                <tfoot>
                  <tr className="font-bold">
                    <td />
                    <td>Total</td>
                    {report.totals.map((amount, index) => (
                      <td key={index} className="text-right">
                        {money(amount)}
                      </td>
                    ))}
                    <td className="text-right">{money(report.total)}</td>
                  </tr>
                </tfoot>
              </table>
            </div>

            {!rows.length && (
              <div className="p-10 text-center">
                <p className="font-semibold text-slate-700">
                  No matching customers
                </p>
                <p className="mt-1 text-sm text-slate-500">
                  Try changing the search or turning off the Owing only filter.
                </p>
              </div>
            )}
          </section>
        </>
      )}
    </div>
  );
}
