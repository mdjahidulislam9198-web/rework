
import { useEffect, useMemo, useState } from 'react';
import { call } from '../api/client';
import { ask } from '../lib/ui';
import { bdt, parseBdt, parseQty, qtyFmt } from '../lib/money';

type R = Record<string, string>;

type Field = {
  k: string;
  label: string;
  type?: string;
  options?: [string, string][];
  placeholder?: string;
};

type Draft = {
  date: string;
  accounts: R[];
  stock: R[];
  customers: R[];
  vendors: R[];
};

const EMPTY: Draft = {
  date: '',
  accounts: [],
  stock: [],
  customers: [],
  vendors: [],
};

const KEY = 'store.openingDraft';

const saved = (): Draft => {
  try {
    return { ...EMPTY, ...JSON.parse(localStorage.getItem(KEY) || '{}') };
  } catch {
    return EMPTY;
  }
};

const inputClass =
  'w-full min-w-0 rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-800 outline-none transition focus:border-sky-500 focus:ring-4 focus:ring-sky-100 placeholder:text-slate-400';

const buttonClass =
  'inline-flex items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold transition disabled:cursor-not-allowed disabled:opacity-50';

function Section({
  number,
  title,
  description,
  children,
}: {
  number: string;
  title: string;
  description: string;
  children: React.ReactNode;
}) {
  return (
    <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
      <div className="flex items-start gap-3 border-b border-slate-100 px-5 py-5 sm:px-6">
        <div className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-slate-950 text-sm font-bold text-white">
          {number}
        </div>
        <div className="min-w-0">
          <h2 className="font-semibold text-slate-900">{title}</h2>
          <p className="mt-1 text-xs leading-5 text-slate-500">{description}</p>
        </div>
      </div>
      <div className="p-5 sm:p-6">{children}</div>
    </section>
  );
}

function Rows({
  title,
  description,
  fields,
  rows,
  onChange,
  emptyText,
}: {
  title: string;
  description: string;
  fields: Field[];
  rows: R[];
  onChange: (rows: R[]) => void;
  emptyText: string;
}) {
  const set = (index: number, key: string, value: string) => {
    onChange(
      rows.map((row, i) =>
        i === index ? { ...row, [key]: value } : row
      )
    );
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h3 className="text-sm font-semibold text-slate-800">{title}</h3>
          <p className="mt-1 text-xs text-slate-500">{description}</p>
        </div>
        <span className="text-xs font-medium text-slate-400">
          {rows.length} {rows.length === 1 ? 'line' : 'lines'}
        </span>
      </div>

      {rows.length === 0 ? (
        <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50 px-4 py-6 text-center">
          <p className="text-sm text-slate-500">{emptyText}</p>
          <p className="mt-1 text-xs text-slate-400">
            Add a line only if you have an opening balance to enter.
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {rows.map((row, index) => (
            <div
              key={index}
              className="rounded-xl border border-slate-200 bg-slate-50/70 p-4"
            >
              <div className="mb-3 flex items-center justify-between">
                <span className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                  Line {index + 1}
                </span>
                <button
                  type="button"
                  onClick={() =>
                    onChange(rows.filter((_, i) => i !== index))
                  }
                  className="rounded-lg px-2 py-1 text-xs font-medium text-red-600 transition hover:bg-red-50"
                  aria-label={`Remove line ${index + 1}`}
                >
                  Remove
                </button>
              </div>

              <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
                {fields.map(field => (
                  <label key={field.k} className="block min-w-0">
                    <span className="mb-1.5 block text-xs font-medium text-slate-600">
                      {field.label}
                    </span>

                    {field.options ? (
                      <select
                        className={inputClass}
                        value={row[field.k] || ''}
                        onChange={event =>
                          set(index, field.k, event.target.value)
                        }
                      >
                        <option value="">Choose...</option>
                        {field.options.map(([value, label]) => (
                          <option key={value} value={value}>
                            {label}
                          </option>
                        ))}
                      </select>
                    ) : (
                      <input
                        className={inputClass}
                        type={field.type || 'text'}
                        value={row[field.k] || ''}
                        placeholder={field.placeholder || ''}
                        onChange={event =>
                          set(index, field.k, event.target.value)
                        }
                      />
                    )}
                  </label>
                ))}
              </div>
            </div>
          ))}
        </div>
      )}

      <button
        type="button"
        onClick={() => onChange([...rows, {}])}
        className="inline-flex items-center gap-2 rounded-lg border border-slate-200 px-3 py-2 text-sm font-semibold text-slate-700 transition hover:border-sky-300 hover:bg-sky-50 hover:text-sky-800"
      >
        <span className="text-lg leading-none">+</span>
        Add line
      </button>
    </div>
  );
}

export default function OpeningBalances() {
  const [d, setD] = useState<Draft>(saved);
  const [status, setStatus] = useState<any>(null);
  const [lists, setLists] = useState<any>({
    a: [],
    p: [],
    c: [],
    v: [],
  });
  const [check, setCheck] = useState<any>(null);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);

  async function loadStatus() {
    const result = await call('openingStatus');
    setStatus(result);
  }

  useEffect(() => {
    let active = true;

    async function load() {
      try {
        const [opening, a, p, c, v] = await Promise.all([
          call('openingStatus'),
          call<any[]>('listAccounts'),
          call<any[]>('listProducts'),
          call<any[]>('listCustomers'),
          call<any[]>('listVendors'),
        ]);

        if (!active) return;

        setStatus(opening);
        setLists({ a, p, c, v });
      } catch (error: any) {
        if (active) {
          setErr(error?.message || 'Could not load opening balance information.');
        }
      } finally {
        if (active) setLoading(false);
      }
    }

    load();

    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    try {
      localStorage.setItem(KEY, JSON.stringify(d));
    } catch {
      // Draft saving is a convenience, not a requirement for posting.
    }

    setCheck(null);
  }, [d]);

  const accountOptions: [string, string][] = useMemo(
    () =>
      lists.a
        .filter(
          (account: any) =>
            account.isActive &&
            ['ASSET', 'LIABILITY', 'EQUITY'].includes(account.type) &&
            !['1100', '1200', '2100', '3900'].includes(account.code)
        )
        .map((account: any) => [
          account.code,
          `${account.code} ${account.name}`,
        ]),
    [lists.a]
  );

  const productOptions: [string, string][] = useMemo(
    () =>
      lists.p.map((product: any) => [
        product.productId,
        product.name,
      ]),
    [lists.p]
  );

  const customerOptions: [string, string][] = useMemo(
    () =>
      lists.c
        .filter((customer: any) => !customer.isWalkIn)
        .map((customer: any) => [
          customer.customerId,
          customer.name,
        ]),
    [lists.c]
  );

  const vendorOptions: [string, string][] = useMemo(
    () =>
      lists.v.map((vendor: any) => [
        vendor.vendorId,
        vendor.name,
      ]),
    [lists.v]
  );

  const draftCounts = [
    d.accounts.length,
    d.stock.length,
    d.customers.length,
    d.vendors.length,
  ].reduce((total, value) => total + value, 0);

  function body() {
    if (!d.date) {
      throw new Error('Please select your opening date first.');
    }

    const money = (value = '') => {
      const amount = parseBdt(value);
      if (!amount || amount <= 0) {
        throw new Error(
          'Every amount must be above zero and have up to 2 decimal places.'
        );
      }
      return amount;
    };

    const dues = (rows: R[]) =>
      rows.map(row => {
        if (!row.customerId && !row.vendorId) {
          throw new Error('Please select a customer or vendor for every debt line.');
        }

        return {
          ...row,
          amount: money(row.amount),
        };
      });

    return {
      date: d.date,

      accounts: d.accounts.map(row => {
        if (!row.code) {
          throw new Error('Please select an account for every balance line.');
        }

        return {
          code: row.code,
          amount: money(row.amount),
        };
      }),

      customers: dues(d.customers),
      vendors: dues(d.vendors),

      stock: d.stock.map(row => {
        if (!row.productId) {
          throw new Error('Please select a product for every stock line.');
        }

        const qty = parseQty(row.qty || '');
        if (!qty || qty <= 0) {
          throw new Error('Every stock line needs a quantity above zero.');
        }

        const cost = money(row.cost);

        return {
          productId: row.productId,
          qty,
          value: Math.round((qty * cost) / 1000),
        };
      }),
    };
  }

  async function run(fn: () => Promise<void>) {
    setErr('');
    setBusy(true);

    try {
      await fn();
    } catch (error: any) {
      setErr(error?.message || 'Something went wrong. Please try again.');
      await loadStatus().catch(() => {});
    } finally {
      setBusy(false);
    }
  }

  function preview() {
    return run(async () => {
      const result = await call('previewOpening', body());
      setCheck(result);
    });
  }

  function post() {
    return run(async () => {
      if (!check) {
        throw new Error('Please check your opening balances before posting.');
      }

      await call('postOpening', body());
      await loadStatus();
      setCheck(null);
    });
  }

  async function reverse() {
    const reason = await ask(
      'Reason for reversing ALL opening balances (required):'
    );

    if (!reason || !status?.txnId) return;

    run(async () => {
      await call('reverseDocument', {
        txnId: status.txnId,
        reason,
        wholeOpening: true,
      });

      await loadStatus();
      setCheck(null);
    });
  }

  if (loading) {
    return (
      <div className="grid min-h-[320px] place-items-center">
        <div className="text-center">
          <div className="mx-auto mb-3 h-9 w-9 animate-spin rounded-full border-4 border-sky-100 border-t-sky-600" />
          <p className="text-sm text-slate-500">
            Loading opening balance information...
          </p>
        </div>
      </div>
    );
  }

  if (!status) {
    return (
      <div className="rounded-2xl border border-red-200 bg-red-50 p-5">
        <p className="font-semibold text-red-800">
          Could not load opening balance status.
        </p>
        <p className="mt-2 text-sm text-red-700">
          {err || 'Please refresh the page and try again.'}
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-6 pb-10">
      {/* Header */}
      <div className="overflow-hidden rounded-2xl bg-slate-950 text-white shadow-lg">
        <div className="relative p-6 sm:p-8">
          <div className="absolute -right-16 -top-24 h-72 w-72 rounded-full bg-sky-500/20 blur-3xl" />

          <div className="relative flex flex-col gap-5 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <div className="mb-3 inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/10 px-3 py-1 text-xs font-medium text-sky-200">
                <span className="h-2 w-2 rounded-full bg-sky-400" />
                ACCOUNTING SETUP
              </div>

              <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">
                Opening balances
              </h1>

              <p className="mt-2 max-w-xl text-sm leading-6 text-slate-300">
                Bring your existing business balances into the system before
                recording new transactions.
              </p>
            </div>

            <div className="rounded-xl border border-white/10 bg-white/5 px-4 py-3">
              <p className="text-xs text-slate-400">Draft lines</p>
              <p className="mt-1 text-2xl font-bold tabular-nums">
                {draftCounts}
              </p>
              <p className="text-xs text-slate-400">Across all sections</p>
            </div>
          </div>
        </div>
      </div>

      {err && (
        <div
          role="alert"
          className="flex items-start gap-3 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-800"
        >
          <span className="font-bold">!</span>
          <p>{err}</p>
        </div>
      )}

      {status.posted ? (
        <div className="space-y-5">
          <section className="overflow-hidden rounded-2xl border border-emerald-200 bg-white shadow-sm">
            <div className="border-b border-emerald-100 bg-emerald-50 p-5 sm:p-6">
              <div className="flex items-center gap-3">
                <div className="grid h-11 w-11 place-items-center rounded-full bg-emerald-100 text-xl text-emerald-700">
                  ✓
                </div>
                <div>
                  <h2 className="font-semibold text-emerald-900">
                    Opening balances posted
                  </h2>
                  <p className="mt-1 text-sm text-emerald-800">
                    Your opening balances were posted as of {status.date}.
                  </p>
                </div>
              </div>
            </div>

            <div className="p-5 sm:p-6">
              <p className="text-sm leading-6 text-slate-600">
                The opening balances are now part of your accounting records.
                You should not post another opening balance set unless the
                existing posting has first been reversed.
              </p>

              <div className="mt-5 border-t border-slate-100 pt-5">
                <p className="text-xs leading-5 text-slate-500">
                  Reversal affects the entire opening balance transaction.
                  Only use it when you are certain the original posting needs
                  to be undone.
                </p>

                <button
                  type="button"
                  disabled={busy}
                  onClick={reverse}
                  className={`${buttonClass} mt-4 border border-red-200 bg-white text-red-700 hover:bg-red-50`}
                >
                  {busy ? 'Please wait...' : 'Reverse all opening balances'}
                </button>
              </div>
            </div>
          </section>
        </div>
      ) : (
        <>
          {/* Instructions */}
          <div className="grid gap-3 sm:grid-cols-3">
            <div className="rounded-xl border border-slate-200 bg-white p-4">
              <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                Step 1
              </p>
              <p className="mt-2 text-sm font-semibold text-slate-800">
                Enter existing balances
              </p>
              <p className="mt-1 text-xs leading-5 text-slate-500">
                Use your records from the day you start using this system.
              </p>
            </div>

            <div className="rounded-xl border border-slate-200 bg-white p-4">
              <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                Step 2
              </p>
              <p className="mt-2 text-sm font-semibold text-slate-800">
                Check the figures
              </p>
              <p className="mt-1 text-xs leading-5 text-slate-500">
                Review the server-generated preview and capital calculation.
              </p>
            </div>

            <div className="rounded-xl border border-slate-200 bg-white p-4">
              <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                Step 3
              </p>
              <p className="mt-2 text-sm font-semibold text-slate-800">
                Post once
              </p>
              <p className="mt-1 text-xs leading-5 text-slate-500">
                Posting creates the opening accounting transaction.
              </p>
            </div>
          </div>

          {/* Date */}
          <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
            <label
              htmlFor="opening-date"
              className="block text-sm font-semibold text-slate-800"
            >
              Opening date
            </label>

            <p className="mt-1 text-xs leading-5 text-slate-500">
              Choose the first day you will use this system. Use the date that
              matches your opening stock and financial records.
            </p>

            <input
              id="opening-date"
              type="date"
              className={`${inputClass} mt-3 max-w-sm`}
              value={d.date}
              onChange={event =>
                setD(current => ({ ...current, date: event.target.value }))
              }
            />
          </section>

          <Section
            number="01"
            title="Cash, bank and other balances"
            description="Enter opening balances for eligible asset, liability and equity accounts. Select the account and enter its amount."
          >
            <Rows
              title="Account balances"
              description="Do not enter accounts that are handled automatically by the opening balance process."
              rows={d.accounts}
              onChange={accounts => setD(current => ({ ...current, accounts }))}
              fields={[
                {
                  k: 'code',
                  label: 'Account',
                  options: accountOptions,
                },
                {
                  k: 'amount',
                  label: 'Balance (৳)',
                  placeholder: '0.00',
                },
              ]}
              emptyText="No account balances added yet."
            />
          </Section>

          <Section
            number="02"
            title="Stock in hand"
            description="Record the quantity and unit cost of products already in your store on the opening date."
          >
            <Rows
              title="Opening stock"
              description="Enter the existing quantity and cost for each product."
              rows={d.stock}
              onChange={stock => setD(current => ({ ...current, stock }))}
              fields={[
                {
                  k: 'productId',
                  label: 'Product',
                  options: productOptions,
                },
                {
                  k: 'qty',
                  label: 'Quantity',
                  placeholder: 'e.g. 25',
                },
                {
                  k: 'cost',
                  label: 'Unit cost (৳)',
                  placeholder: 'e.g. 120.00',
                },
              ]}
              emptyText="No opening stock lines added yet."
            />
          </Section>

          <Section
            number="03"
            title="Customers who owe you"
            description="Record unpaid customer invoices from before you started using the system."
          >
            <Rows
              title="Customer receivables"
              description="Enter the remaining unpaid amount, not the original invoice total."
              rows={d.customers}
              onChange={customers =>
                setD(current => ({ ...current, customers }))
              }
              fields={[
                {
                  k: 'customerId',
                  label: 'Customer',
                  options: customerOptions,
                },
                {
                  k: 'invoiceNo',
                  label: 'Old invoice number',
                  placeholder: 'Previous invoice reference',
                },
                {
                  k: 'date',
                  label: 'Invoice date',
                  type: 'date',
                },
                {
                  k: 'dueDate',
                  label: 'Due date',
                  type: 'date',
                },
                {
                  k: 'amount',
                  label: 'Still unpaid (৳)',
                  placeholder: '0.00',
                },
              ]}
              emptyText="No outstanding customer invoices added."
            />
          </Section>

          <Section
            number="04"
            title="Vendors you owe"
            description="Record unpaid supplier invoices from before you started using the system."
          >
            <Rows
              title="Vendor payables"
              description="Enter only the remaining amount you still owe each vendor."
              rows={d.vendors}
              onChange={vendors => setD(current => ({ ...current, vendors }))}
              fields={[
                {
                  k: 'vendorId',
                  label: 'Vendor',
                  options: vendorOptions,
                },
                {
                  k: 'invoiceNo',
                  label: 'Old invoice number',
                  placeholder: 'Previous bill reference',
                },
                {
                  k: 'date',
                  label: 'Invoice date',
                  type: 'date',
                },
                {
                  k: 'dueDate',
                  label: 'Due date',
                  type: 'date',
                },
                {
                  k: 'amount',
                  label: 'Still unpaid (৳)',
                  placeholder: '0.00',
                },
              ]}
              emptyText="No outstanding vendor bills added."
            />
          </Section>

          {/* Check result */}
          {check && (
            <section className="overflow-hidden rounded-2xl border border-emerald-200 bg-white shadow-sm">
              <div className="border-b border-emerald-100 bg-emerald-50 p-5">
                <div className="flex items-center gap-3">
                  <div className="grid h-9 w-9 place-items-center rounded-full bg-emerald-100 font-bold text-emerald-700">
                    ✓
                  </div>
                  <div>
                    <h2 className="font-semibold text-emerald-900">
                      Opening balance check completed
                    </h2>
                    <p className="mt-1 text-xs text-emerald-800">
                      Preview date: {check.date}
                    </p>
                  </div>
                </div>
              </div>

              <div className="p-5 sm:p-6">
                <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                  Server-calculated owner’s capital
                </p>
                <p className="mt-2 text-3xl font-bold tracking-tight text-slate-950">
                  {bdt(check.capital)}
                </p>
                <p className="mt-3 text-sm leading-6 text-slate-600">
                  Compare this amount with your actual business records before
                  posting. If anything is incorrect, edit the relevant lines
                  and run the check again.
                </p>
              </div>
            </section>
          )}

          {/* Actions */}
          <section className="rounded-2xl border border-slate-200 bg-slate-950 p-5 text-white shadow-sm sm:p-6">
            <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <h2 className="font-semibold">Review and post</h2>
                <p className="mt-1 max-w-xl text-xs leading-5 text-slate-300">
                  Your draft is saved in this browser. Check the figures before
                  posting. Posting affects your accounting records.
                </p>
              </div>

              <div className="flex flex-col gap-2 sm:flex-row">
                <button
                  type="button"
                  disabled={busy}
                  onClick={preview}
                  className={`${buttonClass} border border-white/20 bg-white/10 text-white hover:bg-white/15`}
                >
                  {busy ? 'Please wait...' : 'Check balances'}
                </button>

                <button
                  type="button"
                  disabled={busy || !check}
                  onClick={post}
                  className={`${buttonClass} bg-sky-400 text-slate-950 hover:bg-sky-300`}
                >
                  {busy ? 'Processing...' : 'Post opening balances'}
                </button>
              </div>
            </div>

            {!check && (
              <p className="mt-3 text-xs text-slate-400">
                Posting is locked until you successfully check your balances.
              </p>
            )}
          </section>
        </>
      )}
    </div>
  );
}
