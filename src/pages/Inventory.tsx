
import { useSearchParams } from 'react-router-dom';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { ApiError, call } from '../api/client';
import { useAuth } from '../auth';
import { downloadCsv } from '../lib/ui';
import { bdt, parseBdt, parseQty, qtyFmt } from '../lib/money';
import { UNITS, isWhole, notWhole } from '../lib/units';

type P = {
  productId: string; sku: string; name: string; category: string;
  brand: string; unit: string; sellingPrice: number; qty: number;
  minStock: number; low: boolean; isActive: boolean;
  purchasePrice?: number; value?: number; avgCost?: number;
};

const box = 'w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900 focus:border-sky-600 focus:outline-none focus:ring-2 focus:ring-sky-100';
const btn = 'rounded-lg bg-accent px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-accent-dark disabled:cursor-not-allowed disabled:opacity-60';
const secondaryBtn = 'rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-50';
const card = 'rounded-xl border border-sky-100 bg-white shadow-sm';
const th = 'text-xs font-semibold uppercase tracking-wide text-slate-500';
const td = 'px-3 py-3';
const REASONS: [string, string][] = [
  ['DAMAGED', 'Damaged'],
  ['LOST', 'Lost / theft'],
  ['EXPIRED', 'Expired / obsolete'],
  ['COUNT_CORRECTION', 'Count correction'],
  ['FOUND', 'Found stock'],
  ['OTHER', 'Other'],
];
const CATEGORIES = [
  'Cables & Wires', 'Switches & Sockets', 'Lighting', 'Fans',
  'Circuit Protection', 'Conduits & Fittings', 'Tools', 'Accessories',
];
const empty = {
  id: '', sku: '', name: '', category: '', brand: '',
  unit: 'pcs', purchase: '', selling: '', min: '',
};

function Metric({
  label, value, detail, tone = 'blue',
}: {
  label: string; value: string; detail?: string;
  tone?: 'blue' | 'red' | 'green' | 'slate';
}) {
  const tones = {
    blue: 'bg-sky-50 text-sky-800',
    red: 'bg-red-50 text-red-700',
    green: 'bg-emerald-50 text-emerald-800',
    slate: 'bg-slate-50 text-slate-700',
  };
  return (
    <div className={card + ' p-4'}>
      <div className="text-sm font-medium text-slate-500">{label}</div>
      <div className="mt-2 text-2xl font-bold tracking-tight text-slate-900">{value}</div>
      {detail && <div className={'mt-2 inline-flex rounded-full px-2 py-1 text-xs font-medium ' + tones[tone]}>{detail}</div>}
    </div>
  );
}

// ─── Products ────────────────────────────────────────────────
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

  const load = () => {
    setLoading(true);
    call<P[]>('listProducts', {
      search, lowOnly: low, includeInactive: inactive,
    })
      .then(setList)
      .catch(e => setErr(e.message))
      .finally(() => setLoading(false));
  };

  useEffect(() => { load(); }, [search, low, inactive]);

  const set = (k: keyof typeof empty) =>
    (e: { target: { value: string } }) =>
      setF({ ...f, [k]: e.target.value });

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
    }).then(load).catch(x => setErr(x.message));

  const lowCount = list.filter(p => p.low && p.isActive).length;
  const activeCount = list.filter(p => p.isActive).length;
  const stockValue = list.reduce((sum, p) => sum + (p.value || 0), 0);

  return (
    <div className="space-y-5">
      {err && (
        <p role="alert" className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {err}
        </p>
      )}

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Metric label="Products shown" value={String(list.length)} detail="Current results" />
        <Metric label="Active products" value={String(activeCount)} detail="Available items" tone="green" />
        <Metric label="Low stock" value={String(lowCount)} detail="Needs attention" tone={lowCount ? 'red' : 'green'} />
        {admin && (
          <Metric label="Stock value shown" value={bdt(stockValue)} detail="Based on inventory value" tone="slate" />
        )}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-lg font-semibold text-slate-900">Product catalogue</h3>
          <p className="mt-1 text-sm text-slate-500">Search, review and manage your store products.</p>
        </div>
        {admin && !form && (
          <button type="button" className={btn} onClick={() => setForm(true)}>
            + Add product
          </button>
        )}
      </div>

      {admin && form && (
        <form onSubmit={save} className={card + ' space-y-4 p-4 sm:p-5'}>
          <div className="flex items-center justify-between gap-3">
            <div>
              <h3 className="font-semibold text-slate-900">{f.id ? 'Edit product' : 'Add a new product'}</h3>
              <p className="mt-1 text-xs text-slate-500">Enter product details below. Fields marked * are required.</p>
            </div>
            <button type="button" className="text-sm text-slate-500 hover:text-slate-900" onClick={close}>Close</button>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <label className="text-sm font-medium text-slate-700">
              SKU / code *
              <input className={box + ' mt-1'} value={f.sku} onChange={set('sku')} required />
            </label>

            <label className="text-sm font-medium text-slate-700 sm:col-span-2">
              Product name *
              <input className={box + ' mt-1'} value={f.name} onChange={set('name')} required />
            </label>

            <div className="flex flex-col text-sm font-medium text-slate-700">
              <label htmlFor="unit">Unit *</label>
              <select id="unit" className={box + ' mt-1'} value={f.unit} onChange={set('unit')} required>
                {unitOpts.map(u => <option key={u.v} value={u.v}>{u.label}</option>)}
              </select>
              <span className="mt-1 text-xs font-normal text-slate-500">
                {f.id ? 'Changing the unit does not convert existing stock.' : isWhole(f.unit) ? 'Whole numbers only.' : 'Decimals allowed (up to 3).'}
              </span>
            </div>

            <div className="flex flex-col text-sm font-medium text-slate-700">
              <label htmlFor="category">Category</label>
              <select
                id="category"
                className={box + ' mt-1'}
                value={custom ? '__new' : f.category}
                onChange={e => {
                  const v = e.target.value;
                  setCustom(v === '__new');
                  setF({ ...f, category: v === '__new' ? '' : v });
                }}
              >
                <option value="">Choose category…</option>
                {Array.from(new Set([
                  ...CATEGORIES,
                  ...list.map(p => p.category),
                  ...(custom ? [] : [f.category]),
                ].filter(Boolean))).map(c => <option key={c}>{c}</option>)}
                <option value="__new">+ New category…</option>
              </select>
              {custom && (
                <input
                  aria-label="New category name"
                  className={box + ' mt-2'}
                  placeholder="Enter category name"
                  value={f.category}
                  onChange={set('category')}
                  autoFocus
                />
              )}
            </div>

            <label className="text-sm font-medium text-slate-700">
              Brand
              <input className={box + ' mt-1'} value={f.brand} onChange={set('brand')} />
            </label>

            <label className="text-sm font-medium text-slate-700">
              Purchase price ৳
              <input className={box + ' mt-1'} inputMode="decimal" value={f.purchase} onChange={set('purchase')} />
            </label>

            <label className="text-sm font-medium text-slate-700">
              Selling price ৳ *
              <input className={box + ' mt-1'} inputMode="decimal" value={f.selling} onChange={set('selling')} required />
            </label>

            <label className="text-sm font-medium text-slate-700">
              Minimum stock
              <input className={box + ' mt-1'} inputMode="decimal" value={f.min} onChange={set('min')} />
            </label>
          </div>

          <div className="flex flex-wrap gap-2 border-t border-slate-100 pt-4">
            <button className={btn}>{f.id ? 'Save changes' : 'Add product'}</button>
            <button type="button" className={secondaryBtn} onClick={close}>Cancel</button>
          </div>
        </form>
      )}

      <div className={card + ' space-y-3 p-3 sm:p-4'}>
        <div className="flex flex-col gap-3 md:flex-row md:items-center">
          <div className="relative flex-1">
            <input
              aria-label="Search name or code"
              className={box}
              placeholder="Search product name or SKU..."
              value={search}
              onChange={e => setSearch(e.target.value)}
            />
          </div>
          <label className="flex items-center gap-2 text-sm text-slate-700">
            <input type="checkbox" checked={low} onChange={e => setLow(e.target.checked)} />
            Low stock only
          </label>
          {admin && (
            <label className="flex items-center gap-2 text-sm text-slate-700">
              <input type="checkbox" checked={inactive} onChange={e => setInactive(e.target.checked)} />
              Show disabled
            </label>
          )}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3">
          <p className="text-xs text-slate-500">
            {loading ? 'Loading products…' : `${list.length} product${list.length === 1 ? '' : 's'} found`}
          </p>
          {(search || low || inactive) && (
            <button
              type="button"
              className="text-xs font-medium text-sky-700 hover:underline"
              onClick={() => { setSearch(''); setLow(false); setInactive(false); }}
            >
              Clear filters
            </button>
          )}
        </div>
      </div>

      <div className={card + ' overflow-hidden'}>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[650px] text-left text-sm">
            <thead>
              <tr className="border-b border-sky-100 bg-sky-50">
                <th className={th + ' px-3 py-3'}>Product</th>
                <th className={th + ' px-3 py-3 text-right'}>Stock</th>
                <th className={th + ' px-3 py-3 text-right'}>Selling</th>
                {admin && <>
                  <th className={th + ' px-3 py-3 text-right'}>Purchase</th>
                  <th className={th + ' px-3 py-3 text-right'}>Avg cost</th>
                  <th className={th + ' px-3 py-3 text-right'}>Value</th>
                  <th className={th + ' px-3 py-3'}></th>
                </>}
              </tr>
            </thead>
            <tbody>
              {list.map(p => (
                <tr key={p.productId} className={'border-b border-slate-100 transition hover:bg-sky-50/60 ' + (p.isActive ? '' : 'opacity-50')}>
                  <td className={td}>
                    <div className="font-semibold text-slate-900">
                      {p.name}
                      {!p.isActive && <span className="ml-2 rounded-full bg-slate-200 px-2 py-0.5 text-xs font-medium text-slate-700">Disabled</span>}
                    </div>
                    <div className="mt-1 text-xs text-slate-500">
                      {p.sku}{p.category ? ' · ' + p.category : ''}{p.brand ? ' · ' + p.brand : ''}
                    </div>
                  </td>
                  <td className={td + ' whitespace-nowrap text-right tabular-nums'}>
                    <span className="font-semibold text-slate-900">{qtyFmt(p.qty)}</span>
                    <span className="ml-1 text-slate-500">{p.unit}</span>
                    {p.low && <div className="mt-1"><span className="rounded-full bg-red-100 px-2 py-1 text-xs font-semibold text-red-700">Low stock</span></div>}
                  </td>
                  <td className={td + ' text-right tabular-nums font-medium'}>{bdt(p.sellingPrice)}</td>
                  {admin && <>
                    <td className={td + ' text-right tabular-nums'}>{bdt(p.purchasePrice || 0)}</td>
                    <td className={td + ' text-right tabular-nums'}>{bdt(p.avgCost || 0)}</td>
                    <td className={td + ' text-right tabular-nums font-medium'}>{bdt(p.value || 0)}</td>
                    <td className={td + ' whitespace-nowrap text-right'}>
                      <div className="flex items-center justify-end gap-3">
                        <button className="font-medium text-sky-700 hover:underline" onClick={() => edit(p)}>Edit</button>
                        <button className="text-slate-500 hover:underline" onClick={() => toggle(p)}>{p.isActive ? 'Disable' : 'Enable'}</button>
                      </div>
                    </td>
                  </>}
                </tr>
              ))}
            </tbody>
          </table>

          {!loading && !list.length && (
            <div className="px-4 py-12 text-center">
              <div className="text-3xl">📦</div>
              <p className="mt-3 font-semibold text-slate-800">No products found</p>
              <p className="mt-1 text-sm text-slate-500">Try another search or clear your filters.</p>
              {admin && !form && (
                <button className={btn + ' mt-4'} onClick={() => setForm(true)}>+ Add product</button>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

// ─── Stock adjustment ─────────────────────────────────────────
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
    call<P[]>('listProducts', {}).then(setList).catch(x => setErr(x.message));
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
    if (needCost && !unitCost) return setErr('Enter the unit cost in ৳.');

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
    <div className="space-y-4">
      <div>
        <h3 className="text-lg font-semibold text-slate-900">Adjust stock</h3>
        <p className="mt-1 text-sm text-slate-500">Use this for damaged, missing, found or corrected stock—not normal purchases or sales.</p>
      </div>

      {err && <p role="alert" className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{err}</p>}
      {msg && <p role="status" className="rounded-lg border border-green-200 bg-green-50 px-4 py-3 text-sm text-green-800">{msg}</p>}

      <form onSubmit={submit} className={card + ' max-w-2xl space-y-4 p-4 sm:p-5'}>
        <label className="flex flex-col text-sm font-medium text-slate-700">
          Select product *
          <select className={box + ' mt-1'} value={pid} onChange={e => setPid(e.target.value)} required>
            <option value="">Choose product…</option>
            {list.map(x => (
              <option key={x.productId} value={x.productId}>
                {x.name} ({x.sku}) — {qtyFmt(x.qty)} {x.unit}
              </option>
            ))}
          </select>
        </label>

        {p && (
          <div className="grid grid-cols-2 gap-3 rounded-lg bg-sky-50 p-3">
            <div>
              <div className="text-xs text-slate-500">Current stock</div>
              <div className="mt-1 font-semibold text-slate-900">{qtyFmt(p.qty)} {p.unit}</div>
            </div>
            <div>
              <div className="text-xs text-slate-500">Minimum stock</div>
              <div className="mt-1 font-semibold text-slate-900">{qtyFmt(p.minStock)} {p.unit}</div>
            </div>
          </div>
        )}

        <label className="flex flex-col text-sm font-medium text-slate-700">
          Quantity change {p ? `(${p.unit})` : ''}
          <span className="mt-1 text-xs font-normal text-slate-500">Use a negative number to remove stock and a positive number to add stock.</span>
          <input className={box + ' mt-2'} inputMode="decimal" placeholder="-3 or 2.5" value={qty} onChange={e => setQty(e.target.value)} required />
        </label>

        {needCost && (
          <label className="flex flex-col text-sm font-medium text-slate-700">
            Unit cost ৳
            <span className="mt-1 text-xs font-normal text-slate-500">Required when adding stock to an item with no existing stock value.</span>
            <input className={box + ' mt-2'} inputMode="decimal" value={cost} onChange={e => setCost(e.target.value)} />
          </label>
        )}

        <label className="flex flex-col text-sm font-medium text-slate-700">
          Reason
          <select className={box + ' mt-1'} value={reason} onChange={e => setReason(e.target.value)}>
            {REASONS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
          </select>
        </label>

        <label className="flex flex-col text-sm font-medium text-slate-700">
          Explain what happened *
          <textarea
            className={box + ' mt-1'}
            placeholder="Example: 3 pieces damaged during handling..."
            value={note}
            onChange={e => setNote(e.target.value)}
            required
            minLength={5}
          />
          <span className="mt-1 text-xs font-normal text-slate-500">At least 5 characters. This note is saved with the stock adjustment.</span>
        </label>

        <div className="border-t border-slate-100 pt-4">
          <button className={btn} disabled={busy}>
            {busy ? 'Saving adjustment…' : 'Post stock adjustment'}
          </button>
        </div>
      </form>
    </div>
  );
}

// ─── Inventory valuation ──────────────────────────────────────
type R = {
  asOf: string;
  totalValue: number;
  ledgerValue: number;
  matches: boolean;
  rows: {
    productId: string; sku: string; name: string; unit: string;
    qty: number; avgCost: number; value: number;
    sellingPrice: number; minStock: number; low: boolean;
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

  useEffect(() => { run(); }, []);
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
    <th className={th + (k === 'name' ? '' : ' text-right')}>
      <button type="button" className="hover:text-sky-700" onClick={() => setSort(k)}>
        {label}{sort === k ? ' ↓' : ''}
      </button>
    </th>
  );

  return (
    <div className="space-y-4">
      <div>
        <h3 className="text-lg font-semibold text-slate-900">Inventory valuation</h3>
        <p className="mt-1 text-sm text-slate-500">Review stock value and compare it with the inventory ledger.</p>
      </div>

      <div className={card + ' flex flex-wrap items-end gap-3 p-4'}>
        <label className="text-sm font-medium text-slate-700">
          Valuation date
          <input
            aria-label="As of"
            title="As of"
            type="date"
            className={box + ' mt-1'}
            value={asOf}
            onChange={e => setAsOf(e.target.value)}
          />
        </label>
        <button className={btn} onClick={run} disabled={loading}>
          {loading ? 'Loading…' : 'Show valuation'}
        </button>
      </div>

      {err && <p role="alert" className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{err}</p>}

      {r && (
        <>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
            <Metric label="Total stock value" value={bdt(r.totalValue)} detail={`As of ${r.asOf}`} />
            <Metric label="Ledger value" value={bdt(r.ledgerValue)} detail="Inventory account" tone="slate" />
            <Metric
              label="Low-stock products"
              value={String(r.rows.filter(x => x.low).length)}
              detail="Items needing attention"
              tone={r.rows.some(x => x.low) ? 'red' : 'green'}
            />
            <Metric label="Possible profit at list price" value={bdt(profit)} detail="Estimate, not realised profit" tone="green" />
          </div>

          <div className={'rounded-lg border px-4 py-3 text-sm ' + (r.matches ? 'border-green-200 bg-green-50 text-green-800' : 'border-red-200 bg-red-50 text-red-800')}>
            <div className="font-semibold">{r.matches ? '✓ Inventory value matches the ledger' : '⚠ Inventory value differs from the ledger'}</div>
            <div className="mt-1">{r.matches ? 'The reported stock value agrees with the inventory account.' : 'The two values do not match. Review the difference and run reconciliation.'}</div>
          </div>

          <div className={card + ' space-y-3 p-3 sm:p-4'}>
            <div className="flex flex-col gap-3 md:flex-row">
              <input
                aria-label="Search valuation"
                placeholder="Search product name or SKU..."
                className={box + ' flex-1'}
                value={find}
                onChange={e => setFind(e.target.value)}
              />
              <select aria-label="Category" className={box + ' md:max-w-xs'} value={cat} onChange={e => setCat(e.target.value)}>
                <option value="">All categories</option>
                {Array.from(new Set(r.rows.map(x => catOf(x.productId)))).sort().map(c => <option key={c}>{c}</option>)}
              </select>
              <button
                type="button"
                className={secondaryBtn}
                onClick={() => downloadCsv(
                  'valuation-' + r.asOf + '.csv',
                  [
                    ['SKU', 'Product', 'Category', 'Qty', 'Unit', 'Avg cost', 'Value', 'Selling'],
                    ...rows.map(x => [
                      x.sku, x.name, catOf(x.productId), x.qty / 1000,
                      x.unit, x.avgCost / 100, x.value / 100, x.sellingPrice / 100,
                    ]),
                  ]
                )}
              >
                Download CSV
              </button>
            </div>

            <p className="text-xs text-slate-500">{rows.length} products in this report</p>

            <div className="overflow-x-auto">
              <table className="w-full min-w-[650px] text-left text-sm">
                <thead>
                  <tr className="border-b border-sky-100 bg-sky-50">
                    <th className={th + ' px-3 py-3'}>{head('name', 'Product')}</th>
                    <th className={th + ' px-3 py-3 text-right'}>{head('qty', 'Qty')}</th>
                    <th className={th + ' px-3 py-3 text-right'}>{head('avgCost', 'Avg cost')}</th>
                    <th className={th + ' px-3 py-3 text-right'}>{head('value', 'Value')}</th>
                    <th className={th + ' px-3 py-3 text-right'}>{head('sellingPrice', 'Selling')}</th>
                    <th className={th + ' px-3 py-3 text-right'}>Min</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map(x => (
                    <tr key={x.productId} className="border-b border-slate-100 hover:bg-sky-50/60">
                      <td className={td}>
                        <div className="font-semibold text-slate-900">{x.name}</div>
                        <div className="mt-1 text-xs text-slate-500">{x.sku}</div>
                      </td>
                      <td className={td + ' whitespace-nowrap text-right tabular-nums'}>
                        {qtyFmt(x.qty)} {x.unit}
                        {x.low && <div className="mt-1"><span className="rounded-full bg-red-100 px-2 py-1 text-xs font-semibold text-red-700">Low</span></div>}
                      </td>
                      <td className={td + ' text-right tabular-nums'}>{bdt(x.avgCost)}</td>
                      <td className={td + ' text-right font-semibold tabular-nums'}>{bdt(x.value)}</td>
                      <td className={td + ' text-right tabular-nums'}>{bdt(x.sellingPrice)}</td>
                      <td className={td + ' text-right tabular-nums'}>{qtyFmt(x.minStock)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {!rows.length && <p className="p-8 text-center text-sm text-slate-500">No products match these filters.</p>}
            </div>
          </div>
        </>
      )}
    </div>
  );
}

// ─── Inventory page ──────────────────────────────────────────
export default function Inventory() {
  const admin = useAuth().user?.role === 'ADMIN';
  const [tab, setTab] = useState<'p' | 'a' | 'v'>('p');

  const tabs: { key: 'p' | 'a' | 'v'; label: string; description: string }[] = [
    { key: 'p', label: 'Products', description: 'Product catalogue and stock levels' },
    { key: 'a', label: 'Adjust stock', description: 'Record stock corrections' },
    { key: 'v', label: 'Valuation', description: 'Inventory value and ledger comparison' },
  ];

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-2xl font-bold tracking-tight text-slate-900">Inventory</h2>
          <p className="mt-1 text-sm text-slate-500">Manage products, monitor stock and review inventory value.</p>
        </div>
        <span className="rounded-full border border-sky-200 bg-sky-50 px-3 py-1 text-xs font-semibold text-sky-800">
          {admin ? 'Administrator access' : 'Staff access'}
        </span>
      </div>

      <div className="border-b border-sky-200">
        <nav className="-mb-px flex gap-2 overflow-x-auto" aria-label="Inventory sections">
          {tabs.filter(t => t.key === 'p' || admin).map(t => (
            <button
              key={t.key}
              type="button"
              onClick={() => setTab(t.key)}
              aria-current={tab === t.key ? 'page' : undefined}
              className={
                'whitespace-nowrap border-b-2 px-4 py-3 text-sm font-semibold transition ' +
                (tab === t.key
                  ? 'border-sky-700 text-sky-800'
                  : 'border-transparent text-slate-500 hover:border-sky-200 hover:text-slate-800')
              }
            >
              {t.label}
            </button>
          ))}
        </nav>
      </div>

      <p className="text-sm text-slate-500">
        {tabs.find(t => t.key === tab)?.description}
      </p>

      {tab === 'p' ? <Products admin={admin} /> : tab === 'a' ? <Adjust /> : <Valuation />}
    </div>
  );
}
