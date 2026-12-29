import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type FormEvent,
} from 'react';
import { useSearchParams } from 'react-router-dom';
import { call } from '../api/client';
import { ask } from '../lib/ui';
import { useAuth } from '../auth';
import { bdt, parseBdt } from '../lib/money';
import { downloadPdf } from '../lib/pdf';
import PartyEditor from '../components/PartyEditor';
import PayLines, {
  emptyLine,
  toPayload,
  type Method,
  type PayLine,
} from '../components/PayLines';

const input =
  'w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm outline-none transition focus:border-sky-500 focus:ring-2 focus:ring-sky-100';

const primary =
  'rounded-xl bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-slate-700 disabled:cursor-not-allowed disabled:opacity-50';

const secondary =
  'rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 transition hover:bg-slate-50 disabled:opacity-50';

const panel = 'rounded-2xl border border-slate-200 bg-white shadow-sm';

type Customer = {
  customerId: string;
  name: string;
  phone: string;
  address: string;
  creditDays: number;
  outstanding: number;
  isWalkIn: boolean;
  isActive: boolean;
};

type StatementData = {
  opening: number;
  closing: number;
  rows: {
    date: string;
    text: string;
    debit: number;
    credit: number;
    balance: number;
  }[];
};

type CustomerDetails = {
  customer: Customer;
  returns?: { returnId: string; date: string; total: number; status: string }[];
  openBills: {
    billId: string;
    invoiceNo: string;
    docType: string;
    date: string;
    dueDate: string;
    total: number;
    open: number;
  }[];
  sales: {
    saleId: string;
    date: string;
    invoiceNo: string;
    total: number;
    due: number;
  }[];
  payments: {
    paymentId: string;
    total: number;
    date: string;
    initial: boolean;
    txnId: string;
  }[];
};

function money(value: number) {
  return bdt(value || 0);
}

function Metric({
  label,
  value,
  detail,
  tone = 'blue',
}: {
  label: string;
  value: string;
  detail: string;
  tone?: 'blue' | 'green' | 'amber' | 'slate';
}) {
  const tones = {
    blue: 'bg-sky-50 text-sky-700',
    green: 'bg-emerald-50 text-emerald-700',
    amber: 'bg-amber-50 text-amber-700',
    slate: 'bg-slate-100 text-slate-700',
  };

  return (
    <div className={`${panel} p-4`}>
      <div className="flex items-center justify-between gap-2">
        <p className="text-sm font-medium text-slate-500">{label}</p>
        <span className={`rounded-lg px-2 py-1 text-xs font-semibold ${tones[tone]}`}>
          {detail}
        </span>
      </div>
      <p className="mt-3 text-2xl font-bold tracking-tight text-slate-900">
        {value}
      </p>
    </div>
  );
}

function EmptyState({
  title,
  detail,
}: {
  title: string;
  detail: string;
}) {
  return (
    <div className="rounded-2xl border border-dashed border-slate-300 bg-slate-50 px-5 py-10 text-center">
      <div className="mx-auto grid h-12 w-12 place-items-center rounded-2xl bg-white text-xl text-slate-400 shadow-sm">
        ◎
      </div>
      <p className="mt-3 font-semibold text-slate-800">{title}</p>
      <p className="mt-1 text-sm text-slate-500">{detail}</p>
    </div>
  );
}

// ------------------------------------------------------------
// Customer statement
// ------------------------------------------------------------

function Statement({ id }: { id: string }) {
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [statement, setStatement] = useState<StatementData | null>(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [pdfLoading, setPdfLoading] = useState(false);

  const requestRef = useRef(0);

  useEffect(() => {
    requestRef.current += 1;
    setStatement(null);
    setError('');
    setFrom('');
    setTo('');
  }, [id]);

  const payload = () => ({
    customerId: id,
    from: from || undefined,
    to: to || undefined,
  });

  async function loadStatement() {
    const requestId = ++requestRef.current;

    setLoading(true);
    setError('');

    try {
      const result = await call<StatementData>('getStatement', payload());

      if (requestId !== requestRef.current) return;
      setStatement(result);
    } catch (e: any) {
      if (requestId !== requestRef.current) return;
      setError(e.message || 'Could not load the statement.');
    } finally {
      if (requestId === requestRef.current) {
        setLoading(false);
      }
    }
  }

  async function downloadStatement() {
    setPdfLoading(true);
    setError('');

    try {
      const result: any = await call('getStatementPdf', payload());
      downloadPdf(result.base64, result.name);
    } catch (e: any) {
      setError(e.message || 'Could not download the statement.');
    } finally {
      setPdfLoading(false);
    }
  }

  return (
    <section className={`${panel} overflow-hidden`}>
      <div className="border-b border-slate-100 p-4">
        <div>
          <h3 className="font-bold text-slate-900">Account statement</h3>
          <p className="mt-1 text-sm text-slate-500">
            View customer charges, payments and running balance.
          </p>
        </div>

        <div className="mt-4 flex flex-wrap items-end gap-3">
          <label className="min-w-36 flex-1 text-xs font-semibold text-slate-500">
            FROM
            <input
              type="date"
              className={`${input} mt-1`}
              value={from}
              max={to || undefined}
              onChange={e => setFrom(e.target.value)}
            />
          </label>

          <label className="min-w-36 flex-1 text-xs font-semibold text-slate-500">
            TO
            <input
              type="date"
              className={`${input} mt-1`}
              value={to}
              min={from || undefined}
              onChange={e => setTo(e.target.value)}
            />
          </label>

          <button
            type="button"
            className={primary}
            disabled={loading}
            onClick={loadStatement}
          >
            {loading ? 'Loading…' : 'View statement'}
          </button>

          {statement && (
            <button
              type="button"
              className={secondary}
              disabled={pdfLoading}
              onClick={downloadStatement}
            >
              {pdfLoading ? 'Preparing…' : 'Download PDF'}
            </button>
          )}
        </div>
      </div>

      {error && (
        <p role="alert" className="px-4 pt-3 text-sm text-red-600">
          {error}
        </p>
      )}

      {statement && (
        <>
          <div className="grid grid-cols-2 gap-3 p-4 sm:grid-cols-3">
            <div className="rounded-xl bg-slate-50 p-3">
              <p className="text-xs text-slate-500">Opening balance</p>
              <p className="mt-1 font-bold text-slate-800">
                {money(statement.opening)}
              </p>
            </div>

            <div className="rounded-xl bg-sky-50 p-3">
              <p className="text-xs text-sky-700">Closing balance</p>
              <p className="mt-1 font-bold text-sky-800">
                {money(statement.closing)}
              </p>
            </div>

            <div className="col-span-2 rounded-xl bg-slate-50 p-3 sm:col-span-1">
              <p className="text-xs text-slate-500">Transactions</p>
              <p className="mt-1 font-bold text-slate-800">
                {statement.rows?.length || 0}
              </p>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full min-w-[650px] text-left text-sm">
              <thead>
                <tr>
                  <th>Date</th>
                  <th>Description</th>
                  <th className="text-right">Charges</th>
                  <th className="text-right">Payments</th>
                  <th className="text-right">Balance</th>
                </tr>
              </thead>

              <tbody>
                <tr>
                  <td>—</td>
                  <td className="font-medium">Opening balance</td>
                  <td />
                  <td />
                  <td className="text-right font-semibold">
                    {money(statement.opening)}
                  </td>
                </tr>

                {(statement.rows || []).map((row, index) => (
                  <tr key={`${row.date}-${index}`}>
                    <td>{row.date}</td>
                    <td>{row.text}</td>
                    <td className="text-right">
                      {row.debit ? money(row.debit) : '—'}
                    </td>
                    <td className="text-right">
                      {row.credit ? money(row.credit) : '—'}
                    </td>
                    <td className="text-right font-medium">
                      {money(row.balance)}
                    </td>
                  </tr>
                ))}
              </tbody>

              <tfoot>
                <tr className="font-bold">
                  <td colSpan={4}>Closing balance</td>
                  <td className="text-right">{money(statement.closing)}</td>
                </tr>
              </tfoot>
            </table>
          </div>
        </>
      )}
    </section>
  );
}

// ------------------------------------------------------------
// Customer detail and payment collection
// ------------------------------------------------------------

function Detail({
  id,
  admin,
  onChange,
  onStatus,
}: {
  id: string;
  admin: boolean;
  onChange: () => void;
  onStatus: (active: boolean) => void;
}) {
  const [data, setData] = useState<CustomerDetails | null>(null);
  const [methods, setMethods] = useState<Method[]>([]);
  const [payments, setPayments] = useState<PayLine[]>([emptyLine()]);
  const [mode, setMode] = useState<'AUTO' | 'MANUAL'>('AUTO');
  const [allocations, setAllocations] = useState<Record<string, string>>({});
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const requestKey = useRef(crypto.randomUUID());
  const detailRequestRef = useRef(0);

  async function load() {
    const requestId = ++detailRequestRef.current;
    setError('');

    try {
      const result = await call<CustomerDetails>('getCustomer', {
        customerId: id,
      });

      if (requestId !== detailRequestRef.current) return;
      setData(result);
    } catch (e: any) {
      if (requestId !== detailRequestRef.current) return;
      setError(e.message || 'Could not load customer details.');
    } finally {
      if (requestId === detailRequestRef.current) {
        setLoading(false);
      }
    }
  }

  useEffect(() => {
    setData(null);
    setLoading(true);
    setMessage('');
    setError('');
    setAllocations({});
    setMode('AUTO');
    setPayments([emptyLine()]);
    requestKey.current = crypto.randomUUID();

    load();

    call<Method[]>('listPaymentMethods', {})
      .then(result => {
        setMethods(result);
        setPayments([emptyLine(result[0]?.code)]);
      })
      .catch((e: any) =>
        setError(e.message || 'Could not load payment methods.'),
      );

    return () => {
      detailRequestRef.current += 1;
    };
  }, [id]);

  useEffect(() => {
    requestKey.current = crypto.randomUUID();
  }, [payments, mode, allocations]);

  async function receivePayment(e: FormEvent) {
    e.preventDefault();
    setError('');
    setMessage('');

    const prepared = toPayload(payments);

    if (!prepared.ok) {
      setError(prepared.error);
      return;
    }

    if (!prepared.total) {
      setError('Enter the amount received.');
      return;
    }

    const body: any = {
      customerId: id,
      lines: prepared.lines,
      mode,
    };

    if (mode === 'MANUAL') {
      const manual = [];

      for (const [billId, value] of Object.entries(allocations)) {
        if (!value.trim()) continue;

        const amount = parseBdt(value);

        if (amount === null || amount <= 0) {
          setError('Enter a valid amount for each selected invoice.');
          return;
        }

        manual.push({ billId, amount });
      }

      if (!manual.length) {
        setError('Enter an amount against at least one invoice.');
        return;
      }

      body.allocations = manual;
    }

    setSaving(true);

    try {
      const result: any = await call(
        'receivePayment',
        body,
        requestKey.current,
      );

      setMessage(`Payment received successfully: ${money(result.total)}.`);
      setAllocations({});
      setPayments([emptyLine(methods[0]?.code)]);
      requestKey.current = crypto.randomUUID();

      await load();
      onChange();
    } catch (e: any) {
      setError(e.message || 'Payment could not be recorded.');
    } finally {
      setSaving(false);
    }
  }

  async function reversePayment(txnId: string) {
    const reason = await ask(
      'Reason for reversing this receipt (required):',
    );

    if (!reason) return;

    setError('');

    try {
      await call('reverseDocument', { txnId, reason });
      setMessage('Receipt reversed.');
      await load();
      onChange();
    } catch (e: any) {
      setError(e.message || 'Could not reverse this receipt.');
    }
  }

  if (loading) {
    return (
      <div className={`${panel} p-8 text-center text-sm text-slate-500`}>
        <div className="mx-auto mb-3 h-7 w-7 animate-spin rounded-full border-2 border-sky-100 border-t-sky-700" />
        Loading customer account…
      </div>
    );
  }

  if (!data) {
    return (
      <div className={`${panel} p-5`}>
        <p role="alert" className="text-sm text-red-600">
          {error || 'Customer details could not be loaded.'}
        </p>
        <button type="button" className={`${secondary} mt-3`} onClick={load}>
          Try again
        </button>
      </div>
    );
  }

  const customer = data.customer;
  const openBills = data.openBills || [];
  const sales = data.sales || [];
  const receivedPayments = data.payments || [];

  return (
    <div className="space-y-4">
      <section className={`${panel} overflow-hidden`}>
        <div className="bg-gradient-to-br from-sky-900 to-sky-700 p-5 text-white">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <p className="text-xs font-semibold uppercase tracking-widest text-sky-200">
                Customer account
              </p>
              <h2 className="mt-2 text-2xl font-bold text-white">
                {customer.name}
              </h2>
              <p className="mt-1 text-sm text-sky-100">
                {customer.phone || 'No phone number'}
              </p>
            </div>

            <span className="rounded-full bg-white/15 px-3 py-1 text-xs font-semibold text-white">
              {customer.isActive === false ? 'Inactive' : 'Active'}
            </span>
          </div>

          <div className="mt-5 grid grid-cols-2 gap-3">
            <div className="rounded-xl bg-white/10 p-3">
              <p className="text-xs text-sky-100">Outstanding balance</p>
              <p className="mt-1 text-xl font-bold">
                {money(customer.outstanding)}
              </p>
            </div>
            <div className="rounded-xl bg-white/10 p-3">
              <p className="text-xs text-sky-100">Open invoices</p>
              <p className="mt-1 text-xl font-bold">{openBills.length}</p>
            </div>
          </div>
        </div>

        <div className="grid gap-3 p-4 text-sm sm:grid-cols-2">
          <div>
            <p className="text-xs font-semibold uppercase text-slate-400">Address</p>
            <p className="mt-1 text-slate-700">{customer.address || 'Not provided'}</p>
          </div>
          <div>
            <p className="text-xs font-semibold uppercase text-slate-400">Credit terms</p>
            <p className="mt-1 text-slate-700">{customer.creditDays || 0} days</p>
          </div>
        </div>
      </section>

      {!customer.isWalkIn && (
        <PartyEditor kind="customer" id={id} party={customer} onStatus={onStatus} onSaved={() => { void load(); onChange(); }} />
      )}

      {error && (
        <div role="alert" className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700">
          {error}
        </div>
      )}

      {message && (
        <div role="status" className="rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800">
          {message}
        </div>
      )}

      {openBills.length > 0 && (
        <section className={`${panel} overflow-hidden`}>
          <div className="border-b border-slate-100 p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="font-bold text-slate-900">Receive payment</h3>
                <p className="mt-1 text-sm text-slate-500">
                  Record a payment against this customer's outstanding invoices.
                </p>
              </div>
              <span className="rounded-full bg-amber-50 px-3 py-1 text-xs font-semibold text-amber-700">
                {openBills.length} unpaid invoice{openBills.length === 1 ? '' : 's'}
              </span>
            </div>
          </div>

          <form onSubmit={receivePayment} className="space-y-4 p-4">
            <div>
              <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-500">
                Payment method and amount
              </p>
              <PayLines
                methods={methods}
                lines={payments}
                onChange={setPayments}
              />
            </div>

            <div className="rounded-xl bg-slate-50 p-3">
              <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                Payment allocation
              </p>

              <div className="mt-3 grid gap-2 sm:grid-cols-2">
                <button
                  type="button"
                  onClick={() => setMode('AUTO')}
                  className={`rounded-xl border p-3 text-left transition ${
                    mode === 'AUTO'
                      ? 'border-sky-500 bg-sky-50 ring-1 ring-sky-200'
                      : 'border-slate-200 bg-white hover:bg-slate-50'
                  }`}
                >
                  <span className="block text-sm font-bold text-slate-800">
                    Oldest invoice first
                  </span>
                  <span className="mt-1 block text-xs text-slate-500">
                    Automatically allocate the payment.
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => setMode('MANUAL')}
                  className={`rounded-xl border p-3 text-left transition ${
                    mode === 'MANUAL'
                      ? 'border-sky-500 bg-sky-50 ring-1 ring-sky-200'
                      : 'border-slate-200 bg-white hover:bg-slate-50'
                  }`}
                >
                  <span className="block text-sm font-bold text-slate-800">
                    Choose invoices
                  </span>
                  <span className="mt-1 block text-xs text-slate-500">
                    Enter how much to apply to each invoice.
                  </span>
                </button>
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full min-w-[550px] text-left text-sm">
                <thead>
                  <tr>
                    <th>Invoice</th>
                    <th>Date</th>
                    <th>Due date</th>
                    <th className="text-right">Remaining</th>
                    {mode === 'MANUAL' && <th>Pay ৳</th>}
                  </tr>
                </thead>
                <tbody>
                  {openBills.map(bill => (
                    <tr key={bill.billId}>
                      <td className="font-semibold text-slate-800">
                        {bill.invoiceNo}
                        {bill.docType === 'OPENING' && (
                          <span className="ml-1 text-xs font-normal text-slate-400">
                            Opening
                          </span>
                        )}
                      </td>
                      <td>{bill.date}</td>
                      <td>{bill.dueDate || '—'}</td>
                      <td className="text-right font-semibold">
                        {money(bill.open)}
                      </td>
                      {mode === 'MANUAL' && (
                        <td>
                          <input
                            aria-label={`Payment allocation for ${bill.invoiceNo}`}
                            className={`${input} min-w-24`}
                            inputMode="decimal"
                            placeholder="0.00"
                            value={allocations[bill.billId] || ''}
                            onChange={e =>
                              setAllocations(current => ({
                                ...current,
                                [bill.billId]: e.target.value,
                              }))
                            }
                          />
                        </td>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-4">
              <p className="text-xs text-slate-500">
                Review the payment amount and allocation before saving.
              </p>
              <button type="submit" className={primary} disabled={saving}>
                {saving ? 'Saving payment…' : 'Record payment'}
              </button>
            </div>
          </form>
        </section>
      )}

      {openBills.length === 0 && (
        <div className="rounded-2xl border border-emerald-200 bg-emerald-50 p-4">
          <p className="font-semibold text-emerald-800">Account is settled</p>
          <p className="mt-1 text-sm text-emerald-700">
            There are no open invoices for this customer.
          </p>
        </div>
      )}

      <Statement id={id} />

      {!!data.returns?.length && <div><h4 className="font-medium">Returns</h4><ul className="text-sm">{data.returns.slice(0, 8).map((r) => <li key={r.returnId}>{r.date} · {r.returnId} · {bdt(r.total)}{r.status === 'REVERSED' && ' (reversed)'}</li>)}</ul></div>}

      <div className="grid gap-4 xl:grid-cols-2">
        <section className={`${panel} overflow-hidden`}>
          <div className="border-b border-slate-100 p-4">
            <h3 className="font-bold text-slate-900">Recent invoices</h3>
            <p className="mt-1 text-sm text-slate-500">
              Latest sales linked to this customer.
            </p>
          </div>

          {sales.length ? (
            <div className="divide-y divide-slate-100">
              {sales.slice(0, 8).map(sale => (
                <div key={sale.saleId} className="flex items-center justify-between gap-3 p-4">
                  <div>
                    <p className="text-sm font-semibold text-slate-800">
                      {sale.invoiceNo}
                    </p>
                    <p className="mt-1 text-xs text-slate-500">{sale.date}</p>
                  </div>
                  <div className="text-right">
                    <p className="text-sm font-bold text-slate-800">
                      {money(sale.total)}
                    </p>
                    {sale.due > 0 && (
                      <p className="mt-1 text-xs font-medium text-amber-700">
                        Due {money(sale.due)}
                      </p>
                    )}
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="p-4">
              <p className="text-sm text-slate-500">No recent invoices.</p>
            </div>
          )}
        </section>

        <section className={`${panel} overflow-hidden`}>
          <div className="border-b border-slate-100 p-4">
            <h3 className="font-bold text-slate-900">Payment history</h3>
            <p className="mt-1 text-sm text-slate-500">
              Receipts recorded for this customer.
            </p>
          </div>

          {receivedPayments.length ? (
            <div className="divide-y divide-slate-100">
              {receivedPayments.slice(0, 8).map(payment => (
                <div key={payment.paymentId} className="flex items-center justify-between gap-3 p-4">
                  <div>
                    <p className="text-sm font-semibold text-slate-800">
                      {money(payment.total)}
                    </p>
                    <p className="mt-1 text-xs text-slate-500">
                      {payment.date}
                      {payment.initial ? ' · At sale' : ''}
                    </p>
                  </div>

                  {admin && !payment.initial && (
                    <button
                      type="button"
                      className="rounded-lg border border-red-200 px-3 py-1.5 text-xs font-semibold text-red-700 hover:bg-red-50"
                      onClick={() => reversePayment(payment.txnId)}
                    >
                      Reverse
                    </button>
                  )}
                </div>
              ))}
            </div>
          ) : (
            <div className="p-4">
              <p className="text-sm text-slate-500">No payment history yet.</p>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}

// ------------------------------------------------------------
// Customers page
// ------------------------------------------------------------

export default function Customers() {
  const [searchParams] = useSearchParams();
  const admin = useAuth().user?.role === 'ADMIN';

  const [customers, setCustomers] = useState<Customer[]>([]);
  const [search, setSearch] = useState('');
  const [showDisabled, setShowDisabled] = useState(false);
  const [selectedId, setSelectedId] = useState(searchParams.get('id') || '');
  const [showForm, setShowForm] = useState(searchParams.has('new'));
  const [drawerOpen, setDrawerOpen] = useState(Boolean(searchParams.get('id')));
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const listRequestRef = useRef(0);
  const closeButtonRef = useRef<HTMLButtonElement>(null);
  const previousFocusRef = useRef<HTMLElement | null>(null);

  const [form, setForm] = useState({
    name: '',
    phone: '',
    address: '',
    days: '',
  });

  async function loadCustomers() {
    const requestId = ++listRequestRef.current;

    setError('');
    setLoading(true);

    try {
      const result = await call<Customer[]>('listCustomers', { search, includeInactive: showDisabled });

      if (requestId !== listRequestRef.current) return;

      setCustomers(result || []);
    } catch (e: any) {
      if (requestId !== listRequestRef.current) return;
      setError(e.message || 'Could not load customers.');
    } finally {
      if (requestId === listRequestRef.current) {
        setLoading(false);
      }
    }
  }

  useEffect(() => {
    loadCustomers();

    return () => {
      listRequestRef.current += 1;
    };
  }, [search, showDisabled]);

  useEffect(() => {
    if (!drawerOpen) return;

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        closeDrawer();
      }

      if (event.key === 'Tab') {
        const drawer = document.getElementById('customer-detail-drawer');
        if (!drawer) return;

        const focusable = drawer.querySelectorAll<HTMLElement>(
          'button:not(:disabled), a[href], input:not(:disabled), select:not(:disabled), textarea:not(:disabled), [tabindex]:not([tabindex="-1"])',
        );

        if (!focusable.length) return;

        const first = focusable[0];
        const last = focusable[focusable.length - 1];

        if (event.shiftKey && document.activeElement === first) {
          event.preventDefault();
          last.focus();
        } else if (
          !event.shiftKey &&
          document.activeElement === last
        ) {
          event.preventDefault();
          first.focus();
        }
      }
    };

    document.addEventListener('keydown', handleKeyDown);

    requestAnimationFrame(() => {
      closeButtonRef.current?.focus();
    });

    return () => {
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [drawerOpen]);

  const stats = useMemo(() => {
    const total = customers.length;
    const owing = customers.filter(c => c.outstanding > 0);
    const balance = customers.reduce(
      (sum, customer) => sum + (customer.outstanding || 0),
      0,
    );

    return {
      total,
      owing: owing.length,
      balance,
      settled: total - owing.length,
    };
  }, [customers]);

  async function addCustomer(e: FormEvent) {
    e.preventDefault();
    setError('');

    try {
      const result: any = await call('createCustomer', {
        name: form.name.trim(),
        phone: form.phone.trim(),
        address: form.address.trim(),
        ...(form.days.trim()
          ? { creditDays: Number(form.days) }
          : {}),
      });

      setForm({ name: '', phone: '', address: '', days: '' });
      setShowForm(false);

      await loadCustomers();

      if (result.customerId) {
        setSelectedId(result.customerId);
        setDrawerOpen(true);
      }
    } catch (e: any) {
      setError(e.message || 'Could not create customer.');
    }
  }

  function updateForm(field: keyof typeof form, value: string) {
    setForm(current => ({ ...current, [field]: value }));
  }

  function openCustomer(customerId: string) {
    previousFocusRef.current =
      document.activeElement instanceof HTMLElement
        ? document.activeElement
        : null;

    setSelectedId(customerId);
    setDrawerOpen(true);
  }

  function closeDrawer() {
    setDrawerOpen(false);

    requestAnimationFrame(() => {
      previousFocusRef.current?.focus();
      previousFocusRef.current = null;
    });
  }

  const selectedCustomer = customers.find(
    customer => customer.customerId === selectedId,
  );

  return (
    <div className="space-y-6 pb-8">
      {/* Page heading */}
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <p className="text-xs font-bold uppercase tracking-[0.18em] text-sky-600">
            Customer management
          </p>
          <h1 className="mt-1 text-2xl font-bold tracking-tight text-slate-900">
            Customers
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Manage customer accounts, outstanding balances and payments.
          </p>
        </div>

        <button
          type="button"
          className={primary}
          onClick={() => setShowForm(value => !value)}
        >
          {showForm ? 'Close form' : '+ Add customer'}
        </button>
      </div>

      {error && (
        <div
          role="alert"
          className="flex items-start justify-between gap-3 rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700"
        >
          <span>{error}</span>
          <button
            type="button"
            onClick={() => setError('')}
            aria-label="Dismiss error"
          >
            ×
          </button>
        </div>
      )}

      {/* Customer metrics */}
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Metric
          label="Customers found"
          value={String(stats.total)}
          detail="Directory"
          tone="blue"
        />
        <Metric
          label="With outstanding"
          value={String(stats.owing)}
          detail="Owing"
          tone="amber"
        />
        <Metric
          label="Total outstanding"
          value={money(stats.balance)}
          detail="Receivable"
          tone="blue"
        />
        <Metric
          label="Settled accounts"
          value={String(stats.settled)}
          detail="Clear"
          tone="green"
        />
      </div>

      {/* Add customer form */}
      {showForm && (
        <section className={`${panel} overflow-hidden`}>
          <div className="flex items-center justify-between border-b border-slate-100 p-4">
            <div>
              <h3 className="font-bold text-slate-900">Add a new customer</h3>
              <p className="mt-1 text-sm text-slate-500">
                Enter the customer's basic information.
              </p>
            </div>
            <span className="rounded-lg bg-sky-50 px-3 py-1 text-xs font-semibold text-sky-700">
              New account
            </span>
          </div>

          <form onSubmit={addCustomer} className="grid gap-4 p-4 sm:grid-cols-2">
            <label className="text-sm font-semibold text-slate-600">
              Customer name *
              <input
                className={`${input} mt-1`}
                value={form.name}
                onChange={e => updateForm('name', e.target.value)}
                placeholder="Enter full name"
                required
              />
            </label>

            <label className="text-sm font-semibold text-slate-600">
              Phone number
              <input
                className={`${input} mt-1`}
                value={form.phone}
                onChange={e => updateForm('phone', e.target.value)}
                placeholder="01XXXXXXXXX"
              />
            </label>

            <label className="text-sm font-semibold text-slate-600">
              Address
              <input
                className={`${input} mt-1`}
                value={form.address}
                onChange={e => updateForm('address', e.target.value)}
                placeholder="Customer address"
              />
            </label>

            <label className="text-sm font-semibold text-slate-600">
              Credit days
              <input
                className={`${input} mt-1`}
                type="number"
                min="0"
                step="1"
                value={form.days}
                onChange={e => updateForm('days', e.target.value)}
                placeholder="e.g. 30"
              />
            </label>

            <div className="flex flex-wrap justify-end gap-2 border-t border-slate-100 pt-4 sm:col-span-2">
              <button
                type="button"
                className={secondary}
                onClick={() => setShowForm(false)}
              >
                Cancel
              </button>
              <button type="submit" className={primary}>
                Save customer
              </button>
            </div>
          </form>
        </section>
      )}

      {/* Customer directory */}
      <section className={`${panel} overflow-hidden`}>
        <div className="flex flex-col justify-between gap-3 border-b border-slate-100 p-4 sm:flex-row sm:items-center">
          <div>
            <h3 className="font-bold text-slate-900">Customer directory</h3>
            <p className="mt-1 text-sm text-slate-500">
              Search and open a customer account to view its full details.
            </p>
          </div>

          <span className="w-fit rounded-full bg-slate-100 px-3 py-1 text-xs font-semibold text-slate-600">
            {customers.length} results
          </span>
        </div>

        <div className="border-b border-slate-100 p-4">
          <label
            htmlFor="customer-search"
            className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-slate-500"
          >
            Search customers
          </label>

          <div className="relative">
            <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400">
              ⌕
            </span>
            <input
              id="customer-search"
              aria-label="Search customers by name or phone"
              className={`${input} pl-9`}
              placeholder="Search by customer name or phone number…"
              value={search}
              onChange={e => setSearch(e.target.value)}
            />
          </div>

          <label className="mt-3 flex items-center gap-2 text-sm text-slate-600">
            <input type="checkbox" checked={showDisabled} onChange={e => setShowDisabled(e.target.checked)} />
            Show disabled customers
          </label>
        </div>

        {loading ? (
          <div className="flex flex-col items-center justify-center gap-3 px-4 py-14">
            <div className="h-8 w-8 animate-spin rounded-full border-2 border-sky-100 border-t-sky-700" />
            <p className="text-sm text-slate-500">Loading customers…</p>
          </div>
        ) : customers.length === 0 ? (
          <div className="p-4">
            <EmptyState
              title="No customers found"
              detail={
                search
                  ? 'Try a different search.'
                  : 'Add your first customer to get started.'
              }
            />
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[680px] text-left text-sm">
              <thead>
                <tr>
                  <th>Customer</th>
                  <th>Phone</th>
                  <th>Account status</th>
                  <th className="text-right">Outstanding</th>
                  <th className="text-right">Account</th>
                </tr>
              </thead>

              <tbody>
                {customers.map(customer => (
                  <tr key={customer.customerId}>
                    <td>
                      <div className="flex items-center gap-3">
                        <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-sky-50 text-sm font-bold text-sky-800">
                          {customer.name?.trim()?.charAt(0)?.toUpperCase() || '?'}
                        </span>
                        <div className="min-w-0">
                          <p className="truncate font-semibold text-slate-800">
                            {customer.name}
                          </p>
                          <p className="mt-0.5 text-xs text-slate-400">
                            {customer.customerId}
                          </p>
                        </div>
                      </div>
                    </td>

                    <td className="whitespace-nowrap text-slate-600">
                      {customer.phone || '—'}
                    </td>

                    <td>
                      <span
                        className={`rounded-full px-2.5 py-1 text-xs font-semibold ${
                          customer.isActive === false
                            ? 'bg-slate-100 text-slate-600'
                            : 'bg-emerald-50 text-emerald-700'
                        }`}
                      >
                        {customer.isActive === false ? 'Inactive' : 'Active'}
                      </span>
                    </td>

                    <td className="whitespace-nowrap text-right font-semibold tabular-nums">
                      <span
                        className={
                          customer.outstanding > 0
                            ? 'text-amber-700'
                            : 'text-emerald-700'
                        }
                      >
                        {money(customer.outstanding)}
                      </span>
                    </td>

                    <td className="text-right">
                      <button
                        type="button"
                        className="rounded-lg border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-700 transition hover:border-sky-300 hover:bg-sky-50 hover:text-sky-800"
                        onClick={() => openCustomer(customer.customerId)}
                      >
                        View account →
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Customer account drawer */}
      {drawerOpen && selectedId && (
        <div
          className="fixed inset-0 z-[100] flex justify-end bg-slate-950/40 backdrop-blur-[2px]"
          onMouseDown={event => {
            if (event.target === event.currentTarget) {
              closeDrawer();
            }
          }}
        >
          <aside
            id="customer-detail-drawer"
            role="dialog"
            aria-modal="true"
            aria-labelledby="customer-drawer-title"
            className="flex h-full w-full max-w-4xl flex-col overflow-hidden bg-slate-50 shadow-2xl"
          >
            <div className="flex shrink-0 items-center justify-between gap-3 border-b border-slate-200 bg-white px-5 py-4">
              <div className="min-w-0">
                <p className="text-xs font-semibold uppercase tracking-wider text-sky-700">
                  Customer workspace
                </p>
                <h2
                  id="customer-drawer-title"
                  className="mt-1 truncate text-lg font-bold text-slate-900"
                >
                  {selectedCustomer?.name || 'Customer account'}
                </h2>
                <p className="mt-0.5 text-xs text-slate-500">
                  Account details, receivables, payments and statements
                </p>
              </div>

              <button
                ref={closeButtonRef}
                type="button"
                onClick={closeDrawer}
                aria-label="Close customer account"
                className="grid h-10 w-10 shrink-0 place-items-center rounded-lg text-2xl text-slate-500 transition hover:bg-slate-100 hover:text-slate-900"
              >
                ×
              </button>
            </div>

            <div className="min-h-0 flex-1 overflow-y-auto p-3 sm:p-5">
              {selectedCustomer ? (
                <Detail
                  key={selectedId}
                  id={selectedId}
                  admin={admin}
                  onChange={loadCustomers}
                  onStatus={active => { if (!active) setShowDisabled(true); }}
                />
              ) : (
                <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-800">
                  This customer is not in the current search results. Clear the search or refresh the directory.
                </div>
              )}
            </div>
          </aside>
        </div>
      )}
    </div>
  );
}
