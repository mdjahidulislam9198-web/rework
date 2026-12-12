import { useSearchParams } from 'react-router-dom';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { ApiError, call } from '../api/client';
import { useAuth } from '../auth';
import { downloadCsv } from '../lib/ui';
import { bdt, parseBdt, parseQty, qtyFmt } from '../lib/money';
import { UNITS, isWhole, notWhole } from '../lib/units';

type P = { productId: string; sku: string; name: string; category: string; brand: string; unit: string; sellingPrice: number; qty: number; minStock: number; low: boolean; isActive: boolean; purchasePrice?: number; value?: number; avgCost?: number };
const box = 'rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-accent focus:outline-none focus:ring-2 focus:ring-sky-200';
const btn = 'rounded-md bg-accent px-4 py-2 text-sm font-medium text-white shadow-sm hover:bg-accent-dark disabled:opacity-60';
const card = 'rounded-lg border border-sky-200 bg-white shadow-sm';
const th = 'text-sm font-semibold text-slate-600', td = '';   // padding comes from index.css
const REASONS: [string, string][] = [['DAMAGED', 'Damaged'], ['LOST', 'Lost / theft'], ['EXPIRED', 'Expired / obsolete'], ['COUNT_CORRECTION', 'Count correction'], ['FOUND', 'Found stock'], ['OTHER', 'Other']];
const CATEGORIES = ['Cables & Wires', 'Switches & Sockets', 'Lighting', 'Fans', 'Circuit Protection', 'Conduits & Fittings', 'Tools', 'Accessories'];
const empty = { id: '', sku: '', name: '', category: '', brand: '', unit: 'pcs', purchase: '', selling: '', min: '' };

// ═══ Tab 1: product list, search, low stock, add/edit (Admin) ═══
function Products({ admin }: { admin: boolean }) {
  const [list, setList] = useState<P[]>([]); const [url] = useSearchParams(); const [search, setSearch] = useState(url.get('q') || ''); const [low, setLow] = useState(false); const [inactive, setInactive] = useState(false);
  const [f, setF] = useState(empty); const [custom, setCustom] = useState(false); const [form, setForm] = useState(url.has('new')); const [err, setErr] = useState('');
  const load = () => call<P[]>('listProducts', { search, lowOnly: low, includeInactive: inactive }).then(setList).catch(e => setErr(e.message));
  useEffect(() => { load(); }, [search, low, inactive]);
  const set = (k: keyof typeof empty) => (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value });

  async function save(e: FormEvent) {
    e.preventDefault(); setErr('');
    const selling = parseBdt(f.selling), purchase = f.purchase ? parseBdt(f.purchase) : 0, min = f.min ? parseQty(f.min) : 0;
    if (/\d/.test(f.unit)) return setErr('Unit must be a word such as pcs, m or kg. Quantities are not entered here.');
    if (selling === null || purchase === null || min === null) return setErr('Prices need up to 2 decimals, stock levels up to 3.');
    if (notWhole(f.unit, min)) return setErr('Minimum stock for ' + f.unit + ' must be a whole number.');
    try {
      const body = { sku: f.sku, name: f.name, category: f.category, brand: f.brand, unit: f.unit, sellingPrice: selling, purchasePrice: purchase, minStock: min };
      await call(f.id ? 'updateProduct' : 'createProduct', f.id ? { productId: f.id, ...body } : body);
      setF(empty); setCustom(false); setForm(false); load();
    } catch (x: any) { setErr(x.message); }
  }
  const close = () => { setCustom(false); setF(empty); setForm(false); setErr(''); };
  const edit = (p: P) => { setCustom(false); setForm(true); window.scrollTo(0, 0); setF({ id: p.productId, sku: p.sku, name: p.name, category: p.category, brand: p.brand, unit: p.unit, purchase: ((p.purchasePrice || 0) / 100).toFixed(2), selling: (p.sellingPrice / 100).toFixed(2), min: String(p.minStock / 1000) }); };
  const unitOpts = UNITS.some(u => u.v === f.unit) || !f.unit ? UNITS : [...UNITS, { v: f.unit, label: f.unit, whole: false }];
  const toggle = (p: P) => call('setProductActive', { productId: p.productId, isActive: !p.isActive }).then(load).catch(x => setErr(x.message));

  return (
    <div className="space-y-4">
      {err && <p role="alert" className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">{err}</p>}
      {admin && !form && <button type="button" className={btn} onClick={() => setForm(true)}>+ Add product</button>}
      {admin && form && <form onSubmit={save} className={card + ' grid grid-cols-2 gap-3 p-4 sm:grid-cols-4'}>
        <h3 className="col-span-full font-medium">{f.id ? 'Edit product' : 'Add product'}</h3>
        <p className="col-span-full text-xs text-slate-500">* Required. Stock updates through purchases and opening balances. Use Adjust stock only for corrections.</p>
        <label className="text-sm font-medium">SKU / code *<input className={box + ' w-full'} value={f.sku} onChange={set('sku')} required /></label>
        <label className="text-sm font-medium sm:col-span-2">Name *<input className={box + ' w-full'} value={f.name} onChange={set('name')} required /></label>
        <div className="flex flex-col text-sm font-medium"><label htmlFor="unit">Unit *</label>
          <select id="unit" className={box + ' w-full'} value={f.unit} onChange={set('unit')} required>{unitOpts.map(u => <option key={u.v} value={u.v}>{u.label}</option>)}</select>
          <span className="mt-1 text-xs font-normal text-slate-500">{f.id ? 'Changing the unit does not convert existing stock.' : isWhole(f.unit) ? 'Whole numbers only.' : 'Decimals allowed (up to 3).'}</span></div>
        <div className="flex flex-col text-sm font-medium"><label htmlFor="category">Category</label>
          <select id="category" className={box + ' w-full'} value={custom ? '__new' : f.category} onChange={e => { const v = e.target.value; setCustom(v === '__new'); setF({ ...f, category: v === '__new' ? '' : v }); }}>
            <option value="">Choose category…</option>{Array.from(new Set([...CATEGORIES, ...list.map(p => p.category), ...(custom ? [] : [f.category])].filter(Boolean))).map(c => <option key={c}>{c}</option>)}<option value="__new">+ New category…</option></select>
          {custom && <input aria-label="New category name" className={box + ' mt-1 w-full'} value={f.category} onChange={set('category')} autoFocus />}</div>
        <label className="text-sm font-medium">Brand<input className={box + ' w-full'} value={f.brand} onChange={set('brand')} /></label>
        <label className="text-sm font-medium">Purchase price ৳<input className={box + ' w-full'} inputMode="decimal" value={f.purchase} onChange={set('purchase')} /></label>
        <label className="text-sm font-medium">Selling price ৳ *<input className={box + ' w-full'} inputMode="decimal" value={f.selling} onChange={set('selling')} required /></label>
        <label className="text-sm font-medium">Minimum stock<input className={box + ' w-full'} inputMode="decimal" value={f.min} onChange={set('min')} /></label>
        <div className="col-span-full flex gap-2"><button className={btn}>{f.id ? 'Save changes' : 'Add product'}</button><button type="button" className="underline" onClick={close}>Cancel</button></div>
      </form>}
      <div className="flex flex-wrap items-center gap-3">
        <input aria-label="Search name or code" className={box} placeholder="Search name or code" value={search} onChange={e => setSearch(e.target.value)} />
        <label className="text-sm"><input type="checkbox" checked={low} onChange={e => setLow(e.target.checked)} /> Low stock only</label>
        {admin && <label className="text-sm"><input type="checkbox" checked={inactive} onChange={e => setInactive(e.target.checked)} /> Show disabled</label>}
      </div>
      <div className={'overflow-x-auto'}><table className="w-full text-left text-sm">
        <thead className="bg-sky-50"><tr className="border-b border-sky-200"><th className={th}>Product</th><th className={th + ' text-right'}>Stock</th><th className={th + ' text-right'}>Selling</th>{admin && <><th className={th + ' text-right'}>Purchase</th><th className={th + ' text-right'}>Avg cost</th><th className={th + ' text-right'}>Value</th><th className={th}></th></>}</tr></thead>
        <tbody>{list.map(p => (<tr key={p.productId} className={'border-b border-slate-100 hover:bg-sky-50/60 ' + (p.isActive ? '' : 'opacity-50')}>
          <td className={td}><div className="font-medium text-slate-900">{p.name}{!p.isActive && <span className="ml-2 rounded-full bg-slate-200 px-2 py-0.5 text-xs font-medium text-slate-700">Disabled</span>}</div><div className="text-xs text-slate-500">{p.sku}{p.category ? ' · ' + p.category : ''}{p.brand ? ' · ' + p.brand : ''}</div></td>
          <td className={td + ' whitespace-nowrap text-right tabular-nums'}><b>{qtyFmt(p.qty)}</b> <span className="text-slate-500">{p.unit}</span> {p.low && <span className="ml-1 rounded-full bg-red-100 px-2 py-0.5 text-xs font-medium text-red-800">Low</span>}</td>
          <td className={td + ' text-right tabular-nums'}>{bdt(p.sellingPrice)}</td>
          {admin && <><td className={td + ' text-right tabular-nums'}>{bdt(p.purchasePrice || 0)}</td><td className={td + ' text-right tabular-nums'}>{bdt(p.avgCost || 0)}</td><td className={td + ' text-right tabular-nums'}>{bdt(p.value || 0)}</td>
            <td className={td + ' space-x-3 whitespace-nowrap text-right'}><button className="font-medium text-accent hover:underline" onClick={() => edit(p)}>Edit</button><button className="text-slate-600 hover:underline" onClick={() => toggle(p)}>{p.isActive ? 'Disable' : 'Enable'}</button></td></>}
        </tr>))}</tbody></table>
        {!list.length && <p className="p-8 text-center text-slate-500">No products found. Try a different search{admin ? ' or add a product.' : '.'}</p>}
      </div>
    </div>
  );
}

// ═══ Tab 2: stock adjustment (Admin). Reason + note are mandatory; the server posts the accounting entry ═══
function Adjust() {
  const [list, setList] = useState<P[]>([]); const [pid, setPid] = useState(''); const [qty, setQty] = useState(''); const [cost, setCost] = useState('');
  const [reason, setReason] = useState('DAMAGED'); const [note, setNote] = useState(''); const [msg, setMsg] = useState(''); const [err, setErr] = useState('');
  const key = useRef(crypto.randomUUID());               // one key per attempt: a retry after a network failure cannot double-post
  const [busy, setBusy] = useState(false);
  useEffect(() => { call<P[]>('listProducts', {}).then(setList).catch(x => setErr(x.message)); }, []);
  useEffect(() => { key.current = crypto.randomUUID(); }, [pid, qty, cost, reason, note]);   // changed input = new request
  const p = list.find(x => x.productId === pid), q = parseQty(qty, true);
  const needCost = !!p && q !== null && q > 0 && (p.qty === 0 || !p.value);

  async function submit(e: FormEvent) {
    e.preventDefault(); setErr(''); setMsg('');
    if (!p || q === null || q === 0) return setErr('Choose a product and enter a quantity such as -3 or 2.5.');
    if (notWhole(p.unit, q)) return setErr(p.unit + ' must be adjusted in whole numbers.');
    const unitCost = needCost ? parseBdt(cost) : undefined;
    if (needCost && !unitCost) return setErr('Enter the unit cost in ৳.');
    setBusy(true);
    try {
      const r = await call<{ adjustmentId: string; totalValueChange: number }>('adjustStock', { reasonCode: reason, reasonNote: note, items: [{ productId: pid, qtyChange: q, unitCost }] }, key.current);
      setMsg(`Posted ${r.adjustmentId}. Stock value changed by ${bdt(r.totalValueChange)}.`); setQty(''); setCost(''); setNote('');
      key.current = crypto.randomUUID(); call<P[]>('listProducts', {}).then(setList);
    } catch (x: any) { setErr(x.message); if (!(x instanceof ApiError) || x.code !== 'NETWORK') key.current = crypto.randomUUID(); }
    finally { setBusy(false); }
  }
  return (
    <form onSubmit={submit} className={card + ' max-w-lg space-y-3 p-5'}>
      {err && <p role="alert" className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">{err}</p>}{msg && <p className="rounded-md border border-green-200 bg-green-50 px-3 py-2 text-sm text-green-800">{msg}</p>}
      <label className="flex flex-col text-sm font-medium">Product *<select className={box + ' w-full'} value={pid} onChange={e => setPid(e.target.value)} required><option value="">Choose product…</option>{list.map(x => <option key={x.productId} value={x.productId}>{x.name} ({x.sku}), {qtyFmt(x.qty)} {x.unit}</option>)}</select></label>
      <label className="flex flex-col text-sm font-medium">Quantity change{p ? ' (' + p.unit + ')' : ''}: -3 to remove, 2 to add *<input className={box + ' w-full'} inputMode="decimal" value={qty} onChange={e => setQty(e.target.value)} required /></label>
      {needCost && <label className="flex flex-col text-sm font-medium">Unit cost ৳ (no stock to average from)<input className={box + ' w-full'} inputMode="decimal" value={cost} onChange={e => setCost(e.target.value)} /></label>}
      <label className="flex flex-col text-sm font-medium">Reason<select className={box + ' w-full'} value={reason} onChange={e => setReason(e.target.value)}>{REASONS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></label>
      <label className="flex flex-col text-sm font-medium">Explain what happened (required, 5+ characters) *<textarea className={box + ' w-full'} value={note} onChange={e => setNote(e.target.value)} required minLength={5} /></label>
      <button className={btn} disabled={busy}>{busy ? 'Saving…' : 'Post adjustment'}</button>
    </form>
  );
}

// ═══ Tab 3: inventory valuation report (Admin) ═══
type R = { asOf: string; totalValue: number; ledgerValue: number; matches: boolean; rows: { productId: string; sku: string; name: string; unit: string; qty: number; avgCost: number; value: number; sellingPrice: number; minStock: number; low: boolean }[] };
function Valuation() {
  const [asOf, setAsOf] = useState(''); const [r, setR] = useState<R | null>(null); const [err, setErr] = useState('');
  const run = () => { setErr(''); call<R>('inventoryValuation', asOf ? { asOf } : {}).then(setR).catch(e => setErr(e.message)); };
  useEffect(run, []);
  const [find, setFind] = useState(''); const [cat, setCat] = useState(''); const [sort, setSort] = useState<'name' | 'qty' | 'avgCost' | 'value' | 'sellingPrice'>('name');
  const [cats, setCats] = useState<Record<string, string>>({});
  useEffect(() => { call<P[]>('listProducts', {}).then(l => setCats(Object.fromEntries(l.map(x => [x.productId, x.category])))).catch(() => {}); }, []);
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2"><label className="text-sm">As of</label><input aria-label="As of" title="As of" type="date" className={box} value={asOf} onChange={e => setAsOf(e.target.value)} /><button className={btn} onClick={run}>Show</button></div>
      {err && <p role="alert" className="text-sm text-red-700">{err}</p>}
      {r && (() => {
        const catOf = (id: string) => cats[id] || 'Other', t = find.trim().toLowerCase();
        const rows = r.rows.filter(x => (!cat || catOf(x.productId) === cat) && (x.name + ' ' + x.sku).toLowerCase().includes(t))
          .sort((a, b) => sort === 'name' ? a.name.localeCompare(b.name) : b[sort] - a[sort]);
        const profit = r.rows.reduce((n, x) => n + Math.round(x.qty * x.sellingPrice / 1000) - x.value, 0);
        const head = (k: typeof sort, l: string) => <th className={th + (k === 'name' ? '' : ' text-right')}><button type="button" className="hover:text-accent" onClick={() => setSort(k)}>{l}{sort === k ? ' ▾' : ''}</button></th>;
        return <>
          <div className="grid gap-3 sm:grid-cols-3">{[['Stock value', bdt(r.totalValue)], ['Low-stock products', String(r.rows.filter(x => x.low).length)], ['Possible profit at list price', bdt(profit)]].map(([l, v]) =>
            <div key={l} className={card + ' p-4'}><div className="text-sm text-slate-500">{l}</div><div className="mt-1 text-xl font-semibold text-slate-900">{v}</div></div>)}</div>
          <p className="text-sm">As of {r.asOf}. Ledger (Inventory account): {bdt(r.ledgerValue)} <span className={r.matches ? 'text-green-700' : 'font-semibold text-red-700'}>{r.matches ? '✓ matches' : '✗ DIFFERS: run reconciliation'}</span></p>
          <div className="flex flex-wrap items-center gap-2"><input aria-label="Search valuation" placeholder="Search name or code" className={box} value={find} onChange={e => setFind(e.target.value)} />
            <select aria-label="Category" className={box} value={cat} onChange={e => setCat(e.target.value)}><option value="">All categories</option>{Array.from(new Set(r.rows.map(x => catOf(x.productId)))).sort().map(c => <option key={c}>{c}</option>)}</select>
            <button type="button" className="underline" onClick={() => downloadCsv('valuation-' + r.asOf + '.csv', [['SKU', 'Product', 'Category', 'Qty', 'Unit', 'Avg cost', 'Value', 'Selling'], ...rows.map(x => [x.sku, x.name, catOf(x.productId), x.qty / 1000, x.unit, x.avgCost / 100, x.value / 100, x.sellingPrice / 100])])}>Download CSV</button></div>
          <div className={'overflow-x-auto'}><table className="w-full text-left text-sm"><thead className="bg-sky-50"><tr className="border-b border-sky-200">{head('name', 'Product')}{head('qty', 'Qty')}{head('avgCost', 'Avg cost')}{head('value', 'Value')}{head('sellingPrice', 'Selling')}<th className={th + ' text-right'}>Min</th></tr></thead>
            <tbody>{rows.map(x => <tr key={x.productId} className="border-b border-slate-100 hover:bg-sky-50/60"><td className={td}><div className="font-medium text-slate-900">{x.name}</div><div className="text-xs text-slate-500">{x.sku}</div></td><td className={td + ' whitespace-nowrap text-right tabular-nums'}>{qtyFmt(x.qty)} {x.unit} {x.low && <span className="rounded-full bg-red-100 px-2 py-0.5 text-xs font-medium text-red-800">Low</span>}</td><td className={td + ' text-right tabular-nums'}>{bdt(x.avgCost)}</td><td className={td + ' text-right tabular-nums'}>{bdt(x.value)}</td><td className={td + ' text-right tabular-nums'}>{bdt(x.sellingPrice)}</td><td className={td + ' text-right tabular-nums'}>{qtyFmt(x.minStock)}</td></tr>)}</tbody></table></div></>;
      })()}
    </div>
  );
}

export default function Inventory() {
  const admin = useAuth().user?.role === 'ADMIN';
  const [tab, setTab] = useState<'p' | 'a' | 'v'>('p');
  const t = (k: 'p' | 'a' | 'v', label: string) => <button key={k} onClick={() => setTab(k)} className={'-mb-px border-b-2 px-4 py-2 text-sm font-medium ' + (tab === k ? 'border-accent text-accent' : 'border-transparent text-slate-600 hover:text-slate-900')}>{label}</button>;
  return (<div className="space-y-4"><h2 className="text-xl font-semibold">Inventory</h2>
    <div className="flex gap-1 border-b border-sky-200">{t('p', 'Products')}{admin && t('a', 'Adjust stock')}{admin && t('v', 'Valuation')}</div>
    {tab === 'p' ? <Products admin={admin} /> : tab === 'a' ? <Adjust /> : <Valuation />}</div>);
}
