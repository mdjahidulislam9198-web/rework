
import { useEffect, useRef, useState } from 'react';
import { call, mayHaveSaved } from '../api/client';
import { useAuth } from '../auth';
import { bdt, parseBdt, parseQty, qtyFmt } from '../lib/money';
import { downloadPdf } from '../lib/pdf';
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

type InvoiceState =
  | { s: 'busy' }
  | { s: 'ready'; d: any }
  | { s: 'error'; msg: string }
  | null;

const FALLBACK: Method[] = [
  { code: 'CASH', label: 'Cash' },
  { code: 'BANK', label: 'Bank' },
  { code: 'BKASH', label: 'bKash' },
  { code: 'NAGAD', label: 'Nagad' },
];

const WALK = 'CUS-000001';

const inputClass =
  'w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-800 outline-none transition focus:border-sky-500 focus:ring-2 focus:ring-sky-100 disabled:cursor-not-allowed disabled:bg-slate-100';

const primaryButton =
  'rounded-xl bg-sky-700 px-4 py-3 font-semibold text-white shadow-sm transition hover:bg-sky-800 disabled:cursor-not-allowed disabled:opacity-50';

export default function Pos() {
  const admin = useAuth().user?.role === 'ADMIN';

  const [prods, setProds] = useState<Prod[]>([]);
  const [custs, setCusts] = useState<Cust[]>([]);
  const [methods, setMethods] = useState<Method[]>(FALLBACK);

  const [q, setQ] = useState('');
  const [cat, setCat] = useState('All');
  const [pay, setPay] = useState(false);
  const [openId, setOpenId] = useState('');

  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [customerError, setCustomerError] = useState('');

  const [cart, setCart] = useState<Line[]>([]);
  const [cid, setCid] = useState(WALK);
  const [invDisc, setInvDisc] = useState('');
  const [due, setDue] = useState('');
  const [pays, setPays] = useState<PayLine[]>([emptyLine()]);

  const [quote, setQuote] = useState<any>(null);
  const [quoteLoading, setQuoteLoading] = useState(false);
  const [quoteError, setQuoteError] = useState('');

  const [err, setErr] = useState('');
  const [done, setDone] = useState<any>(null);
  const [busy, setBusy] = useState(false);
  const [inv, setInv] = useState<InvoiceState>(null);

  // These refs protect against overlapping requests and rapid repeated clicks.
  const quoteRequestRef = useRef(0);
  const productRequestRef = useRef(0);
  const invoiceRequestRef = useRef(0);
  const sellLockRef = useRef(false);
  const key = useRef(crypto.randomUUID());

  async function loadProds() {
    const requestId = ++productRequestRef.current;
    setLoading(true);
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
        setLoading(false);
      }
    }
  }

  useEffect(() => {
    loadProds();

    call<Cust[]>('listCustomers', {})
      .then(setCusts)
      .catch((e: any) =>
        setCustomerError(e.message || 'Could not load customers.'),
      );

    call<Method[]>('listPaymentMethods', {})
      .then(m => {
        if (m.length) {
          setMethods(m);
          setPays([emptyLine(m[0].code)]);
        }
      })
      .catch(() => {
        // Keep the built-in methods for older backends.
      });

    return () => {
      productRequestRef.current += 1;
      quoteRequestRef.current += 1;
      invoiceRequestRef.current += 1;
    };
  }, []);

  // Build the existing sale payload. The backend remains authoritative
  // for stock, pricing, discounts, tax and final sale validation.
  function payload(): any | null {
    const items: any[] = [];

    for (const line of cart) {
      const qty = parseQty(line.qty);

      if (!qty || notWhole(line.p.unit, qty)) return null;

      const discount = line.disc.trim()
        ? parseBdt(line.disc)
        : 0;

      if (discount === null) return null;

      const item: any = {
        productId: line.p.productId,
        qty,
      };

      if (discount) item.discount = discount;

      if (admin) {
        const price = parseBdt(line.price);
        if (price === null) return null;
        if (price !== line.p.sellingPrice) item.unitPrice = price;
      }

      items.push(item);
    }

    const invoiceDiscount = invDisc.trim()
      ? parseBdt(invDisc)
      : 0;

    if (invoiceDiscount === null) return null;

    const body: any = {
      customerId: cid,
      items,
    };

    if (invoiceDiscount) {
      body.invoiceDiscount = invoiceDiscount;
    }

    return body;
  }

  // Obtain a fresh server quote whenever bill inputs change.
  useEffect(() => {
    const requestId = ++quoteRequestRef.current;

    key.current = crypto.randomUUID();
    setQuote(null);
    setQuoteError('');

    const body = payload();

    if (!cart.length || !body) {
      setQuoteLoading(false);
      return;
    }

    setQuoteLoading(true);

    const timer = window.setTimeout(() => {
      call('quoteSale', body)
        .then(result => {
          if (requestId !== quoteRequestRef.current) return;
          setQuote(result);
          setQuoteError('');
        })
        .catch((e: any) => {
          if (requestId !== quoteRequestRef.current) return;

          setQuoteError(
            (e.message || 'Could not calculate the server quote.') +
              (/Unknown action/.test(e.message || '')
                ? ' The backend may need to be updated and redeployed.'
                : ''),
          );
        })
        .finally(() => {
          if (requestId === quoteRequestRef.current) {
            setQuoteLoading(false);
          }
        });
    }, 400);

    return () => {
      window.clearTimeout(timer);
      if (requestId === quoteRequestRef.current) {
        quoteRequestRef.current += 1;
      }
    };
  }, [cart, cid, invDisc]);

  // A new payment breakdown or due date is a new submission attempt.
  useEffect(() => {
    key.current = crypto.randomUUID();
  }, [pays, due]);

  const catOf = (p: Prod) => p.category?.trim() || 'Other';

  const cats = [
    'All',
    ...Array.from(new Set(prods.map(catOf))).sort(),
  ];

  const shown = prods.filter(product => {
    const matchesCategory =
      cat === 'All' || catOf(product) === cat;

    const searchText =
      (product.name + ' ' + product.sku).toLowerCase();

    return (
      matchesCategory &&
      searchText.includes(q.trim().toLowerCase())
    );
  });

  function add(product: Prod) {
    if (product.qty <= 0 || busy) return;

    setDone(null);
    setErr('');
    setQ('');
    setPay(false);

    setCart(current => {
      const index = current.findIndex(
        line => line.p.productId === product.productId,
      );

      if (index >= 0) {
        return current.map((line, i) =>
          i === index
            ? {
                ...line,
                qty: String(
                  ((parseQty(line.qty) || 0) / 1000) + 1,
                ),
              }
            : line,
        );
      }

      return [
        ...current,
        {
          p: product,
          qty: '1',
          price: (product.sellingPrice / 100).toFixed(2),
          disc: '',
        },
      ];
    });
  }

  function setLine(
    index: number,
    field: 'qty' | 'price' | 'disc',
    value: string,
  ) {
    setCart(current =>
      current.map((line, i) =>
        i === index ? { ...line, [field]: value } : line,
      ),
    );
  }

  function step(index: number, by: number) {
    const current = parseQty(cart[index].qty) || 0;
    const next = current + by * 1000;

    if (next > 0) {
      setLine(index, 'qty', String(next / 1000));
    }
  }

  const pp = toPayload(pays);
  const paid = pp.ok ? pp.total : 0;

  function lineEst(line: Line): number {
    const price = admin
      ? parseBdt(line.price) ?? line.p.sellingPrice
      : line.p.sellingPrice;

    const discount = line.disc.trim()
      ? parseBdt(line.disc) || 0
      : 0;

    return (
      Math.round(
        ((parseQty(line.qty) || 0) * price) / 1000,
      ) - discount
    );
  }

  function estimate(): number | null {
    if (!payload()) return null;

    return (
      cart.reduce((sum, line) => sum + lineEst(line), 0) -
      (invDisc.trim() ? parseBdt(invDisc) || 0 : 0)
    );
  }

  const total = quote ? quote.total : estimate();
  const dueAmt = total === null ? null : total - paid;

  function prepareInvoice(saleId: string) {
    const requestId = ++invoiceRequestRef.current;
    setInv({ s: 'busy' });

    call('getInvoice', { saleId })
      .then(data => {
        if (requestId === invoiceRequestRef.current) {
          setInv({ s: 'ready', d: data });
        }
      })
      .catch((e: any) => {
        if (requestId === invoiceRequestRef.current) {
          setInv({
            s: 'error',
            msg: e.message || 'Could not prepare invoice.',
          });
        }
      });
  }

  async function sell() {
    if (sellLockRef.current || busy) return;

    setErr('');

    const body = payload();

    if (!body) {
      setErr(
        'Check quantities, prices and discounts. Please enter valid numbers.',
      );
      return;
    }

    if (!pp.ok) {
      setErr(pp.error);
      return;
    }

    if (total === null || total < 0) {
      setErr('The sale total is invalid. Review the bill before saving.');
      return;
    }

    if (dueAmt === null || dueAmt < 0) {
      setErr('Payment cannot be greater than the sale total.');
      return;
    }

    sellLockRef.current = true;
    setBusy(true);

    try {
      const result = await call(
        'createSale',
        {
          ...body,
          payments: pp.lines,
          dueDate: due || undefined,
        },
        key.current,
      );

      setDone(result);
      setPay(false);
      prepareInvoice(result.saleId);

      setCart([]);
      setInvDisc('');
      setDue('');
      setPays([emptyLine(methods[0]?.code)]);
      setCid(WALK);
      setOpenId('');

      await loadProds();
    } catch (e: any) {
      setErr(
        (e.message || 'The sale could not be saved.') +
          (mayHaveSaved(e)
            ? ' You can retry. The same request key is retained to help prevent duplicate saving.'
            : ''),
      );
    } finally {
      sellLockRef.current = false;
      setBusy(false);
    }
  }

  const cartCount = cart.length;
  const cartQuantity = cart.reduce(
    (sum, line) => sum + (parseQty(line.qty) || 0),
    0,
  );

  const hasInvalidQuantity = cart.some(line => {
    const quantity = parseQty(line.qty);
    return (
      !quantity ||
      notWhole(line.p.unit, quantity)
    );
  });

  const hasInvalidDiscount = cart.some(line => {
    const discount = line.disc.trim()
      ? parseBdt(line.disc)
      : 0;
    return discount === null;
  });

  const hasInvalidPrice = admin && cart.some(
    line => parseBdt(line.price) === null,
  );

  const canContinue =
    !!cart.length &&
    !hasInvalidQuantity &&
    !hasInvalidDiscount &&
    !hasInvalidPrice &&
    total !== null &&
    total >= 0 &&
    !quoteLoading &&
    !quoteError;

  const canComplete =
    canContinue &&
    !!quote &&
    pp.ok &&
    dueAmt !== null &&
    dueAmt >= 0 &&
    !busy;

  return (
    <div className="space-y-5 pb-24 xl:pb-4">
      {/* Page heading */}
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="text-xs font-bold uppercase tracking-wider text-sky-700">
            Point of sale
          </div>
          <h2 className="mt-1 text-2xl font-bold tracking-tight text-slate-900">
            New sale
          </h2>
          <p className="mt-1 text-sm text-slate-500">
            Select products, prepare the bill and collect payment.
          </p>
        </div>

        <div className="flex items-center gap-3 rounded-xl border border-slate-200 bg-white px-4 py-3 shadow-sm">
          <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-sky-50 text-xl">
            🛒
          </span>
          <div>
            <div className="text-xs text-slate-500">Bill lines</div>
            <div className="font-bold tabular-nums text-slate-900">
              {cartCount}
            </div>
          </div>
        </div>
      </header>

      {/* Successful sale */}
      {done && (
        <section
          role="status"
          className="rounded-2xl border border-green-200 bg-green-50 p-4 text-green-950"
        >
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <div className="font-bold">Sale saved successfully</div>
              <div className="mt-1 text-sm">
                Invoice <b>{done.invoiceNo}</b>
                {' · '}Total {bdt(done.total)}
                {' · '}Paid {bdt(done.paid)}
                {done.due > 0 && (
                  <>
                    {' · '}Due <b>{bdt(done.due)}</b>
                    {done.dueDate && ` by ${done.dueDate}`}
                  </>
                )}
              </div>
            </div>
            <span className="rounded-full bg-green-100 px-3 py-1 text-xs font-semibold">
              Completed
            </span>
          </div>

          <div className="mt-3 text-sm">
            {inv?.s === 'busy' && (
              <span className="text-green-800">
                Preparing invoice PDF…
              </span>
            )}

            {inv?.s === 'ready' && (
              <button
                type="button"
                className="font-semibold underline underline-offset-2"
                onClick={() =>
                  downloadPdf(inv.d.base64, inv.d.name)
                }
              >
                Download invoice (PDF)
              </button>
            )}

            {inv?.s === 'error' && (
              <span>
                Invoice not ready ({inv.msg}).{' '}
                <button
                  type="button"
                  className="font-semibold underline"
                  onClick={() => prepareInvoice(done.saleId)}
                >
                  Retry invoice
                </button>
              </span>
            )}
          </div>
        </section>
      )}

      {err && (
        <div
          role="alert"
          className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800"
        >
          <b className="mr-1">Please check:</b>
          {err}
        </div>
      )}

      {/* Main POS workspace */}
      <div className="grid items-start gap-4 xl:grid-cols-[190px_minmax(0,1fr)_390px]">
        {/* Category navigation */}
        <aside className="hidden rounded-2xl border border-slate-200 bg-white p-3 shadow-sm xl:block">
          <div className="px-2 pb-3 pt-1 text-xs font-bold uppercase tracking-wider text-slate-400">
            Categories
          </div>

          <div className="space-y-1">
            {cats.map(category => {
              const count =
                category === 'All'
                  ? prods.length
                  : prods.filter(p => catOf(p) === category).length;

              return (
                <button
                  key={category}
                  type="button"
                  aria-pressed={cat === category}
                  onClick={() => setCat(category)}
                  className={
                    'flex w-full items-center justify-between rounded-xl px-3 py-2.5 text-left text-sm transition ' +
                    (cat === category
                      ? 'bg-sky-700 font-semibold text-white shadow-sm'
                      : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900')
                  }
                >
                  <span className="truncate">{category}</span>
                  <span
                    className={
                      'ml-2 rounded-lg px-2 py-0.5 text-xs ' +
                      (cat === category
                        ? 'bg-white/20 text-white'
                        : 'bg-slate-100 text-slate-500')
                    }
                  >
                    {count}
                  </span>
                </button>
              );
            })}
          </div>
        </aside>

        {/* Product catalogue */}
        <section className="min-w-0 space-y-4">
          <div className="rounded-2xl border border-slate-200 bg-white p-3 shadow-sm sm:p-4">
            <div className="flex flex-col gap-3 sm:flex-row">
              <div className="relative min-w-0 flex-1">
                <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400">
                  ⌕
                </span>
                <input
                  className={inputClass + ' pl-10'}
                  placeholder="Search product name or SKU..."
                  value={q}
                  onChange={e => setQ(e.target.value)}
                  onKeyDown={e => {
                    // A scanned or typed SKU must add that exact product, never a longer SKU that starts the same way.
                    const term = q.trim().toLowerCase();
                    const first = prods.find(p => p.sku.toLowerCase() === term) ?? shown.find(p => p.qty > 0);
                    if (e.key === 'Enter' && q.trim() && first) {
                      e.preventDefault();
                      add(first);
                    }
                  }}
                  aria-label="Search products by name or SKU"
                />
              </div>

              {q && (
                <button
                  type="button"
                  className="rounded-xl border border-slate-200 px-4 py-2 text-sm text-slate-600 hover:bg-slate-50"
                  onClick={() => setQ('')}
                >
                  Clear search
                </button>
              )}

              <button
                type="button"
                className="rounded-xl border border-slate-200 px-4 py-2 text-sm font-medium text-slate-600 hover:bg-slate-50 disabled:opacity-50"
                onClick={loadProds}
                disabled={loading}
              >
                {loading ? 'Refreshing…' : 'Refresh stock'}
              </button>
            </div>

            {/* Mobile and tablet category filters */}
            <div className="mt-3 flex gap-2 overflow-x-auto pb-1 xl:hidden">
              {cats.map(category => (
                <button
                  key={category}
                  type="button"
                  aria-pressed={cat === category}
                  onClick={() => setCat(category)}
                  className={
                    'whitespace-nowrap rounded-full border px-3 py-2 text-xs font-semibold transition ' +
                    (cat === category
                      ? 'border-sky-700 bg-sky-700 text-white'
                      : 'border-slate-200 bg-white text-slate-600 hover:border-sky-300')
                  }
                >
                  {category}
                </button>
              ))}
            </div>
          </div>

          <div className="flex items-center justify-between gap-2">
            <div>
              <h3 className="font-bold text-slate-800">
                {cat === 'All' ? 'All products' : cat}
              </h3>
              <p className="text-xs text-slate-500">
                {shown.length} product{shown.length === 1 ? '' : 's'} found
              </p>
            </div>
            <span className="rounded-lg bg-white px-3 py-2 text-xs text-slate-500 shadow-sm">
              Select a product to add it
            </span>
          </div>

          {loading && (
            <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
              Loading your products…
            </div>
          )}

          {!loading && loadError && (
            <div className="rounded-2xl border border-red-200 bg-red-50 p-5 text-sm text-red-800">
              <b>Products could not be loaded.</b>
              <p className="mt-1">{loadError}</p>
              <button
                type="button"
                className="mt-3 rounded-lg bg-red-700 px-4 py-2 font-semibold text-white hover:bg-red-800"
                onClick={loadProds}
              >
                Try again
              </button>
            </div>
          )}

          {!loading && !loadError && shown.length === 0 && (
            <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center">
              <div className="text-3xl">🔎</div>
              <div className="mt-3 font-semibold text-slate-700">
                No products found
              </div>
              <p className="mt-1 text-sm text-slate-500">
                Try another search or choose a different category.
              </p>
              <button
                type="button"
                className="mt-3 text-sm font-semibold text-sky-700 underline"
                onClick={() => {
                  setQ('');
                  setCat('All');
                }}
              >
                Show all products
              </button>
            </div>
          )}

          {!loading && !loadError && shown.length > 0 && (
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-2 2xl:grid-cols-3">
              {shown.map(product => {
                const selected = cart.find(
                  line => line.p.productId === product.productId,
                );
                const available = product.qty > 0;

                return (
                  <button
                    key={product.productId}
                    type="button"
                    disabled={!available || busy}
                    onClick={() => add(product)}
                    className={
                      'group flex min-h-40 flex-col rounded-2xl border bg-white p-3 text-left shadow-sm transition sm:min-h-44 sm:p-4 ' +
                      (available
                        ? 'border-slate-200 hover:-translate-y-0.5 hover:border-sky-400 hover:shadow-md'
                        : 'cursor-not-allowed border-slate-100 opacity-60')
                    }
                  >
                    <div className="flex w-full items-start justify-between gap-2">
                      <span className="line-clamp-2 text-sm font-bold leading-snug text-slate-800 sm:text-base">
                        {product.name}
                      </span>
                      {selected && (
                        <span className="shrink-0 rounded-lg bg-sky-700 px-2 py-1 text-xs font-bold text-white">
                          {selected.qty}
                        </span>
                      )}
                    </div>

                    <div className="mt-2 text-xs text-slate-400">
                      {product.sku}
                    </div>

                    <div className="mt-3">
                      <span className="inline-block rounded-lg bg-slate-50 px-2 py-1 text-xs text-slate-500">
                        {catOf(product)}
                      </span>
                    </div>

                    <div className="mt-auto flex items-end justify-between gap-2 pt-4">
                      <div>
                        <div className="text-lg font-extrabold tracking-tight text-sky-800">
                          {bdt(product.sellingPrice)}
                        </div>
                        <div
                          className={
                            'mt-1 text-xs font-medium ' +
                            (available
                              ? 'text-green-700'
                              : 'text-red-600')
                          }
                        >
                          {available
                            ? qtyFmt(product.qty) +
                              ' ' +
                              product.unit +
                              ' available'
                            : 'Out of stock'}
                        </div>
                      </div>
                      <span
                        className={
                          'flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-xl transition ' +
                          (available
                            ? 'bg-sky-50 text-sky-700 group-hover:bg-sky-700 group-hover:text-white'
                            : 'bg-slate-100 text-slate-400')
                        }
                      >
                        +
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </section>

        {/* Checkout panel */}
        <section
          id="bill"
          className="flex min-h-[420px] max-h-[85vh] flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm xl:sticky xl:top-4 xl:max-h-[calc(100vh-2rem)]"
        >
          <div className="bg-slate-900 px-4 py-4 text-white sm:px-5">
            <div className="flex items-center justify-between">
              <div>
                <div className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                  Checkout
                </div>
                <h3 className="mt-1 text-lg font-bold">
                  {pay ? 'Payment details' : 'Current bill'}
                </h3>
              </div>
              <div className="rounded-xl bg-white/10 px-3 py-2 text-center">
                <div className="text-lg font-bold">{cartCount}</div>
                <div className="text-[10px] text-slate-300">LINES</div>
              </div>
            </div>

            <div className="mt-3 flex items-center justify-between text-xs text-slate-300">
              <span>
                {cartQuantity
                  ? qtyFmt(cartQuantity) + ' total units'
                  : 'No items yet'}
              </span>
              {cart.length > 0 && (
                <button
                  type="button"
                  className="text-slate-300 underline hover:text-white"
                  disabled={busy}
                  onClick={() => {
                    setCart([]);
                    setPay(false);
                    setOpenId('');
                    setErr('');
                  }}
                >
                  Clear bill
                </button>
              )}
            </div>
          </div>

          {!cart.length && (
            <div className="flex flex-1 flex-col items-center justify-center px-5 py-12 text-center">
              <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-sky-50 text-3xl">
                🛒
              </div>
              <h4 className="mt-4 font-bold text-slate-800">
                Your bill is empty
              </h4>
              <p className="mt-1 max-w-52 text-sm text-slate-500">
                Choose a product from the catalogue to start a new sale.
              </p>
            </div>
          )}

          <div className="min-h-0 flex-1 overflow-y-auto p-4 sm:p-5">
            {/* Cart items */}
            {!pay &&
              cart.map((line, index) => {
                const id = line.p.productId;
                const lineTotal =
                  quote?.lines?.[index]?.lineGross ?? lineEst(line);
                const quantity = parseQty(line.qty);
                const cost = line.p.purchasePrice || 0;

                const warnings = [
                  notWhole(line.p.unit, quantity) &&
                    line.p.unit + ' must be a whole number',
                  quantity !== null &&
                    quantity > line.p.qty &&
                    'More than available stock (' +
                      qtyFmt(line.p.qty) +
                      ')',
                  admin &&
                    cost > 0 &&
                    (parseBdt(line.price) ?? 0) < cost &&
                    'Price is below purchase price',
                  lineEst(line) < 0 &&
                    'Discount is more than the line total',
                ]
                  .filter(Boolean)
                  .join(' · ');

                return (
                  <div
                    key={id}
                    id={'line-' + id}
                    className="border-b border-slate-100 py-4 first:pt-0"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <button
                        type="button"
                        className="min-w-0 text-left"
                        aria-expanded={openId === id}
                        onClick={() =>
                          setOpenId(openId === id ? '' : id)
                        }
                      >
                        <span className="block truncate text-sm font-bold text-slate-800">
                          {line.p.name}
                        </span>
                        <span className="mt-1 block text-xs text-slate-400">
                          {line.p.sku}
                        </span>
                      </button>

                      <div className="shrink-0 text-right">
                        <div className="font-bold text-slate-900">
                          {bdt(lineTotal)}
                        </div>
                        <button
                          type="button"
                          disabled={busy}
                          className="mt-1 text-xs font-medium text-red-600 hover:text-red-800 disabled:opacity-50"
                          onClick={() =>
                            setCart(current =>
                              current.filter((_, i) => i !== index),
                            )
                          }
                        >
                          Remove
                        </button>
                      </div>
                    </div>

                    <div className="mt-3 flex items-center justify-between gap-2">
                      <div className="flex items-center rounded-xl border border-slate-200 bg-slate-50 p-1">
                        <button
                          type="button"
                          disabled={busy}
                          aria-label={'Decrease ' + line.p.name}
                          className="flex h-8 w-8 items-center justify-center rounded-lg text-lg font-semibold text-slate-600 hover:bg-white disabled:opacity-40"
                          onClick={() => step(index, -1)}
                        >
                          −
                        </button>

                        <input
                          aria-label={'Quantity of ' + line.p.name}
                          className="w-14 bg-transparent text-center text-sm font-bold text-slate-800 outline-none"
                          inputMode="decimal"
                          disabled={busy}
                          value={line.qty}
                          onChange={e =>
                            setLine(index, 'qty', e.target.value)
                          }
                        />

                        <button
                          type="button"
                          disabled={busy}
                          aria-label={'Increase ' + line.p.name}
                          className="flex h-8 w-8 items-center justify-center rounded-lg text-lg font-semibold text-slate-600 hover:bg-white disabled:opacity-40"
                          onClick={() => step(index, 1)}
                        >
                          +
                        </button>
                      </div>

                      <span className="text-xs text-slate-400">
                        {bdt(
                          admin
                            ? parseBdt(line.price) ??
                                line.p.sellingPrice
                            : line.p.sellingPrice,
                        )}{' '}
                        / {line.p.unit}
                      </span>
                    </div>

                    <button
                      type="button"
                      className="mt-2 text-xs font-semibold text-sky-700 hover:text-sky-900"
                      onClick={() =>
                        setOpenId(openId === id ? '' : id)
                      }
                    >
                      {openId === id
                        ? 'Hide price and discount'
                        : 'Edit price and discount'}
                    </button>

                    {openId === id && (
                      <div className="mt-3 grid grid-cols-2 gap-2 rounded-xl bg-slate-50 p-3">
                        <label className="text-xs font-medium text-slate-600">
                          Price (৳)
                          <input
                            className={inputClass + ' mt-1'}
                            inputMode="decimal"
                            disabled={!admin || busy}
                            value={line.price}
                            onChange={e =>
                              setLine(index, 'price', e.target.value)
                            }
                          />
                        </label>

                        <label className="text-xs font-medium text-slate-600">
                          Discount (৳)
                          <input
                            className={inputClass + ' mt-1'}
                            inputMode="decimal"
                            disabled={busy}
                            value={line.disc}
                            onChange={e =>
                              setLine(index, 'disc', e.target.value)
                            }
                          />
                        </label>
                      </div>
                    )}

                    {warnings && (
                      <p className="mt-2 rounded-lg bg-amber-50 px-2 py-1.5 text-xs text-amber-800">
                        ⚠ {warnings}
                      </p>
                    )}
                  </div>
                );
              })}

            {/* Payment form */}
            {pay && !!cart.length && (
              <div className="space-y-4">
                <div>
                  <h4 className="font-bold text-slate-800">
                    Customer information
                  </h4>
                  <p className="mt-1 text-xs text-slate-500">
                    Choose who this sale is for.
                  </p>
                </div>

                {customerError && (
                  <div
                    role="alert"
                    className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-800"
                  >
                    Customer list could not be loaded: {customerError}
                  </div>
                )}

                <label className="block text-sm font-medium text-slate-700">
                  Customer
                  <select
                    className={inputClass + ' mt-1'}
                    value={cid}
                    onChange={e => setCid(e.target.value)}
                    disabled={busy}
                  >
                    {custs.map(customer => (
                      <option
                        key={customer.customerId}
                        value={customer.customerId}
                      >
                        {customer.name}
                        {customer.phone
                          ? ' · ' + customer.phone
                          : ''}
                        {customer.outstanding
                          ? ' (owes ' +
                            bdt(customer.outstanding) +
                            ')'
                          : ''}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="block text-sm font-medium text-slate-700">
                  Invoice discount (৳)
                  <input
                    className={inputClass + ' mt-1'}
                    inputMode="decimal"
                    disabled={busy}
                    value={invDisc}
                    onChange={e => setInvDisc(e.target.value)}
                    placeholder="0.00"
                  />
                </label>

                {dueAmt !== null && dueAmt > 0 && (
                  <label className="block text-sm font-medium text-slate-700">
                    Due date
                    <span className="mt-1 block text-xs font-normal text-slate-400">
                      Leave blank to use the customer's credit terms.
                    </span>
                    <input
                      type="date"
                      className={inputClass + ' mt-1'}
                      value={due}
                      disabled={busy}
                      onChange={e => setDue(e.target.value)}
                    />
                  </label>
                )}

                <div className="border-t border-slate-100 pt-4">
                  <h4 className="font-bold text-slate-800">
                    Payment method
                  </h4>
                  <p className="mt-1 text-xs text-slate-500">
                    Choose a method to fill the full amount, or split the payment.
                  </p>

                  <div className="mt-3 grid grid-cols-2 gap-2">
                    {methods.map(method => (
                      <button
                        key={method.code}
                        type="button"
                        disabled={total === null || busy}
                        className="rounded-xl border border-sky-200 bg-sky-50 px-3 py-3 text-sm font-semibold text-sky-800 transition hover:border-sky-500 hover:bg-sky-100 disabled:opacity-50"
                        onClick={() =>
                          setPays([
                            {
                              ...emptyLine(method.code),
                              amount: ((total || 0) / 100).toFixed(2),
                            },
                          ])
                        }
                      >
                        {method.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="border-t border-slate-100 pt-4">
                  <h4 className="mb-3 font-bold text-slate-800">
                    Payment breakdown
                  </h4>

                  <PayLines
                    methods={methods}
                    lines={pays}
                    onChange={setPays}
                  />

                  <div className="mt-4 rounded-xl bg-slate-50 p-3 text-sm">
                    <div className="flex justify-between">
                      <span className="text-slate-500">Paid</span>
                      <b>{bdt(paid)}</b>
                    </div>

                    {dueAmt !== null && (
                      <div className="mt-2 flex justify-between">
                        <span className="text-slate-500">
                          {dueAmt > 0 ? 'Remaining due' : 'Balance'}
                        </span>
                        <b
                          className={
                            dueAmt > 0
                              ? 'text-amber-700'
                              : dueAmt < 0
                                ? 'text-red-700'
                                : 'text-green-700'
                          }
                        >
                          {bdt(Math.abs(dueAmt))}
                        </b>
                      </div>
                    )}

                    {dueAmt !== null && dueAmt < 0 && (
                      <p className="mt-2 text-xs text-red-700">
                        Payment is greater than the sale total.
                      </p>
                    )}

                    {!pp.ok && (
                      <p className="mt-2 text-xs text-red-700">
                        {pp.error}
                      </p>
                    )}
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Bill total and actions */}
          {!!cart.length && (
            <div className="border-t border-slate-200 bg-slate-50 p-4 sm:p-5">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <div className="text-sm text-slate-500">
                    {quote ? 'Server-quoted total' : 'Estimated total'}
                  </div>
                  {quote?.vatTotal > 0 && (
                    <div className="mt-1 text-xs text-slate-400">
                      Includes VAT {bdt(quote.vatTotal)}
                    </div>
                  )}
                </div>

                <div className="text-right text-2xl font-extrabold tracking-tight text-slate-900">
                  {total === null ? '—' : bdt(total)}
                </div>
              </div>

              {quoteLoading && (
                <p className="mt-2 text-xs text-sky-700">
                  Calculating the latest server quote…
                </p>
              )}

              {quoteError && (
                <div
                  role="alert"
                  className="mt-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-800"
                >
                  Quote unavailable: {quoteError}
                </div>
              )}

              {!quote && !quoteLoading && !quoteError && (
                <p className="mt-2 text-xs text-slate-500">
                  This is an estimate. The server quote is required before completing the sale.
                </p>
              )}

              {(hasInvalidQuantity ||
                hasInvalidDiscount ||
                hasInvalidPrice ||
                total === null ||
                total < 0) && (
                <p className="mt-2 text-xs text-red-700">
                  Check quantities, prices and discounts before continuing.
                </p>
              )}

              {!pay ? (
                <button
                  type="button"
                  className={primaryButton + ' mt-4 w-full'}
                  disabled={!canContinue || busy}
                  onClick={() => setPay(true)}
                >
                  Continue to payment →
                </button>
              ) : (
                <div className="mt-4 grid grid-cols-[auto_1fr] gap-2">
                  <button
                    type="button"
                    disabled={busy}
                    className="rounded-xl border border-slate-300 bg-white px-4 py-3 text-sm font-semibold text-slate-700 hover:bg-slate-100 disabled:opacity-50"
                    onClick={() => setPay(false)}
                  >
                    Back
                  </button>

                  <button
                    type="button"
                    className={primaryButton}
                    disabled={!canComplete}
                    onClick={sell}
                  >
                    {busy ? 'Saving sale…' : '✓ Complete sale'}
                  </button>
                </div>
              )}
            </div>
          )}
        </section>
      </div>

      {/* Mobile bill shortcut */}
      {!!cart.length && (
        <button
          type="button"
          className="fixed bottom-3 left-3 right-3 z-20 flex items-center justify-between rounded-2xl bg-slate-900 px-4 py-3 text-left text-white shadow-xl xl:hidden"
          onClick={() =>
            document.getElementById('bill')?.scrollIntoView({
              behavior: 'smooth',
              block: 'start',
            })
          }
        >
          <span>
            <span className="block text-sm font-bold">
              View bill · {cartCount} lines
            </span>
            <span className="text-xs text-slate-300">
              Open checkout
            </span>
          </span>
          <span className="text-lg font-extrabold">
            {total === null ? '—' : bdt(total)}
          </span>
        </button>
      )}
    </div>
  );
}
