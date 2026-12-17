
import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { useSearchParams } from 'react-router-dom';
import { call } from '../api/client';
import { ask } from '../lib/ui';
import { bdt, parseBdt } from '../lib/money';
import { downloadPdf } from '../lib/pdf';
import PayLines, {
  emptyLine,
  toPayload,
  type Method,
  type PayLine,
} from '../components/PayLines';

type Vendor = {
  vendorId: string;
  name: string;
  phone?: string;
  address?: string;
  termsDays: number;
  outstanding: number;
};

type Bill = {
  billId: string;
  invoiceNo: string;
  docType: string;
  date: string;
  dueDate: string;
  total: number;
  open: number;
};

type VendorDetails = {
  vendor: Vendor;
  openBills: Bill[];
  purchases: any[];
  payments: any[];
};

const input =
  'w-full rounded-xl border border-slate-200 bg-white px-3.5 py-3 text-sm text-slate-900 outline-none transition placeholder:text-slate-400 focus:border-sky-500 focus:ring-4 focus:ring-sky-100';

const primary =
  'inline-flex items-center justify-center gap-2 rounded-xl bg-sky-700 px-4 py-3 text-sm font-semibold text-white shadow-sm transition hover:bg-sky-800 disabled:cursor-not-allowed disabled:opacity-50';

const secondary =
  'inline-flex items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm font-semibold text-slate-700 transition hover:bg-slate-50 disabled:opacity-50';

const panel = 'rounded-2xl border border-slate-200 bg-white shadow-sm';

function Metric({
  label,
  value,
  detail,
  tone = 'blue',
  icon,
}: {
  label: string;
  value: string;
  detail: string;
  tone?: 'blue' | 'green' | 'amber' | 'slate';
  icon: string;
}) {
  const styles = {
    blue: 'bg-sky-50 text-sky-700',
    green: 'bg-emerald-50 text-emerald-700',
    amber: 'bg-amber-50 text-amber-700',
    slate: 'bg-slate-100 text-slate-700',
  };

  return (
    <div className={panel + ' p-4 sm:p-5'}>
      <div className="flex items-center justify-between gap-2">
        <span className="text-sm font-medium text-slate-500">{label}</span>
        <span className={'flex h-9 w-9 items-center justify-center rounded-xl text-lg ' + styles[tone]}>
          {icon}
        </span>
      </div>
      <div className="mt-3 break-words text-2xl font-bold tracking-tight text-slate-900">
        {value}
      </div>
      <div className="mt-1 text-xs text-slate-500">{detail}</div>
    </div>
  );
}

function ErrorMessage({ children }: { children: string }) {
  return (
    <div role="alert" className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
      {children}
    </div>
  );
}

function EmptyState({
  title,
  description,
  icon = '🏢',
}: {
  title: string;
  description: string;
  icon?: string;
}) {
  return (
    <div className="px-4 py-12 text-center">
      <div className="text-4xl">{icon}</div>
      <div className="mt-3 font-bold text-slate-800">{title}</div>
      <p className="mx-auto mt-1 max-w-sm text-sm text-slate-500">
        {description}
      </p>
    </div>
  );
}

// ─────────────────────────────────────────────────────────────
// VENDOR STATEMENT
// ─────────────────────────────────────────────────────────────

function Statement({ id }: { id: string }) {
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [statement, setStatement] = useState<any>(null);
  const [err, setErr] = useState('');
  const [loading, setLoading] = useState(false);
  const [pdfBusy, setPdfBusy] = useState(false);

  const body = () => ({
    vendorId: id,
    from: from || undefined,
    to: to || undefined,
  });

  useEffect(() => {
    setStatement(null);
    setErr('');
  }, [id]);

  async function showStatement() {
    setErr('');
    setLoading(true);
    try {
      const result = await call('getVendorStatement', body());
      setStatement(result);
    } catch (e: any) {
      setErr(e.message || 'Could not load the statement.');
    } finally {
      setLoading(false);
    }
  }

  async function pdf() {
    setErr('');
    setPdfBusy(true);
    try {
      const result: any = await call('getVendorStatementPdf', body());
      downloadPdf(result.base64, result.name);
    } catch (e: any) {
      setErr(e.message || 'Could not prepare the PDF.');
    } finally {
      setPdfBusy(false);
    }
  }

  return (
    <section className={panel + ' overflow-hidden'}>
      <div className="border-b border-slate-100 px-4 py-4 sm:px-5">
        <div className="font-bold text-slate-900">Vendor statement</div>
        <p className="mt-1 text-xs text-slate-500">
          Review the supplier ledger for a selected date range.
        </p>
      </div>

      <div className="grid gap-3 p-4 sm:grid-cols-[1fr_1fr_auto] sm:items-end sm:p-5">
        <label className="text-xs font-semibold text-slate-500">
          FROM DATE
          <input
            aria-label="From"
            title="From"
            type="date"
            className={input + ' mt-2'}
            value={from}
            onChange={e => setFrom(e.target.value)}
          />
        </label>

        <label className="text-xs font-semibold text-slate-500">
          TO DATE
          <input
            aria-label="To"
            title="To"
            type="date"
            className={input + ' mt-2'}
            value={to}
            onChange={e => setTo(e.target.value)}
          />
        </label>

        <button
          type="button"
          className={primary}
          onClick={showStatement}
          disabled={loading || (!!from && !!to && from > to)}
        >
          {loading ? 'Loading…' : 'Show statement'}
        </button>
      </div>

      {from && to && from > to && (
        <div className="px-4 pb-3 text-sm text-red-700">
          The start date cannot be after the end date.
        </div>
      )}

      {err && <div className="px-4 pb-3"><ErrorMessage>{err}</ErrorMessage></div>}

      {statement && (
        <div className="border-t border-slate-100">
          <div className="grid grid-cols-2 gap-3 p-4 sm:grid-cols-3">
            <div className="rounded-xl bg-slate-50 p-3">
              <div className="text-xs text-slate-500">Opening balance</div>
              <div className="mt-1 font-bold text-slate-900">{bdt(statement.opening)}</div>
            </div>
            <div className="rounded-xl bg-sky-50 p-3">
              <div className="text-xs text-sky-700">Closing balance</div>
              <div className="mt-1 font-bold text-slate-900">{bdt(statement.closing)}</div>
            </div>
            <div className="col-span-2 flex items-center sm:col-span-1 sm:justify-end">
              <button
                type="button"
                className={secondary}
                onClick={pdf}
                disabled={pdfBusy}
              >
                {pdfBusy ? 'Preparing PDF…' : '↓ Download PDF'}
              </button>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full min-w-[620px] text-left text-sm">
              <thead>
                <tr className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
                  <th className="px-4 py-3">Date</th>
                  <th className="px-4 py-3">Description</th>
                  <th className="px-4 py-3 text-right">Bills</th>
                  <th className="px-4 py-3 text-right">Paid</th>
                  <th className="px-4 py-3 text-right">We owe</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                <tr className="bg-slate-50/50 italic">
                  <td className="px-4 py-3"></td>
                  <td className="px-4 py-3">Opening balance</td>
                  <td></td>
                  <td></td>
                  <td className="px-4 py-3 text-right font-semibold">{bdt(statement.opening)}</td>
                </tr>
                {statement.rows.map((row: any, i: number) => (
                  <tr key={i}>
                    <td className="px-4 py-3 whitespace-nowrap">{row.date}</td>
                    <td className="px-4 py-3">{row.text}</td>
                    <td className="px-4 py-3 text-right tabular-nums">
                      {row.debit ? bdt(row.debit) : '—'}
                    </td>
                    <td className="px-4 py-3 text-right tabular-nums">
                      {row.credit ? bdt(row.credit) : '—'}
                    </td>
                    <td className="px-4 py-3 text-right font-medium tabular-nums">
                      {bdt(row.balance)}
                    </td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr className="border-t border-slate-200 font-bold">
                  <td className="px-4 py-3" colSpan={4}>Closing balance — We owe</td>
                  <td className="px-4 py-3 text-right">{bdt(statement.closing)}</td>
                </tr>
              </tfoot>
            </table>
          </div>
        </div>
      )}
    </section>
  );
}

// ─────────────────────────────────────────────────────────────
// VENDOR DETAIL
// ─────────────────────────────────────────────────────────────

function Detail({
  id,
  onChange,
}: {
  id: string;
  onChange: () => void;
}) {
  const [d, setD] = useState<VendorDetails | null>(null);
  const [methods, setMethods] = useState<Method[]>([]);
  const [pays, setPays] = useState<PayLine[]>([emptyLine()]);
  const [mode, setMode] = useState<'AUTO' | 'MANUAL'>('AUTO');
  const [alloc, setAlloc] = useState<Record<string, string>>({});
  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);

  const key = useRef(crypto.randomUUID());

  const load = () => {
    setErr('');
    return call<VendorDetails>('getVendor', { vendorId: id })
      .then(setD)
      .catch((e: any) => setErr(e.message || 'Could not load vendor.'));
  };

  useEffect(() => {
    setD(null);
    setMsg('');
    setErr('');
    setAlloc({});
    setMode('AUTO');

    load();

    call<Method[]>('listPaymentMethods', {})
      .then(m => {
        setMethods(m);
        setPays([emptyLine(m[0]?.code)]);
      })
      .catch((e: any) => setErr(e.message));
  }, [id]);

  useEffect(() => {
    key.current = crypto.randomUUID();
  }, [pays, mode, alloc]);

  async function payNow(e: FormEvent) {
    e.preventDefault();
    setErr('');
    setMsg('');

    const pp = toPayload(pays);

    if (!pp.ok) {
      setErr(pp.error);
      return;
    }

    if (!pp.total) {
      setErr('Enter the amount paid.');
      return;
    }

    const body: any = {
      vendorId: id,
      lines: pp.lines,
      mode,
    };

    if (mode === 'MANUAL') {
      const allocations = [];

      for (const [billId, value] of Object.entries(alloc)) {
        if (!value.trim()) continue;

        const amount = parseBdt(value);

        if (amount === null || amount <= 0) {
          setErr('Each manual bill allocation must be a valid positive amount.');
          return;
        }

        allocations.push({ billId, amount });
      }

      if (!allocations.length) {
        setErr('Enter an amount for at least one bill.');
        return;
      }

      body.allocations = allocations;
    }

    setBusy(true);

    try {
      const result: any = await call('payVendor', body, key.current);

      setMsg(`Payment recorded: ${bdt(result.total)} (${result.paymentId}).`);
      setAlloc({});
      setPays([emptyLine(methods[0]?.code)]);
      key.current = crypto.randomUUID();

      await load();
      onChange();
    } catch (e: any) {
      setErr(
        e.message ||
        'Payment could not be recorded. If the connection failed, check the payment history before retrying.'
      );
    } finally {
      setBusy(false);
    }
  }

  async function reverse(txnId: string) {
    const reason = await ask('Reason for reversing this payment (required):');
    if (!reason) return;

    setErr('');
    setMsg('');

    try {
      await call('reverseDocument', { txnId, reason });
      setMsg('Payment reversal recorded.');
      await load();
      onChange();
    } catch (e: any) {
      setErr(e.message || 'Could not reverse payment.');
    }
  }

  if (!d) {
    return (
      <div className={panel + ' p-8'}>
        {err ? <ErrorMessage>{err}</ErrorMessage> : (
          <div className="text-center text-sm text-slate-500">Loading vendor details…</div>
        )}
      </div>
    );
  }

  const vendor = d.vendor;

  return (
    <div className="space-y-4">
      <section className={panel + ' overflow-hidden'}>
        <div className="bg-gradient-to-br from-slate-950 to-sky-950 p-5 text-white">
          <div className="text-xs font-bold uppercase tracking-widest text-sky-300">
            Vendor profile
          </div>
          <h3 className="mt-2 break-words text-2xl font-bold">{vendor.name}</h3>
          <p className="mt-2 text-sm text-slate-300">
            {vendor.phone || 'No phone number'}
          </p>
          {vendor.address && (
            <p className="mt-1 text-sm text-slate-300">{vendor.address}</p>
          )}
        </div>

        <div className="grid grid-cols-2 gap-3 p-4">
          <div className="rounded-xl bg-amber-50 p-4">
            <div className="text-xs font-medium text-amber-800">Outstanding balance</div>
            <div className="mt-2 text-xl font-bold text-amber-950">{bdt(vendor.outstanding)}</div>
            <div className="mt-1 text-xs text-amber-700">Amount payable to vendor</div>
          </div>
          <div className="rounded-xl bg-slate-50 p-4">
            <div className="text-xs font-medium text-slate-500">Payment terms</div>
            <div className="mt-2 text-xl font-bold text-slate-900">{vendor.termsDays} days</div>
            <div className="mt-1 text-xs text-slate-500">Agreed vendor terms</div>
          </div>
        </div>
      </section>

      {err && <ErrorMessage>{err}</ErrorMessage>}

      {msg && (
        <div role="status" className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">
          {msg}
        </div>
      )}

      {!!d.openBills.length && (
        <form onSubmit={payNow} className={panel + ' space-y-4 p-4 sm:p-5'}>
          <div>
            <div className="text-xs font-bold uppercase tracking-widest text-sky-700">
              Accounts payable
            </div>
            <h4 className="mt-1 text-lg font-bold text-slate-900">Pay vendor</h4>
            <p className="mt-1 text-sm text-slate-500">
              Record a payment and allocate it to outstanding purchase bills.
            </p>
          </div>

          <div>
            <div className="mb-2 text-sm font-semibold text-slate-700">
              Payment methods
            </div>
            <PayLines methods={methods} lines={pays} onChange={setPays} />
          </div>

          <div className="rounded-xl bg-slate-50 p-3">
            <div className="text-sm font-semibold text-slate-700">Allocate payment</div>
            <div className="mt-3 grid gap-2 sm:grid-cols-2">
              <label className={
                'flex cursor-pointer items-start gap-3 rounded-xl border p-3 ' +
                (mode === 'AUTO' ? 'border-sky-300 bg-sky-50' : 'border-slate-200 bg-white')
              }>
                <input
                  type="radio"
                  name="allocation"
                  checked={mode === 'AUTO'}
                  onChange={() => setMode('AUTO')}
                  className="mt-1 accent-sky-700"
                />
                <span>
                  <span className="block text-sm font-semibold text-slate-800">Oldest bill first</span>
                  <span className="mt-1 block text-xs text-slate-500">
                    Automatically apply payment to the oldest outstanding bills.
                  </span>
                </span>
              </label>

              <label className={
                'flex cursor-pointer items-start gap-3 rounded-xl border p-3 ' +
                (mode === 'MANUAL' ? 'border-sky-300 bg-sky-50' : 'border-slate-200 bg-white')
              }>
                <input
                  type="radio"
                  name="allocation"
                  checked={mode === 'MANUAL'}
                  onChange={() => setMode('MANUAL')}
                  className="mt-1 accent-sky-700"
                />
                <span>
                  <span className="block text-sm font-semibold text-slate-800">Choose bills manually</span>
                  <span className="mt-1 block text-xs text-slate-500">
                    Enter the amount to apply to each selected bill.
                  </span>
                </span>
              </label>
            </div>
          </div>

          <div className="overflow-x-auto rounded-xl border border-slate-100">
            <table className="w-full min-w-[580px] text-left text-sm">
              <thead>
                <tr className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
                  <th className="px-3 py-3">Open bill</th>
                  <th className="px-3 py-3">Date</th>
                  <th className="px-3 py-3">Pay by</th>
                  <th className="px-3 py-3 text-right">Total</th>
                  <th className="px-3 py-3 text-right">Owed</th>
                  {mode === 'MANUAL' && <th className="px-3 py-3">Pay ৳</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {d.openBills.map(bill => (
                  <tr key={bill.billId}>
                    <td className="px-3 py-3 font-semibold text-slate-800">
                      {bill.invoiceNo}
                      {bill.docType === 'OPENING' && (
                        <span className="ml-1 text-xs font-normal text-slate-500">Opening</span>
                      )}
                    </td>
                    <td className="px-3 py-3 whitespace-nowrap">{bill.date}</td>
                    <td className="px-3 py-3 whitespace-nowrap">{bill.dueDate}</td>
                    <td className="px-3 py-3 text-right tabular-nums">{bdt(bill.total)}</td>
                    <td className="px-3 py-3 text-right font-semibold tabular-nums">{bdt(bill.open)}</td>
                    {mode === 'MANUAL' && (
                      <td className="px-3 py-3">
                        <input
                          aria-label={'Allocation for ' + bill.invoiceNo}
                          className="w-28 rounded-lg border border-slate-200 px-2.5 py-2"
                          inputMode="decimal"
                          placeholder="0.00"
                          value={alloc[bill.billId] || ''}
                          onChange={e => setAlloc(old => ({
                            ...old,
                            [bill.billId]: e.target.value,
                          }))}
                        />
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-4">
            <div>
              <div className="text-xs text-slate-500">Payment entered</div>
              <div className="text-xl font-bold text-slate-900">
                {bdt(toPayload(pays).ok ? toPayload(pays).total : 0)}
              </div>
            </div>
            <button className={primary} disabled={busy}>
              {busy ? 'Recording payment…' : 'Record vendor payment'}
            </button>
          </div>
        </form>
      )}

      {!d.openBills.length && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-4">
          <div className="font-semibold text-emerald-900">No outstanding bills</div>
          <p className="mt-1 text-sm text-emerald-800">
            This vendor currently has no open bills to pay.
          </p>
        </div>
      )}

      <Statement id={id} />

      <div className="grid gap-4 xl:grid-cols-2">
        <section className={panel + ' overflow-hidden'}>
          <div className="border-b border-slate-100 p-4">
            <h4 className="font-bold text-slate-900">Recent purchases</h4>
            <p className="mt-1 text-xs text-slate-500">Latest purchase records from this vendor.</p>
          </div>
          {!d.purchases.length ? (
            <EmptyState title="No purchases yet" description="Purchases from this vendor will appear here." icon="🧾" />
          ) : (
            <div className="divide-y divide-slate-100">
              {d.purchases.slice(0, 8).map((purchase: any) => (
                <div key={purchase.purchaseId} className="flex items-center justify-between gap-3 p-4">
                  <div className="min-w-0">
                    <div className="truncate text-sm font-semibold text-slate-800">{purchase.invoiceNo}</div>
                    <div className="mt-1 text-xs text-slate-500">{purchase.date}</div>
                  </div>
                  <div className="shrink-0 text-right">
                    <div className="font-bold tabular-nums text-slate-900">{bdt(purchase.total)}</div>
                    {purchase.due > 0 && (
                      <div className="mt-1 text-xs font-semibold text-amber-700">
                        Owed {bdt(purchase.due)}
                      </div>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        <section className={panel + ' overflow-hidden'}>
          <div className="border-b border-slate-100 p-4">
            <h4 className="font-bold text-slate-900">Recent payments</h4>
            <p className="mt-1 text-xs text-slate-500">Payment history and reversal actions.</p>
          </div>
          {!d.payments.length ? (
            <EmptyState title="No payments yet" description="Payments made to this vendor will appear here." icon="💳" />
          ) : (
            <div className="divide-y divide-slate-100">
              {d.payments.slice(0, 8).map((payment: any) => (
                <div key={payment.paymentId} className="flex flex-wrap items-center justify-between gap-3 p-4">
                  <div>
                    <div className="font-semibold tabular-nums text-slate-900">{bdt(payment.total)}</div>
                    <div className="mt-1 text-xs text-slate-500">{payment.date}</div>
                  </div>
                  {payment.initial ? (
                    <span className="rounded-full bg-slate-100 px-2.5 py-1 text-xs text-slate-500">
                      At purchase
                    </span>
                  ) : (
                    <button
                      type="button"
                      className="rounded-lg border border-red-200 px-3 py-2 text-xs font-semibold text-red-700 hover:bg-red-50"
                      onClick={() => reverse(payment.txnId)}
                    >
                      Reverse payment
                    </button>
                  )}
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}

// ─────────────────────────────────────────────────────────────
// MAIN VENDORS PAGE
// ─────────────────────────────────────────────────────────────

export default function Vendors() {
  const [url] = useSearchParams();

  const [show, setShow] = useState(url.has('new'));
  const [list, setList] = useState<Vendor[]>([]);
  const [search, setSearch] = useState('');
  const [selectedId, setSelectedId] = useState('');
  const [err, setErr] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const [f, setF] = useState({
    name: '',
    phone: '',
    address: '',
    days: '',
  });

  const load = () => {
    setLoading(true);
    setErr('');

    return call<Vendor[]>('listVendors', { search })
      .then(result => {
        setList(result);

        if (selectedId && !result.some(v => v.vendorId === selectedId)) {
          setSelectedId('');
        }
      })
      .catch((e: any) => setErr(e.message || 'Could not load vendors.'))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    load();
  }, [search]);

  const setField = (k: keyof typeof f) =>
    (e: { target: { value: string } }) =>
      setF(old => ({ ...old, [k]: e.target.value }));

  const selected = list.find(v => v.vendorId === selectedId);

  const totals = useMemo(() => ({
    count: list.length,
    owing: list.reduce((sum, v) => sum + (v.outstanding || 0), 0),
    withBalance: list.filter(v => v.outstanding > 0).length,
    clear: list.filter(v => !v.outstanding).length,
  }), [list]);

  async function add(e: FormEvent) {
    e.preventDefault();
    setErr('');

    if (f.days.trim()) {
      const days = Number(f.days);
      if (!Number.isInteger(days) || days < 0 || days > 3650) {
        setErr('Payment terms must be a whole number between 0 and 3650 days.');
        return;
      }
    }

    setSaving(true);

    try {
      const result: any = await call('createVendor', {
        name: f.name.trim(),
        phone: f.phone.trim(),
        address: f.address.trim(),
        ...(f.days.trim() ? { termsDays: Number(f.days) } : {}),
      });

      setF({ name: '', phone: '', address: '', days: '' });
      setShow(false);

      const updated = await call<Vendor[]>('listVendors', { search: '' });
      setSearch('');
      setList(updated);
      setSelectedId(result.vendorId);
    } catch (e: any) {
      setErr(e.message || 'Could not create vendor.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-6 pb-6">
      <div className="overflow-hidden rounded-2xl bg-gradient-to-br from-slate-950 via-slate-900 to-sky-950 p-5 text-white shadow-sm sm:p-7">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <div className="text-xs font-bold uppercase tracking-[0.2em] text-sky-300">
              Supplier management
            </div>
            <h2 className="mt-2 text-3xl font-bold tracking-tight sm:text-4xl">
              Vendors
            </h2>
            <p className="mt-2 max-w-xl text-sm leading-6 text-slate-300">
              Manage supplier information, outstanding bills, payments and account statements.
            </p>
          </div>
          <button
            type="button"
            className="rounded-xl bg-white px-4 py-3 text-sm font-bold text-slate-900 shadow-sm transition hover:bg-sky-50"
            onClick={() => {
              setErr('');
              setShow(v => !v);
            }}
          >
            {show ? 'Close form' : '+ Add vendor'}
          </button>
        </div>
        <div className="mt-6 flex flex-wrap gap-2 text-xs text-slate-300">
          <span className="rounded-lg bg-white/10 px-3 py-2">Supplier directory</span>
          <span className="rounded-lg bg-white/10 px-3 py-2">Accounts payable</span>
          <span className="rounded-lg bg-white/10 px-3 py-2">Statements</span>
        </div>
      </div>

      {err && <ErrorMessage>{err}</ErrorMessage>}

      {show && (
        <form onSubmit={add} className={panel + ' overflow-hidden'}>
          <div className="border-b border-slate-100 bg-slate-50/70 p-4 sm:p-5">
            <h3 className="font-bold text-slate-900">Add a new vendor</h3>
            <p className="mt-1 text-sm text-slate-500">
              Create a supplier profile for future purchases and payments.
            </p>
          </div>

          <div className="grid gap-4 p-4 sm:grid-cols-2 sm:p-5 xl:grid-cols-4">
            <label className="text-sm font-semibold text-slate-700">
              Vendor name *
              <input
                className={input + ' mt-2'}
                value={f.name}
                onChange={setField('name')}
                required
                autoFocus
              />
            </label>

            <label className="text-sm font-semibold text-slate-700">
              Phone number
              <input
                className={input + ' mt-2'}
                placeholder="01XXXXXXXXX"
                value={f.phone}
                onChange={setField('phone')}
              />
            </label>

            <label className="text-sm font-semibold text-slate-700">
              Address
              <input
                className={input + ' mt-2'}
                value={f.address}
                onChange={setField('address')}
              />
            </label>

            <label className="text-sm font-semibold text-slate-700">
              Payment terms (days)
              <input
                className={input + ' mt-2'}
                inputMode="numeric"
                placeholder="e.g. 30"
                value={f.days}
                onChange={setField('days')}
              />
              <span className="mt-1 block text-xs font-normal text-slate-500">
                Leave blank if not specified.
              </span>
            </label>
          </div>

          <div className="flex flex-wrap gap-2 border-t border-slate-100 bg-slate-50/50 p-4 sm:px-5">
            <button className={primary} disabled={saving}>
              {saving ? 'Creating vendor…' : 'Create vendor'}
            </button>
            <button
              type="button"
              className={secondary}
              onClick={() => setShow(false)}
            >
              Cancel
            </button>
          </div>
        </form>
      )}

      <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
        <Metric
          label="Vendors"
          value={String(totals.count)}
          detail="In current results"
          icon="🏢"
        />
        <Metric
          label="Total outstanding"
          value={bdt(totals.owing)}
          detail="Amount payable"
          tone="amber"
          icon="৳"
        />
        <Metric
          label="With balance"
          value={String(totals.withBalance)}
          detail="Vendors we owe"
          tone="amber"
          icon="◷"
        />
        <Metric
          label="No outstanding"
          value={String(totals.clear)}
          detail="Accounts settled"
          tone="green"
          icon="✓"
        />
      </div>

      <div className="grid min-w-0 gap-4 xl:grid-cols-[minmax(300px,0.8fr)_minmax(0,1.4fr)]">
        <section className={panel + ' min-w-0 overflow-hidden'}>
          <div className="border-b border-slate-100 p-4 sm:p-5">
            <h3 className="font-bold text-slate-900">Supplier directory</h3>
            <p className="mt-1 text-xs text-slate-500">
              Search and select a vendor to manage their account.
            </p>

            <div className="relative mt-4">
              <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400">
                ⌕
              </span>
              <input
                aria-label="Search vendor name or phone"
                className={input + ' pl-9'}
                placeholder="Search name or phone…"
                value={search}
                onChange={e => setSearch(e.target.value)}
              />
            </div>

            <div className="mt-3 flex items-center justify-between text-xs text-slate-500">
              <span>{loading ? 'Loading…' : `${list.length} vendors found`}</span>
              <button
                type="button"
                className="font-semibold text-sky-700 hover:underline"
                onClick={load}
                disabled={loading}
              >
                ↻ Refresh
              </button>
            </div>
          </div>

          {loading ? (
            <div className="p-10 text-center text-sm text-slate-500">
              Loading vendor directory…
            </div>
          ) : !list.length ? (
            <EmptyState
              title="No vendors found"
              description={search
                ? 'Try another name or phone number.'
                : 'Add your first vendor to start managing supplier accounts.'}
            />
          ) : (
            <div className="divide-y divide-slate-100">
              {list.map(v => {
                const active = selectedId === v.vendorId;

                return (
                  <button
                    key={v.vendorId}
                    type="button"
                    onClick={() => setSelectedId(v.vendorId)}
                    aria-pressed={active}
                    className={
                      'block w-full p-4 text-left transition hover:bg-slate-50 ' +
                      (active
                        ? 'border-l-4 border-l-sky-600 bg-sky-50'
                        : 'border-l-4 border-l-transparent')
                    }
                  >
                    <div className="flex items-start gap-3">
                      <span className={
                        'flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-lg ' +
                        (active ? 'bg-sky-700 text-white' : 'bg-slate-100 text-slate-600')
                      }>
                        🏢
                      </span>

                      <span className="min-w-0 flex-1">
                        <span className="block break-words font-bold text-slate-900">
                          {v.name}
                        </span>
                        <span className="mt-1 block text-xs text-slate-500">
                          {v.phone || 'No phone number'}
                        </span>
                        <span className="mt-2 flex flex-wrap items-center gap-2">
                          {v.outstanding > 0 ? (
                            <span className="rounded-full bg-amber-50 px-2.5 py-1 text-xs font-semibold text-amber-800">
                              Outstanding
                            </span>
                          ) : (
                            <span className="rounded-full bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-emerald-700">
                              Settled
                            </span>
                          )}
                          <span className="text-xs text-slate-400">
                            {v.termsDays} day terms
                          </span>
                        </span>
                      </span>

                      <span className="shrink-0 text-right">
                        <span className="block text-xs text-slate-500">We owe</span>
                        <span className="mt-1 block font-bold tabular-nums text-slate-900">
                          {bdt(v.outstanding)}
                        </span>
                        <span className="mt-2 block text-xs font-semibold text-sky-700">
                          {active ? 'Selected' : 'View →'}
                        </span>
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </section>

        <div className="min-w-0 space-y-3">
          {selected ? (
            <Detail
              key={selectedId}
              id={selectedId}
              onChange={load}
            />
          ) : (
            <div className={panel + ' flex min-h-[360px] flex-col items-center justify-center p-8 text-center'}>
              <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-sky-50 text-3xl">
                🏢
              </div>
              <h3 className="mt-4 font-bold text-slate-900">
                Select a vendor
              </h3>
              <p className="mt-2 max-w-xs text-sm leading-6 text-slate-500">
                Choose a supplier from the directory to view outstanding bills, record payments and download account statements.
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
