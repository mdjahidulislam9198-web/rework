import { useEffect, useRef, useState } from 'react';
import { call, mayHaveSaved } from '../api/client';
import { ask } from '../lib/ui';
import { Pager, SortTh, sortLocal, PAGE_SIZE, type Sort } from '../components/Paging';
import { bdt, parseQty, qtyFmt } from '../lib/money';

const box = 'rounded-md border border-slate-300 px-3 py-2';

// Return goods to the vendor for one bill. The server works out the amounts, the credit and any refund due.
function ReturnToVendor({ purchaseId, onDone }: { purchaseId: string; onDone: () => void }) {
  const [info, setInfo] = useState<any>(null); const [methods, setMethods] = useState<any[]>([]); const [qty, setQty] = useState<Record<string, string>>({});
  const [reason, setReason] = useState(''); const [method, setMethod] = useState('CASH'); const [err, setErr] = useState(''); const [msg, setMsg] = useState(''); const [busy, setBusy] = useState(false);
  const key = useRef(crypto.randomUUID());
  useEffect(() => { key.current = crypto.randomUUID(); }, [qty, reason, method]);
  async function start() { setErr(''); setMsg(''); try { setMethods(await call<any[]>('listPaymentMethods')); setInfo(await call('returnablePurchase', { purchaseId })); } catch (e: any) { setErr(e.message); } }
  async function save() {
    setErr(''); const items: { productId: string; qty: number }[] = [];
    for (const [productId, text] of Object.entries(qty)) { if (!text.trim()) continue; const q = parseQty(text); if (!q) return setErr('Quantities must be above zero.'); items.push({ productId, qty: q }); }
    if (!items.length) return setErr('Enter a quantity for at least one item.');
    setBusy(true);
    try {
      const r: any = await call('createPurchaseReturn', { purchaseId, items, reason, method }, key.current);
      setMsg(`Return ${r.returnId} saved: ${bdt(r.total)}. Off what we owe: ${bdt(r.appliedToDue)}. Refund from vendor: ${bdt(r.refunded)}.`); setInfo(null); setQty({}); setReason(''); onDone();
    } catch (e: any) { setErr(e.message + (mayHaveSaved(e) ? ' Press Save return again. It will not be saved twice.' : '')); } finally { setBusy(false); }
  }
  return (
    <div className="space-y-2 text-sm">{msg && <p className="text-green-700">{msg}</p>}{err && <p role="alert" className="text-red-700">{err}</p>}
      {!info ? <button type="button" className="underline" onClick={start}>Return items to vendor</button> : <div className="space-y-2 rounded-md bg-slate-50 p-3">
        {!info.items.some((i: any) => i.remaining > 0) && <p>Nothing on this bill can be returned.</p>}
        {info.items.filter((i: any) => i.remaining > 0).map((i: any) => <label key={i.productId} className="flex items-center justify-between gap-2"><span>{i.name} <span className="text-slate-500">(up to {qtyFmt(i.remaining)})</span></span>
          <input className={box + ' w-24'} inputMode="decimal" placeholder="Qty" value={qty[i.productId] || ''} onChange={e => setQty({ ...qty, [i.productId]: e.target.value })} /></label>)}
        <label className="block">Reason *<input className={box + ' block w-full'} value={reason} onChange={e => setReason(e.target.value)} /></label>
        <label className="block">Vendor refunds into (used only if the bill is already paid)<select className={box + ' block'} value={method} onChange={e => setMethod(e.target.value)}>{methods.map(m => <option key={m.code} value={m.code}>{m.label}</option>)}</select></label>
        <div className="flex gap-3"><button type="button" className="rounded-md bg-slate-900 px-4 py-2 text-white disabled:opacity-60" disabled={busy} onClick={save}>{busy ? 'Saving…' : 'Save return'}</button><button type="button" className="underline" onClick={() => setInfo(null)}>Cancel</button></div></div>}
    </div>
  );
}

// ═══ HISTORY: list, open a bill, see its returns, return goods, reverse (reason required) ═══
export default function PurchaseHistory() {
  const [list, setList] = useState<any[]>([]); const [sort, setSort] = useState<Sort>({ sort: 'date', dir: 'desc' }); const [page, setPage] = useState(1); const [info, setInfo] = useState({ total: 0, pages: 1 }); const latest = useRef(0); const [search, setSearch] = useState(''); const [from, setFrom] = useState(''); const [to, setTo] = useState(''); const [d, setD] = useState<any>(null); const [err, setErr] = useState('');
  const load = () => {
    const id = ++latest.current;                                   // a slow older reply must not replace a newer one
    return call<any>('listPurchases', { search, from: from || undefined, to: to || undefined, page, size: PAGE_SIZE, ...sort }).then(r => {
      if (id !== latest.current) return;
      const rows = Array.isArray(r) ? r : r.rows;                  // a backend that is not updated yet returns a plain list
      setList(rows); setInfo(Array.isArray(r) ? { total: rows.length, pages: 1 } : { total: r.total, pages: r.pages });
      if (!Array.isArray(r) && r.page !== page) setPage(r.page);
    }).catch(e => setErr(e.message));
  };
  useEffect(() => { load(); }, [search, from, to, sort, page]);
  useEffect(() => { setPage(1); }, [search, from, to, sort]);
  const open = (id: string) => call('getPurchase', { purchaseId: id }).then(setD).catch((e: any) => setErr(e.message));
  const refresh = () => { open(d.purchase.purchaseId); load(); };
  async function reverse(txnId: string, what: string, after: () => void) {
    const reason = await ask(`Reason for reversing this ${what} (required):`); if (!reason) return;
    setErr(''); try { await call('reverseDocument', { txnId, reason }); after(); } catch (e: any) { setErr(e.message); }
  }
  const status = (s: any) => (s.returned && s.returned >= s.total ? 'RETURNED' : s.payStatus);
  return (
    <div className="space-y-3">{err && <p role="alert" className="text-sm text-red-700">{err}</p>}
      <div className="flex flex-wrap gap-2"><input aria-label="Search bill or vendor" className={box} placeholder="Search bill or vendor" value={search} onChange={e => setSearch(e.target.value)} /><input aria-label="From" title="From" type="date" className={box} value={from} onChange={e => setFrom(e.target.value)} /><input aria-label="To" title="To" type="date" className={box} value={to} onChange={e => setTo(e.target.value)} /></div>
      <div className="grid gap-4 lg:grid-cols-2">
        <div className="overflow-x-auto"><table className="w-full text-left text-sm"><thead><tr className="border-b"><SortTh label="Bill" k="invoice" sort={sort} onSort={setSort} /><SortTh label="Date" k="date" sort={sort} onSort={setSort} /><SortTh label="Vendor" k="vendor" sort={sort} onSort={setSort} /><SortTh label="Total" k="total" sort={sort} onSort={setSort} right /><th>Status</th></tr></thead>
          <tbody>{sortLocal(list, sort, { date: r => r.date, invoice: r => r.invoiceNo, vendor: r => String(r.vendorName).toLowerCase(), total: r => r.total, due: r => r.due }).map(s => <tr key={s.purchaseId} className="cursor-pointer border-b hover:bg-slate-100" onClick={() => open(s.purchaseId)}><td className="p-2">{s.invoiceNo}{s.docType === 'OPENING' && ' (opening)'}</td><td>{s.date}</td><td>{s.vendorName}</td><td className="text-right">{bdt(s.total)}</td><td>{status(s)}{s.returned > 0 && s.returned < s.total && <span className="ml-1 text-xs text-slate-500">part returned</span>}</td></tr>)}</tbody></table>
          {!list.length && <p className="p-3 text-slate-500">No purchases found.</p>}
          <Pager page={page} pages={info.pages} total={info.total} onPage={setPage} /></div>
        {d && <div className="space-y-2 rounded-md border border-slate-200 bg-white p-4"><h3 className="text-lg font-semibold">{d.purchase.invoiceNo}</h3><p className="text-sm text-slate-600">{d.purchase.date} · {d.purchase.vendor?.name} · pay by {d.purchase.dueDate}</p>
          <table className="w-full text-left text-sm"><tbody>{d.items.map((i: any, k: number) => <tr key={k} className="border-b"><td className="py-1">{i.name}</td><td className="text-right">{qtyFmt(i.qty)} × {bdt(i.unitCost)}</td><td className="text-right">{bdt(i.lineTotal)}</td></tr>)}</tbody></table>
          <div className="text-sm">{d.purchase.vatTotal > 0 && <div>Input VAT {bdt(d.purchase.vatTotal)}</div>}<b>Total {bdt(d.purchase.total)}</b>{d.purchase.returned > 0 && <> · Returned {bdt(d.purchase.returned)}</>} · Paid {bdt(d.purchase.paid)} · Owed {bdt(d.purchase.due)}</div>
          {d.payments.map((p: any) => <div key={p.paymentId} className="text-sm text-slate-600">{p.date}: {bdt(p.amount)} ({p.lines.map((l: any) => l.method + ' ' + bdt(l.amount)).join(', ')})</div>)}
          {!!d.returns?.length && <div className="space-y-1 text-sm"><h4 className="font-medium">Returns to vendor</h4>{d.returns.map((r: any) => <div key={r.returnId} className={'border-b pb-1 ' + (r.status === 'REVERSED' ? 'text-slate-400' : '')}>
            <div>{r.date} · {r.returnId} · {bdt(r.total)}{r.status === 'REVERSED' && ' · REVERSED'}</div><div>{r.items.map((i: any) => i.name + ' × ' + qtyFmt(i.qty)).join(', ')}</div>
            <div className="text-slate-500">Off what we owe {bdt(r.credit)} · Refunded by vendor {bdt(r.refund)} · {r.reason}</div>
            {r.status === 'POSTED' && <button className="underline" onClick={() => reverse(r.txnId, 'return', refresh)}>Reverse return</button>}</div>)}</div>}
          {d.purchase.status === 'POSTED' && d.purchase.docType !== 'OPENING' && <ReturnToVendor key={d.purchase.purchaseId} purchaseId={d.purchase.purchaseId} onDone={refresh} />}
          {d.purchase.status === 'POSTED' && d.purchase.docType !== 'OPENING' && <button className="text-sm underline" onClick={() => reverse(d.purchase.txnId, 'purchase', () => { setD(null); load(); })}>Reverse this purchase</button>}</div>}</div></div>
  );
}
