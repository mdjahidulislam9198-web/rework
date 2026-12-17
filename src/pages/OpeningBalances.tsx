import { useEffect, useState } from 'react';
import { call } from '../api/client';
import { ask } from '../lib/ui';
import { bdt, parseBdt, parseQty } from '../lib/money';

const box = 'rounded-md border border-slate-300 px-3 py-2', btn = 'rounded-md bg-slate-900 px-4 py-2 text-white disabled:opacity-60';
type R = Record<string, string>;
type Field = { k: string; label: string; type?: string; options?: [string, string][] };
type Draft = { date: string; accounts: R[]; stock: R[]; customers: R[]; vendors: R[] };
const EMPTY: Draft = { date: '', accounts: [], stock: [], customers: [], vendors: [] }, KEY = 'store.openingDraft';
const saved = (): Draft => { try { return { ...EMPTY, ...JSON.parse(localStorage.getItem(KEY) || '{}') }; } catch { return EMPTY; } };

function Rows({ title, fields, rows, onChange }: { title: string; fields: Field[]; rows: R[]; onChange: (r: R[]) => void }) {
  const set = (i: number, k: string, v: string) => onChange(rows.map((r, j) => (j === i ? { ...r, [k]: v } : r)));
  return (
    <section className="space-y-2 rounded-md border border-slate-200 bg-white p-3"><h3 className="font-medium">{title}</h3>
      {rows.map((r, i) => <div key={i} className="flex flex-wrap items-end gap-2">
        {fields.map(f => <label key={f.k} className="text-xs">{f.label}
          {f.options ? <select className={box + ' block text-sm'} value={r[f.k] || ''} onChange={e => set(i, f.k, e.target.value)}><option value="">Choose…</option>{f.options.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select>
            : <input className={box + ' block text-sm'} type={f.type || 'text'} value={r[f.k] || ''} onChange={e => set(i, f.k, e.target.value)} />}</label>)}
        <button type="button" className="py-2 text-sm underline" onClick={() => onChange(rows.filter((_, j) => j !== i))}>Remove</button></div>)}
      <button type="button" className="text-sm underline" onClick={() => onChange([...rows, {}])}>+ Add line</button>
    </section>
  );
}

export default function OpeningBalances() {
  const [d, setD] = useState<Draft>(saved); const [status, setStatus] = useState<any>(null); const [lists, setLists] = useState<any>({ a: [], p: [], c: [], v: [] });
  const [check, setCheck] = useState<any>(null); const [err, setErr] = useState(''); const [busy, setBusy] = useState(false);
  const loadStatus = () => call('openingStatus').then(setStatus).catch(e => setErr(e.message));
  useEffect(() => {
    loadStatus();
    Promise.all(['listAccounts', 'listProducts', 'listCustomers', 'listVendors'].map(a => call<any[]>(a))).then(([a, p, c, v]) => setLists({ a, p, c, v })).catch(e => setErr(e.message));
  }, []);
  useEffect(() => { try { localStorage.setItem(KEY, JSON.stringify(d)); } catch { /* draft is a convenience only */ } setCheck(null); }, [d]);

  function body() {
    const money = (s = '') => { const n = parseBdt(s); if (!n) throw new Error('Every amount must be above zero, with up to 2 decimals.'); return n; };
    const dues = (rows: R[]) => rows.map(r => ({ ...r, amount: money(r.amount) }));
    return { date: d.date, accounts: d.accounts.map(r => ({ code: r.code, amount: money(r.amount) })), customers: dues(d.customers), vendors: dues(d.vendors),
      stock: d.stock.map(r => { const qty = parseQty(r.qty || ''); if (!qty) throw new Error('Every stock line needs a quantity.'); return { productId: r.productId, qty, value: Math.round(qty * money(r.cost) / 1000) }; }) };
  }
  async function run(fn: () => Promise<void>) { setErr(''); setBusy(true); try { await fn(); } catch (e: any) { setErr(e.message); await loadStatus(); } finally { setBusy(false); } }
  const preview = () => run(async () => setCheck(await call('previewOpening', body())));
  const post = () => run(async () => { await call('postOpening', body()); await loadStatus(); });
  async function reverse() {
    const reason = await ask('Reason for reversing ALL opening balances (required):'); if (!reason) return;
    run(async () => { await call('reverseDocument', { txnId: status.txnId, reason, wholeOpening: true }); await loadStatus(); });
  }

  const opt = (list: any[], id: string): [string, string][] => list.map(x => [x[id], x.name]);
  const dueFields = (idKey: string, who: string, list: any[]): Field[] => [{ k: idKey, label: who, options: opt(list, idKey) }, { k: 'invoiceNo', label: 'Old invoice no.' },
    { k: 'date', label: 'Invoice date', type: 'date' }, { k: 'dueDate', label: 'Due date', type: 'date' }, { k: 'amount', label: 'Still unpaid ৳' }];
  if (!status) return <p className={err ? 'text-red-700' : 'text-slate-500'}>{err || 'Loading…'}</p>;
  return (
    <div className="space-y-4"><h2 className="text-xl font-semibold">Opening balances</h2>
      {err && <p role="alert" className="text-sm text-red-700">{err}</p>}
      {status.posted ? <div className="space-y-2"><p className="text-green-700">✓ Posted as of {status.date}.</p><button type="button" className="underline" disabled={busy} onClick={reverse}>Reverse all opening balances</button></div> : <>
        <label className="block text-sm">Opening date (first day you use this system)<input type="date" className={box + ' block'} value={d.date} onChange={e => setD({ ...d, date: e.target.value })} /></label>
        <Rows title="Cash, bank and other balances" rows={d.accounts} onChange={accounts => setD({ ...d, accounts })}
          fields={[{ k: 'code', label: 'Account', options: lists.a.filter((a: any) => a.isActive && ['ASSET', 'LIABILITY', 'EQUITY'].includes(a.type) && !['1100', '1200', '2100', '3900'].includes(a.code)).map((a: any) => [a.code, a.code + ' ' + a.name]) }, { k: 'amount', label: 'Balance ৳' }]} />
        <Rows title="Stock in hand" rows={d.stock} onChange={stock => setD({ ...d, stock })} fields={[{ k: 'productId', label: 'Product', options: opt(lists.p, 'productId') }, { k: 'qty', label: 'Quantity' }, { k: 'cost', label: 'Unit cost ৳' }]} />
        <Rows title="Customers who owe you" rows={d.customers} onChange={customers => setD({ ...d, customers })} fields={dueFields('customerId', 'Customer', lists.c.filter((c: any) => !c.isWalkIn))} />
        <Rows title="Vendors you owe (leave empty if none)" rows={d.vendors} onChange={vendors => setD({ ...d, vendors })} fields={dueFields('vendorId', 'Vendor', lists.v)} />
        {check && <p className="rounded-md bg-amber-100 p-3 text-sm">Checks passed for {check.date}. Owner’s capital will be <b>{bdt(check.capital)}</b>. Compare your figures before posting.</p>}
        <div className="flex gap-3"><button type="button" className={btn} disabled={busy} onClick={preview}>Check</button><button type="button" className={btn} disabled={busy || !check} onClick={post}>{busy ? 'Please wait…' : 'Post opening balances'}</button></div></>}
    </div>
  );
}
