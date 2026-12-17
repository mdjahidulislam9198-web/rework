
import { useSearchParams } from 'react-router-dom';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { ApiError, call } from '../api/client';
import { useAuth } from '../auth';
import { downloadCsv } from '../lib/ui';
import { bdt, parseBdt, parseQty, qtyFmt } from '../lib/money';
import { UNITS, isWhole, notWhole } from '../lib/units';

type P = {
  productId: string;
  sku: string;
  name: string;
  category: string;
  brand: string;
  unit: string;
  sellingPrice: number;
  qty: number;
  minStock: number;
  low: boolean;
  isActive: boolean;
  purchasePrice?: number;
  value?: number;
  avgCost?: number;
};

const input =
  'w-full rounded-xl border border-slate-200 bg-white px-3.5 py-3 text-sm text-slate-900 outline-none transition placeholder:text-slate-400 focus:border-sky-500 focus:ring-4 focus:ring-sky-100';

const primary =
  'inline-flex items-center justify-center gap-2 rounded-xl bg-sky-700 px-4 py-3 text-sm font-semibold text-white shadow-sm transition hover:bg-sky-800 disabled:cursor-not-allowed disabled:opacity-50';

const secondary =
  'inline-flex items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm font-semibold text-slate-700 transition hover:bg-slate-50';

const panel = 'rounded-2xl border border-slate-200 bg-white shadow-sm';
const muted = 'text-sm text-slate-500';

const REASONS: [string, string][] = [
  ['DAMAGED', 'Damaged'],
  ['LOST', 'Lost / theft'],
  ['EXPIRED', 'Expired / obsolete'],
  ['COUNT_CORRECTION', 'Count correction'],
  ['FOUND', 'Found stock'],
  ['OTHER', 'Other'],
];

const CATEGORIES = [
  'Cables & Wires',
  'Switches & Sockets',
  'Lighting',
  'Fans',
  'Circuit Protection',
  'Conduits & Fittings',
  'Tools',
  'Accessories',
];

const empty = {
  id: '',
  sku: '',
  name: '',
  category: '',
  brand: '',
  unit: 'pcs',
  purchase: '',
  selling: '',
  min: '',
};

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
  tone?: 'blue' | 'red' | 'green' | 'slate';
  icon: string;
}) {
  const styles = {
    blue: 'bg-sky-50 text-sky-700',
    red: 'bg-red-50 text-red-700',
    green: 'bg-emerald-50 text-emerald-700',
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
      <div className="mt-3 text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
        {value}
      </div>
      <div className="mt-1 text-xs text-slate-500">{detail}</div>
    </div>
  );
}

function SectionHeading({
  eyebrow,
  title,
  description,
}: {
  eyebrow: string;
  title: string;
  description: string;
}) {
  return (
    <div>
      <div className="text-xs font-bold uppercase tracking-widest text-sky-700">
        {eyebrow}
      </div>
      <h3 className="mt-1 text-xl font-bold tracking-tight text-slate-900">
        {title}
      </h3>
      <p className="mt-1 text-sm text-slate-500">{description}</p>
    </div>
  );
}

// ─────────────────────────────────────────────────────────────
// PRODUCTS
// ─────────────────────────────────────────────────────────────

function Products({ admin }: { admin: boolean }) {
  const [list, setList] = useState<P[]>([]);
  const [url] = useSearchParams();
  const [search, setSearch] = useState(url.get('q') || '');
  const [low, setLow] = useState(false);
  const [inactive, setInactive] = useState(false);
  const [f, setF] = useState(empty);
  const [custom, setCustom] = useState(false);
  const [form, setForm] = useState(url.has('new'));
  const [err, setErr] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const load = () => {
    setLoading(true);
    setErr('');

    call<P[]>('listProducts', {
      search,
      lowOnly: low,
      includeInactive: inactive,
    })
      .then(setList)
      .catch(e => setErr(e.message))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    load();
  }, [search, low, inactive]);

  const setField = (k: keyof typeof empty) =>
    (e: { target: { value: string } }) =>
      setF(old => ({ ...old, [k]: e.target.value }));

  async function save(e: FormEvent) {
    e.preventDefault();
    setErr('');

    const selling = parseBdt(f.selling);
    const purchase = f.purchase ? parseBdt(f.purchase) : 0;
    const min = f.min ? parseQty(f.min) : 0;

    if (/\d/.test(f.unit)) {
      return setErr('Unit must be a word such as pcs, m or kg.');
    }

    if (selling === null || purchase === null || min === null) {
      return setErr('Prices need up to 2 decimals and stock levels up to 3.');
    }

    if (notWhole(f.unit, min)) {
      return setErr('Minimum stock for ' + f.unit + ' must be a whole number.');
    }

    setSaving(true);

    try {
      const body = {
        sku: f.sku,
        name: f.name,
        category: f.category,
        brand: f.brand,
        unit: f.unit,
        sellingPrice: selling,
        purchasePrice: purchase,
        minStock: min,
      };

      await call(
        f.id ? 'updateProduct' : 'createProduct',
        f.id ? { productId: f.id, ...body } : body
      );

      setF(empty);
      setCustom(false);
      setForm(false);
      load();
    } catch (x: any) {
      setErr(x.message);
    } finally {
      setSaving(false);
    }
  }

  const close = () => {
    setCustom(false);
    setF(empty);
    setForm(false);
    setErr('');
  };

  const edit = (p: P) => {
    setCustom(false);
    setForm(true);
    window.scrollTo(0, 0);

    setF({
      id: p.productId,
      sku: p.sku,
      name: p.name,
      category: p.category,
      brand: p.brand,
      unit: p.unit,
      purchase: ((p.purchasePrice || 0) / 100).toFixed(2),
      selling: (p.sellingPrice / 100).toFixed(2),
      min: String(p.minStock / 1000),
    });
  };

  const unitOpts = UNITS.some(u => u.v === f.unit) || !f.unit
    ? UNITS
    : [...UNITS, { v: f.unit, label: f.unit, whole: false }];

  const toggle = (p: P) =>
    call('setProductActive', {
      productId: p.productId,
      isActive: !p.isActive,
    })
      .then(load)
      .catch(x => setErr(x.message));

  const lowCount = list.filter(p => p.low && p.isActive).length;
  const activeCount = list.filter(p => p.isActive).length;
  const stockValue = list.reduce((sum, p) => sum + (p.value || 0), 0);

  return (
    <div className="space-y-5">
      {err && (
        <div role="alert" className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {err}
        </div>
      )}

      <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
        <Metric
          label="Products"
          value={String(list.length)}
          detail="Products in current results"
          icon="📦"
        />
        <Metric
          label="Active"
          value={String(activeCount)}
          detail="Available products"
          tone="green"
          icon="✓"
        />
        <Metric
          label="Low stock"
          value={String(lowCount)}
          detail="Items needing attention"
          tone={lowCount ? 'red' : 'green'}
          icon="⚠"
        />
        {admin && (
          <Metric
            label="Stock value"
            value={bdt(stockValue)}
            detail="Value in current results"
            tone="slate"
            icon="৳"
          />
        )}
      </div>

      <div className="flex flex-wrap items-end justify-between gap-3">
        <SectionHeading
          eyebrow="Product management"
          title="Product catalogue"
          description="Search, review and manage your store products."
        />

        {admin && !form && (
          <button type="button" className={primary} onClick={() => setForm(true)}>
            <span className="text-lg leading-none">+</span>
            Add product
          </button>
        )}
      </div>

      {admin && form && (
        <form onSubmit={save} className={panel + ' overflow-hidden'}>
          <div className="flex items-center justify-between border-b border-slate-100 bg-slate-50/70 px-4 py-4 sm:px-6">
            <div>
              <h3 className="font-bold text-slate-900">
                {f.id ? 'Edit product' : 'Add a new product'}
              </h3>
              <p className={muted + ' mt-1'}>
                Complete the product information below.
              </p>
            </div>
            <button type="button" onClick={close} className="rounded-lg px-3 py-2 text-sm font-medium text-slate-500 hover:bg-white">
              Close
            </button>
          </div>

          <div className="grid grid-cols-1 gap-4 p-4 sm:grid-cols-2 sm:p-6 lg:grid-cols-3">
            <label className="text-sm font-semibold text-slate-700">
              SKU / product code *
              <input className={input + ' mt-2'} value={f.sku} onChange={setField('sku')} required />
            </label>

            <label className="text-sm font-semibold text-slate-700 sm:col-span-2 lg:col-span-2">
              Product name *
              <input className={input + ' mt-2'} value={f.name} onChange={setField('name')} required />
            </label>

            <label className="text-sm font-semibold text-slate-700">
              Unit *
              <select className={input + ' mt-2'} value={f.unit} onChange={setField('unit')} required>
                {unitOpts.map(u => (
                  <option key={u.v} value={u.v}>{u.label}</option>
                ))}
              </select>
              <span className="mt-1 block text-xs font-normal text-slate-500">
                {f.id
                  ? 'Changing the unit does not convert existing stock.'
                  : isWhole(f.unit)
                    ? 'Whole numbers only.'
                    : 'Decimals allowed (up to 3).'}
              </span>
            </label>

            <div className="text-sm font-semibold text-slate-700">
              <label htmlFor="inventory-category">Category</label>
              <select
                id="inventory-category"
                className={input + ' mt-2'}
                value={custom ? '__new' : f.category}
                onChange={e => {
                  const v = e.target.value;
                  setCustom(v === '__new');
                  setF(old => ({ ...old, category: v === '__new' ? '' : v }));
                }}
              >
                <option value="">Choose category…</option>
                {Array.from(new Set([
                  ...CATEGORIES,
                  ...list.map(p => p.category),
                  ...(custom ? [] : [f.category]),
                ].filter(Boolean))).map(c => (
                  <option key={c}>{c}</option>
                ))}
                <option value="__new">+ New category…</option>
              </select>

              {custom && (
                <input
                  aria-label="New category name"
                  className={input + ' mt-2'}
                  placeholder="Enter category name"
                  value={f.category}
                  onChange={setField('category')}
                  autoFocus
                />
              )}
            </div>

            <label className="text-sm font-semibold text-slate-700">
              Brand
              <input className={input + ' mt-2'} value={f.brand} onChange={setField('brand')} />
            </label>

            <label className="text-sm font-semibold text-slate-700">
              Purchase price (৳)
              <input className={input + ' mt-2'} inputMode="decimal" value={f.purchase} onChange={setField('purchase')} />
            </label>

            <label className="text-sm font-semibold text-slate-700">
              Selling price (৳) *
              <input className={input + ' mt-2'} inputMode="decimal" value={f.selling} onChange={setField('selling')} required />
            </label>

            <label className="text-sm font-semibold text-slate-700">
              Minimum stock
              <input className={input + ' mt-2'} inputMode="decimal" value={f.min} onChange={setField('min')} />
            </label>
          </div>

          <div className="flex flex-wrap gap-2 border-t border-slate-100 bg-slate-50/50 px-4 py-4 sm:px-6">
            <button className={primary} disabled={saving}>
              {saving ? 'Saving product…' : f.id ? 'Save changes' : 'Create product'}
            </button>
            <button type="button" className={secondary} onClick={close}>Cancel</button>
          </div>
        </form>
      )}

      <div className={panel + ' p-4 sm:p-5'}>
        <div className="grid gap-3 md:grid-cols-[1fr_auto_auto] md:items-center">
          <div className="relative">
            <span className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400">
              ⌕
            </span>
            <input
              aria-label="Search name or code"
              className={input + ' pl-10'}
              placeholder="Search product name or SKU..."
              value={search}
              onChange={e => setSearch(e.target.value)}
            />
          </div>

          <label className="flex cursor-pointer items-center gap-2 rounded-xl border border-slate-200 px-3 py-3 text-sm text-slate-700">
            <input type="checkbox" className="h-4 w-4 accent-sky-700" checked={low} onChange={e => setLow(e.target.checked)} />
            Low stock only
          </label>

          {admin && (
            <label className="flex cursor-pointer items-center gap-2 rounded-xl border border-slate-200 px-3 py-3 text-sm text-slate-700">
              <input type="checkbox" className="h-4 w-4 accent-sky-700" checked={inactive} onChange={e => setInactive(e.target.checked)} />
              Show disabled
            </label>
          )}
        </div>

        <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3">
          <p className="text-xs text-slate-500">
            {loading ? 'Loading products…' : `${list.length} product${list.length === 1 ? '' : 's'} found`}
          </p>
          {(search || low || inactive) && (
            <button
              type="button"
              className="text-xs font-semibold text-sky-700 hover:underline"
              onClick={() => {
                setSearch('');
                setLow(false);
                setInactive(false);
              }}
            >
              Clear filters
            </button>
          )}
        </div>
      </div>

      <div className={panel + ' overflow-hidden'}>
        <div className="flex items-center justify-between border-b border-slate-100 px-4 py-4 sm:px-5">
          <div>
            <h3 className="font-bold text-slate-900">Stock overview</h3>
            <p className="mt-1 text-xs text-slate-500">Current product quantities and prices</p>
          </div>
          <span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-semibold text-slate-600">
            {list.length} items
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full min-w-[680px] text-left text-sm">
            <thead>
              <tr className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
                <th className="px-4 py-3 font-semibold">Product</th>
                <th className="px-4 py-3 text-right font-semibold">Available stock</th>
                <th className="px-4 py-3 text-right font-semibold">Selling price</th>
                {admin && (
                  <>
                    <th className="px-4 py-3 text-right font-semibold">Purchase</th>
                    <th className="px-4 py-3 text-right font-semibold">Avg cost</th>
                    <th className="px-4 py-3 text-right font-semibold">Value</th>
                    <th className="px-4 py-3 text-right font-semibold">Actions</th>
                  </>
                )}
              </tr>
            </thead>

            <tbody className="divide-y divide-slate-100">
              {list.map(p => (
                <tr
                  key={p.productId}
                  className={'transition hover:bg-sky-50/50 ' + (!p.isActive ? 'opacity-50' : '')}
                >
                  <td className="px-4 py-4">
                    <div className="flex items-start gap-3">
                      <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-sky-50 text-lg">
                        📦
                      </div>
                      <div className="min-w-0">
                        <div className="font-semibold text-slate-900">
                          {p.name}
                          {!p.isActive && (
                            <span className="ml-2 rounded-full bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-500">
                              Disabled
                            </span>
                          )}
                        </div>
                        <div className="mt-1 text-xs text-slate-500">
                          {p.sku}
                          {p.category ? ' · ' + p.category : ''}
                          {p.brand ? ' · ' + p.brand : ''}
                        </div>
                      </div>
                    </div>
                  </td>

                  <td className="px-4 py-4 text-right">
                    <div className="font-bold tabular-nums text-slate-900">
                      {qtyFmt(p.qty)} <span className="text-xs font-medium text-slate-500">{p.unit}</span>
                    </div>
                    {p.low ? (
                      <span className="mt-1 inline-flex rounded-full bg-red-50 px-2 py-1 text-xs font-semibold text-red-700">
                        Low stock
                      </span>
                    ) : (
                      <span className="mt-1 inline-flex rounded-full bg-emerald-50 px-2 py-1 text-xs font-semibold text-emerald-700">
                        In stock
                      </span>
                    )}
                  </td>

                  <td className="px-4 py-4 text-right font-semibold tabular-nums text-slate-800">
                    {bdt(p.sellingPrice)}
                  </td>

                  {admin && (
                    <>
                      <td className="px-4 py-4 text-right tabular-nums text-slate-600">{bdt(p.purchasePrice || 0)}</td>
                      <td className="px-4 py-4 text-right tabular-nums text-slate-600">{bdt(p.avgCost || 0)}</td>
                      <td className="px-4 py-4 text-right font-semibold tabular-nums text-slate-900">{bdt(p.value || 0)}</td>
                      <td className="px-4 py-4 text-right">
                        <div className="flex items-center justify-end gap-3">
                          <button type="button" className="font-semibold text-sky-700 hover:underline" onClick={() => edit(p)}>
                            Edit
                          </button>
                          <button type="button" className="font-medium text-slate-500 hover:text-red-600" onClick={() => toggle(p)}>
                            {p.isActive ? 'Disable' : 'Enable'}
                          </button>
                        </div>
                      </td>
                    </>
                  )}
                </tr>
              ))}
            </tbody>
          </table>

          {loading && (
            <div className="px-4 py-12 text-center text-sm text-slate-500">
              Loading your products…
            </div>
          )}

          {!loading && !list.length && (
            <div className="px-4 py-14 text-center">
              <div className="text-4xl">📦</div>
              <p className="mt-3 font-bold text-slate-800">No products found</p>
              <p className="mt-1 text-sm text-slate-500">Try another search or clear your filters.</p>
              {admin && !form && (
                <button className={primary + ' mt-4'} onClick={() => setForm(true)}>
                  + Add product
                </button>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

// ─────────────────────────────────────────────────────────────
// STOCK ADJUSTMENT
// ─────────────────────────────────────────────────────────────

function Adjust() {
  const [list, setList] = useState<P[]>([]);
  const [pid, setPid] = useState('');
  const [qty, setQty] = useState('');
  const [cost, setCost] = useState('');
  const [reason, setReason] = useState('DAMAGED');
  const [note, setNote] = useState('');
  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');
  const key = useRef(crypto.randomUUID());
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    call<P[]>('listProducts', {})
      .then(setList)
      .catch(x => setErr(x.message));
  }, []);

  useEffect(() => {
    key.current = crypto.randomUUID();
  }, [pid, qty, cost, reason, note]);

  const p = list.find(x => x.productId === pid);
  const q = parseQty(qty, true);
  const needCost = !!p && q !== null && q > 0 && (p.qty === 0 || !p.value);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setErr('');
    setMsg('');

    if (!p || q === null || q === 0) {
      return setErr('Choose a product and enter a quantity such as -3 or 2.5.');
    }

    if (notWhole(p.unit, q)) {
      return setErr(p.unit + ' must be adjusted in whole numbers.');
    }

    const unitCost = needCost ? parseBdt(cost) : undefined;

    if (needCost && !unitCost) {
      return setErr('Enter the unit cost in ৳.');
    }

    setBusy(true);

    try {
      const r = await call<{ adjustmentId: string; totalValueChange: number }>(
        'adjustStock',
        {
          reasonCode: reason,
          reasonNote: note,
          items: [{ productId: pid, qtyChange: q, unitCost }],
        },
        key.current
      );

      setMsg(`Posted ${r.adjustmentId}. Stock value changed by ${bdt(r.totalValueChange)}.`);
      setQty('');
      setCost('');
      setNote('');
      key.current = crypto.randomUUID();

      call<P[]>('listProducts', {}).then(setList);
    } catch (x: any) {
      setErr(x.message);

      if (!(x instanceof ApiError) || x.code !== 'NETWORK') {
        key.current = crypto.randomUUID();
      }
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-5">
      <SectionHeading
        eyebrow="Stock control"
        title="Adjust stock"
        description="Record damaged, missing, found or corrected stock. Normal purchases and sales should use their own sections."
      />

      {err && (
        <div role="alert" className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {err}
        </div>
      )}

      {msg && (
        <div role="status" className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">
          <strong>Adjustment recorded.</strong>
          <div className="mt-1">{msg}</div>
        </div>
      )}

      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_300px]">
        <form onSubmit={submit} className={panel + ' space-y-5 p-4 sm:p-6'}>
          <div>
            <h3 className="font-bold text-slate-900">Adjustment details</h3>
            <p className="mt-1 text-xs text-slate-500">Fields marked * are required.</p>
          </div>

          <label className="block text-sm font-semibold text-slate-700">
            Select product *
            <select className={input + ' mt-2'} value={pid} onChange={e => setPid(e.target.value)} required>
              <option value="">Choose product…</option>
              {list.map(x => (
                <option key={x.productId} value={x.productId}>
                  {x.name} ({x.sku}) — {qtyFmt(x.qty)} {x.unit}
                </option>
              ))}
            </select>
          </label>

          {p && (
            <div className="grid grid-cols-2 gap-3">
              <div className="rounded-xl bg-sky-50 p-4">
                <div className="text-xs font-medium text-sky-700">Current stock</div>
                <div className="mt-2 text-xl font-bold text-slate-900">
                  {qtyFmt(p.qty)} <span className="text-sm font-medium">{p.unit}</span>
                </div>
              </div>
              <div className="rounded-xl bg-slate-50 p-4">
                <div className="text-xs font-medium text-slate-500">Minimum stock</div>
                <div className="mt-2 text-xl font-bold text-slate-900">
                  {qtyFmt(p.minStock)} <span className="text-sm font-medium">{p.unit}</span>
                </div>
              </div>
            </div>
          )}

          <label className="block text-sm font-semibold text-slate-700">
            Quantity change {p ? `(${p.unit})` : ''} *
            <span className="mt-1 block text-xs font-normal text-slate-500">
              Negative number removes stock. Positive number adds stock.
            </span>
            <input
              className={input + ' mt-2'}
              inputMode="decimal"
              placeholder="-3 or 2.5"
              value={qty}
              onChange={e => setQty(e.target.value)}
              required
            />
          </label>

          {needCost && (
            <label className="block text-sm font-semibold text-slate-700">
              Unit cost (৳) *
              <span className="mt-1 block text-xs font-normal text-slate-500">
                Required when adding stock to an item with no existing stock value.
              </span>
              <input
                className={input + ' mt-2'}
                inputMode="decimal"
                value={cost}
                onChange={e => setCost(e.target.value)}
                required
              />
            </label>
          )}

          <label className="block text-sm font-semibold text-slate-700">
            Reason *
            <select className={input + ' mt-2'} value={reason} onChange={e => setReason(e.target.value)}>
              {REASONS.map(([v, l]) => (
                <option key={v} value={v}>{l}</option>
              ))}
            </select>
          </label>

          <label className="block text-sm font-semibold text-slate-700">
            Explain what happened *
            <textarea
              className={input + ' mt-2 min-h-28 resize-y'}
              placeholder="Example: 3 pieces damaged during handling..."
              value={note}
              onChange={e => setNote(e.target.value)}
              required
              minLength={5}
            />
            <span className="mt-1 block text-xs font-normal text-slate-500">
              At least 5 characters. This note is saved with the stock adjustment.
            </span>
          </label>

          <div className="border-t border-slate-100 pt-4">
            <button className={primary} disabled={busy}>
              {busy ? 'Saving adjustment…' : 'Post stock adjustment'}
            </button>
          </div>
        </form>

        <aside className="space-y-3">
          <div className="rounded-2xl border border-amber-200 bg-amber-50 p-5">
            <div className="text-2xl">⚠️</div>
            <h3 className="mt-3 font-bold text-amber-900">Before you adjust</h3>
            <p className="mt-2 text-sm leading-6 text-amber-800">
              Stock adjustments change your recorded inventory. Use the correct reason and write a clear explanation.
            </p>
          </div>

          <div className={panel + ' p-5'}>
            <h3 className="font-bold text-slate-900">How quantity works</h3>
            <div className="mt-4 space-y-4">
              <div className="flex gap-3">
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-emerald-50 font-bold text-emerald-700">+</span>
                <div>
                  <div className="text-sm font-semibold text-slate-800">Add stock</div>
                  <p className="mt-1 text-xs text-slate-500">Example: 5 means add five units.</p>
                </div>
              </div>
              <div className="flex gap-3">
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-red-50 font-bold text-red-700">−</span>
                <div>
                  <div className="text-sm font-semibold text-slate-800">Remove stock</div>
                  <p className="mt-1 text-xs text-slate-500">Example: -3 means remove three units.</p>
                </div>
              </div>
            </div>
          </div>
        </aside>
      </div>
    </div>
  );
}

// ─────────────────────────────────────────────────────────────
// INVENTORY VALUATION
// ─────────────────────────────────────────────────────────────

type R = {
  asOf: string;
  totalValue: number;
  ledgerValue: number;
  matches: boolean;
  rows: {
    productId: string;
    sku: string;
    name: string;
    unit: string;
    qty: number;
    avgCost: number;
    value: number;
    sellingPrice: number;
    minStock: number;
    low: boolean;
  }[];
};

function Valuation() {
  const [asOf, setAsOf] = useState('');
  const [r, setR] = useState<R | null>(null);
  const [err, setErr] = useState('');
  const [loading, setLoading] = useState(false);
  const [find, setFind] = useState('');
  const [cat, setCat] = useState('');
  const [sort, setSort] = useState<'name' | 'qty' | 'avgCost' | 'value' | 'sellingPrice'>('name');
  const [cats, setCats] = useState<Record<string, string>>({});

  const run = () => {
    setErr('');
    setLoading(true);

    call<R>('inventoryValuation', asOf ? { asOf } : {})
      .then(setR)
      .catch(e => setErr(e.message))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    run();
  }, []);

  useEffect(() => {
    call<P[]>('listProducts', {})
      .then(l => setCats(Object.fromEntries(l.map(x => [x.productId, x.category]))))
      .catch(() => {});
  }, []);

  const catOf = (id: string) => cats[id] || 'Other';
  const t = find.trim().toLowerCase();

  const rows = (r?.rows || [])
    .filter(x =>
      (!cat || catOf(x.productId) === cat) &&
      (x.name + ' ' + x.sku).toLowerCase().includes(t)
    )
    .sort((a, b) =>
      sort === 'name' ? a.name.localeCompare(b.name) : b[sort] - a[sort]
    );

  const profit = (r?.rows || []).reduce(
    (n, x) => n + Math.round(x.qty * x.sellingPrice / 1000) - x.value,
    0
  );

  const head = (k: typeof sort, label: string) => (
    <button
      type="button"
      className="whitespace-nowrap font-semibold hover:text-sky-700"
      onClick={() => setSort(k)}
    >
      {label}{sort === k ? ' ↓' : ' ↕'}
    </button>
  );

  return (
    <div className="space-y-5">
      <SectionHeading
        eyebrow="Financial overview"
        title="Inventory valuation"
        description="Review the value of your stock and compare it with the inventory ledger."
      />

      <div className={panel + ' flex flex-wrap items-end gap-3 p-4 sm:p-5'}>
        <label className="min-w-52 flex-1 text-sm font-semibold text-slate-700">
          Valuation date
          <input
            aria-label="As of"
            title="As of"
            type="date"
            className={input + ' mt-2'}
            value={asOf}
            onChange={e => setAsOf(e.target.value)}
          />
        </label>

        <button className={primary} onClick={run} disabled={loading}>
          {loading ? 'Loading report…' : '↻ Show valuation'}
        </button>
      </div>

      {err && (
        <div role="alert" className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {err}
        </div>
      )}

      {loading && !r && (
        <div className={panel + ' p-10 text-center text-sm text-slate-500'}>
          Preparing inventory valuation…
        </div>
      )}

      {r && (
        <>
          <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
            <Metric
              label="Total stock value"
              value={bdt(r.totalValue)}
              detail={`As of ${r.asOf}`}
              icon="৳"
            />
            <Metric
              label="Ledger value"
              value={bdt(r.ledgerValue)}
              detail="Inventory account"
              tone="slate"
              icon="▤"
            />
            <Metric
              label="Low-stock products"
              value={String(r.rows.filter(x => x.low).length)}
              detail="Items needing attention"
              tone={r.rows.some(x => x.low) ? 'red' : 'green'}
              icon="⚠"
            />
            <Metric
              label="Possible profit"
              value={bdt(profit)}
              detail="Estimate at list price"
              tone="green"
              icon="↗"
            />
          </div>

          <div className={
            'flex items-start gap-3 rounded-2xl border p-4 ' +
            (r.matches
              ? 'border-emerald-200 bg-emerald-50'
              : 'border-red-200 bg-red-50')
          }>
            <span className="text-xl">{r.matches ? '✓' : '⚠'}</span>
            <div>
              <div className={'font-bold ' + (r.matches ? 'text-emerald-900' : 'text-red-900')}>
                {r.matches
                  ? 'Inventory value matches the ledger'
                  : 'Inventory value differs from the ledger'}
              </div>
              <p className={'mt-1 text-sm ' + (r.matches ? 'text-emerald-800' : 'text-red-800')}>
                {r.matches
                  ? 'The reported stock value agrees with the inventory account.'
                  : 'The two values do not match. Review the difference and run reconciliation.'}
              </p>
            </div>
          </div>

          <div className={panel + ' overflow-hidden'}>
            <div className="border-b border-slate-100 p-4 sm:p-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="font-bold text-slate-900">Valuation details</h3>
                  <p className="mt-1 text-xs text-slate-500">
                    Search, filter and sort products in this report.
                  </p>
                </div>
                <button
                  type="button"
                  className={secondary}
                  onClick={() => downloadCsv(
                    'valuation-' + r.asOf + '.csv',
                    [
                      ['SKU', 'Product', 'Category', 'Qty', 'Unit', 'Avg cost', 'Value', 'Selling'],
                      ...rows.map(x => [
                        x.sku,
                        x.name,
                        catOf(x.productId),
                        x.qty / 1000,
                        x.unit,
                        x.avgCost / 100,
                        x.value / 100,
                        x.sellingPrice / 100,
                      ]),
                    ]
                  )}
                >
                  ↓ Download CSV
                </button>
              </div>

              <div className="mt-4 grid gap-3 md:grid-cols-[1fr_220px]">
                <input
                  aria-label="Search valuation"
                  placeholder="Search product name or SKU..."
                  className={input}
                  value={find}
                  onChange={e => setFind(e.target.value)}
                />

                <select
                  aria-label="Category"
                  className={input}
                  value={cat}
                  onChange={e => setCat(e.target.value)}
                >
                  <option value="">All categories</option>
                  {Array.from(new Set(r.rows.map(x => catOf(x.productId))))
                    .sort()
                    .map(c => <option key={c}>{c}</option>)}
                </select>
              </div>

              <p className="mt-3 text-xs text-slate-500">
                Showing {rows.length} of {r.rows.length} products
              </p>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full min-w-[680px] text-left text-sm">
                <thead>
                  <tr className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
                    <th className="px-4 py-3">{head('name', 'Product')}</th>
                    <th className="px-4 py-3 text-right">{head('qty', 'Quantity')}</th>
                    <th className="px-4 py-3 text-right">{head('avgCost', 'Avg cost')}</th>
                    <th className="px-4 py-3 text-right">{head('value', 'Value')}</th>
                    <th className="px-4 py-3 text-right">{head('sellingPrice', 'Selling')}</th>
                    <th className="px-4 py-3 text-right">Minimum</th>
                  </tr>
                </thead>

                <tbody className="divide-y divide-slate-100">
                  {rows.map(x => (
                    <tr key={x.productId} className="transition hover:bg-sky-50/50">
                      <td className="px-4 py-4">
                        <div className="font-semibold text-slate-900">{x.name}</div>
                        <div className="mt-1 text-xs text-slate-500">{x.sku}</div>
                      </td>

                      <td className="px-4 py-4 text-right tabular-nums">
                        <div className="font-semibold text-slate-800">
                          {qtyFmt(x.qty)} {x.unit}
                        </div>
                        {x.low && (
                          <span className="mt-1 inline-flex rounded-full bg-red-50 px-2 py-1 text-xs font-semibold text-red-700">
                            Low stock
                          </span>
                        )}
                      </td>

                      <td className="px-4 py-4 text-right tabular-nums text-slate-600">{bdt(x.avgCost)}</td>
                      <td className="px-4 py-4 text-right font-bold tabular-nums text-slate-900">{bdt(x.value)}</td>
                      <td className="px-4 py-4 text-right tabular-nums text-slate-600">{bdt(x.sellingPrice)}</td>
                      <td className="px-4 py-4 text-right tabular-nums text-slate-600">{qtyFmt(x.minStock)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>

              {!rows.length && (
                <div className="p-10 text-center text-sm text-slate-500">
                  No products match these filters.
                </div>
              )}
            </div>
          </div>
        </>
      )}
    </div>
  );
}

// ─────────────────────────────────────────────────────────────
// MAIN INVENTORY PAGE
// ─────────────────────────────────────────────────────────────

export default function Inventory() {
  const admin = useAuth().user?.role === 'ADMIN';
  const [tab, setTab] = useState<'p' | 'a' | 'v'>('p');

  const tabs: {
    key: 'p' | 'a' | 'v';
    label: string;
    description: string;
    icon: string;
  }[] = [
    {
      key: 'p',
      label: 'Products',
      description: 'Product catalogue and stock levels',
      icon: '📦',
    },
    {
      key: 'a',
      label: 'Adjust stock',
      description: 'Record stock corrections',
      icon: '↕',
    },
    {
      key: 'v',
      label: 'Valuation',
      description: 'Inventory value and ledger comparison',
      icon: '৳',
    },
  ];

  const visibleTabs = tabs.filter(t => t.key === 'p' || admin);

  return (
    <div className="space-y-6 pb-6">
      <div className="overflow-hidden rounded-2xl bg-gradient-to-br from-slate-950 via-slate-900 to-sky-950 p-5 text-white shadow-sm sm:p-7">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <div className="text-xs font-bold uppercase tracking-[0.2em] text-sky-300">
              Store management
            </div>
            <h2 className="mt-2 text-3xl font-bold tracking-tight sm:text-4xl">
              Inventory
            </h2>
            <p className="mt-2 max-w-xl text-sm leading-6 text-slate-300">
              Manage your product catalogue, keep stock accurate and understand the value of your inventory.
            </p>
          </div>

          <div className="rounded-xl border border-white/15 bg-white/10 px-3 py-2 text-xs font-semibold text-slate-100">
            {admin ? 'Administrator access' : 'Staff access'}
          </div>
        </div>

        <div className="mt-6 flex flex-wrap gap-2 text-xs text-slate-300">
          <span className="rounded-lg bg-white/10 px-3 py-2">Product management</span>
          <span className="rounded-lg bg-white/10 px-3 py-2">Stock control</span>
          {admin && <span className="rounded-lg bg-white/10 px-3 py-2">Inventory valuation</span>}
        </div>
      </div>

      <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
        {visibleTabs.map(t => (
          <button
            key={t.key}
            type="button"
            onClick={() => setTab(t.key)}
            aria-pressed={tab === t.key}
            className={
              'flex items-center gap-3 rounded-2xl border p-4 text-left transition ' +
              (tab === t.key
                ? 'border-sky-300 bg-sky-50 shadow-sm ring-2 ring-sky-100'
                : 'border-slate-200 bg-white hover:border-sky-200 hover:bg-slate-50')
            }
          >
            <span className={
              'flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-xl ' +
              (tab === t.key ? 'bg-sky-700 text-white' : 'bg-slate-100 text-slate-700')
            }>
              {t.icon}
            </span>

            <span className="min-w-0 flex-1">
              <span className={'block font-bold ' + (tab === t.key ? 'text-sky-900' : 'text-slate-900')}>
                {t.label}
              </span>
              <span className="mt-1 block text-xs text-slate-500">
                {t.description}
              </span>
            </span>

            <span className={tab === t.key ? 'text-sky-700' : 'text-slate-300'}>
              →
            </span>
          </button>
        ))}
      </div>

      {tab === 'p' ? (
        <Products admin={admin} />
      ) : tab === 'a' ? (
        <Adjust />
      ) : (
        <Valuation />
      )}
    </div>
  );
}
