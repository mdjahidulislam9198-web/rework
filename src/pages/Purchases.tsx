
import { useEffect, useRef, useState } from 'react';
import { ApiError, call } from '../api/client';
import { ask } from '../lib/ui';
import PurchaseHistory from './PurchaseHistory';
import { bdt, parseBdt, parseQty, qtyFmt } from '../lib/money';
import { notWhole } from '../lib/units';
import PayLines, {
  emptyLine,
  toPayload,
  type Method,
  type PayLine,
} from '../components/PayLines';

type Prod = {
  productId: string;
  sku: string;
  name: string;
  unit: string;
  qty: number;
  purchasePrice?: number;
};

type Vendor = {
  vendorId: string;
  name: string;
  outstanding?: number;
};

type Line = {
  p: Prod;
  qty: string;
  cost: string;
};

type PurchaseDetail = {
  purchase: any;
  items: any[];
  payments: any[];
};

const FALLBACK: Method[] = [
  { code: 'CASH', label: 'Cash' },
  { code: 'BANK', label: 'Bank' },
  { code: 'BKASH', label: 'bKash' },
  { code: 'NAGAD', label: 'Nagad' },
];

const inputClass =
  'w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-800 outline-none transition focus:border-sky-500 focus:ring-2 focus:ring-sky-100 disabled:cursor-not-allowed disabled:bg-slate-100';

const primaryButton =
  'rounded-xl bg-sky-700 px-4 py-3 text-sm font-semibold text-white shadow-sm transition hover:bg-sky-800 disabled:cursor-not-allowed disabled:opacity-50';

const secondaryButton =
  'rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-medium text-slate-700 transition hover:bg-slate-50 disabled:opacity-50';

const card =
  'rounded-2xl border border-slate-200 bg-white shadow-sm';

const th =
  'px-4 py-3 text-left text-xs font-bold uppercase tracking-wide text-slate-500';

const td = 'px-4 py-3';

function moneyInput(value: number | undefined) {
  return ((value || 0) / 100).toFixed(2);
}

// ─────────────────────────────────────────────────────────────
// New purchase
// ─────────────────────────────────────────────────────────────

function NewPurchase() {
  const [vendors, setVendors] = useState<Vendor[]>([]);
  const [prods, setProds] = useState<Prod[]>([]);
  const [methods, setMethods] = useState<Method[]>(FALLBACK);

  const [vid, setVid] = useState('');
  const [supplierNo, setSupplierNo] = useState('');
  const [date, setDate] = useState('');
  const [due, setDue] = useState('');

  const [q, setQ] = useState('');
  const [cart, setCart] = useState<Line[]>([]);
  const [pays, setPays] = useState<PayLine[]>([emptyLine()]);

  const [quote, setQuote] = useState<any>(null);
  const [quoteLoading, setQuoteLoading] = useState(false);
  const [quoteError, setQuoteError] = useState('');

  const [vendorLoading, setVendorLoading] = useState(true);
  const [productLoading, setProductLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [vendorError, setVendorError] = useState('');

  const [err, setErr] = useState('');
  const [done, setDone] = useState<any>(null);
  const [busy, setBusy] = useState(false);

  const quoteRequestRef = useRef(0);
  const productRequestRef = useRef(0);
  const saveLockRef = useRef(false);
  const key = useRef(crypto.randomUUID());

  async function loadProducts() {
    const requestId = ++productRequestRef.current;
    setProductLoading(true);
    setLoadError('');

    try {
      const result = await call<Prod[]>('listProducts', {});
      if (requestId === productRequestRef.current) {
        setProds(result);
      }
    } catch (e: any) {
      if (requestId === productRequestRef.current) {
        setLoadError(e.message || 'Could not load products.');
      }
    } finally {
      if (requestId === productRequestRef.current) {
        setProductLoading(false);
      }
    }
  }

  async function loadVendors() {
    setVendorLoading(true);
    setVendorError('');

    try {
      const result = await call<Vendor[]>('listVendors', {});
      setVendors(result);
    } catch (e: any) {
      setVendorError(e.message || 'Could not load vendors.');
    } finally {
      setVendorLoading(false);
    }
  }

  useEffect(() => {
    loadProducts();
    loadVendors();

    call<Method[]>('listPaymentMethods', {})
      .then(result => {
        if (result.length) {
          setMethods(result);
          setPays([emptyLine(result[0].code)]);
        }
      })
      .catch(() => {
        // Keep the built-in methods for older backends.
      });

    return () => {
      quoteRequestRef.current += 1;
      productRequestRef.current += 1;
    };
  }, []);

  function payload(): any | null {
    if (!vid || !cart.length) return null;

    const items: any[] = [];

    for (const line of cart) {
      const qty = parseQty(line.qty);
      const cost = parseBdt(line.cost);

      if (
        !qty ||
        cost === null ||
        notWhole(line.p.unit, qty)
      ) {
        return null;
      }

      items.push({
        productId: line.p.productId,
        qty,
        unitCost: cost,
      });
    }

    return {
      vendorId: vid,
      supplierInvoiceNo: supplierNo,
      items,
      date: date || undefined,
    };
  }

  // Ask the backend for the authoritative purchase quote.
  useEffect(() => {
    const requestId = ++quoteRequestRef.current;

    key.current = crypto.randomUUID();
    setQuote(null);
    setQuoteError('');

    const body = payload();

    if (!body) {
      setQuoteLoading(false);
      return;
    }

    setQuoteLoading(true);

    const timer = window.setTimeout(() => {
      call('quotePurchase', body)
        .then(result => {
          if (requestId !== quoteRequestRef.current) return;
          setQuote(result);
          setQuoteError('');
        })
        .catch((e: any) => {
          if (requestId !== quoteRequestRef.current) return;

          setQuoteError(
            (e.message || 'Could not calculate purchase quote.') +
              (/Unknown action/.test(e.message || '')
                ? ' The backend may need its latest deployment.'
                : ''),
          );
        })
        .finally(() => {
          if (requestId === quoteRequestRef.current) {
            setQuoteLoading(false);
          }
        });
    }, 350);

    return () => {
      window.clearTimeout(timer);
      if (requestId === quoteRequestRef.current) {
        quoteRequestRef.current += 1;
      }
    };
  }, [cart, vid, date]);

  useEffect(() => {
    key.current = crypto.randomUUID();
  }, [pays, due, supplierNo]);

  const matches = q.trim()
    ? prods
        .filter(product =>
          (product.name + ' ' + product.sku)
            .toLowerCase()
            .includes(q.trim().toLowerCase()),
        )
        .slice(0, 8)
    : [];

  function add(product: Prod) {
    if (busy) return;

    setDone(null);
    setErr('');
    setQ('');

    setCart(current => {
      if (
        current.some(
          line => line.p.productId === product.productId,
        )
      ) {
        return current;
      }

      return [
        ...current,
        {
          p: product,
          qty: '1',
          cost: moneyInput(product.purchasePrice),
        },
      ];
    });
  }

  function setLine(
    index: number,
    field: 'qty' | 'cost',
    value: string,
  ) {
    setCart(current =>
      current.map((line, i) =>
        i === index ? { ...line, [field]: value } : line,
      ),
    );
  }

  function removeLine(productId: string) {
    setCart(current =>
      current.filter(line => line.p.productId !== productId),
    );
  }

  const pp = toPayload(pays);
  const paid = pp.ok ? pp.total : 0;

  function lineEstimate(line: Line) {
    return Math.round(
      ((parseQty(line.qty) || 0) *
        (parseBdt(line.cost) || 0)) /
        1000,
    );
  }

  const estimate = payload()
    ? cart.reduce((sum, line) => sum + lineEstimate(line), 0)
    : null;

  const total = quote ? quote.total : estimate;
  const dueAmount = total === null ? null : total - paid;

  const invalidLines = cart.some(line => {
    const qty = parseQty(line.qty);
    const cost = parseBdt(line.cost);

    return (
      !qty ||
      cost === null ||
      notWhole(line.p.unit, qty)
    );
  });

  const canSave =
    !!payload() &&
    !invalidLines &&
    !!quote &&
    !quoteLoading &&
    !quoteError &&
    total !== null &&
    total >= 0 &&
    pp.ok &&
    dueAmount !== null &&
    dueAmount >= 0 &&
    !busy;

  async function save() {
    if (saveLockRef.current || busy) return;

    setErr('');

    const body = payload();

    if (!body) {
      setErr(
        vid
          ? 'Add at least one product and check quantities and costs.'
          : 'Choose a vendor before saving the purchase.',
      );
      return;
    }

    if (invalidLines) {
      setErr('Check each product quantity and unit cost.');
      return;
    }

    if (!quote || quoteLoading || quoteError) {
      setErr('Wait for a valid server purchase quote before saving.');
      return;
    }

    if (!pp.ok) {
      setErr(pp.error);
      return;
    }

    if (dueAmount === null || dueAmount < 0) {
      setErr('Payment cannot be greater than the purchase total.');
      return;
    }

    saveLockRef.current = true;
    setBusy(true);

    try {
      const result = await call(
        'createPurchase',
        {
          ...body,
          payments: pp.lines,
          dueDate: due || undefined,
        },
        key.current,
      );

      setDone(result);
      setCart([]);
      setPays([emptyLine(methods[0]?.code)]);
      setSupplierNo('');
      setDue('');
      setDate('');
      setQ('');

      await Promise.all([
        loadProducts(),
        loadVendors(),
      ]);
    } catch (e: any) {
      setErr(
        (e.message || 'The purchase could not be saved.') +
          (e instanceof ApiError && e.code === 'NETWORK'
            ? ' You can retry. The same request key is retained to help prevent duplicate posting.'
            : ''),
      );
    } finally {
      saveLockRef.current = false;
      setBusy(false);
    }
  }

  const selectedVendor = vendors.find(
    vendor => vendor.vendorId === vid,
  );

  return (
    <div className="space-y-5">
      {done && (
        <section
          role="status"
          className="rounded-2xl border border-emerald-200 bg-emerald-50 p-4"
        >
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <p className="font-bold text-emerald-900">
                Purchase recorded
              </p>
              <p className="mt-1 text-sm text-emerald-800">
                Supplier reference:{' '}
                <b>{done.supplierInvoiceNo || done.purchaseId}</b>
              </p>
              <p className="mt-1 text-sm text-emerald-800">
                Total {bdt(done.total)} · Paid {bdt(done.paid)}
                {done.due > 0 && (
                  <> · Outstanding {bdt(done.due)}</>
                )}
              </p>
            </div>
            <span className="rounded-full bg-emerald-100 px-3 py-1 text-xs font-semibold text-emerald-800">
              Saved
            </span>
          </div>
          <p className="mt-2 text-xs text-emerald-700">
            Stock has been updated by the purchase transaction.
          </p>
        </section>
      )}

      {err && (
        <p
          role="alert"
          className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800"
        >
          {err}
        </p>
      )}

      {/* Supplier document details */}
      <section className={card + ' overflow-hidden'}>
        <div className="border-b border-slate-100 bg-slate-50 px-5 py-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <p className="text-xs font-bold uppercase tracking-wider text-sky-700">
                Step 1 · Supplier document
              </p>
              <h3 className="mt-1 text-lg font-bold text-slate-900">
                Who are we buying from?
              </h3>
            </div>
            {selectedVendor && (
              <span className="rounded-lg bg-white px-3 py-2 text-xs font-semibold text-slate-600">
                Vendor selected
              </span>
            )}
          </div>
        </div>

        <div className="grid gap-4 p-5 sm:grid-cols-2 xl:grid-cols-4">
          <label className="text-sm font-semibold text-slate-700 xl:col-span-1">
            Supplier *
            <select
              className={inputClass + ' mt-1.5'}
              value={vid}
              disabled={busy || vendorLoading}
              onChange={e => setVid(e.target.value)}
            >
              <option value="">
                {vendorLoading ? 'Loading suppliers…' : 'Select supplier'}
              </option>
              {vendors.map(vendor => (
                <option
                  key={vendor.vendorId}
                  value={vendor.vendorId}
                >
                  {vendor.name}
                  {vendor.outstanding
                    ? ' · Owe ' + bdt(vendor.outstanding)
                    : ''}
                </option>
              ))}
            </select>
          </label>

          <label className="text-sm font-semibold text-slate-700">
            Supplier invoice number
            <input
              className={inputClass + ' mt-1.5'}
              placeholder="Enter supplier's reference"
              value={supplierNo}
              disabled={busy}
              onChange={e => setSupplierNo(e.target.value)}
            />
          </label>

          <label className="text-sm font-semibold text-slate-700">
            Purchase date
            <input
              type="date"
              className={inputClass + ' mt-1.5'}
              value={date}
              disabled={busy}
              onChange={e => setDate(e.target.value)}
            />
            <span className="mt-1 block text-xs font-normal text-slate-400">
              Leave blank to use today.
            </span>
          </label>

          <label className="text-sm font-semibold text-slate-700">
            Payment due date
            <input
              type="date"
              className={inputClass + ' mt-1.5'}
              value={due}
              disabled={busy}
              onChange={e => setDue(e.target.value)}
            />
            <span className="mt-1 block text-xs font-normal text-slate-400">
              Leave blank to use vendor terms.
            </span>
          </label>
        </div>

        {vendorError && (
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-amber-100 bg-amber-50 px-5 py-3 text-sm text-amber-800">
            <span>{vendorError}</span>
            <button
              type="button"
              className="font-semibold underline"
              onClick={loadVendors}
            >
              Retry
            </button>
          </div>
        )}

        {!vendorLoading && !vendorError && !vendors.length && (
          <div className="border-t border-amber-100 bg-amber-50 px-5 py-3 text-sm text-amber-800">
            No suppliers found. Add a vendor on the Vendors page first.
          </div>
        )}
      </section>

      {/* Product entry */}
      <section className={card + ' overflow-hidden'}>
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 px-5 py-4">
          <div>
            <p className="text-xs font-bold uppercase tracking-wider text-sky-700">
              Step 2 · Purchase lines
            </p>
            <h3 className="mt-1 text-lg font-bold text-slate-900">
              What did we purchase?
            </h3>
          </div>
          <span className="rounded-lg bg-slate-100 px-3 py-2 text-xs font-semibold text-slate-600">
            {cart.length} product{cart.length === 1 ? '' : 's'}
          </span>
        </div>

        <div className="p-5">
          <div className="relative">
            <label className="mb-1.5 block text-sm font-semibold text-slate-700">
              Find a product
            </label>
            <div className="relative">
              <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-lg text-slate-400">
                ⌕
              </span>
              <input
                className={inputClass + ' pl-10'}
                placeholder="Type product name or SKU…"
                value={q}
                disabled={busy || productLoading}
                onChange={e => setQ(e.target.value)}
                onKeyDown={e => {
                  if (e.key === 'Escape') setQ('');
                  if (e.key === 'Enter' && matches.length === 1) {
                    e.preventDefault();
                    add(matches[0]);
                  }
                }}
              />
            </div>

            {!!matches.length && (
              <ul className="absolute z-30 mt-1 max-h-72 w-full overflow-y-auto rounded-xl border border-slate-200 bg-white shadow-xl">
                {matches.map(product => {
                  const alreadyAdded = cart.some(
                    line => line.p.productId === product.productId,
                  );

                  return (
                    <li key={product.productId}>
                      <button
                        type="button"
                        disabled={busy || alreadyAdded}
                        className="flex w-full items-center justify-between gap-3 border-b border-slate-100 px-4 py-3 text-left transition last:border-0 hover:bg-sky-50 disabled:cursor-not-allowed disabled:opacity-50"
                        onClick={() => add(product)}
                      >
                        <span className="min-w-0">
                          <span className="block truncate font-semibold text-slate-900">
                            {product.name}
                          </span>
                          <span className="mt-1 block text-xs text-slate-500">
                            {product.sku} · {product.unit}
                          </span>
                        </span>
                        <span className="shrink-0 text-right">
                          <span className="block text-sm font-semibold text-slate-700">
                            Last cost {bdt(product.purchasePrice || 0)}
                          </span>
                          <span className="mt-1 block text-xs text-slate-400">
                            Stock {qtyFmt(product.qty)}
                          </span>
                          <span className="mt-1 block text-xs font-semibold text-sky-700">
                            {alreadyAdded ? 'Already added' : '+ Add product'}
                          </span>
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>

          {productLoading && (
            <p className="mt-4 text-sm text-slate-500">
              Loading product catalogue…
            </p>
          )}

          {loadError && (
            <div className="mt-4 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-800">
              <span>{loadError}</span>
              <button
                type="button"
                className="font-semibold underline"
                onClick={loadProducts}
              >
                Retry
              </button>
            </div>
          )}

          {!productLoading && !loadError && !cart.length && (
            <div className="mt-5 rounded-2xl border border-dashed border-slate-300 bg-slate-50 px-5 py-12 text-center">
              <div className="text-3xl">📦</div>
              <h4 className="mt-3 font-bold text-slate-800">
                No purchase lines yet
              </h4>
              <p className="mt-1 text-sm text-slate-500">
                Search for a product above to begin entering this supplier bill.
              </p>
            </div>
          )}

          {!!cart.length && (
            <div className="mt-5 overflow-x-auto rounded-xl border border-slate-200">
              <table className="w-full min-w-[680px] text-sm">
                <thead className="bg-slate-50">
                  <tr>
                    <th className={th}>Product</th>
                    <th className={th}>Quantity</th>
                    <th className={th}>Unit cost</th>
                    <th className={th + ' text-right'}>Line amount</th>
                    <th className={th}></th>
                  </tr>
                </thead>
                <tbody>
                  {cart.map((line, index) => {
                    const qty = parseQty(line.qty);
                    const cost = parseBdt(line.cost);
                    const lineTotal = quote?.lines?.[index]?.lineTotal ??
                      lineEstimate(line);

                    return (
                      <tr
                        key={line.p.productId}
                        className="border-t border-slate-100 align-top"
                      >
                        <td className={td}>
                          <p className="font-semibold text-slate-900">
                            {line.p.name}
                          </p>
                          <p className="mt-1 text-xs text-slate-500">
                            {line.p.sku}
                          </p>
                          <p className="mt-1 text-xs text-slate-400">
                            Current stock: {qtyFmt(line.p.qty)} {line.p.unit}
                          </p>
                        </td>

                        <td className={td}>
                          <input
                            aria-label={'Quantity for ' + line.p.name}
                            className="w-24 rounded-lg border border-slate-200 px-2.5 py-2 outline-none focus:border-sky-500"
                            inputMode="decimal"
                            value={line.qty}
                            disabled={busy}
                            onChange={e =>
                              setLine(index, 'qty', e.target.value)
                            }
                          />
                          <p className="mt-1 text-xs text-slate-400">
                            {line.p.unit}
                          </p>
                          {(!qty ||
                            notWhole(line.p.unit, qty)) && (
                            <p className="mt-1 text-xs text-red-700">
                              Check quantity
                            </p>
                          )}
                        </td>

                        <td className={td}>
                          <div className="relative">
                            <span className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-xs text-slate-400">
                              ৳
                            </span>
                            <input
                              aria-label={'Unit cost for ' + line.p.name}
                              className="w-28 rounded-lg border border-slate-200 py-2 pl-6 pr-2 outline-none focus:border-sky-500"
                              inputMode="decimal"
                              value={line.cost}
                              disabled={busy}
                              onChange={e =>
                                setLine(index, 'cost', e.target.value)
                              }
                            />
                          </div>
                          {cost === null && (
                            <p className="mt-1 text-xs text-red-700">
                              Invalid cost
                            </p>
                          )}
                        </td>

                        <td className={td + ' text-right font-semibold tabular-nums text-slate-900'}>
                          {bdt(lineTotal)}
                        </td>

                        <td className={td + ' text-right'}>
                          <button
                            type="button"
                            disabled={busy}
                            className="rounded-lg px-2 py-1 text-xs font-semibold text-red-600 hover:bg-red-50 disabled:opacity-40"
                            onClick={() =>
                              removeLine(line.p.productId)
                            }
                          >
                            Remove
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </section>

      {/* Payment and totals */}
      {!!cart.length && (
        <section className={card + ' overflow-hidden'}>
          <div className="border-b border-slate-100 px-5 py-4">
            <p className="text-xs font-bold uppercase tracking-wider text-sky-700">
              Step 3 · Settlement
            </p>
            <h3 className="mt-1 text-lg font-bold text-slate-900">
              Payment and purchase total
            </h3>
          </div>

          <div className="grid gap-5 p-5 lg:grid-cols-[minmax(0,1fr)_320px]">
            <div className="space-y-4">
              <div>
                <h4 className="font-semibold text-slate-800">
                  How much are we paying now?
                </h4>
                <p className="mt-1 text-sm text-slate-500">
                  Record one or more payment methods. The unpaid balance remains payable to the supplier.
                </p>
              </div>

              <PayLines
                methods={methods}
                lines={pays}
                onChange={setPays}
              />

              <button
                type="button"
                className="text-sm font-semibold text-sky-700 hover:underline disabled:opacity-50"
                disabled={total === null || busy}
                onClick={() =>
                  setPays([
                    {
                      ...emptyLine(methods[0]?.code),
                      amount: ((total || 0) / 100).toFixed(2),
                    },
                  ])
                }
              >
                Set payment to full purchase amount
              </button>

              {!pp.ok && (
                <p role="alert" className="text-sm text-red-700">
                  {pp.error}
                </p>
              )}

              {dueAmount !== null && dueAmount < 0 && (
                <p role="alert" className="text-sm text-red-700">
                  Payment is greater than the purchase total.
                </p>
              )}
            </div>

            <aside className="rounded-2xl bg-slate-900 p-5 text-white">
              <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                Purchase summary
              </p>

              <div className="mt-4">
                <p className="text-sm text-slate-400">
                  {quote ? 'Server-quoted total' : 'Estimated total'}
                </p>
                <p className="mt-1 text-3xl font-bold tracking-tight">
                  {total === null ? '—' : bdt(total)}
                </p>
              </div>

              {quote?.vatTotal > 0 && (
                <div className="mt-3 flex justify-between border-t border-white/10 pt-3 text-sm">
                  <span className="text-slate-400">Input VAT</span>
                  <span>{bdt(quote.vatTotal)}</span>
                </div>
              )}

              <div className="mt-4 space-y-3 border-t border-white/10 pt-4 text-sm">
                <div className="flex justify-between gap-3">
                  <span className="text-slate-400">Paid now</span>
                  <span className="font-semibold">{bdt(paid)}</span>
                </div>
                <div className="flex justify-between gap-3">
                  <span className="text-slate-400">Outstanding</span>
                  <span className="font-semibold text-amber-300">
                    {dueAmount === null ? '—' : bdt(Math.max(0, dueAmount))}
                  </span>
                </div>
              </div>

              {quoteLoading && (
                <p className="mt-4 text-xs text-sky-200">
                  Calculating server quote…
                </p>
              )}

              {quoteError && (
                <p role="alert" className="mt-4 rounded-lg bg-red-950/60 p-3 text-xs text-red-200">
                  Quote unavailable: {quoteError}
                </p>
              )}

              {!quote && !quoteLoading && !quoteError && (
                <p className="mt-4 text-xs text-slate-400">
                  Waiting for the server's purchase quote before saving.
                </p>
              )}

              <button
                type="button"
                className="mt-5 w-full rounded-xl bg-white px-4 py-3 text-sm font-bold text-slate-900 transition hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-40"
                disabled={!canSave}
                onClick={save}
              >
                {busy ? 'Saving purchase…' : 'Save purchase'}
              </button>
              <p className="mt-3 text-center text-xs text-slate-400">
                Saving this purchase records the supplier bill and payment details.
              </p>
            </aside>
          </div>
        </section>
      )}
    </div>
  );
}

// ─────────────────────────────────────────────────────────────
// Purchase history
// ─────────────────────────────────────────────────────────────

function History() {
  const [list, setList] = useState<any[]>([]);
  const [search, setSearch] = useState('');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');

  const [detail, setDetail] = useState<PurchaseDetail | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailError, setDetailError] = useState('');

  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState('');
  const [reversing, setReversing] = useState(false);

  const listRequestRef = useRef(0);
  const detailRequestRef = useRef(0);

  async function load() {
    const requestId = ++listRequestRef.current;
    setLoading(true);
    setErr('');

    try {
      const result = await call<any[]>('listPurchases', {
        search,
        from: from || undefined,
        to: to || undefined,
      });

      if (requestId === listRequestRef.current) {
        setList(result);
      }
    } catch (e: any) {
      if (requestId === listRequestRef.current) {
        setErr(e.message || 'Could not load purchase history.');
      }
    } finally {
      if (requestId === listRequestRef.current) {
        setLoading(false);
      }
    }
  }

  useEffect(() => {
    load();
    return () => {
      listRequestRef.current += 1;
    };
  }, [search, from, to]);

  async function openDetail(purchaseId: string) {
    const requestId = ++detailRequestRef.current;

    setDetail(null);
    setDetailError('');
    setDetailLoading(true);

    try {
      const result = await call<PurchaseDetail>(
        'getPurchase',
        { purchaseId },
      );

      if (requestId === detailRequestRef.current) {
        setDetail(result);
      }
    } catch (e: any) {
      if (requestId === detailRequestRef.current) {
        setDetailError(e.message || 'Could not load purchase details.');
      }
    } finally {
      if (requestId === detailRequestRef.current) {
        setDetailLoading(false);
      }
    }
  }

  function closeDetail() {
    detailRequestRef.current += 1;
    setDetail(null);
    setDetailError('');
    setDetailLoading(false);
  }

  async function reverse() {
    if (!detail || reversing) return;

    const reason = await ask(
      'Reason for reversing this purchase (required):',
    );

    if (!reason) return;

    setReversing(true);
    setErr('');

    try {
      await call('reverseDocument', {
        txnId: detail.purchase.txnId,
        reason,
      });

      closeDetail();
      await load();
    } catch (e: any) {
      setErr(e.message || 'Could not reverse this purchase.');
    } finally {
      setReversing(false);
    }
  }

  const selectedId = detail?.purchase?.purchaseId;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h3 className="text-lg font-bold text-slate-900">
            Purchase register
          </h3>
          <p className="mt-1 text-sm text-slate-500">
            Search supplier bills, review balances and inspect transaction details.
          </p>
        </div>
        <span className="rounded-lg bg-slate-100 px-3 py-2 text-xs font-semibold text-slate-600">
          {loading ? 'Loading…' : `${list.length} records`}
        </span>
      </div>

      {err && (
        <p role="alert" className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
          {err}
        </p>
      )}

      {/* Register filters */}
      <section className={card + ' grid gap-3 p-4 sm:grid-cols-[minmax(0,1fr)_180px_180px_auto]'}>
        <label className="text-xs font-bold uppercase tracking-wide text-slate-500">
          Search supplier or invoice
          <input
            className={inputClass + ' mt-1.5'}
            placeholder="Invoice number, supplier…"
            value={search}
            onChange={e => setSearch(e.target.value)}
          />
        </label>

        <label className="text-xs font-bold uppercase tracking-wide text-slate-500">
          From date
          <input
            type="date"
            className={inputClass + ' mt-1.5'}
            value={from}
            onChange={e => setFrom(e.target.value)}
          />
        </label>

        <label className="text-xs font-bold uppercase tracking-wide text-slate-500">
          To date
          <input
            type="date"
            className={inputClass + ' mt-1.5'}
            value={to}
            onChange={e => setTo(e.target.value)}
          />
        </label>

        <div className="flex items-end">
          <button
            type="button"
            className={secondaryButton + ' w-full'}
            disabled={loading}
            onClick={load}
          >
            Refresh
          </button>
        </div>
      </section>

      {/* Purchase register */}
      <section className={card + ' overflow-hidden'}>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[720px] text-sm">
            <thead className="bg-slate-50">
              <tr>
                <th className={th}>Supplier bill</th>
                <th className={th}>Date</th>
                <th className={th}>Vendor</th>
                <th className={th + ' text-right'}>Total</th>
                <th className={th}>Payment status</th>
                <th className={th}></th>
              </tr>
            </thead>
            <tbody>
              {list.map(purchase => (
                <tr
                  key={purchase.purchaseId}
                  className={
                    'border-t border-slate-100 transition hover:bg-slate-50 ' +
                    (selectedId === purchase.purchaseId
                      ? 'bg-sky-50'
                      : '')
                  }
                >
                  <td className={td}>
                    <button
                      type="button"
                      className="text-left font-semibold text-sky-800 hover:underline"
                      onClick={() => openDetail(purchase.purchaseId)}
                    >
                      {purchase.invoiceNo || purchase.purchaseId}
                    </button>
                  </td>
                  <td className={td + ' whitespace-nowrap text-slate-600'}>
                    {purchase.date}
                  </td>
                  <td className={td + ' font-medium text-slate-800'}>
                    {purchase.vendorName}
                  </td>
                  <td className={td + ' text-right font-semibold tabular-nums'}>
                    {bdt(purchase.total)}
                  </td>
                  <td className={td}>
                    <span className="rounded-full bg-slate-100 px-2.5 py-1 text-xs font-semibold text-slate-700">
                      {purchase.payStatus}
                    </span>
                  </td>
                  <td className={td + ' text-right'}>
                    <button
                      type="button"
                      className="text-sm font-semibold text-sky-700 hover:underline"
                      onClick={() => openDetail(purchase.purchaseId)}
                    >
                      View details
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>

          {loading && (
            <div className="p-10 text-center text-sm text-slate-500">
              Loading purchase records…
            </div>
          )}

          {!loading && !err && !list.length && (
            <div className="p-10 text-center">
              <div className="text-3xl">🧾</div>
              <p className="mt-3 font-semibold text-slate-800">
                No purchase records found
              </p>
              <p className="mt-1 text-sm text-slate-500">
                Try changing your search or date filters.
              </p>
            </div>
          )}
        </div>
      </section>

      {/* Focused purchase detail overlay */}
      {(detailLoading || detailError || detail) && (
        <div
          className="fixed inset-0 z-50 flex justify-end bg-slate-950/40"
          onMouseDown={e => {
            if (e.target === e.currentTarget) closeDetail();
          }}
        >
          <section
            role="dialog"
            aria-modal="true"
            aria-label="Purchase details"
            className="flex h-full w-full max-w-2xl flex-col overflow-hidden bg-white shadow-2xl"
          >
            <header className="flex items-start justify-between gap-4 border-b border-slate-200 px-5 py-4">
              <div>
                <p className="text-xs font-bold uppercase tracking-wider text-sky-700">
                  Purchase record
                </p>
                <h3 className="mt-1 text-xl font-bold text-slate-900">
                  {detail?.purchase?.invoiceNo ||
                    (detailLoading ? 'Loading details…' : 'Purchase details')}
                </h3>
                {detail?.purchase && (
                  <p className="mt-1 text-sm text-slate-500">
                    {detail.purchase.date} · {detail.purchase.vendor?.name}
                  </p>
                )}
              </div>
              <button
                type="button"
                aria-label="Close purchase details"
                className="rounded-lg border border-slate-200 px-3 py-2 text-sm font-semibold text-slate-600 hover:bg-slate-50"
                onClick={closeDetail}
              >
                ✕
              </button>
            </header>

            {detailLoading && (
              <div className="flex flex-1 items-center justify-center text-sm text-slate-500">
                Loading purchase details…
              </div>
            )}

            {detailError && (
              <div className="m-5 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-800">
                {detailError}
              </div>
            )}

            {detail && (
              <div className="flex-1 space-y-5 overflow-y-auto p-5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-semibold text-slate-700">
                    {detail.purchase.status}
                  </span>
                  <span className="text-xs text-slate-500">
                    {detail.purchase.purchaseId}
                  </span>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div className="rounded-xl bg-slate-50 p-4">
                    <p className="text-xs text-slate-500">Purchase total</p>
                    <p className="mt-1 text-xl font-bold text-slate-900">
                      {bdt(detail.purchase.total)}
                    </p>
                  </div>
                  <div className="rounded-xl bg-slate-50 p-4">
                    <p className="text-xs text-slate-500">Due date</p>
                    <p className="mt-1 text-lg font-semibold text-slate-900">
                      {detail.purchase.dueDate || '—'}
                    </p>
                  </div>
                </div>

                <section>
                  <h4 className="mb-3 font-bold text-slate-800">
                    Purchased items
                  </h4>
                  <div className="overflow-x-auto rounded-xl border border-slate-200">
                    <table className="w-full min-w-[430px] text-sm">
                      <thead className="bg-slate-50">
                        <tr>
                          <th className={th}>Product</th>
                          <th className={th + ' text-right'}>Quantity</th>
                          <th className={th + ' text-right'}>Unit cost</th>
                          <th className={th + ' text-right'}>Amount</th>
                        </tr>
                      </thead>
                      <tbody>
                        {detail.items.map((item: any, index: number) => (
                          <tr
                            key={item.productId || index}
                            className="border-t border-slate-100"
                          >
                            <td className={td + ' font-medium'}>
                              {item.name}
                            </td>
                            <td className={td + ' text-right tabular-nums'}>
                              {qtyFmt(item.qty)}
                            </td>
                            <td className={td + ' text-right tabular-nums'}>
                              {bdt(item.unitCost)}
                            </td>
                            <td className={td + ' text-right font-semibold tabular-nums'}>
                              {bdt(item.lineTotal)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </section>

                <section className="rounded-xl border border-slate-200 p-4">
                  <h4 className="font-bold text-slate-800">
                    Financial breakdown
                  </h4>
                  {detail.purchase.vatTotal > 0 && (
                    <div className="mt-3 flex justify-between text-sm">
                      <span className="text-slate-500">Input VAT</span>
                      <span>{bdt(detail.purchase.vatTotal)}</span>
                    </div>
                  )}
                  <div className="mt-3 flex justify-between text-sm font-semibold">
                    <span>Purchase total</span>
                    <span>{bdt(detail.purchase.total)}</span>
                  </div>
                  <div className="mt-2 flex justify-between text-sm">
                    <span className="text-slate-500">Paid</span>
                    <span>{bdt(detail.purchase.paid)}</span>
                  </div>
                  <div className="mt-2 flex justify-between border-t border-slate-100 pt-3 font-bold text-amber-800">
                    <span>Outstanding</span>
                    <span>{bdt(detail.purchase.due)}</span>
                  </div>
                </section>

                {!!detail.payments.length && (
                  <section>
                    <h4 className="mb-3 font-bold text-slate-800">
                      Payment history
                    </h4>
                    <div className="space-y-3">
                      {detail.payments.map((payment: any) => (
                        <div
                          key={payment.paymentId}
                          className="rounded-xl border border-slate-200 p-3"
                        >
                          <div className="flex flex-wrap justify-between gap-2">
                            <span className="text-sm font-semibold text-slate-800">
                              {payment.date}
                            </span>
                            <span className="font-bold tabular-nums text-slate-900">
                              {bdt(payment.amount)}
                            </span>
                          </div>
                          <p className="mt-2 text-xs text-slate-500">
                            {payment.lines
                              .map((line: any) =>
                                line.method + ' ' + bdt(line.amount),
                              )
                              .join(' · ')}
                          </p>
                        </div>
                      ))}
                    </div>
                  </section>
                )}

                {detail.purchase.status === 'POSTED' && (
                  <div className="border-t border-slate-100 pt-4">
                    <p className="mb-3 text-xs text-slate-500">
                      Reversal changes the posted transaction. Only proceed when the purchase genuinely needs to be reversed.
                    </p>
                    <button
                      type="button"
                      disabled={reversing}
                      className="rounded-xl border border-red-200 px-4 py-2.5 text-sm font-semibold text-red-700 hover:bg-red-50 disabled:opacity-50"
                      onClick={reverse}
                    >
                      {reversing ? 'Reversing…' : 'Reverse this purchase'}
                    </button>
                  </div>
                )}
              </div>
            )}
          </section>
        </div>
      )}
    </div>
  );
}

// ─────────────────────────────────────────────────────────────
// Purchases page
// ─────────────────────────────────────────────────────────────

export default function Purchases() {
  const [tab, setTab] = useState<'new' | 'history'>('new');

  return (
    <div className="space-y-5">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-xs font-bold uppercase tracking-wider text-sky-700">
            Supplier management
          </p>
          <h2 className="mt-1 text-2xl font-bold tracking-tight text-slate-900">
            Purchases
          </h2>
          <p className="mt-1 text-sm text-slate-500">
            Record incoming stock, supplier bills and payments.
          </p>
        </div>

        <div className="flex rounded-xl border border-slate-200 bg-white p-1">
          <button
            type="button"
            aria-pressed={tab === 'new'}
            onClick={() => setTab('new')}
            className={
              'rounded-lg px-4 py-2 text-sm font-semibold transition ' +
              (tab === 'new'
                ? 'bg-slate-900 text-white shadow-sm'
                : 'text-slate-600 hover:bg-slate-50')
            }
          >
            + New purchase
          </button>
          <button
            type="button"
            aria-pressed={tab === 'history'}
            onClick={() => setTab('history')}
            className={
              'rounded-lg px-4 py-2 text-sm font-semibold transition ' +
              (tab === 'history'
                ? 'bg-slate-900 text-white shadow-sm'
                : 'text-slate-600 hover:bg-slate-50')
            }
          >
            Purchase register
          </button>
        </div>
      </header>

      {tab === 'new' ? <NewPurchase /> : <PurchaseHistory />}
    </div>
  );
}
