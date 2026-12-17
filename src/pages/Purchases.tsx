
import { useEffect, useRef, useState } from 'react';
import { ApiError, call } from '../api/client';
import { ask } from '../lib/ui';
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

type Line = { p: Prod; qty: string; cost: string };

const FALLBACK: Method[] = [
  { code: 'CASH', label: 'Cash' },
  { code: 'BANK', label: 'Bank' },
  { code: 'BKASH', label: 'bKash' },
  { code: 'NAGAD', label: 'Nagad' },
];

const box =
  'w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900 focus:border-sky-600 focus:outline-none focus:ring-2 focus:ring-sky-100';

const btn =
  'rounded-lg bg-accent px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-accent-dark disabled:cursor-not-allowed disabled:opacity-60';

const secondary =
  'rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-50';

const card = 'rounded-xl border border-sky-100 bg-white shadow-sm';

const th = 'px-3 py-3 text-left text-xs font-semibold uppercase tracking-wide text-slate-500';
const td = 'px-3 py-3';

function Metric({
  label,
  value,
  detail,
  tone = 'blue',
}: {
  label: string;
  value: string;
  detail?: string;
  tone?: 'blue' | 'green' | 'amber';
}) {
  const tones = {
    blue: 'bg-sky-50 text-sky-800',
    green: 'bg-emerald-50 text-emerald-800',
    amber: 'bg-amber-50 text-amber-800',
  };

  return (
    <div className={card + ' p-4'}>
      <p className="text-sm font-medium text-slate-500">{label}</p>
      <p className="mt-2 text-2xl font-bold tracking-tight text-slate-900">
        {value}
      </p>
      {detail && (
        <span className={'mt-2 inline-flex rounded-full px-2 py-1 text-xs font-medium ' + tones[tone]}>
          {detail}
        </span>
      )}
    </div>
  );
}

// ─── New purchase ────────────────────────────────────────────
function NewPurchase() {
  const [vendors, setVendors] = useState<any[]>([]);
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
  const [err, setErr] = useState('');
  const [done, setDone] = useState<any>(null);
  const [busy, setBusy] = useState(false);

  const key = useRef(crypto.randomUUID());

  const loadProds = () =>
    call<Prod[]>('listProducts', {}).then(setProds);

  useEffect(() => {
    loadProds();

    call<any[]>('listVendors', {})
      .then(setVendors)
      .catch((e: any) => setErr(e.message));

    call<Method[]>('listPaymentMethods', {})
      .then(m => {
        setMethods(m);
        setPays([emptyLine(m[0]?.code)]);
      })
      .catch(() => {});
  }, []);

  function payload(): any | null {
    if (!vid) return null;

    const items: any[] = [];

    for (const l of cart) {
      const qty = parseQty(l.qty);
      const cost = parseBdt(l.cost);

      if (!qty || cost === null || notWhole(l.p.unit, qty)) {
        return null;
      }

      items.push({
        productId: l.p.productId,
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

  // Ask the server for the authoritative purchase quote.
  useEffect(() => {
    key.current = crypto.randomUUID();
    setQuote(null);

    if (!cart.length) return;

    const b = payload();
    if (!b) return;

    let stale = false;

    const t = setTimeout(() => {
      call('quotePurchase', b)
        .then(r => {
          if (stale) return;
          setQuote(r);
          setErr('');
        })
        .catch((e: any) => {
          if (!stale) {
            setErr(
              e.message +
                (/Unknown action/.test(e.message)
                  ? ' The backend may need its latest deployment.'
                  : '')
            );
          }
        });
    }, 400);

    return () => {
      stale = true;
      clearTimeout(t);
    };
  }, [cart, vid, date]);

  useEffect(() => {
    key.current = crypto.randomUUID();
  }, [pays, due, supplierNo]);

  const matches = q.trim()
    ? prods
        .filter(p =>
          (p.name + ' ' + p.sku)
            .toLowerCase()
            .includes(q.trim().toLowerCase())
        )
        .slice(0, 8)
    : [];

  const add = (p: Prod) => {
    setDone(null);
    setQ('');

    setCart(c =>
      c.some(l => l.p.productId === p.productId)
        ? c
        : [
            ...c,
            {
              p,
              qty: '1',
              cost: ((p.purchasePrice || 0) / 100).toFixed(2),
            },
          ]
    );
  };

  const setLine = (
    i: number,
    k: 'qty' | 'cost',
    v: string
  ) => {
    setCart(cart.map((l, j) =>
      j === i ? { ...l, [k]: v } : l
    ));
  };

  const pp = toPayload(pays);
  const paid = pp.ok ? pp.total : 0;

  const estimate = (): number | null =>
    payload()
      ? cart.reduce(
          (s, l) =>
            s +
            Math.round(
              (parseQty(l.qty) || 0) *
              (parseBdt(l.cost) || 0) /
              1000
            ),
          0
        )
      : null;

  const total = quote ? quote.total : estimate();
  const dueAmt = total === null ? null : total - paid;

  async function save() {
    setErr('');

    const b = payload();

    if (!b) {
      return setErr(
        vid
          ? 'Check quantities and costs. Use valid numbers.'
          : 'Choose a vendor first.'
      );
    }

    if (!pp.ok) return setErr(pp.error);

    setBusy(true);

    try {
      const r = await call(
        'createPurchase',
        {
          ...b,
          payments: pp.lines,
          dueDate: due || undefined,
        },
        key.current
      );

      setDone(r);
      setCart([]);
      setPays([emptyLine(methods[0]?.code)]);
      setSupplierNo('');
      setDue('');
      setDate('');

      loadProds();
      call<any[]>('listVendors', {}).then(setVendors);
    } catch (e: any) {
      setErr(
        e.message +
          (e instanceof ApiError && e.code === 'NETWORK'
            ? ' You may retry Save once. The same request key protects against duplicate posting.'
            : '')
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-5">
      {done && (
        <div role="status" className="rounded-xl border border-green-200 bg-green-50 p-4 text-sm text-green-900">
          <p className="font-semibold">Purchase saved successfully</p>
          <p className="mt-1">
            Reference: {done.supplierInvoiceNo || done.purchaseId}
          </p>
          <p className="mt-1">
            Total {bdt(done.total)} · Paid {bdt(done.paid)}
            {done.due > 0 && (
              <> · <b>Outstanding {bdt(done.due)}</b> (by {done.dueDate})</>
            )}
          </p>
          <p className="mt-1 text-xs">Stock has been updated.</p>
        </div>
      )}

      {err && (
        <p role="alert" className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {err}
        </p>
      )}

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Metric
          label="Selected vendor"
          value={vendors.find(v => v.vendorId === vid)?.name || 'Not selected'}
          detail="Supplier"
        />
        <Metric
          label="Items in purchase"
          value={String(cart.length)}
          detail="Different products"
          tone="green"
        />
        <Metric
          label="Purchase total"
          value={total === null ? '—' : bdt(total)}
          detail={quote ? 'Server quote' : 'Estimated total'}
        />
        <Metric
          label="Payment outstanding"
          value={dueAmt === null ? '—' : bdt(Math.max(0, dueAmt))}
          detail="Payable to vendor"
          tone={dueAmt && dueAmt > 0 ? 'amber' : 'green'}
        />
      </div>

      <section className={card + ' space-y-4 p-4 sm:p-5'}>
        <div>
          <h3 className="text-lg font-semibold text-slate-900">
            Purchase information
          </h3>
          <p className="mt-1 text-sm text-slate-500">
            Select the supplier and enter the supplier invoice details.
          </p>
        </div>

        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          <label className="text-sm font-medium text-slate-700">
            Vendor *
            <select
              className={box + ' mt-1'}
              value={vid}
              onChange={e => setVid(e.target.value)}
            >
              <option value="">Choose vendor…</option>
              {vendors.map(v => (
                <option key={v.vendorId} value={v.vendorId}>
                  {v.name}
                  {v.outstanding
                    ? ' (we owe ' + bdt(v.outstanding) + ')'
                    : ''}
                </option>
              ))}
            </select>
          </label>

          <label className="text-sm font-medium text-slate-700">
            Supplier invoice number
            <input
              className={box + ' mt-1'}
              placeholder="Optional"
              value={supplierNo}
              onChange={e => setSupplierNo(e.target.value)}
            />
          </label>

          <label className="text-sm font-medium text-slate-700">
            Purchase date
            <input
              type="date"
              className={box + ' mt-1'}
              value={date}
              onChange={e => setDate(e.target.value)}
            />
            <span className="mt-1 block text-xs font-normal text-slate-500">
              Blank means today.
            </span>
          </label>

          <label className="text-sm font-medium text-slate-700">
            Payment due date
            <input
              type="date"
              className={box + ' mt-1'}
              value={due}
              onChange={e => setDue(e.target.value)}
            />
            <span className="mt-1 block text-xs font-normal text-slate-500">
              Blank uses vendor terms.
            </span>
          </label>
        </div>

        {!vendors.length && (
          <div className="rounded-lg bg-amber-50 p-3 text-sm text-amber-800">
            No vendors found. Add a vendor on the Vendors page before creating a purchase.
          </div>
        )}
      </section>

      <section className={card + ' space-y-4 p-4 sm:p-5'}>
        <div>
          <h3 className="text-lg font-semibold text-slate-900">
            Add products
          </h3>
          <p className="mt-1 text-sm text-slate-500">
            Search by product name or SKU to add items to this purchase.
          </p>
        </div>

        <div className="relative">
          <input
            aria-label="Search product to buy"
            className={box}
            placeholder="Search product name or SKU..."
            value={q}
            onChange={e => setQ(e.target.value)}
          />

          {!!matches.length && (
            <ul className="absolute z-20 mt-1 max-h-72 w-full overflow-y-auto rounded-xl border border-slate-200 bg-white shadow-xl">
              {matches.map(p => (
                <li key={p.productId}>
                  <button
                    type="button"
                    className="flex w-full flex-wrap items-center justify-between gap-2 border-b border-slate-100 px-4 py-3 text-left hover:bg-sky-50"
                    onClick={() => add(p)}
                  >
                    <span>
                      <span className="block font-semibold text-slate-900">
                        {p.name}
                      </span>
                      <span className="text-xs text-slate-500">{p.sku}</span>
                    </span>
                    <span className="text-right text-xs text-slate-600">
                      Last cost {bdt(p.purchasePrice || 0)}
                      <br />
                      Stock: {qtyFmt(p.qty)} {p.unit}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>

        {!cart.length && (
          <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50 px-4 py-10 text-center">
            <div className="text-3xl">📦</div>
            <p className="mt-3 font-semibold text-slate-800">
              No products added yet
            </p>
            <p className="mt-1 text-sm text-slate-500">
              Search above to add products to this purchase.
            </p>
          </div>
        )}

        {!!cart.length && (
          <div className="overflow-x-auto rounded-lg border border-slate-100">
            <table className="w-full min-w-[650px] text-left text-sm">
              <thead className="bg-sky-50">
                <tr>
                  <th className={th}>Product</th>
                  <th className={th}>Quantity</th>
                  <th className={th}>Unit cost ৳</th>
                  <th className={th + ' text-right'}>Line total</th>
                  <th className={th}></th>
                </tr>
              </thead>
              <tbody>
                {cart.map((l, i) => {
                  const lineTotal = quote?.lines?.[i]?.lineTotal ??
                    Math.round(
                      (parseQty(l.qty) || 0) *
                      (parseBdt(l.cost) || 0) /
                      1000
                    );

                  return (
                    <tr key={l.p.productId} className="border-t border-slate-100">
                      <td className={td}>
                        <div className="font-semibold text-slate-900">
                          {l.p.name}
                        </div>
                        <div className="mt-1 text-xs text-slate-500">
                          {l.p.sku} · Current stock {qtyFmt(l.p.qty)} {l.p.unit}
                        </div>
                      </td>

                      <td className={td}>
                        <input
                          aria-label={'Quantity for ' + l.p.name}
                          className="w-24 rounded-lg border border-slate-300 px-2 py-2"
                          inputMode="decimal"
                          value={l.qty}
                          onChange={e => setLine(i, 'qty', e.target.value)}
                        />
                        <div className="mt-1 text-xs text-slate-500">{l.p.unit}</div>
                        {notWhole(l.p.unit, parseQty(l.qty)) && (
                          <p className="text-xs text-red-700">
                            Whole {l.p.unit} only
                          </p>
                        )}
                      </td>

                      <td className={td}>
                        <input
                          aria-label={'Unit cost for ' + l.p.name}
                          className="w-28 rounded-lg border border-slate-300 px-2 py-2"
                          inputMode="decimal"
                          value={l.cost}
                          onChange={e => setLine(i, 'cost', e.target.value)}
                        />
                      </td>

                      <td className={td + ' text-right font-semibold tabular-nums'}>
                        {bdt(lineTotal)}
                      </td>

                      <td className={td + ' text-right'}>
                        <button
                          type="button"
                          className="text-sm font-medium text-red-600 hover:underline"
                          onClick={() =>
                            setCart(cart.filter((_, j) => j !== i))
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
      </section>

      {!!cart.length && (
        <section className={card + ' space-y-4 p-4 sm:p-5'}>
          <div>
            <h3 className="text-lg font-semibold text-slate-900">
              Payment and summary
            </h3>
            <p className="mt-1 text-sm text-slate-500">
              Record how much you are paying now. The remaining amount becomes payable to the vendor.
            </p>
          </div>

          <div className="rounded-xl bg-sky-50 p-4">
            <div className="flex items-center justify-between gap-3">
              <span className="text-sm font-medium text-slate-600">
                Purchase total
              </span>
              <span className="text-2xl font-bold text-slate-900">
                {total === null ? '—' : bdt(total)}
              </span>
            </div>

            {!quote && (
              <p className="mt-1 text-right text-xs text-slate-500">
                Estimated until server quote arrives
              </p>
            )}

            {quote?.vatTotal > 0 && (
              <p className="mt-2 text-right text-xs text-slate-600">
                Includes input VAT {bdt(quote.vatTotal)}
              </p>
            )}
          </div>

          <div>
            <h4 className="mb-2 font-semibold text-slate-800">
              Payment methods
            </h4>
            <PayLines
              methods={methods}
              lines={pays}
              onChange={setPays}
            />
            <button
              type="button"
              className="mt-3 text-sm font-medium text-sky-700 hover:underline"
              disabled={total === null}
              onClick={() =>
                setPays([
                  {
                    ...emptyLine(methods[0]?.code),
                    amount: ((total || 0) / 100).toFixed(2),
                  },
                ])
              }
            >
              Pay the full amount now
            </button>
          </div>

          <div className="grid gap-3 border-t border-slate-100 pt-4 sm:grid-cols-2">
            <div className="rounded-lg bg-slate-50 p-3">
              <p className="text-xs text-slate-500">Paid now</p>
              <p className="mt-1 text-lg font-semibold text-slate-900">
                {bdt(paid)}
              </p>
            </div>

            <div className="rounded-lg bg-amber-50 p-3">
              <p className="text-xs text-amber-800">Outstanding to vendor</p>
              <p className="mt-1 text-lg font-semibold text-amber-900">
                {dueAmt === null ? '—' : bdt(dueAmt)}
              </p>
            </div>
          </div>

          {dueAmt !== null && dueAmt < 0 && (
            <p role="alert" className="text-sm text-red-700">
              The payment amount is greater than the purchase total. Please check it.
            </p>
          )}

          <button
            className={btn + ' w-full sm:w-auto'}
            disabled={busy || total === null}
            onClick={save}
          >
            {busy ? 'Saving purchase…' : 'Save purchase'}
          </button>
        </section>
      )}
    </div>
  );
}

// ─── Purchase history ────────────────────────────────────────
function History() {
  const [list, setList] = useState<any[]>([]);
  const [search, setSearch] = useState('');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [d, setD] = useState<any>(null);
  const [err, setErr] = useState('');

  const load = () =>
    call<any[]>('listPurchases', {
      search,
      from: from || undefined,
      to: to || undefined,
    })
      .then(setList)
      .catch(e => setErr(e.message));

  useEffect(() => { load(); }, [search, from, to]);

  async function reverse() {
    const reason = await ask(
      'Reason for reversing this purchase (required):'
    );

    if (!reason) return;

    try {
      await call('reverseDocument', {
        txnId: d.purchase.txnId,
        reason,
      });

      setD(null);
      load();
    } catch (e: any) {
      setErr(e.message);
    }
  }

  return (
    <div className="space-y-4">
      <div>
        <h3 className="text-lg font-semibold text-slate-900">
          Purchase history
        </h3>
        <p className="mt-1 text-sm text-slate-500">
          Find previous supplier bills and review their payment details.
        </p>
      </div>

      {err && (
        <p role="alert" className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {err}
        </p>
      )}

      <div className={card + ' grid gap-3 p-3 sm:grid-cols-3'}>
        <label className="text-sm font-medium text-slate-700 sm:col-span-1">
          Search
          <input
            aria-label="Search bill or vendor"
            className={box + ' mt-1'}
            placeholder="Bill number or vendor..."
            value={search}
            onChange={e => setSearch(e.target.value)}
          />
        </label>

        <label className="text-sm font-medium text-slate-700">
          From
          <input
            aria-label="From"
            title="From"
            type="date"
            className={box + ' mt-1'}
            value={from}
            onChange={e => setFrom(e.target.value)}
          />
        </label>

        <label className="text-sm font-medium text-slate-700">
          To
          <input
            aria-label="To"
            title="To"
            type="date"
            className={box + ' mt-1'}
            value={to}
            onChange={e => setTo(e.target.value)}
          />
        </label>
      </div>

      <div className="grid items-start gap-4 xl:grid-cols-2">
        <div className={card + ' overflow-hidden'}>
          <div className="border-b border-slate-100 px-4 py-3">
            <h4 className="font-semibold text-slate-800">Purchase records</h4>
            <p className="mt-1 text-xs text-slate-500">
              {list.length} records found
            </p>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full min-w-[550px] text-sm">
              <thead className="bg-sky-50">
                <tr>
                  <th className={th}>Bill</th>
                  <th className={th}>Date</th>
                  <th className={th}>Vendor</th>
                  <th className={th + ' text-right'}>Total</th>
                  <th className={th}>Status</th>
                </tr>
              </thead>
              <tbody>
                {list.map(s => (
                  <tr
                    key={s.purchaseId}
                    className={
                      'cursor-pointer border-t border-slate-100 transition hover:bg-sky-50 ' +
                      (d?.purchase?.purchaseId === s.purchaseId
                        ? 'bg-sky-50'
                        : '')
                    }
                    onClick={() =>
                      call('getPurchase', { purchaseId: s.purchaseId })
                        .then(setD)
                        .catch((e: any) => setErr(e.message))
                    }
                  >
                    <td className={td + ' font-medium text-sky-800'}>
                      {s.invoiceNo}
                    </td>
                    <td className={td}>{s.date}</td>
                    <td className={td}>{s.vendorName}</td>
                    <td className={td + ' text-right font-medium tabular-nums'}>
                      {bdt(s.total)}
                    </td>
                    <td className={td}>
                      <span className="rounded-full bg-slate-100 px-2 py-1 text-xs font-medium text-slate-700">
                        {s.payStatus}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>

            {!list.length && (
              <p className="p-8 text-center text-sm text-slate-500">
                No purchases found for these filters.
              </p>
            )}
          </div>
        </div>

        {d && (
          <div className={card + ' space-y-4 p-4'}>
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <h3 className="text-lg font-bold text-slate-900">
                  {d.purchase.invoiceNo}
                </h3>
                <p className="mt-1 text-sm text-slate-500">
                  {d.purchase.date} · {d.purchase.vendor?.name}
                </p>
              </div>

              <span className="rounded-full bg-sky-50 px-3 py-1 text-xs font-semibold text-sky-800">
                {d.purchase.status}
              </span>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="rounded-lg bg-slate-50 p-3">
                <p className="text-xs text-slate-500">Purchase total</p>
                <p className="mt-1 font-semibold">{bdt(d.purchase.total)}</p>
              </div>
              <div className="rounded-lg bg-slate-50 p-3">
                <p className="text-xs text-slate-500">Payment due date</p>
                <p className="mt-1 font-semibold">
                  {d.purchase.dueDate || '—'}
                </p>
              </div>
            </div>

            <div>
              <h4 className="mb-2 font-semibold text-slate-800">Items</h4>
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <tbody>
                    {d.items.map((i: any, k: number) => (
                      <tr key={k} className="border-t border-slate-100">
                        <td className="py-2">
                          <div className="font-medium">{i.name}</div>
                        </td>
                        <td className="py-2 text-right text-slate-600">
                          {qtyFmt(i.qty)} × {bdt(i.unitCost)}
                        </td>
                        <td className="py-2 text-right font-medium">
                          {bdt(i.lineTotal)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            <div className="space-y-2 border-t border-slate-100 pt-3 text-sm">
              {d.purchase.vatTotal > 0 && (
                <div className="flex justify-between">
                  <span className="text-slate-500">Input VAT</span>
                  <span>{bdt(d.purchase.vatTotal)}</span>
                </div>
              )}

              <div className="flex justify-between font-semibold">
                <span>Total</span>
                <span>{bdt(d.purchase.total)}</span>
              </div>

              <div className="flex justify-between">
                <span className="text-slate-500">Paid</span>
                <span>{bdt(d.purchase.paid)}</span>
              </div>

              <div className="flex justify-between font-semibold text-amber-800">
                <span>Outstanding</span>
                <span>{bdt(d.purchase.due)}</span>
              </div>
            </div>

            {!!d.payments.length && (
              <div>
                <h4 className="mb-2 font-semibold text-slate-800">
                  Payment history
                </h4>
                {d.payments.map((p: any) => (
                  <div
                    key={p.paymentId}
                    className="border-t border-slate-100 py-2 text-sm"
                  >
                    <p className="font-medium">
                      {p.date} · {bdt(p.amount)}
                    </p>
                    <p className="mt-1 text-xs text-slate-500">
                      {p.lines.map((l: any) =>
                        l.method + ' ' + bdt(l.amount)
                      ).join(', ')}
                    </p>
                  </div>
                ))}
              </div>
            )}

            {d.purchase.status === 'POSTED' && (
              <button
                className="rounded-lg border border-red-200 px-3 py-2 text-sm font-medium text-red-700 hover:bg-red-50"
                onClick={reverse}
              >
                Reverse this purchase
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

// ─── Purchases page ──────────────────────────────────────────
export default function Purchases() {
  const [tab, setTab] = useState<'new' | 'history'>('new');

  const tabs = [
    { key: 'new' as const, label: 'New purchase' },
    { key: 'history' as const, label: 'Purchase history' },
  ];

  return (
    <div className="space-y-5">
      <div>
        <h2 className="text-2xl font-bold tracking-tight text-slate-900">
          Purchases
        </h2>
        <p className="mt-1 text-sm text-slate-500">
          Record supplier purchases, payments and outstanding balances.
        </p>
      </div>

      <div className="border-b border-sky-200">
        <nav className="-mb-px flex gap-2" aria-label="Purchase sections">
          {tabs.map(t => (
            <button
              key={t.key}
              type="button"
              onClick={() => setTab(t.key)}
              aria-current={tab === t.key ? 'page' : undefined}
              className={
                'border-b-2 px-4 py-3 text-sm font-semibold transition ' +
                (tab === t.key
                  ? 'border-sky-700 text-sky-800'
                  : 'border-transparent text-slate-500 hover:text-slate-800')
              }
            >
              {t.label}
            </button>
          ))}
        </nav>
      </div>

      {tab === 'new' ? <NewPurchase /> : <History />}
    </div>
  );
}
