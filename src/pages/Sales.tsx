
import { useCallback, useDeferredValue, useEffect, useMemo, useRef, useState } from 'react';
import { ApiError, call } from '../api/client';
import { useAuth } from '../auth';
import { bdt, parseBdt, parseQty, qtyFmt } from '../lib/money';
import { downloadPdf } from '../lib/pdf';
import { notWhole } from '../lib/units';
import PayLines, { emptyLine, toPayload, type Method, type PayLine } from '../components/PayLines';

type Prod = {
  productId: string;
  sku: string;
  name: string;
  unit: string;
  category?: string;
  sellingPrice: number;
  qty: number;
  purchasePrice?: number;
};

type Cust = {
  customerId: string;
  name: string;
  phone: string;
  isWalkIn: boolean;
  outstanding: number;
};

type Line = {
  p: Prod;
  qty: string;
  price: string;
  disc: string;
};

const FALLBACK: Method[] = [
  { code: 'CASH', label: 'Cash' },
  { code: 'BANK', label: 'Bank' },
  { code: 'BKASH', label: 'bKash' },
  { code: 'NAGAD', label: 'Nagad' },
];

const WALK = 'CUS-000001';
const box = 'rounded-md border border-slate-300 px-3 py-2';
const btn = 'rounded-md bg-slate-900 px-4 py-2 text-white disabled:opacity-60';

const catOf = (p: Prod) => p.category?.trim() || 'Other';

// ═══ POINT OF SALE ═══
// The server remains responsible for pricing, VAT, totals and saving sales.
export default function Pos() {
  const admin = useAuth().user?.role === 'ADMIN';

  const [prods, setProds] = useState<Prod[]>([]);
  const [custs, setCusts] = useState<Cust[]>([]);
  const [methods, setMethods] = useState<Method[]>(FALLBACK);

  const [q, setQ] = useState('');
  const deferredQuery = useDeferredValue(q);

  const [cat, setCat] = useState('All');
  const [pay, setPay] = useState(false);
  const [openId, setOpenId] = useState('');

  const [loading, setLoading] = useState(true);
  const [productError, setProductError] = useState('');
  const [customerError, setCustomerError] = useState('');

  const [cart, setCart] = useState<Line[]>([]);
  const [cid, setCid] = useState(WALK);

  const [invDisc, setInvDisc] = useState('');
  const [due, setDue] = useState('');
  const [pays, setPays] = useState<PayLine[]>([emptyLine()]);

  const [quote, setQuote] = useState<any>(null);
  const [err, setErr] = useState('');
  const [done, setDone] = useState<any>(null);
  const [busy, setBusy] = useState(false);

  const [inv, setInv] = useState<{
    s: 'busy' | 'ready' | 'error';
    d?: any;
    msg?: string;
  } | null>(null);

  const key = useRef(crypto.randomUUID());

  // Product loading now reports errors and can safely be reused after a sale.
  const loadProds = useCallback(async () => {
    setLoading(true);
    setProductError('');

    try {
      const data = await call<Prod[]>('listProducts', {});
      setProds(data);
    } catch (e: any) {
      setProductError(e.message || 'Could not load products.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadProds();

    call<Cust[]>('listCustomers', {})
      .then(data => {
        setCusts(data);
        setCustomerError('');
      })
      .catch((e: any) => {
        setCustomerError(e.message || 'Could not load customers.');
      });

    call<Method[]>('listPaymentMethods', {})
      .then(m => {
        if (m.length) {
          setMethods(m);
          setPays([emptyLine(m[0]?.code)]);
        }
      })
      .catch(() => {
        // Older backend: keep the built-in payment methods.
      });
  }, [loadProds]);

  // Build the exact payload the server needs to price the sale.
  function payload(): any | null {
    const items: any[] = [];

    for (const l of cart) {
      const qty = parseQty(l.qty);

      if (!qty || notWhole(l.p.unit, qty)) return null;

      const disc = l.disc.trim() ? parseBdt(l.disc) : 0;
      if (disc === null) return null;

      const it: any = {
        productId: l.p.productId,
        qty,
      };

      if (disc) it.discount = disc;

      // Only an Admin may change a selling price.
      if (admin) {
        const pr = parseBdt(l.price);
        if (pr === null) return null;
        if (pr !== l.p.sellingPrice) it.unitPrice = pr;
      }

      items.push(it);
    }

    const inv = invDisc.trim() ? parseBdt(invDisc) : 0;
    if (inv === null) return null;

    const b: any = {
      customerId: cid,
      items,
    };

    if (inv) b.invoiceDiscount = inv;

    return b;
  }

  // Ask the server for the exact total after changes.
  // VAT, discounts and rounding remain server-controlled.
  useEffect(() => {
    key.current = crypto.randomUUID();
    setQuote(null);

    if (!cart.length) return;

    const b = payload();
    if (!b) return;

    let stale = false;

    const t = setTimeout(() => {
      call('quoteSale', b)
        .then(r => {
          if (stale) return;
          setQuote(r);
          setErr('');
        })
        .catch((e: any) => {
          if (stale) return;

          setErr(
            e.message +
              (/Unknown action/.test(e.message)
                ? ' The backend is out of date: replace the Code file and deploy a new version.'
                : '')
          );
        });
    }, 400);

    return () => {
      stale = true;
      clearTimeout(t);
    };
  }, [cart, cid, invDisc]);

  // A payment or due-date change creates a new sale attempt key.
  useEffect(() => {
    key.current = crypto.randomUUID();
  }, [pays, due]);

  // Memoized categories and product filtering reduce repeated work while typing.
  const cats = useMemo(
    () => ['All', ...Array.from(new Set(prods.map(catOf))).sort()],
    [prods]
  );

  const searchTerm = deferredQuery.trim().toLowerCase();

  const shown = useMemo(
    () =>
      prods.filter(p => {
        const matchesCategory = cat === 'All' || catOf(p) === cat;
        const matchesSearch = (p.name + ' ' + p.sku)
          .toLowerCase()
          .includes(searchTerm);

        return matchesCategory && matchesSearch;
      }),
    [prods, cat, searchTerm]
  );

  // Avoid repeatedly searching the cart for every product card.
  const cartQtyById = useMemo(() => {
    const result = new Map<string, string>();

    for (const line of cart) {
      result.set(line.p.productId, line.qty);
    }

    return result;
  }, [cart]);

  const add = (p: Prod) => {
    setDone(null);
    setQ('');
    setPay(false);

    setTimeout(() => {
      document
        .getElementById('line-' + p.productId)
        ?.scrollIntoView({ block: 'nearest' });
    }, 50);

    setCart(current => {
      const i = current.findIndex(
        l => l.p.productId === p.productId
      );

      if (i >= 0) {
        return current.map((l, j) =>
          j === i
            ? {
                ...l,
                qty: String((parseQty(l.qty) || 0) / 1000 + 1),
              }
            : l
        );
      }

      return [
        ...current,
        {
          p,
          qty: '1',
          price: (p.sellingPrice / 100).toFixed(2),
          disc: '',
        },
      ];
    });
  };

  const setLine = (
    i: number,
    k: 'qty' | 'price' | 'disc',
    v: string
  ) => {
    setCart(current =>
      current.map((l, j) =>
        j === i ? { ...l, [k]: v } : l
      )
    );
  };

  const step = (i: number, by: number) => {
    const n = (parseQty(cart[i].qty) || 0) + by * 1000;

    if (n > 0) {
      setLine(i, 'qty', String(n / 1000));
    }
  };

  const pp = toPayload(pays);
  const paid = pp.ok ? pp.total : 0;

  // Instant estimate until the server quote arrives.
  const lineEst = (l: Line): number => {
    const price = admin
      ? parseBdt(l.price) ?? l.p.sellingPrice
      : l.p.sellingPrice;

    const d = l.disc.trim()
      ? parseBdt(l.disc) || 0
      : 0;

    return (
      Math.round((parseQty(l.qty) || 0) * price / 1000) - d
    );
  };

  const estimate = (): number | null => {
    if (!payload()) return null;

    return (
      cart.reduce((s, l) => s + lineEst(l), 0) -
      (invDisc.trim() ? parseBdt(invDisc) || 0 : 0)
    );
  };

  const total = quote ? quote.total : estimate();
  const dueAmt = total === null ? null : total - paid;

  // Invoice PDF is prepared after the sale is saved.
  function prepareInvoice(saleId: string) {
    setInv({ s: 'busy' });

    call('getInvoice', { saleId })
      .then(d => setInv({ s: 'ready', d }))
      .catch((e: any) =>
        setInv({ s: 'error', msg: e.message })
      );
  }

  async function sell() {
    setErr('');

    const b = payload();

    if (!b) {
      return setErr(
        'Check quantities, prices and discounts (numbers only).'
      );
    }

    if (!pp.ok) return setErr(pp.error);

    setBusy(true);

    try {
      const r = await call(
        'createSale',
        {
          ...b,
          payments: pp.lines,
          dueDate: due || undefined,
        },
        key.current
      );

      setDone(r);
      setPay(false);

      prepareInvoice(r.saleId);

      setCart([]);
      setInvDisc('');
      setDue('');
      setPays([emptyLine(methods[0]?.code)]);
      setCid(WALK);

      loadProds();
    } catch (e: any) {
      setErr(
        e.message +
          (e instanceof ApiError && e.code === 'NETWORK'
            ? ' Press Sell again once. The same key means it cannot be saved twice.'
            : '')
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-4">
      <h2 className="text-xl font-semibold">Sell</h2>

      {done && (
        <div className="rounded-md bg-green-50 p-3 text-green-900">
          Sale saved. Invoice <b>{done.invoiceNo}</b>: total{' '}
          {bdt(done.total)}, paid {bdt(done.paid)}
          {done.due > 0 && (
            <>
              , <b>due {bdt(done.due)}</b> (by {done.dueDate})
            </>
          )}

          <div className="mt-2">
            {inv?.s === 'busy' && (
              <span>Preparing invoice PDF…</span>
            )}

            {inv?.s === 'ready' && (
              <button
                className="underline"
                onClick={() =>
                  downloadPdf(inv.d.base64, inv.d.name)
                }
              >
                Download invoice (PDF)
              </button>
            )}

            {inv?.s === 'error' && (
              <span>
                Invoice not ready ({inv.msg}){' '}
                <button
                  className="underline"
                  onClick={() => prepareInvoice(done.saleId)}
                >
                  Retry invoice
                </button>
              </span>
            )}
          </div>
        </div>
      )}

      {err && (
        <p role="alert" className="text-sm text-red-700">
          {err}
        </p>
      )}

      <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_24rem]">
        <section className="space-y-3">
          <input
            className={box + ' w-full'}
            placeholder="Search by name or code"
            value={q}
            onChange={e => setQ(e.target.value)}
            onKeyDown={e => {
              if (e.key !== 'Enter' || !q.trim()) return;

              // Use the current input value for Enter, not the deferred results.
              const term = q.trim().toLowerCase();

              const first = prods.find(p => {
                const matchesCategory =
                  cat === 'All' || catOf(p) === cat;

                const matchesSearch = (
                  p.name + ' ' + p.sku
                )
                  .toLowerCase()
                  .includes(term);

                return (
                  matchesCategory &&
                  matchesSearch &&
                  p.qty > 0
                );
              });

              if (first) add(first);
            }}
          />

          <div className="flex gap-2 overflow-x-auto pb-1">
            {cats.map(c => (
              <button
                key={c}
                type="button"
                aria-pressed={cat === c}
                onClick={() => setCat(c)}
                className={
                  'whitespace-nowrap rounded-full border px-3 py-1 text-sm ' +
                  (cat === c
                    ? 'border-sky-700 bg-sky-700 text-white'
                    : 'border-sky-200 bg-white')
                }
              >
                {c}
              </button>
            ))}
          </div>

          {productError && (
            <div
              role="alert"
              className="rounded-md border border-red-200 bg-red-50 p-3 text-sm text-red-800"
            >
              <p>{productError}</p>
              <button
                type="button"
                className="mt-1 underline"
                onClick={loadProds}
              >
                Retry loading products
              </button>
            </div>
          )}

          <div className="grid grid-cols-2 gap-3 xl:grid-cols-3">
            {shown.map(p => {
              const inCart = cartQtyById.get(p.productId);

              return (
                <button
                  key={p.productId}
                  type="button"
                  disabled={p.qty <= 0}
                  onClick={() => add(p)}
                  className="flex flex-col gap-1 rounded-lg border border-sky-200 bg-white p-3 text-left hover:border-sky-600 disabled:opacity-50"
                >
                  <span className="font-medium">
                    {p.name}
                    {inCart && (
                      <span className="ml-1 rounded bg-sky-700 px-1.5 text-xs text-white">
                        ✓ {inCart}
                      </span>
                    )}
                  </span>

                  <span className="text-xs text-slate-500">
                    {p.sku}
                  </span>

                  <span className="mt-auto font-semibold text-sky-800">
                    {bdt(p.sellingPrice)}
                  </span>

                  <span className="text-xs text-slate-500">
                    {p.qty > 0
                      ? qtyFmt(p.qty) + ' ' + p.unit + ' in stock'
                      : 'Out of stock'}
                  </span>
                </button>
              );
            })}
          </div>

          {!shown.length && (
            <p className="text-slate-500">
              {loading
                ? 'Loading products…'
                : productError
                  ? 'Products could not be loaded.'
                  : 'No products to show.'}
            </p>
          )}
        </section>

        <section
          id="bill"
          className="flex max-h-[85vh] flex-col gap-2 rounded-lg border border-sky-200 bg-white p-3 lg:sticky lg:top-2 lg:max-h-[calc(100vh-1rem)]"
        >
          <h3 className="font-semibold">
            {pay ? 'Payment' : 'Current bill'}{' '}
            <span className="text-sm font-normal text-slate-500">
              ({cart.length} items)
            </span>
          </h3>

          {!cart.length && (
            <p className="text-sm text-slate-500">
              Choose a product to start the bill.
            </p>
          )}

          <div className="min-h-0 flex-1 overflow-y-auto">
            {!pay &&
              cart.map((l, i) => {
                const lt = quote?.lines?.[i]?.lineGross;
                const id = l.p.productId;
                const cost = l.p.purchasePrice || 0;

                const warn = [
                  notWhole(l.p.unit, parseQty(l.qty)) &&
                    l.p.unit + ' must be a whole number',

                  (parseQty(l.qty) || 0) > l.p.qty &&
                    'More than stock (' + qtyFmt(l.p.qty) + ')',

                  admin &&
                    cost > 0 &&
                    (parseBdt(l.price) ?? 0) < cost &&
                    'Price is below purchase price',

                  lineEst(l) < 0 &&
                    'Discount is more than the line',
                ]
                  .filter(Boolean)
                  .join(' · ');

                return (
                  <div
                    key={id}
                    id={'line-' + id}
                    className="border-b border-sky-100 py-2 text-sm"
                  >
                    <div className="flex justify-between gap-2">
                      <button
                        type="button"
                        className="text-left font-medium"
                        aria-expanded={openId === id}
                        onClick={() =>
                          setOpenId(openId === id ? '' : id)
                        }
                      >
                        {i + 1}. {l.p.name}{' '}
                        {openId === id ? '▴' : '▾'}
                      </button>

                      <b>
                        {bdt(
                          lt === undefined ? lineEst(l) : lt
                        )}
                      </b>
                    </div>

                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        aria-label="Less"
                        className="rounded border px-2.5 py-1"
                        onClick={() => step(i, -1)}
                      >
                        −
                      </button>

                      <input
                        aria-label={'Quantity of ' + l.p.name}
                        className="w-16 rounded border border-slate-300 py-1 text-center"
                        inputMode="decimal"
                        value={l.qty}
                        onChange={e =>
                          setLine(i, 'qty', e.target.value)
                        }
                      />

                      <button
                        type="button"
                        aria-label="More"
                        className="rounded border px-2.5 py-1"
                        onClick={() => step(i, 1)}
                      >
                        +
                      </button>

                      <span className="ml-1 text-slate-500">
                        × {l.price}
                      </span>

                      <button
                        type="button"
                        className="ml-auto underline"
                        onClick={() =>
                          setCart(current =>
                            current.filter((_, j) => j !== i)
                          )
                        }
                      >
                        Remove
                      </button>
                    </div>

                    {openId === id && (
                      <div className="mt-1 grid grid-cols-2 gap-2">
                        <label>
                          Price ৳
                          <input
                            className={box + ' w-full'}
                            inputMode="decimal"
                            disabled={!admin}
                            value={l.price}
                            onChange={e =>
                              setLine(i, 'price', e.target.value)
                            }
                          />
                        </label>

                        <label>
                          Discount ৳
                          <input
                            className={box + ' w-full'}
                            inputMode="decimal"
                            value={l.disc}
                            onChange={e =>
                              setLine(i, 'disc', e.target.value)
                            }
                          />
                        </label>
                      </div>
                    )}

                    {warn && (
                      <p className="text-amber-700">
                        ⚠ {warn}
                      </p>
                    )}
                  </div>
                );
              })}

            {pay && !!cart.length && (
              <div className="space-y-2">
                <label className="block text-sm">
                  Customer
                  <select
                    className={box + ' w-full'}
                    value={cid}
                    onChange={e => setCid(e.target.value)}
                  >
                    {custs.map(c => (
                      <option
                        key={c.customerId}
                        value={c.customerId}
                      >
                        {c.name}
                        {c.phone ? ' · ' + c.phone : ''}
                        {c.outstanding
                          ? ' (owes ' + bdt(c.outstanding) + ')'
                          : ''}
                      </option>
                    ))}
                  </select>
                </label>

                {customerError && (
                  <p role="alert" className="text-xs text-amber-700">
                    Customer list could not be loaded: {customerError}
                  </p>
                )}

                <label className="block text-sm">
                  Invoice discount ৳
                  <input
                    className={box + ' w-full'}
                    inputMode="decimal"
                    value={invDisc}
                    onChange={e => setInvDisc(e.target.value)}
                  />
                </label>

                {dueAmt !== null && dueAmt > 0 && (
                  <label className="block text-sm">
                    Due date (default: customer's credit days)
                    <input
                      type="date"
                      className={box + ' w-full'}
                      value={due}
                      onChange={e => setDue(e.target.value)}
                    />
                  </label>
                )}

                <div className="text-sm">Full payment by:</div>

                <div className="grid grid-cols-4 gap-2">
                  {methods.map(m => (
                    <button
                      key={m.code}
                      type="button"
                      disabled={total === null}
                      className="rounded-md border border-sky-300 bg-sky-50 py-2 text-sm"
                      onClick={() =>
                        setPays([
                          {
                            ...emptyLine(m.code),
                            amount: ((total || 0) / 100).toFixed(2),
                          },
                        ])
                      }
                    >
                      {m.label}
                    </button>
                  ))}
                </div>

                <PayLines
                  methods={methods}
                  lines={pays}
                  onChange={setPays}
                />

                <div className="text-sm">
                  Paid {bdt(paid)}
                  {dueAmt !== null &&
                    (dueAmt > 0 ? (
                      <b className="text-amber-700">
                        {' '}
                        · Due {bdt(dueAmt)} (credit)
                      </b>
                    ) : dueAmt < 0 ? (
                      <b className="text-red-700">
                        {' '}
                        · Paid more than the total
                      </b>
                    ) : (
                      ' · Fully paid'
                    ))}
                </div>
              </div>
            )}
          </div>

          {!!cart.length && (
            <div className="space-y-2 border-t border-sky-200 pt-2">
              <div className="text-xl">
                Total <b>{total === null ? '…' : bdt(total)}</b>

                {total !== null && !quote && (
                  <span className="text-sm text-slate-500">
                    {' '}
                    (estimate)
                  </span>
                )}

                {quote?.vatTotal > 0 && (
                  <span className="text-sm text-slate-500">
                    {' '}
                    (incl. VAT {bdt(quote.vatTotal)})
                  </span>
                )}
              </div>

              {(total === null || total < 0) && (
                <p role="alert" className="text-sm text-red-700">
                  Check quantity, price and discount.
                </p>
              )}

              {!pay ? (
                <button
                  type="button"
                  className={btn + ' w-full'}
                  disabled={total === null || total < 0}
                  onClick={() => setPay(true)}
                >
                  Continue to payment
                </button>
              ) : (
                <div className="flex gap-2">
                  <button
                    type="button"
                    className="underline"
                    onClick={() => setPay(false)}
                  >
                    Back to items
                  </button>

                  <button
                    className={btn + ' flex-1'}
                    disabled={
                      busy || total === null || total < 0
                    }
                    onClick={sell}
                  >
                    {busy ? 'Saving…' : 'Sell'}
                  </button>
                </div>
              )}
            </div>
          )}
        </section>
      </div>

      {!!cart.length && (
        <button
          type="button"
          className="sticky bottom-2 w-full rounded-md bg-sky-800 py-3 text-white shadow-lg lg:hidden"
          onClick={() =>
            document.getElementById('bill')?.scrollIntoView()
          }
        >
          View bill · {cart.length} items ·{' '}
          {total === null ? '…' : bdt(total)}
        </button>
      )}
    </div>
  );
}
