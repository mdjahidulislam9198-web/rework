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
import { bdt, parseBdt } from '../lib/money';
import { downloadPdf } from '../lib/pdf';
import PartyEditor from '../components/PartyEditor';
import PayLines, {
  emptyLine,
  toPayload,
  type Method,
  type PayLine,
} from '../components/PayLines';

// ============================================================
// Types
// ============================================================

type Vendor = {
  vendorId: string;
  name: string;
  phone?: string;
  address?: string;
  termsDays: number;
  outstanding: number;
  notes?: string;
  isActive?: boolean;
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

type Purchase = {
  purchaseId: string;
  invoiceNo: string;
  date: string;
  total: number;
  due: number;
};

type Payment = {
  paymentId: string;
  txnId: string;
  date: string;
  total: number;
  initial?: boolean;
};

type VendorDetails = {
  vendor: Vendor;
  returns?: { returnId: string; date: string; total: number; status: string }[];
  openBills: Bill[];
  purchases: Purchase[];
  payments: Payment[];
};

type StatementRow = {
  date?: string;
  text?: string;
  debit?: number;
  credit?: number;
  balance?: number;
};

type VendorStatement = {
  opening: number;
  closing: number;
  rows: StatementRow[];
};

// ============================================================
// Helpers
// ============================================================

const input =
  'w-full rounded-lg border border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-900 outline-none transition placeholder:text-slate-400 focus:border-sky-500 focus:ring-2 focus:ring-sky-100';

const primary =
  'inline-flex items-center justify-center rounded-lg bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-40';

const secondary =
  'inline-flex items-center justify-center rounded-lg border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40';

const panel = 'rounded-xl border border-slate-200 bg-white';

function newRequestKey() {
  if (typeof crypto !== 'undefined' && crypto.randomUUID) {
    return crypto.randomUUID();
  }

  return `${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

function errorText(error: unknown, fallback: string) {
  return error instanceof Error && error.message
    ? error.message
    : fallback;
}

function safeArray<T>(value: unknown): T[] {
  return Array.isArray(value) ? value as T[] : [];
}

function ErrorMessage({ children }: { children: string }) {
  return (
    <div
      role="alert"
      className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800"
    >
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
    <div className="px-5 py-12 text-center">
      <div className="text-3xl">{icon}</div>
      <h4 className="mt-3 text-sm font-bold text-slate-800">{title}</h4>
      <p className="mx-auto mt-1 max-w-sm text-xs leading-5 text-slate-500">
        {description}
      </p>
    </div>
  );
}

function Metric({
  label,
  value,
  note,
  tone = 'slate',
}: {
  label: string;
  value: string;
  note: string;
  tone?: 'slate' | 'amber' | 'green';
}) {
  const styles = {
    slate: 'border-slate-200 bg-white',
    amber: 'border-amber-200 bg-amber-50/60',
    green: 'border-emerald-200 bg-emerald-50/60',
  };

  return (
    <div className={`rounded-xl border p-4 ${styles[tone]}`}>
      <p className="text-xs font-semibold text-slate-500">{label}</p>
      <p className="mt-2 break-words text-2xl font-bold tracking-tight text-slate-900">
        {value}
      </p>
      <p className="mt-1 text-xs text-slate-500">{note}</p>
    </div>
  );
}

// ============================================================
// Vendor statement
// ============================================================

function Statement({ id }: { id: string }) {
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [statement, setStatement] = useState<VendorStatement | null>(null);
  const [err, setErr] = useState('');
  const [loading, setLoading] = useState(false);
  const [pdfBusy, setPdfBusy] = useState(false);

  const requestRef = useRef(0);

  useEffect(() => {
    requestRef.current += 1;
    setStatement(null);
    setErr('');
    setFrom('');
    setTo('');
    setLoading(false);
    setPdfBusy(false);
  }, [id]);

  const body = () => ({
    vendorId: id,
    from: from || undefined,
    to: to || undefined,
  });

  async function showStatement() {
    if (from && to && from > to) {
      setErr('The start date cannot be after the end date.');
      return;
    }

    const requestId = ++requestRef.current;

    setErr('');
    setLoading(true);

    try {
      const result: any = await call('getVendorStatement', body());

      if (requestId !== requestRef.current) return;

      if (!result || typeof result !== 'object') {
        throw new Error('The server returned an invalid vendor statement.');
      }

      setStatement({
        opening: Number(result.opening) || 0,
        closing: Number(result.closing) || 0,
        rows: safeArray<StatementRow>(result.rows),
      });
    } catch (error) {
      if (requestId === requestRef.current) {
        setErr(errorText(error, 'Could not load the statement.'));
      }
    } finally {
      if (requestId === requestRef.current) {
        setLoading(false);
      }
    }
  }

  async function exportPdf() {
    setErr('');
    setPdfBusy(true);

    try {
      const result: any = await call('getVendorStatementPdf', body());

      if (
        !result ||
        typeof result.base64 !== 'string' ||
        !result.base64.trim()
      ) {
        throw new Error('The server did not return a valid PDF file.');
      }

      downloadPdf(
        result.base64,
        typeof result.name === 'string' && result.name.trim()
          ? result.name
          : 'vendor-statement.pdf',
      );
    } catch (error) {
      setErr(errorText(error, 'Could not prepare the PDF.'));
    } finally {
      setPdfBusy(false);
    }
  }

  const invalidRange = Boolean(from && to && from > to);

  return (
    <section className={`${panel} overflow-hidden`}>
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 px-5 py-4">
        <div>
          <p className="text-[11px] font-bold uppercase tracking-widest text-sky-700">
            Account history
          </p>
          <h3 className="mt-1 font-bold text-slate-900">
            Vendor statement
          </h3>
          <p className="mt-1 text-xs text-slate-500">
            Review the supplier ledger for a selected period.
          </p>
        </div>

        {statement && (
          <button
            type="button"
            className={secondary}
            disabled={pdfBusy}
            onClick={exportPdf}
          >
            {pdfBusy ? 'Preparing PDF…' : '↓ Download PDF'}
          </button>
        )}
      </div>

      <div className="grid gap-3 p-5 sm:grid-cols-[1fr_1fr_auto] sm:items-end">
        <label className="text-xs font-semibold text-slate-600">
          From date
          <input
            type="date"
            className={`${input} mt-1.5`}
            value={from}
            max={to || undefined}
            onChange={(e) => setFrom(e.target.value)}
          />
        </label>

        <label className="text-xs font-semibold text-slate-600">
          To date
          <input
            type="date"
            className={`${input} mt-1.5`}
            value={to}
            min={from || undefined}
            onChange={(e) => setTo(e.target.value)}
          />
        </label>

        <button
          type="button"
          className={primary}
          disabled={loading || invalidRange}
          onClick={showStatement}
        >
          {loading ? 'Loading…' : 'Generate statement'}
        </button>
      </div>

      {invalidRange && (
        <p className="px-5 pb-3 text-xs text-red-700">
          The start date cannot be after the end date.
        </p>
      )}

      {err && (
        <div className="px-5 pb-4">
          <ErrorMessage>{err}</ErrorMessage>
        </div>
      )}

      {loading && !statement && (
        <p className="px-5 pb-5 text-sm text-slate-500">
          Loading statement…
        </p>
      )}

      {statement && (
        <div className="border-t border-slate-100">
          <div className="grid grid-cols-2 gap-3 p-5 sm:grid-cols-3">
            <div className="rounded-lg bg-slate-50 p-3">
              <p className="text-xs text-slate-500">Opening balance</p>
              <p className="mt-1 font-bold text-slate-900">
                {bdt(statement.opening)}
              </p>
            </div>

            <div className="rounded-lg bg-sky-50 p-3">
              <p className="text-xs text-sky-700">Closing balance</p>
              <p className="mt-1 font-bold text-slate-900">
                {bdt(statement.closing)}
              </p>
            </div>

            <div className="col-span-2 flex items-center text-xs text-slate-500 sm:col-span-1 sm:justify-end">
              {statement.rows.length} ledger entries
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full min-w-[620px] text-left text-sm">
              <thead className="bg-slate-50 text-[11px] uppercase tracking-wider text-slate-500">
                <tr>
                  <th className="px-4 py-3">Date</th>
                  <th className="px-4 py-3">Description</th>
                  <th className="px-4 py-3 text-right">Bills</th>
                  <th className="px-4 py-3 text-right">Paid</th>
                  <th className="px-4 py-3 text-right">Balance</th>
                </tr>
              </thead>

              <tbody className="divide-y divide-slate-100">
                <tr className="bg-slate-50/60 italic">
                  <td className="px-4 py-3" />
                  <td className="px-4 py-3">Opening balance</td>
                  <td />
                  <td />
                  <td className="px-4 py-3 text-right font-semibold">
                    {bdt(statement.opening)}
                  </td>
                </tr>

                {statement.rows.map((row, index) => (
                  <tr key={`${row.date || 'row'}-${index}`}>
                    <td className="whitespace-nowrap px-4 py-3">
                      {row.date || '—'}
                    </td>
                    <td className="px-4 py-3">
                      {row.text || '—'}
                    </td>
                    <td className="px-4 py-3 text-right tabular-nums">
                      {row.debit ? bdt(row.debit) : '—'}
                    </td>
                    <td className="px-4 py-3 text-right tabular-nums">
                      {row.credit ? bdt(row.credit) : '—'}
                    </td>
                    <td className="px-4 py-3 text-right font-medium tabular-nums">
                      {bdt(Number(row.balance) || 0)}
                    </td>
                  </tr>
                ))}
              </tbody>

              <tfoot>
                <tr className="border-t border-slate-200 font-bold">
                  <td className="px-4 py-3" colSpan={4}>
                    Closing balance — We owe
                  </td>
                  <td className="px-4 py-3 text-right">
                    {bdt(statement.closing)}
                  </td>
                </tr>
              </tfoot>
            </table>
          </div>
        </div>
      )}
    </section>
  );
}

// ============================================================
// Vendor account workspace
// ============================================================

function VendorAccount({
  id,
  onChange,
  onStatus,
}: {
  id: string;
  onChange: () => void;
  onStatus: (active: boolean) => void;
}) {
  const [data, setData] = useState<VendorDetails | null>(null);
  const [methods, setMethods] = useState<Method[]>([]);
  const [pays, setPays] = useState<PayLine[]>([emptyLine()]);
  const [mode, setMode] = useState<'AUTO' | 'MANUAL'>('AUTO');
  const [alloc, setAlloc] = useState<Record<string, string>>({});
  const [err, setErr] = useState('');
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const [reversingId, setReversingId] = useState('');

  const requestRef = useRef(0);
  const saveLockRef = useRef(false);
  const key = useRef(newRequestKey());

  async function load() {
    const requestId = ++requestRef.current;

    setErr('');

    try {
      const result: any = await call('getVendor', {
        vendorId: id,
      });

      if (requestId !== requestRef.current) return;

      if (!result || !result.vendor) {
        throw new Error('The server returned an invalid vendor account.');
      }

      setData({
        vendor: result.vendor,
        openBills: safeArray<Bill>(result.openBills),
        purchases: safeArray<Purchase>(result.purchases),
        payments: safeArray<Payment>(result.payments),
        returns: safeArray<{ returnId: string; date: string; total: number; status: string }>(result.returns),
      });
    } catch (error) {
      if (requestId === requestRef.current) {
        setErr(errorText(error, 'Could not load vendor account.'));
      }
    }
  }

  useEffect(() => {
    let active = true;

    requestRef.current += 1;
    setData(null);
    setErr('');
    setMessage('');
    setAlloc({});
    setMode('AUTO');
    setPays([emptyLine()]);
    setMethods([]);
    setBusy(false);
    key.current = newRequestKey();

    void load();

    call<Method[]>('listPaymentMethods', {})
      .then((result) => {
        if (!active) return;

        const available = safeArray<Method>(result).filter(
          (method) => method && method.code && method.label,
        );

        setMethods(available);

        if (available.length) {
          key.current = newRequestKey();
          setPays([emptyLine(available[0].code)]);
        }
      })
      .catch(() => {
        if (active) {
          setMethods([]);
        }
      });

    return () => {
      active = false;
      requestRef.current += 1;
    };
  }, [id]);

  function updatePays(next: PayLine[]) {
    key.current = newRequestKey();
    setPays(next);
  }

  function updateMode(next: 'AUTO' | 'MANUAL') {
    key.current = newRequestKey();
    setMode(next);
  }

  function updateAlloc(
    updater: (current: Record<string, string>) => Record<string, string>,
  ) {
    key.current = newRequestKey();
    setAlloc(updater);
  }

  async function payNow(e: FormEvent) {
    e.preventDefault();

    if (saveLockRef.current || busy) return;

    setErr('');
    setMessage('');

    if (!data) {
      setErr('Vendor account is not loaded yet.');
      return;
    }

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
      const allocations: { billId: string; amount: number }[] = [];
      let allocationTotal = 0;

      for (const [billId, value] of Object.entries(alloc)) {
        if (!value.trim()) continue;

        const amount = parseBdt(value);

        if (amount === null || amount <= 0) {
          setErr('Each manual bill allocation must be a valid positive amount.');
          return;
        }

        const bill = data.openBills.find(
          (item) => item.billId === billId,
        );

        if (!bill) {
          setErr('An allocated bill could not be found. Refresh the vendor account.');
          return;
        }

        if (amount > bill.open) {
          setErr(
            `Allocation cannot exceed the outstanding amount for ${bill.invoiceNo}.`,
          );
          return;
        }

        allocations.push({ billId, amount });
        allocationTotal += amount;
      }

      if (!allocations.length) {
        setErr('Enter an amount for at least one bill.');
        return;
      }

      if (allocationTotal !== pp.total) {
        setErr('The manual allocation total must equal the payment amount.');
        return;
      }

      body.allocations = allocations;
    }

    saveLockRef.current = true;
    setBusy(true);

    try {
      const result: any = await call(
        'payVendor',
        body,
        key.current,
      );

      setMessage(
        `Payment recorded: ${bdt(Number(result?.total) || pp.total)}${
          result?.paymentId ? ` (${result.paymentId})` : ''
        }.`,
      );

      setAlloc({});
      setPays([emptyLine(methods[0]?.code)]);
      key.current = newRequestKey();

      await load();
      onChange();
    } catch (error) {
      setErr(
        errorText(
          error,
          'Payment could not be recorded. If the connection failed, check the payment history before retrying.',
        ),
      );
    } finally {
      saveLockRef.current = false;
      setBusy(false);
    }
  }

  async function reversePayment(txnId: string) {
    if (reversingId || !txnId) return;

    const reason = await ask(
      'Reason for reversing this payment (required):',
    );

    if (!reason) return;

    setErr('');
    setMessage('');
    setReversingId(txnId);

    try {
      await call('reverseDocument', {
        txnId,
        reason,
      });

      setMessage('Payment reversal recorded.');

      await load();
      onChange();
    } catch (error) {
      setErr(errorText(error, 'Could not reverse payment.'));
    } finally {
      setReversingId('');
    }
  }

  if (!data) {
    return (
      <section className={`${panel} p-6`}>
        {err ? (
          <>
            <ErrorMessage>{err}</ErrorMessage>
            <button
              type="button"
              className={`${secondary} mt-3`}
              onClick={() => void load()}
            >
              Retry loading account
            </button>
          </>
        ) : (
          <p className="py-10 text-center text-sm text-slate-500">
            Loading supplier account…
          </p>
        )}
      </section>
    );
  }

  const vendor = data.vendor;
  const outstanding = Number(vendor.outstanding) || 0;

  const totalOpenBills = data.openBills.reduce(
    (sum, bill) => sum + (Number(bill.open) || 0),
    0,
  );

  return (
    <div className="min-w-0 space-y-4">
      {/* Vendor profile */}
      <section className="overflow-hidden rounded-xl border border-slate-800 bg-slate-950 text-white">
        <div className="flex flex-wrap items-start justify-between gap-4 p-5">
          <div className="min-w-0">
            <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-sky-300">
              Supplier account
            </p>

            <h3 className="mt-2 break-words text-2xl font-bold">
              {vendor.name}
            </h3>

            <p className="mt-2 text-sm text-slate-300">
              {vendor.phone || 'No phone number'}
            </p>

            {vendor.address && (
              <p className="mt-1 text-xs text-slate-400">
                {vendor.address}
              </p>
            )}
          </div>

          <div className="rounded-lg border border-white/10 bg-white/5 px-4 py-3">
            <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
              Payment terms
            </p>
            <p className="mt-1 text-xl font-bold">
              {Number(vendor.termsDays) || 0} days
            </p>
          </div>
        </div>

        <div className="grid grid-cols-2 border-t border-white/10 sm:grid-cols-3">
          <div className="p-4">
            <p className="text-xs text-slate-400">Outstanding</p>
            <p className="mt-1 text-xl font-bold text-amber-300">
              {bdt(outstanding)}
            </p>
          </div>

          <div className="border-l border-white/10 p-4">
            <p className="text-xs text-slate-400">Open bills</p>
            <p className="mt-1 text-xl font-bold">
              {data.openBills.length}
            </p>
          </div>

          <div className="col-span-2 border-t border-white/10 p-4 sm:col-span-1 sm:border-l sm:border-t-0">
            <p className="text-xs text-slate-400">Open bill value</p>
            <p className="mt-1 text-xl font-bold">
              {bdt(totalOpenBills)}
            </p>
          </div>
        </div>
      </section>

      <PartyEditor kind="vendor" id={id} party={vendor} onStatus={onStatus} onSaved={() => { void load(); onChange(); }} />

      {err && <ErrorMessage>{err}</ErrorMessage>}

      {message && (
        <div
          role="status"
          className="rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800"
        >
          {message}
        </div>
      )}

      {/* Outstanding bills */}
      <section className={`${panel} overflow-hidden`}>
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 px-5 py-4">
          <div>
            <p className="text-[11px] font-bold uppercase tracking-widest text-amber-700">
              Accounts payable
            </p>
            <h4 className="mt-1 font-bold text-slate-900">
              Outstanding bills
            </h4>
          </div>

          <span className="rounded-md bg-amber-50 px-3 py-1.5 text-xs font-bold text-amber-800">
            {data.openBills.length} open
          </span>
        </div>

        {!data.openBills.length ? (
          <EmptyState
            title="No outstanding bills"
            description="This supplier currently has no open bills to pay."
            icon="✓"
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[580px] text-left text-sm">
              <thead className="bg-slate-50 text-[11px] uppercase tracking-wider text-slate-500">
                <tr>
                  <th className="px-4 py-3">Bill reference</th>
                  <th className="px-4 py-3">Bill date</th>
                  <th className="px-4 py-3">Due date</th>
                  <th className="px-4 py-3 text-right">Bill total</th>
                  <th className="px-4 py-3 text-right">Remaining</th>
                </tr>
              </thead>

              <tbody className="divide-y divide-slate-100">
                {data.openBills.map((bill) => (
                  <tr key={bill.billId}>
                    <td className="px-4 py-3 font-semibold text-slate-800">
                      {bill.invoiceNo}

                      {bill.docType === 'OPENING' && (
                        <span className="ml-1 text-[10px] font-normal text-slate-400">
                          Opening
                        </span>
                      )}
                    </td>

                    <td className="whitespace-nowrap px-4 py-3 text-slate-600">
                      {bill.date}
                    </td>

                    <td className="whitespace-nowrap px-4 py-3 text-slate-600">
                      {bill.dueDate || '—'}
                    </td>

                    <td className="px-4 py-3 text-right tabular-nums">
                      {bdt(bill.total)}
                    </td>

                    <td className="px-4 py-3 text-right font-bold tabular-nums text-amber-800">
                      {bdt(bill.open)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Payment workspace */}
      {!!data.openBills.length && (
        <form
          onSubmit={payNow}
          className={`${panel} overflow-hidden`}
        >
          <div className="border-b border-slate-100 px-5 py-4">
            <p className="text-[11px] font-bold uppercase tracking-widest text-sky-700">
              Payment workspace
            </p>
            <h4 className="mt-1 font-bold text-slate-900">
              Make a supplier payment
            </h4>
            <p className="mt-1 text-xs text-slate-500">
              Choose payment methods and decide how the payment should be allocated.
            </p>
          </div>

          <div className="space-y-5 p-5">
            <div>
              <p className="mb-3 text-xs font-bold uppercase tracking-wider text-slate-500">
                Payment methods
              </p>

              <PayLines
                methods={methods}
                lines={pays}
                onChange={updatePays}
              />
            </div>

            <div>
              <p className="mb-3 text-xs font-bold uppercase tracking-wider text-slate-500">
                Allocation method
              </p>

              <div className="grid gap-3 sm:grid-cols-2">
                <label
                  className={
                    'flex cursor-pointer gap-3 rounded-lg border p-3 transition ' +
                    (mode === 'AUTO'
                      ? 'border-sky-300 bg-sky-50'
                      : 'border-slate-200')
                  }
                >
                  <input
                    type="radio"
                    name="vendor-allocation"
                    checked={mode === 'AUTO'}
                    onChange={() => updateMode('AUTO')}
                    className="mt-1 accent-sky-700"
                  />

                  <span>
                    <span className="block text-sm font-bold text-slate-800">
                      Oldest bill first
                    </span>
                    <span className="mt-1 block text-xs leading-5 text-slate-500">
                      Automatically apply payment to the oldest outstanding bills.
                    </span>
                  </span>
                </label>

                <label
                  className={
                    'flex cursor-pointer gap-3 rounded-lg border p-3 transition ' +
                    (mode === 'MANUAL'
                      ? 'border-sky-300 bg-sky-50'
                      : 'border-slate-200')
                  }
                >
                  <input
                    type="radio"
                    name="vendor-allocation"
                    checked={mode === 'MANUAL'}
                    onChange={() => updateMode('MANUAL')}
                    className="mt-1 accent-sky-700"
                  />

                  <span>
                    <span className="block text-sm font-bold text-slate-800">
                      Manual allocation
                    </span>
                    <span className="mt-1 block text-xs leading-5 text-slate-500">
                      Choose which outstanding bills receive the payment.
                    </span>
                  </span>
                </label>
              </div>
            </div>

            {mode === 'MANUAL' && (
              <div className="rounded-lg border border-slate-200 p-4">
                <p className="mb-3 text-sm font-bold text-slate-800">
                  Enter allocation amounts
                </p>

                <div className="space-y-2">
                  {data.openBills.map((bill) => (
                    <label
                      key={bill.billId}
                      className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-2 last:border-0 last:pb-0"
                    >
                      <span className="min-w-0">
                        <span className="block text-sm font-semibold text-slate-800">
                          {bill.invoiceNo}
                        </span>
                        <span className="block text-xs text-slate-500">
                          Remaining {bdt(bill.open)}
                        </span>
                      </span>

                      <span className="w-36">
                        <input
                          aria-label={`Allocation for ${bill.invoiceNo}`}
                          className={input}
                          inputMode="decimal"
                          placeholder="0.00"
                          value={alloc[bill.billId] || ''}
                          onChange={(e) =>
                            updateAlloc((old) => ({
                              ...old,
                              [bill.billId]: e.target.value,
                            }))
                          }
                        />
                      </span>
                    </label>
                  ))}
                </div>
              </div>
            )}

            {mode === 'MANUAL' && (() => {
              const invalid = Object.values(alloc).some((value) => {
                if (!value.trim()) return false;
                const amount = parseBdt(value);
                return amount === null || amount <= 0;
              });

              const allocated = Object.values(alloc).reduce(
                (sum, value) => sum + (parseBdt(value) || 0),
                0,
              );

              return (
                <div className="flex flex-wrap justify-between gap-2 rounded-lg bg-slate-50 px-4 py-3 text-sm">
                  <span className="text-slate-500">
                    Manual allocation total
                  </span>
                  <span
                    className={
                      'font-bold tabular-nums ' +
                      (invalid ? 'text-red-700' : 'text-slate-900')
                    }
                  >
                    {bdt(allocated)}
                  </span>
                </div>
              );
            })()}

            {(() => {
              const pp = toPayload(pays);

              const allocated = Object.values(alloc).reduce(
                (sum, value) => sum + (parseBdt(value) || 0),
                0,
              );

              const invalid = Object.values(alloc).some((value) => {
                if (!value.trim()) return false;
                const amount = parseBdt(value);
                return amount === null || amount <= 0;
              });

              const exceedsBill = data.openBills.some((bill) => {
                const value = alloc[bill.billId];
                if (!value?.trim()) return false;

                const amount = parseBdt(value);
                return amount !== null && amount > bill.open;
              });

              const allocationMismatch =
                mode === 'MANUAL' &&
                (!pp.ok || allocated !== pp.total);

              const cannotSubmit =
                busy ||
                !pp.ok ||
                !pp.total ||
                invalid ||
                exceedsBill ||
                allocationMismatch;

              return (
                <>
                  {mode === 'MANUAL' && allocationMismatch && pp.ok && (
                    <p className="text-xs text-amber-800">
                      Your manual allocation total should equal the payment amount ({bdt(pp.total)}).
                    </p>
                  )}

                  {invalid && (
                    <p className="text-xs text-red-700">
                      Correct the invalid allocation amount.
                    </p>
                  )}

                  {exceedsBill && (
                    <p className="text-xs text-red-700">
                      An allocation exceeds the outstanding amount of its bill.
                    </p>
                  )}

                  {!pp.ok && (
                    <p className="text-xs text-red-700">
                      {pp.error}
                    </p>
                  )}

                  <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-4">
                    <div>
                      <p className="text-xs text-slate-500">
                        Payment amount
                      </p>
                      <p className="mt-1 text-xl font-bold tabular-nums text-slate-900">
                        {bdt(pp.ok ? pp.total : 0)}
                      </p>
                    </div>

                    <button
                      type="submit"
                      className={primary}
                      disabled={cannotSubmit}
                    >
                      {busy ? 'Recording payment…' : 'Record payment'}
                    </button>
                  </div>
                </>
              );
            })()}
          </div>
        </form>
      )}

      {/* Vendor statement */}
      <Statement id={id} />

      {!!data.returns?.length && <div><h4 className="font-medium">Returns</h4><ul className="text-sm">{data.returns.slice(0, 8).map((r) => <li key={r.returnId}>{r.date} · {r.returnId} · {bdt(r.total)}{r.status === 'REVERSED' && ' (reversed)'}</li>)}</ul></div>}

      {/* Purchase and payment history */}
      <div className="grid min-w-0 gap-4 xl:grid-cols-2">
        <section className={`${panel} overflow-hidden`}>
          <div className="border-b border-slate-100 px-5 py-4">
            <h4 className="font-bold text-slate-900">
              Purchase history
            </h4>
            <p className="mt-1 text-xs text-slate-500">
              Recent purchases from this supplier.
            </p>
          </div>

          {!data.purchases.length ? (
            <EmptyState
              title="No purchases yet"
              description="Purchase records from this vendor will appear here."
              icon="🧾"
            />
          ) : (
            <div className="divide-y divide-slate-100">
              {data.purchases.slice(0, 8).map((purchase) => (
                <div
                  key={purchase.purchaseId}
                  className="flex items-center justify-between gap-3 px-5 py-3"
                >
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-slate-800">
                      {purchase.invoiceNo}
                    </p>
                    <p className="mt-1 text-xs text-slate-500">
                      {purchase.date}
                    </p>
                  </div>

                  <div className="shrink-0 text-right">
                    <p className="font-bold tabular-nums text-slate-900">
                      {bdt(purchase.total)}
                    </p>

                    {purchase.due > 0 && (
                      <p className="mt-1 text-xs font-semibold text-amber-700">
                        Owed {bdt(purchase.due)}
                      </p>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        <section className={`${panel} overflow-hidden`}>
          <div className="border-b border-slate-100 px-5 py-4">
            <h4 className="font-bold text-slate-900">
              Payment history
            </h4>
            <p className="mt-1 text-xs text-slate-500">
              Payments and available reversal actions.
            </p>
          </div>

          {!data.payments.length ? (
            <EmptyState
              title="No payments yet"
              description="Payments made to this vendor will appear here."
              icon="💳"
            />
          ) : (
            <div className="divide-y divide-slate-100">
              {data.payments.slice(0, 8).map((payment) => (
                <div
                  key={payment.paymentId}
                  className="flex flex-wrap items-center justify-between gap-3 px-5 py-3"
                >
                  <div>
                    <p className="font-bold tabular-nums text-slate-900">
                      {bdt(payment.total)}
                    </p>
                    <p className="mt-1 text-xs text-slate-500">
                      {payment.date}
                    </p>
                  </div>

                  {payment.initial ? (
                    <span className="rounded-md bg-slate-100 px-2.5 py-1 text-xs text-slate-500">
                      At purchase
                    </span>
                  ) : (
                    <button
                      type="button"
                      className="rounded-lg border border-red-200 px-3 py-2 text-xs font-semibold text-red-700 hover:bg-red-50 disabled:opacity-40"
                      disabled={!!reversingId || !payment.txnId}
                      onClick={() => void reversePayment(payment.txnId)}
                    >
                      {reversingId === payment.txnId
                        ? 'Reversing…'
                        : 'Reverse payment'}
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

// ============================================================
// Main Vendors page
// ============================================================

export default function Vendors() {
  const [url] = useSearchParams();

  const [vendors, setVendors] = useState<Vendor[]>([]);
  const [search, setSearch] = useState('');
  const [showDisabled, setShowDisabled] = useState(false);
  const [selectedId, setSelectedId] = useState('');
  const [showCreate, setShowCreate] = useState(url.has('new'));

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [err, setErr] = useState('');

  const requestRef = useRef(0);

  const [form, setForm] = useState({
    name: '',
    phone: '',
    address: '',
    days: '',
  });

  async function load(searchTerm = search) {
    const requestId = ++requestRef.current;

    setLoading(true);
    setErr('');

    try {
      const result = await call<Vendor[]>('listVendors', {
        search: searchTerm,
        includeInactive: showDisabled,
      });

      if (requestId !== requestRef.current) return;

      const list = safeArray<Vendor>(result);

      setVendors(list);

      if (
        selectedId &&
        !list.some((vendor) => vendor.vendorId === selectedId)
      ) {
        setSelectedId('');
      }
    } catch (error) {
      if (requestId === requestRef.current) {
        setErr(errorText(error, 'Could not load vendors.'));
      }
    } finally {
      if (requestId === requestRef.current) {
        setLoading(false);
      }
    }
  }

  useEffect(() => {
    void load(search);

    return () => {
      requestRef.current += 1;
    };
  }, [search, showDisabled]);

  const totals = useMemo(() => ({
    count: vendors.length,

    owing: vendors.reduce(
      (sum, vendor) => sum + (Number(vendor.outstanding) || 0),
      0,
    ),

    withBalance: vendors.filter(
      (vendor) => Number(vendor.outstanding) > 0,
    ).length,

    clear: vendors.filter(
      (vendor) => !(Number(vendor.outstanding) > 0),
    ).length,
  }), [vendors]);

  const selected = vendors.find(
    (vendor) => vendor.vendorId === selectedId,
  );

  function setField(
    field: keyof typeof form,
    value: string,
  ) {
    setForm((old) => ({
      ...old,
      [field]: value,
    }));
  }

  async function createVendor(e: FormEvent) {
    e.preventDefault();

    if (saving) return;

    setErr('');

    if (!form.name.trim()) {
      setErr('Vendor name is required.');
      return;
    }

    if (form.days.trim()) {
      const days = Number(form.days);

      if (
        !Number.isInteger(days) ||
        days < 0 ||
        days > 365
      ) {
        setErr(
          'Payment terms must be a whole number between 0 and 365 days.',
        );
        return;
      }
    }

    setSaving(true);

    try {
      const result: any = await call('createVendor', {
        name: form.name.trim(),
        phone: form.phone.trim(),
        address: form.address.trim(),
        ...(form.days.trim()
          ? { termsDays: Number(form.days) }
          : {}),
      });

      setForm({
        name: '',
        phone: '',
        address: '',
        days: '',
      });

      setShowCreate(false);
      setSearch('');

      const updated = await call<Vendor[]>('listVendors', {
        search: '',
      });

      const list = safeArray<Vendor>(updated);

      setVendors(list);

      if (result?.vendorId) {
        setSelectedId(result.vendorId);
      } else {
        setSelectedId('');
      }
    } catch (error) {
      setErr(errorText(error, 'Could not create vendor.'));
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-5 pb-6">
      {/* Page heading */}
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-sky-700">
            Procurement · Supplier accounts
          </p>

          <h2 className="mt-1 text-2xl font-bold tracking-tight text-slate-900">
            Vendors
          </h2>

          <p className="mt-1 max-w-xl text-sm text-slate-500">
            Manage supplier relationships, outstanding bills, payments and account statements.
          </p>
        </div>

        <button
          type="button"
          className={primary}
          onClick={() => {
            setErr('');
            setShowCreate((value) => !value);
          }}
        >
          {showCreate ? 'Close form' : '+ Add vendor'}
        </button>
      </header>

      {err && <ErrorMessage>{err}</ErrorMessage>}

      {/* Create vendor form */}
      {showCreate && (
        <form
          onSubmit={createVendor}
          className={`${panel} overflow-hidden`}
        >
          <div className="border-b border-slate-100 px-5 py-4">
            <p className="text-[11px] font-bold uppercase tracking-widest text-sky-700">
              New supplier
            </p>

            <h3 className="mt-1 font-bold text-slate-900">
              Create vendor profile
            </h3>

            <p className="mt-1 text-xs text-slate-500">
              Enter the supplier's contact details and agreed payment terms.
            </p>
          </div>

          <div className="grid gap-4 p-5 sm:grid-cols-2 xl:grid-cols-4">
            <label className="text-xs font-semibold text-slate-600">
              Vendor name *
              <input
                className={`${input} mt-1.5`}
                value={form.name}
                onChange={(e) => setField('name', e.target.value)}
                required
                autoFocus
              />
            </label>

            <label className="text-xs font-semibold text-slate-600">
              Phone number
              <input
                className={`${input} mt-1.5`}
                value={form.phone}
                onChange={(e) => setField('phone', e.target.value)}
                placeholder="Supplier phone"
              />
            </label>

            <label className="text-xs font-semibold text-slate-600">
              Address
              <input
                className={`${input} mt-1.5`}
                value={form.address}
                onChange={(e) => setField('address', e.target.value)}
                placeholder="Business address"
              />
            </label>

            <label className="text-xs font-semibold text-slate-600">
              Payment terms (days)
              <input
                className={`${input} mt-1.5`}
                inputMode="numeric"
                value={form.days}
                onChange={(e) => setField('days', e.target.value)}
                placeholder="e.g. 30"
              />
              <span className="mt-1 block text-[11px] font-normal text-slate-400">
                Leave blank if not specified.
              </span>
            </label>
          </div>

          <div className="flex flex-wrap gap-2 border-t border-slate-100 bg-slate-50/60 px-5 py-3">
            <button
              className={primary}
              disabled={saving}
            >
              {saving ? 'Creating…' : 'Create vendor'}
            </button>

            <button
              type="button"
              className={secondary}
              onClick={() => setShowCreate(false)}
              disabled={saving}
            >
              Cancel
            </button>
          </div>
        </form>
      )}

      {/* Directory metrics */}
      <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
        <Metric
          label="Vendors in view"
          value={String(totals.count)}
          note="Current search results"
        />

        <Metric
          label="Total outstanding"
          value={bdt(totals.owing)}
          note="Amount payable to suppliers"
          tone="amber"
        />

        <Metric
          label="With outstanding"
          value={String(totals.withBalance)}
          note="Suppliers with open balances"
          tone="amber"
        />

        <Metric
          label="Settled accounts"
          value={String(totals.clear)}
          note="No outstanding balance"
          tone="green"
        />
      </div>

      {/* Directory and account workspace */}
      <div className="grid min-w-0 gap-4 xl:grid-cols-[minmax(280px,0.72fr)_minmax(0,1.5fr)]">
        <section className={`${panel} min-w-0 overflow-hidden`}>
          <div className="border-b border-slate-100 p-4">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h3 className="font-bold text-slate-900">
                  Supplier directory
                </h3>
                <p className="mt-1 text-xs text-slate-500">
                  Select a vendor to open their account.
                </p>
              </div>

              <span className="rounded-md bg-slate-100 px-2.5 py-1 text-xs font-bold text-slate-600">
                {vendors.length}
              </span>
            </div>

            <div className="relative mt-4">
              <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400">
                ⌕
              </span>

              <input
                aria-label="Search vendors"
                className={`${input} pl-9`}
                placeholder="Search supplier or phone…"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>

            <label className="mt-3 flex items-center gap-2 text-xs text-slate-600">
              <input type="checkbox" checked={showDisabled} onChange={(e) => setShowDisabled(e.target.checked)} />
              Show disabled vendors
            </label>

            <div className="mt-3 flex items-center justify-between">
              <span className="text-[11px] text-slate-400">
                {loading ? 'Loading suppliers…' : 'Supplier accounts'}
              </span>

              <button
                type="button"
                disabled={loading}
                onClick={() => void load()}
                className="text-xs font-semibold text-sky-700 hover:underline"
              >
                Refresh
              </button>
            </div>
          </div>

          {loading ? (
            <div className="p-10 text-center text-sm text-slate-500">
              Loading vendor directory…
            </div>
          ) : !vendors.length ? (
            <EmptyState
              title="No vendors found"
              description={
                search
                  ? 'Try another supplier name or phone number.'
                  : 'Create your first vendor to begin managing supplier accounts.'
              }
            />
          ) : (
            <div className="max-h-[780px] divide-y divide-slate-100 overflow-y-auto">
              {vendors.map((vendor) => {
                const active = selectedId === vendor.vendorId;
                const balance = Number(vendor.outstanding) || 0;

                return (
                  <button
                    key={vendor.vendorId}
                    type="button"
                    aria-pressed={active}
                    onClick={() => setSelectedId(vendor.vendorId)}
                    className={
                      'block w-full border-l-[3px] p-4 text-left transition ' +
                      (active
                        ? 'border-l-sky-600 bg-sky-50'
                        : 'border-l-transparent hover:bg-slate-50')
                    }
                  >
                    <div className="flex items-start gap-3">
                      <span
                        className={
                          'flex h-10 w-10 shrink-0 items-center justify-center rounded-lg text-lg ' +
                          (active
                            ? 'bg-sky-700 text-white'
                            : 'bg-slate-100 text-slate-600')
                        }
                      >
                        🏢
                      </span>

                      <span className="min-w-0 flex-1">
                        <span className="block break-words text-sm font-bold text-slate-900">
                          {vendor.name}
                        </span>

                        <span className="mt-1 block text-xs text-slate-500">
                          {vendor.phone || 'No phone number'}
                        </span>

                        <span className="mt-2 flex flex-wrap items-center gap-2">
                          <span
                            className={
                              'rounded-full px-2 py-0.5 text-[10px] font-bold ' +
                              (balance > 0
                                ? 'bg-amber-100 text-amber-800'
                                : 'bg-emerald-100 text-emerald-800')
                            }
                          >
                            {balance > 0 ? 'Outstanding' : 'Settled'}
                          </span>

                          <span className="text-[10px] text-slate-400">
                            {Number(vendor.termsDays) || 0} day terms
                          </span>
                        </span>
                      </span>

                      <span className="shrink-0 text-right">
                        <span className="block text-[10px] text-slate-400">
                          We owe
                        </span>

                        <span className="mt-1 block text-sm font-bold tabular-nums text-slate-900">
                          {bdt(balance)}
                        </span>

                        <span className="mt-2 block text-[10px] font-semibold text-sky-700">
                          {active ? 'Selected' : 'Open →'}
                        </span>
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </section>

        <div className="min-w-0">
          {selected ? (
            <VendorAccount
              key={selectedId}
              id={selectedId}
              onChange={() => void load()}
              onStatus={(active) => { if (!active) setShowDisabled(true); }}
            />
          ) : (
            <section
              className={`${panel} flex min-h-[390px] flex-col items-center justify-center p-8 text-center`}
            >
              <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-sky-50 text-3xl">
                🏢
              </div>

              <h3 className="mt-4 font-bold text-slate-900">
                Choose a supplier account
              </h3>

              <p className="mt-2 max-w-sm text-sm leading-6 text-slate-500">
                Select a vendor from the directory to see their open bills,
                record payments, review purchase activity and generate statements.
              </p>

              <button
                type="button"
                className={`${secondary} mt-5`}
                onClick={() => setShowCreate(true)}
              >
                + Create a vendor
              </button>
            </section>
          )}
        </div>
      </div>
    </div>
  );
}
