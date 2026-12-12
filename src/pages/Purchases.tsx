import { useEffect, useRef, useState } from 'react';
import { ApiError, call } from '../api/client';
import { ask } from '../lib/ui';
import { bdt, parseBdt, parseQty, qtyFmt } from '../lib/money';
import { notWhole } from '../lib/units';
import PayLines, { emptyLine, toPayload, type Method, type PayLine } from '../components/PayLines';

type Prod = { productId: string; sku: string; name: string; unit: string; qty: number; purchasePrice?: number };
type Line = { p: Prod; qty: string; cost: string };
const FALLBACK: Method[] = [{ code: 'CASH', label: 'Cash' }, { code: 'BANK', label: 'Bank' }, { code: 'BKASH', label: 'bKash' }, { code: 'NAGAD', label: 'Nagad' }];
const box = 'rounded-md border border-slate-300 px-3 py-2', btn = 'rounded-md bg-slate-900 px-4 py-2 text-white disabled:opacity-60';

// ═══ NEW PURCHASE: stock comes in at cost; what you pay now is split across methods, the rest is owed to the vendor ═══
function NewPurchase() {
  const [vendors, setVendors] = useState<any[]>([]); const [prods, setProds] = useState<Prod[]>([]); const [methods, setMethods] = useState<Method[]>(FALLBACK);
  const [vid, setVid] = useState(''); const [supplierNo, setSupplierNo] = useState(''); const [date, setDate] = useState(''); const [due, setDue] = useState('');
  const [q, setQ] = useState(''); const [cart, setCart] = useState<Line[]>([]); const [pays, setPays] = useState<PayLine[]>([emptyLine()]);
  const [quote, setQuote] = useState<any>(null); const [err, setErr] = useState(''); const [done, setDone] = useState<any>(null); const [busy, setBusy] = useState(false);
  const key = useRef(crypto.randomUUID());
  const loadProds = () => call<Prod[]>('listProducts', {}).then(setProds);
  useEffect(() => { loadProds(); call<any[]>('listVendors', {}).then(setVendors).catch((e: any) => setErr(e.message)); call<Method[]>('listPaymentMethods', {}).then(m => { setMethods(m); setPays([emptyLine(m[0]?.code)]); }).catch(() => {}); }, []);

  function payload(): any | null {
    if (!vid) return null; const items: any[] = [];
    for (const l of cart) { const qty = parseQty(l.qty), cost = parseBdt(l.cost); if (!qty || cost === null || notWhole(l.p.unit, qty)) return null; items.push({ productId: l.p.productId, qty, unitCost: cost }); }
    return { vendorId: vid, supplierInvoiceNo: supplierNo, items, date: date || undefined };
  }
  useEffect(() => {
    key.current = crypto.randomUUID(); setQuote(null); if (!cart.length) return; const b = payload(); if (!b) return;
    let stale = false;   // ignore a reply that arrives after the bill has changed
    const t = setTimeout(() => { call('quotePurchase', b).then(r => { if (stale) return; setQuote(r); setErr(''); }).catch((e: any) => !stale && setErr(e.message + (/Unknown action/.test(e.message) ? ' The backend is out of date: replace the Code file and deploy a new version.' : ''))); }, 400);
    return () => { stale = true; clearTimeout(t); };
  }, [cart, vid, date]);
  useEffect(() => { key.current = crypto.randomUUID(); }, [pays, due, supplierNo]);

  const matches = q.trim() ? prods.filter(p => (p.name + ' ' + p.sku).toLowerCase().includes(q.trim().toLowerCase())).slice(0, 8) : [];
  const add = (p: Prod) => { setDone(null); setQ(''); setCart(c => c.some(l => l.p.productId === p.productId) ? c : [...c, { p, qty: '1', cost: ((p.purchasePrice || 0) / 100).toFixed(2) }]); };
  const setLine = (i: number, k: 'qty' | 'cost', v: string) => setCart(cart.map((l, j) => (j === i ? { ...l, [k]: v } : l)));
  const pp = toPayload(pays), paid = pp.ok ? pp.total : 0;
  const estimate = (): number | null => (payload() ? cart.reduce((s, l) => s + Math.round((parseQty(l.qty) || 0) * (parseBdt(l.cost) || 0) / 1000), 0) : null);
  const total = quote ? quote.total : estimate(), dueAmt = total === null ? null : total - paid;

  async function save() {
    setErr(''); const b = payload(); if (!b) return setErr(vid ? 'Check quantities and costs (numbers only).' : 'Choose a vendor first.'); if (!pp.ok) return setErr(pp.error);
    setBusy(true);
    try { const r = await call('createPurchase', { ...b, payments: pp.lines, dueDate: due || undefined }, key.current);
      setDone(r); setCart([]); setPays([emptyLine(methods[0]?.code)]); setSupplierNo(''); setDue(''); setDate(''); loadProds(); call<any[]>('listVendors', {}).then(setVendors); }
    catch (e: any) { setErr(e.message + (e instanceof ApiError && e.code === 'NETWORK' ? ' Press Save once more. The same key means it cannot be saved twice.' : '')); }
    finally { setBusy(false); }
  }
  return (
    <div className="space-y-4">
      {done && <div className="rounded-md bg-green-50 p-3 text-green-900">Purchase saved ({done.supplierInvoiceNo || done.purchaseId}): total {bdt(done.total)}, paid {bdt(done.paid)}{done.due > 0 && <>, <b>we owe {bdt(done.due)}</b> (by {done.dueDate})</>}. Stock updated.</div>}
      {err && <p role="alert" className="text-sm text-red-700">{err}</p>}
      <div className="grid gap-2 sm:grid-cols-4">
        <label className="flex flex-col text-sm font-medium">Vendor<select className={box} value={vid} onChange={e => setVid(e.target.value)}><option value="">Choose vendor…</option>{vendors.map(v => <option key={v.vendorId} value={v.vendorId}>{v.name}{v.outstanding ? ' (we owe ' + bdt(v.outstanding) + ')' : ''}</option>)}</select></label>
        <label className="flex flex-col text-sm font-medium">Supplier invoice no. (optional)<input className={box} value={supplierNo} onChange={e => setSupplierNo(e.target.value)} /></label>
        <div><label className="block text-xs text-slate-500">Purchase date (blank = today)</label><input type="date" className={box + ' w-full'} value={date} onChange={e => setDate(e.target.value)} /></div>
        <div><label className="block text-xs text-slate-500">Pay by (blank = vendor terms)</label><input type="date" className={box + ' w-full'} value={due} onChange={e => setDue(e.target.value)} /></div></div>
      {!vendors.length && <p className="text-sm text-amber-700">No vendors yet. Add one on the Vendors page first.</p>}
      <div className="relative"><input aria-label="Search product to buy…" className={box + ' w-full'} placeholder="Search product to buy…" value={q} onChange={e => setQ(e.target.value)} />
        {!!matches.length && <ul className="absolute z-10 mt-1 w-full rounded-md border bg-white shadow">{matches.map(p => <li key={p.productId}><button className="flex w-full justify-between px-3 py-2 text-left hover:bg-slate-100" onClick={() => add(p)}><span>{p.name} <span className="text-slate-500">{p.sku}</span></span><span>last cost {bdt(p.purchasePrice || 0)} · {qtyFmt(p.qty)} {p.unit} in stock</span></button></li>)}</ul>}</div>
      {!!cart.length && <div className="overflow-x-auto"><table className="w-full text-left text-sm"><thead><tr className="border-b"><th className="p-2">Item</th><th>Qty</th><th>Unit cost ৳</th><th className="text-right">Line total</th><th></th></tr></thead>
        <tbody>{cart.map((l, i) => <tr key={l.p.productId} className="border-b"><td className="p-2">{l.p.name}<div className="text-slate-500">{qtyFmt(l.p.qty)} {l.p.unit} now</div></td>
          <td><input className={box + ' w-20'} inputMode="decimal" value={l.qty} onChange={e => setLine(i, 'qty', e.target.value)} />{notWhole(l.p.unit, parseQty(l.qty)) && <div className="text-xs text-red-700">Whole {l.p.unit} only</div>}</td>
          <td><input className={box + ' w-28'} inputMode="decimal" value={l.cost} onChange={e => setLine(i, 'cost', e.target.value)} /></td>
          <td className="text-right">{bdt(quote?.lines?.[i]?.lineTotal ?? Math.round((parseQty(l.qty) || 0) * (parseBdt(l.cost) || 0) / 1000))}</td><td><button className="underline" onClick={() => setCart(cart.filter((_, j) => j !== i))}>Remove</button></td></tr>)}</tbody></table></div>}
      {!!cart.length && <div className="space-y-2"><div className="text-lg">Total <b>{total === null ? '…' : bdt(total)}</b>{total !== null && !quote && <span className="text-sm text-slate-500"> (estimate)</span>}{quote?.vatTotal > 0 && <span className="text-sm text-slate-500"> (incl. input VAT {bdt(quote.vatTotal)})</span>}</div>
        <PayLines methods={methods} lines={pays} onChange={setPays} />
        <button type="button" className="text-sm underline" disabled={total === null} onClick={() => setPays([{ ...emptyLine(methods[0]?.code), amount: ((total || 0) / 100).toFixed(2) }])}>Pay the full amount now</button>
        <div className="text-sm">Paid now {bdt(paid)}{dueAmt !== null && (dueAmt > 0 ? <b className="text-amber-700"> · We owe the vendor {bdt(dueAmt)}</b> : dueAmt < 0 ? <b className="text-red-700"> · Paid more than the total</b> : ' · Fully paid')}</div>
        <button className={btn} disabled={busy || total === null} onClick={save}>{busy ? 'Saving…' : 'Save purchase'}</button></div>}
    </div>
  );
}

// ═══ HISTORY: list, open a bill, reverse it (reason required; payments applied to it must be reversed first) ═══
function History() {
  const [list, setList] = useState<any[]>([]); const [search, setSearch] = useState(''); const [from, setFrom] = useState(''); const [to, setTo] = useState(''); const [d, setD] = useState<any>(null); const [err, setErr] = useState('');
  const load = () => call<any[]>('listPurchases', { search, from: from || undefined, to: to || undefined }).then(setList).catch(e => setErr(e.message));
  useEffect(() => { load(); }, [search, from, to]);
  async function reverse() { const reason = await ask('Reason for reversing this purchase (required):'); if (!reason) return; try { await call('reverseDocument', { txnId: d.purchase.txnId, reason }); setD(null); load(); } catch (e: any) { setErr(e.message); } }
  return (
    <div className="space-y-3">{err && <p role="alert" className="text-sm text-red-700">{err}</p>}
      <div className="flex flex-wrap gap-2"><input aria-label="Search bill or vendor" className={box} placeholder="Search bill or vendor" value={search} onChange={e => setSearch(e.target.value)} /><input aria-label="From" title="From" type="date" className={box} value={from} onChange={e => setFrom(e.target.value)} /><input aria-label="To" title="To" type="date" className={box} value={to} onChange={e => setTo(e.target.value)} /></div>
      <div className="grid gap-4 lg:grid-cols-2">
        <div className="overflow-x-auto"><table className="w-full text-left text-sm"><thead><tr className="border-b"><th className="p-2">Bill</th><th>Date</th><th>Vendor</th><th className="text-right">Total</th><th>Status</th></tr></thead>
          <tbody>{list.map(s => <tr key={s.purchaseId} className="cursor-pointer border-b hover:bg-slate-100" onClick={() => call('getPurchase', { purchaseId: s.purchaseId }).then(setD).catch((e: any) => setErr(e.message))}><td className="p-2">{s.invoiceNo}</td><td>{s.date}</td><td>{s.vendorName}</td><td className="text-right">{bdt(s.total)}</td><td>{s.payStatus}</td></tr>)}</tbody></table>
          {!list.length && <p className="p-3 text-slate-500">No purchases found.</p>}</div>
        {d && <div className="space-y-2 rounded-md border border-slate-200 bg-white p-4"><h3 className="text-lg font-semibold">{d.purchase.invoiceNo}</h3><p className="text-sm text-slate-600">{d.purchase.date} · {d.purchase.vendor?.name} · pay by {d.purchase.dueDate}</p>
          <table className="w-full text-left text-sm"><tbody>{d.items.map((i: any, k: number) => <tr key={k} className="border-b"><td className="py-1">{i.name}</td><td className="text-right">{qtyFmt(i.qty)} × {bdt(i.unitCost)}</td><td className="text-right">{bdt(i.lineTotal)}</td></tr>)}</tbody></table>
          <div className="text-sm">{d.purchase.vatTotal > 0 && <div>Input VAT {bdt(d.purchase.vatTotal)}</div>}<b>Total {bdt(d.purchase.total)}</b> · Paid {bdt(d.purchase.paid)} · Owed {bdt(d.purchase.due)}</div>
          {d.payments.map((p: any) => <div key={p.paymentId} className="text-sm text-slate-600">{p.date}: {bdt(p.amount)} ({p.lines.map((l: any) => l.method + ' ' + bdt(l.amount)).join(', ')})</div>)}
          {d.purchase.status === 'POSTED' && <button className="text-sm underline" onClick={reverse}>Reverse this purchase</button>}</div>}</div></div>
  );
}

export default function Purchases() {
  const [tab, setTab] = useState<'new' | 'history'>('new');
  const b = (k: 'new' | 'history', l: string) => <button onClick={() => setTab(k)} className={'rounded px-3 py-1 ' + (tab === k ? 'bg-slate-900 text-white' : 'hover:bg-slate-200')}>{l}</button>;
  return <div className="space-y-4"><h2 className="text-xl font-semibold">Purchases</h2><div className="flex gap-1">{b('new', 'New purchase')}{b('history', 'History')}</div>{tab === 'new' ? <NewPurchase /> : <History />}</div>;
}
