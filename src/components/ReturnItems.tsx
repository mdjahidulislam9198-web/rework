import { useEffect, useRef, useState } from 'react';
import { ApiError, call } from '../api/client';
import { bdt, parseQty, qtyFmt } from '../lib/money';

const box = 'rounded-md border border-slate-300 px-3 py-2';

// Customer return for one invoice. The server works out the amounts, the credit against the due and the refund.
export default function ReturnItems({ saleId, onDone }: { saleId: string; onDone: () => void }) {
  const [info, setInfo] = useState<any>(null); const [methods, setMethods] = useState<any[]>([]);
  const [qty, setQty] = useState<Record<string, string>>({}); const [saleable, setSaleable] = useState(true); const [reason, setReason] = useState(''); const [method, setMethod] = useState('CASH');
  const [err, setErr] = useState(''); const [msg, setMsg] = useState(''); const [busy, setBusy] = useState(false);
  const key = useRef(crypto.randomUUID());
  useEffect(() => { key.current = crypto.randomUUID(); }, [qty, saleable, reason, method]);   // changed input = new return

  async function start() {
    setErr(''); setMsg('');
    try {
      setMethods(await call<any[]>('listPaymentMethods'));
      setInfo(await call('returnableSale', { saleId }));
    } catch (e: any) { setErr(e.message); }
  }
  async function save() {
    setErr('');
    const items: { productId: string; qty: number }[] = [];
    for (const [productId, text] of Object.entries(qty)) {
      if (!text.trim()) continue;
      const q = parseQty(text); if (!q) return setErr('Quantities must be above zero.');
      items.push({ productId, qty: q });
    }
    if (!items.length) return setErr('Enter a quantity for at least one item.');
    setBusy(true);
    try {
      const r: any = await call('createSalesReturn', { saleId, items, saleable, reason, method }, key.current);
      setMsg(`Return ${r.returnId} saved: ${bdt(r.total)}. Off the due: ${bdt(r.appliedToDue)}. Refund to give: ${bdt(r.refunded)}.`);
      setInfo(null); setQty({}); setReason(''); onDone();
    } catch (e: any) { setErr(e.message + (e instanceof ApiError && e.code === 'NETWORK' ? ' Press Save return again. It will not be saved twice.' : '')); }
    finally { setBusy(false); }
  }

  return (
    <div className="space-y-2 text-sm">
      {msg && <p className="text-green-700">{msg}</p>}{err && <p role="alert" className="text-red-700">{err}</p>}
      {!info ? <button type="button" className="underline" onClick={start}>Return items</button> : <div className="space-y-2 rounded-md bg-slate-50 p-3">
        {!info.items.some((i: any) => i.remaining > 0) && <p>Nothing on this invoice can be returned.</p>}
        {info.items.filter((i: any) => i.remaining > 0).map((i: any) => <label key={i.productId} className="flex items-center justify-between gap-2">
          <span>{i.name} <span className="text-slate-500">(up to {qtyFmt(i.remaining)})</span></span>
          <input className={box + ' w-24'} inputMode="decimal" placeholder="Qty" value={qty[i.productId] || ''} onChange={e => setQty({ ...qty, [i.productId]: e.target.value })} /></label>)}
        <label className="block"><input type="checkbox" checked={saleable} onChange={e => setSaleable(e.target.checked)} /> Goods can be sold again (put back into stock)</label>
        <label className="block">Reason *<input className={box + ' block w-full'} value={reason} onChange={e => setReason(e.target.value)} /></label>
        <label className="block">Refund by (used only if money is due back)<select className={box + ' block'} value={method} onChange={e => setMethod(e.target.value)}>{methods.map(m => <option key={m.code} value={m.code}>{m.label}</option>)}</select></label>
        <div className="flex gap-3"><button type="button" className="rounded-md bg-slate-900 px-4 py-2 text-white disabled:opacity-60" disabled={busy} onClick={save}>{busy ? 'Saving…' : 'Save return'}</button>
          <button type="button" className="underline" onClick={() => setInfo(null)}>Cancel</button></div></div>}
    </div>
  );
}
