
import { Fragment, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { call } from '../api/client';
import { bdt } from '../lib/money';
import { downloadCsv } from '../lib/ui';

type Vendor = {
  vendorId: string;
  name: string;
};

type PayableRow = {
  vendorId: string;
  name: string;
  totalPurchases: number;
  totalPaid: number;
  outstanding: number;
};

type PayablesReport = {
  rows: PayableRow[];
  totals: {
    totalPurchases: number;
    totalPaid: number;
    outstanding: number;
  };
};

type Invoice = {
  invoiceNo: string;
  date: string;
  dueDate?: string;
  daysPastDue?: number;
  open: number;
};

type AgingRow = {
  vendorId: string;
  name: string;
  buckets: number[];
  total: number;
  invoices: Invoice[];
};

type AgingReport = {
  asOf: string;
  labels: string[];
  totals: number[];
  total: number;
  ledgerValue: number;
  matches: boolean;
  rows: AgingRow[];
};

const inputClass =
  'w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm outline-none transition focus:border-sky-500 focus:ring-2 focus:ring-sky-100';

const buttonClass =
  'inline-flex items-center justify-center gap-2 rounded-xl bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-slate-700 disabled:cursor-not-allowed disabled:opacity-50';

const money = (value: number | undefined) => bdt(Number(value || 0));

function Metric({
  label,
  value,
  detail,
  tone = 'slate',
}: {
  label: string;
  value: string;
  detail: string;
  tone?: 'slate' | 'blue' | 'green' | 'amber';
}) {
  const tones = {
    slate: 'bg-slate-50 text-slate-700',
    blue: 'bg-blue-50 text-blue-700',
    green: 'bg-emerald-50 text-emerald-700',
    amber: 'bg-amber-50 text-amber-700',
  };

  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
      <p className="text-sm font-medium text-slate-500">{label}</p>
      <p className="mt-2 text-xl font-bold tracking-tight text-slate-900 sm:text-2xl">
        {value}
      </p>
      <span className={`mt-3 inline-flex rounded-full px-2.5 py-1 text-xs font-medium ${tones[tone]}`}>
        {detail}
      </span>
    </div>
  );
}

function EmptyState({
  title,
  description,
}: {
  title: string;
  description: string;
}) {
  return (
    <div className="rounded-2xl border border-dashed border-slate-300 bg-slate-50 px-5 py-12 text-center">
      <div className="mx-auto grid h-12 w-12 place-items-center rounded-2xl bg-white text-2xl shadow-sm">
        ✓
      </div>
      <h3 className="mt-3 font-semibold text-slate-800">{title}</h3>
      <p className="mt-1 text-sm text-slate-500">{description}</p>
    </div>
  );
}

function VendorReport() {
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [vendorId, setVendorId] = useState('');
  const [vendors, setVendors] = useState<Vendor[]>([]);
  const [report, setReport] = useState<PayablesReport | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const requestRef = useRef(0);

  const run = useCallback(async () => {
    const requestId = ++requestRef.current;
    setLoading(true);
    setError('');

    try {
      const result = await call<PayablesReport>('vendorPayables', {
        from: from || undefined,
        to: to || undefined,
        vendorId: vendorId || undefined,
      });
      if (requestId !== requestRef.current) return;
      setReport(result);
    } catch (e) {
      if (requestId === requestRef.current) {
        setError(e instanceof Error ? e.message : 'Could not load vendor report.');
      }
    } finally {
      if (requestId === requestRef.current) setLoading(false);
    }
  }, [from, to, vendorId]);

  useEffect(() => {
    call<Vendor[]>('listVendors', {})
      .then(setVendors)
      .catch((e) => setError(e instanceof Error ? e.message : 'Could not load vendors.'));
  }, []);

  useEffect(() => {
    void run();
    return () => {
      requestRef.current += 1;
    };
  }, [run]);

  const rows = report?.rows ?? [];
  const totals = report?.totals;

  const exportReport = () => {
    if (!report) return;

    downloadCsv('vendor-payables-report.csv', [
      ['Vendor', 'Total purchases', 'Total paid', 'Outstanding'],
      ...rows.map((row) => [
        row.name,
        row.totalPurchases / 100,
        row.totalPaid / 100,
        row.outstanding / 100,
      ]),
      [
        'Total',
        (totals?.totalPurchases ?? 0) / 100,
        (totals?.totalPaid ?? 0) / 100,
        (totals?.outstanding ?? 0) / 100,
      ],
    ]);
  };

  return (
    <div className="space-y-5">
      <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
        <div className="mb-4">
          <h3 className="font-semibold text-slate-900">Report filters</h3>
          <p className="mt-1 text-sm text-slate-500">
            Select a supplier and date range to review purchases and payments.
          </p>
        </div>

        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <label className="space-y-1.5 text-sm font-medium text-slate-600">
            Vendor
            <select
              className={inputClass}
              value={vendorId}
              onChange={(e) => setVendorId(e.target.value)}
            >
              <option value="">All vendors</option>
              {vendors.map((vendor) => (
                <option key={vendor.vendorId} value={vendor.vendorId}>
                  {vendor.name}
                </option>
              ))}
            </select>
          </label>

          <label className="space-y-1.5 text-sm font-medium text-slate-600">
            From date
            <input
              type="date"
              className={inputClass}
              value={from}
              onChange={(e) => setFrom(e.target.value)}
            />
          </label>

          <label className="space-y-1.5 text-sm font-medium text-slate-600">
            To date
            <input
              type="date"
              className={inputClass}
              value={to}
              onChange={(e) => setTo(e.target.value)}
            />
          </label>

          <div className="flex items-end">
            <button className={`${buttonClass} w-full`} onClick={() => void run()} disabled={loading}>
              {loading ? 'Loading…' : 'Apply filters'}
            </button>
          </div>
        </div>
      </div>

      {error && (
        <div role="alert" className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {error}
        </div>
      )}

      {report && (
        <>
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
            <Metric
              label="Total purchases"
              value={money(totals?.totalPurchases)}
              detail="Supplier purchases"
              tone="blue"
            />
            <Metric
              label="Total paid"
              value={money(totals?.totalPaid)}
              detail="Payments made"
              tone="green"
            />
            <Metric
              label="Outstanding balance"
              value={money(totals?.outstanding)}
              detail="Still owed to vendors"
              tone="amber"
            />
          </div>

          <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 p-4 sm:p-5">
              <div>
                <h3 className="font-semibold text-slate-900">Vendor balances</h3>
                <p className="mt-1 text-sm text-slate-500">
                  Purchases, payments and remaining balances by vendor.
                </p>
              </div>
              <button
                onClick={exportReport}
                className="rounded-xl border border-slate-200 px-3 py-2 text-sm font-semibold text-slate-700 transition hover:bg-slate-50"
              >
                ↓ Export CSV
              </button>
            </div>

            {rows.length === 0 ? (
              <div className="p-4">
                <EmptyState
                  title="No purchases found"
                  description="There are no vendor purchases matching these filters."
                />
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[650px] text-left text-sm">
                  <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
                    <tr>
                      <th className="px-5 py-3">Vendor</th>
                      <th className="px-5 py-3 text-right">Purchases</th>
                      <th className="px-5 py-3 text-right">Paid</th>
                      <th className="px-5 py-3 text-right">Outstanding</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {rows.map((row) => (
                      <tr key={row.vendorId} className="transition hover:bg-slate-50">
                        <td className="px-5 py-4 font-semibold text-slate-800">{row.name}</td>
                        <td className="px-5 py-4 text-right tabular-nums">{money(row.totalPurchases)}</td>
                        <td className="px-5 py-4 text-right tabular-nums text-emerald-700">{money(row.totalPaid)}</td>
                        <td className="px-5 py-4 text-right font-semibold tabular-nums text-amber-700">
                          {money(row.outstanding)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                  <tfoot className="border-t-2 border-slate-200 bg-slate-50 font-bold text-slate-900">
                    <tr>
                      <td className="px-5 py-4">Total</td>
                      <td className="px-5 py-4 text-right tabular-nums">{money(totals?.totalPurchases)}</td>
                      <td className="px-5 py-4 text-right tabular-nums">{money(totals?.totalPaid)}</td>
                      <td className="px-5 py-4 text-right tabular-nums">{money(totals?.outstanding)}</td>
                    </tr>
                  </tfoot>
                </table>
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
}

function PayableAging() {
  const [asOf, setAsOf] = useState('');
  const [report, setReport] = useState<AgingReport | null>(null);
  const [openVendor, setOpenVendor] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const run = useCallback(async () => {
    setLoading(true);
    setError('');

    try {
      const result = await call<AgingReport>(
        'payablesAging',
        asOf ? { asOf } : {},
      );
      setReport(result);
      setOpenVendor('');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not load payable aging.');
    } finally {
      setLoading(false);
    }
  }, [asOf]);

  useEffect(() => {
    void run();
  }, [run]);

  const rows = report?.rows ?? [];

  const bucketCards = useMemo(() => {
    if (!report) return [];
    return report.labels.map((label, index) => ({
      label,
      amount: report.totals[index] ?? 0,
    }));
  }, [report]);

  const exportAging = () => {
    if (!report) return;

    downloadCsv('payables-aging.csv', [
      ['Vendor', ...report.labels, 'Total outstanding'],
      ...rows.map((row) => [
        row.name,
        ...row.buckets.map((v) => v / 100),
        row.total / 100,
      ]),
      ['Total', ...report.totals.map((v) => v / 100), report.total / 100],
    ]);
  };

  return (
    <div className="space-y-5">
      <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <h3 className="font-semibold text-slate-900">Outstanding bill aging</h3>
            <p className="mt-1 text-sm text-slate-500">
              See how long outstanding supplier bills have been unpaid.
            </p>
          </div>

          <div className="flex flex-wrap items-end gap-2">
            <label className="space-y-1.5 text-sm font-medium text-slate-600">
              Report date
              <input
                type="date"
                className={inputClass}
                value={asOf}
                onChange={(e) => setAsOf(e.target.value)}
              />
            </label>
            <button className={buttonClass} onClick={() => void run()} disabled={loading}>
              {loading ? 'Loading…' : 'Refresh report'}
            </button>
          </div>
        </div>
      </div>

      {error && (
        <div role="alert" className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {error}
        </div>
      )}

      {report && (
        <>
          <div className="grid gap-3 sm:grid-cols-2">
            <Metric
              label="Total outstanding"
              value={money(report.total)}
              detail={`As of ${report.asOf}`}
              tone="amber"
            />
            <Metric
              label="Accounts payable ledger"
              value={money(report.ledgerValue)}
              detail={report.matches ? 'Ledger matches supplier balances' : 'Ledger reconciliation needs attention'}
              tone={report.matches ? 'green' : 'amber'}
            />
          </div>

          <div className={`rounded-2xl border p-4 ${
            report.matches
              ? 'border-emerald-200 bg-emerald-50'
              : 'border-amber-200 bg-amber-50'
          }`}>
            <div className="flex items-start gap-3">
              <span className="mt-0.5 text-xl">{report.matches ? '✓' : '!'}</span>
              <div>
                <p className={`font-semibold ${report.matches ? 'text-emerald-900' : 'text-amber-900'}`}>
                  {report.matches ? 'Payables are reconciled' : 'Payables do not match the ledger'}
                </p>
                <p className={`mt-1 text-sm ${report.matches ? 'text-emerald-800' : 'text-amber-800'}`}>
                  {report.matches
                    ? 'The supplier outstanding balance matches the Accounts Payable ledger.'
                    : 'The supplier outstanding balance differs from the Accounts Payable ledger. Review Check Books before making adjustments.'}
                </p>
              </div>
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            {bucketCards.map((bucket, index) => (
              <div key={`${bucket.label}-${index}`} className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
                <p className="text-sm font-medium text-slate-500">{bucket.label}</p>
                <p className="mt-2 text-xl font-bold text-slate-900 tabular-nums">{money(bucket.amount)}</p>
                <p className="mt-2 text-xs text-slate-400">Outstanding bills</p>
              </div>
            ))}
          </div>

          <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 p-4 sm:p-5">
              <div>
                <h3 className="font-semibold text-slate-900">Vendor aging details</h3>
                <p className="mt-1 text-sm text-slate-500">
                  Select a vendor row to see its unpaid invoices.
                </p>
              </div>
              <button
                onClick={exportAging}
                className="rounded-xl border border-slate-200 px-3 py-2 text-sm font-semibold text-slate-700 transition hover:bg-slate-50"
              >
                ↓ Export CSV
              </button>
            </div>

            {rows.length === 0 ? (
              <div className="p-4">
                <EmptyState
                  title="No outstanding bills"
                  description="There are no unpaid vendor bills for this report date."
                />
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[720px] text-left text-sm">
                  <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
                    <tr>
                      <th className="px-4 py-3">Vendor</th>
                      {report.labels.map((label) => (
                        <th key={label} className="px-3 py-3 text-right">{label}</th>
                      ))}
                      <th className="px-4 py-3 text-right">Total</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {rows.map((vendor) => {
                      const expanded = openVendor === vendor.vendorId;

                      return (
                        <Fragment key={vendor.vendorId}>
                          <tr
                            className={`cursor-pointer transition hover:bg-slate-50 ${expanded ? 'bg-sky-50/60' : ''}`}
                            onClick={() => setOpenVendor(expanded ? '' : vendor.vendorId)}
                            aria-expanded={expanded}
                          >
                            <td className="px-4 py-4">
                              <div className="flex items-center gap-2">
                                <span className="grid h-7 w-7 place-items-center rounded-lg bg-slate-100 text-xs text-slate-600">
                                  {expanded ? '−' : '+'}
                                </span>
                                <span className="font-semibold text-slate-800">{vendor.name}</span>
                              </div>
                            </td>
                            {vendor.buckets.map((amount, index) => (
                              <td key={index} className="px-3 py-4 text-right tabular-nums text-slate-600">
                                {amount ? money(amount) : '—'}
                              </td>
                            ))}
                            <td className="px-4 py-4 text-right font-bold tabular-nums text-amber-700">
                              {money(vendor.total)}
                            </td>
                          </tr>

                          {expanded && (
                            <tr>
                              <td
                                colSpan={report.labels.length + 2}
                                className="bg-slate-50 px-4 py-4"
                              >
                                <div className="rounded-xl border border-slate-200 bg-white p-3">
                                  <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                                    <p className="font-semibold text-slate-800">Unpaid invoices</p>
                                    <span className="text-xs text-slate-500">
                                      {vendor.invoices.length} invoice(s)
                                    </span>
                                  </div>

                                  {vendor.invoices.length === 0 ? (
                                    <p className="text-sm text-slate-500">No invoice details available.</p>
                                  ) : (
                                    <div className="overflow-x-auto">
                                      <table className="w-full min-w-[580px] text-sm">
                                        <thead className="text-xs text-slate-500">
                                          <tr>
                                            <th className="py-2 text-left">Invoice</th>
                                            <th className="py-2 text-left">Date</th>
                                            <th className="py-2 text-left">Due date</th>
                                            <th className="py-2 text-left">Status</th>
                                            <th className="py-2 text-right">Open amount</th>
                                          </tr>
                                        </thead>
                                        <tbody className="divide-y divide-slate-100">
                                          {vendor.invoices.map((invoice) => (
                                            <tr key={`${invoice.invoiceNo}-${invoice.date}`}>
                                              <td className="py-3 font-medium text-slate-800">{invoice.invoiceNo}</td>
                                              <td className="py-3 text-slate-600">{invoice.date}</td>
                                              <td className="py-3 text-slate-600">{invoice.dueDate || '—'}</td>
                                              <td className="py-3">
                                                {invoice.daysPastDue ? (
                                                  <span className="rounded-full bg-red-50 px-2 py-1 text-xs font-medium text-red-700">
                                                    {invoice.daysPastDue} days overdue
                                                  </span>
                                                ) : (
                                                  <span className="rounded-full bg-emerald-50 px-2 py-1 text-xs font-medium text-emerald-700">
                                                    Not overdue
                                                  </span>
                                                )}
                                              </td>
                                              <td className="py-3 text-right font-semibold tabular-nums">
                                                {money(invoice.open)}
                                              </td>
                                            </tr>
                                          ))}
                                        </tbody>
                                      </table>
                                    </div>
                                  )}
                                </div>
                              </td>
                            </tr>
                          )}
                        </Fragment>
                      );
                    })}
                  </tbody>
                  <tfoot className="border-t-2 border-slate-200 bg-slate-50 font-bold text-slate-900">
                    <tr>
                      <td className="px-4 py-4">Total</td>
                      {report.totals.map((amount, index) => (
                        <td key={index} className="px-3 py-4 text-right tabular-nums">
                          {money(amount)}
                        </td>
                      ))}
                      <td className="px-4 py-4 text-right tabular-nums">{money(report.total)}</td>
                    </tr>
                  </tfoot>
                </table>
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
}

export default function Payables() {
  const [tab, setTab] = useState<'report' | 'aging'>('report');

  return (
    <div className="space-y-6">
      <div className="overflow-hidden rounded-3xl bg-slate-950 p-5 text-white shadow-sm sm:p-7">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.2em] text-sky-300">
              Supplier finance
            </p>
            <h1 className="mt-2 text-2xl font-bold tracking-tight sm:text-3xl">
              Accounts Payable
            </h1>
            <p className="mt-2 max-w-xl text-sm leading-6 text-slate-300">
              Understand what your business owes suppliers, review payment history
              and identify overdue bills.
            </p>
          </div>
          <div className="rounded-2xl border border-white/10 bg-white/5 px-4 py-3">
            <p className="text-xs text-slate-400">Manage</p>
            <p className="mt-1 font-semibold">Vendor obligations</p>
          </div>
        </div>

        <div className="mt-6 flex flex-wrap gap-2">
          <button
            onClick={() => setTab('report')}
            className={`rounded-xl px-4 py-2.5 text-sm font-semibold transition ${
              tab === 'report'
                ? 'bg-white text-slate-950'
                : 'border border-white/20 text-slate-300 hover:bg-white/10'
            }`}
          >
            Vendor report
          </button>
          <button
            onClick={() => setTab('aging')}
            className={`rounded-xl px-4 py-2.5 text-sm font-semibold transition ${
              tab === 'aging'
                ? 'bg-white text-slate-950'
                : 'border border-white/20 text-slate-300 hover:bg-white/10'
            }`}
          >
            Payable aging
          </button>
        </div>
      </div>

      {tab === 'report' ? <VendorReport /> : <PayableAging />}
    </div>
  );
}
