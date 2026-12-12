import { useEffect, useRef, useState } from 'react';
import { ApiError, call } from '../api/client';
import { useAuth } from '../auth';
import { bdt, parseBdt, parseQty, qtyFmt } from '../lib/money';
import { downloadPdf } from '../lib/pdf';
import PayLines, { emptyLine, toPayload, type Method, type PayLine } from '../components/PayLines';

type Prod = { productId: string; sku: string; name: string; unit: string; category?: string; sellingPrice: number; qty: number };
type Cust = { customerId: string; name: string; phone: string; isWalkIn: boolean; outstanding: number };
type Line = { p: Prod; qty: string; price: string; disc: string };
const FALLBACK: Method[] = [{ code: 'CASH', label: 'Cash' }, { code: 'BANK', label: 'Bank' }, { code: 'BKASH', label: 'bKash' }, { code: 'NAGAD', label: 'Nagad' }];   // used until the server list arrives
const WALK = 'CUS-000001', box = 'rounded-md border border-slate-300 px-3 py-2', btn = 'rounded-md bg-slate-900 px-4 py-2 text-white disabled:opacity-60';

// ═══ POINT OF SALE ═══  The server prices and totals everything; this screen only says WHAT was sold and HOW it was paid.
export default function Pos() {
  const admin = useAuth().user?.role === 'ADMIN';
  const [prods, setProds] = useState<Prod[]>([]); const [custs, setCusts] = useState<Cust[]>([]); const [methods, setMethods] = useState<Method[]>(FALLBACK);
  const [q, setQ] = useState(''); const [cat, setCat] = useState('All'); const [cart, setCart] = useState<Line[]>([]); const [cid, setCid] = useState(WALK);
  const [invDisc, setInvDisc] = useState(''); const [due, setDue] = useState(''); const [pays, setPays] = useState<PayLine[]>([emptyLine()]);
  const [quote, setQuote] = useState<any>(null); const [err, setErr] = useState(''); const [done, setDone] = useState<any>(null); const [busy, setBusy] = useState(false); const [inv, setInv] = useState<{ s: 'busy' | 'ready' | 'error'; d?: any; msg?: string } | null>(null);
  const key = useRef(crypto.randomUUID());
  const loadProds = () => call<Prod[]>('listProducts', {}).then(setProds);
  useEffect(() => {
    loadProds(); call<Cust[]>('listCustomers', {}).then(setCusts);
    call<Method[]>('listPaymentMethods', {}).then(m => { setMethods(m); setPays([emptyLine(m[0]?.code)]); }).catch(() => { /* older backend: keep the built-in list */ });
  }, []);

  // What the server needs to price the sale.
  function payload(): any | null {
    const items: any[] = [];
    for (const l of cart) {
      const qty = parseQty(l.qty); if (!qty) return null;
      const disc = l.disc.trim() ? parseBdt(l.disc) : 0; if (disc === null) return null;
      const it: any = { productId: l.p.productId, qty }; if (disc) it.discount = disc;
      if (admin) { const pr = parseBdt(l.price); if (pr === null) return null; if (pr !== l.p.sellingPrice) it.unitPrice = pr; }   // only an Admin may change a price
      items.push(it);
    }
    const inv = invDisc.trim() ? parseBdt(invDisc) : 0; if (inv === null) return null;
    const b: any = { customerId: cid, items }; if (inv) b.invoiceDiscount = inv;
    return b;
  }
  // Exact total from the server (VAT, discounts, rounding), refreshed shortly after every change.
  useEffect(() => {
    key.current = crypto.randomUUID();                       // any change = a new sale attempt, so a retry can never reuse an old key
    setQuote(null); if (!cart.length) return; const b = payload(); if (!b) return;
    let stale = false;   // ignore a reply that arrives after the bill has changed
    const t = setTimeout(() => { call('quoteSale', b).then(r => { if (stale) return; setQuote(r); setErr(''); }).catch((e: any) => !stale && setErr(e.message + (/Unknown action/.test(e.message) ? ' The backend is out of date: replace the Code file and deploy a new version.' : ''))); }, 400);
    return () => { stale = true; clearTimeout(t); };
  }, [cart, cid, invDisc]);
  useEffect(() => { key.current = crypto.randomUUID(); }, [pays, due]);

  const catOf = (p: Prod) => p.category?.trim() || 'Other';
  const cats = ['All', ...Array.from(new Set(prods.map(catOf))).sort()];
  const shown = prods.filter(p => (cat === 'All' || catOf(p) === cat) && (p.name + ' ' + p.sku).toLowerCase().includes(q.trim().toLowerCase()));
  const add = (p: Prod) => { setDone(null); setQ(''); setCart(c => { const i = c.findIndex(l => l.p.productId === p.productId);
    return i >= 0 ? c.map((l, j) => (j === i ? { ...l, qty: String((parseQty(l.qty) || 0) / 1000 + 1) } : l)) : [...c, { p, qty: '1', price: (p.sellingPrice / 100).toFixed(2), disc: '' }]; }); };
  const setLine = (i: number, k: 'qty' | 'price' | 'disc', v: string) => setCart(cart.map((l, j) => (j === i ? { ...l, [k]: v } : l)));
  const step = (i: number, by: number) => { const n = (parseQty(cart[i].qty) || 0) + by * 1000; if (n > 0) setLine(i, 'qty', String(n / 1000)); };
  const pp = toPayload(pays), paid = pp.ok ? pp.total : 0;
  // Instant estimate (price × qty − discounts). The server's quote replaces it as soon as it arrives and adds VAT when VAT is on.
  const lineEst = (l: Line): number => { const price = admin ? (parseBdt(l.price) ?? l.p.sellingPrice) : l.p.sellingPrice; const d = l.disc.trim() ? (parseBdt(l.disc) || 0) : 0; return Math.round((parseQty(l.qty) || 0) * price / 1000) - d; };
  const estimate = (): number | null => { if (!payload()) return null; return cart.reduce((s, l) => s + lineEst(l), 0) - (invDisc.trim() ? (parseBdt(invDisc) || 0) : 0); };
  const total = quote ? quote.total : estimate(), dueAmt = total === null ? null : total - paid;

  // The PDF is built AFTER the sale is saved. If that fails the sale still stands and you can retry.
  function prepareInvoice(saleId: string) {
    setInv({ s: 'busy' });
    call('getInvoice', { saleId }).then(d => setInv({ s: 'ready', d })).catch((e: any) => setInv({ s: 'error', msg: e.message }));
  }
  async function sell() {
    setErr(''); const b = payload();
    if (!b) return setErr('Check quantities, prices and discounts (numbers only).'); if (!pp.ok) return setErr(pp.error);
    setBusy(true);
    try {
      const r = await call('createSale', { ...b, payments: pp.lines, dueDate: due || undefined }, key.current);
      setDone(r); prepareInvoice(r.saleId); setCart([]); setInvDisc(''); setDue(''); setPays([emptyLine(methods[0]?.code)]); setCid(WALK); loadProds();
    } catch (e: any) {
      setErr(e.message + (e instanceof ApiError && e.code === 'NETWORK' ? ' Press Sell again once. The same key means it cannot be saved twice.' : ''));
    } finally { setBusy(false); }
  }

  return (
    <div className="space-y-4">
      <h2 className="text-xl font-semibold">Sell</h2>
      {done && <div className="rounded-md bg-green-50 p-3 text-green-900">Sale saved. Invoice <b>{done.invoiceNo}</b>: total {bdt(done.total)}, paid {bdt(done.paid)}{done.due > 0 && <>, <b>due {bdt(done.due)}</b> (by {done.dueDate})</>}.
        <div className="mt-2">{inv?.s === 'busy' && <span>Preparing invoice PDF…</span>}{inv?.s === 'ready' && <button className="underline" onClick={() => downloadPdf(inv.d.base64, inv.d.name)}>Download invoice (PDF)</button>}
          {inv?.s === 'error' && <span>Invoice not ready ({inv.msg}) <button className="underline" onClick={() => prepareInvoice(done.saleId)}>Retry invoice</button></span>}</div></div>}
      {err && <p role="alert" className="text-sm text-red-700">{err}</p>}
      <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,1fr)_26rem]">
        <section className="space-y-3">
          <input className={box + ' w-full'} placeholder="Search by name or code" value={q} onChange={e => setQ(e.target.value)} />
          <div className="flex gap-2 overflow-x-auto pb-1">{cats.map(c => <button key={c} type="button" aria-pressed={cat === c} onClick={() => setCat(c)}
            className={'whitespace-nowrap rounded-full border px-3 py-1 text-sm ' + (cat === c ? 'border-sky-700 bg-sky-700 text-white' : 'border-sky-200 bg-white')}>{c}</button>)}</div>
          <div className="grid grid-cols-2 gap-3 md:grid-cols-3">{shown.map(p => (
            <button key={p.productId} type="button" disabled={p.qty <= 0} onClick={() => add(p)} className="flex flex-col gap-1 rounded-lg border border-sky-200 bg-white p-3 text-left hover:border-sky-600 disabled:opacity-50">
              <span className="font-medium">{p.name}</span><span className="text-xs text-slate-500">{p.sku}</span>
              <span className="mt-auto font-semibold text-sky-800">{bdt(p.sellingPrice)}</span>
              <span className="text-xs text-slate-500">{p.qty > 0 ? qtyFmt(p.qty) + ' ' + p.unit + ' in stock' : 'Out of stock'}</span></button>))}</div>
          {!shown.length && <p className="text-slate-500">No products to show.</p>}
        </section>
        <section className="space-y-3 rounded-lg border border-sky-200 bg-white p-4">
          <h3 className="font-semibold">Current bill</h3>
          {!cart.length && <p className="text-sm text-slate-500">Choose a product to start the bill.</p>}
          {cart.map((l, i) => { const lt = quote?.lines?.[i]?.lineGross; return (
            <div key={l.p.productId} className="space-y-2 border-b border-sky-100 pb-3 text-sm">
              <div className="flex justify-between gap-2"><span className="font-medium">{l.p.name}</span><b>{bdt(lt === undefined ? lineEst(l) : lt)}</b></div>
              <div className="flex items-center gap-1"><button type="button" aria-label="Less" className="rounded border px-3 py-2" onClick={() => step(i, -1)}>−</button>
                <input aria-label="Quantity" className={box + ' w-20 text-center'} inputMode="decimal" value={l.qty} onChange={e => setLine(i, 'qty', e.target.value)} />
                <button type="button" aria-label="More" className="rounded border px-3 py-2" onClick={() => step(i, 1)}>+</button>
                <button type="button" className="ml-auto underline" onClick={() => setCart(cart.filter((_, j) => j !== i))}>Remove</button></div>
              <div className="grid grid-cols-2 gap-2">
                <label>Price ৳<input className={box + ' w-full'} inputMode="decimal" disabled={!admin} value={l.price} onChange={e => setLine(i, 'price', e.target.value)} title={admin ? '' : 'Only an Admin can change prices'} /></label>
                <label>Discount ৳<input className={box + ' w-full'} inputMode="decimal" value={l.disc} onChange={e => setLine(i, 'disc', e.target.value)} /></label></div>
            </div>); })}
          {!!cart.length && <>
            <label className="block text-sm">Customer<select className={box + ' w-full'} value={cid} onChange={e => setCid(e.target.value)}>{custs.map(c => <option key={c.customerId} value={c.customerId}>{c.name}{c.phone ? ' · ' + c.phone : ''}{c.outstanding ? ' (owes ' + bdt(c.outstanding) + ')' : ''}</option>)}</select></label>
            <label className="block text-sm">Invoice discount ৳<input className={box + ' w-full'} inputMode="decimal" value={invDisc} onChange={e => setInvDisc(e.target.value)} /></label>
            {dueAmt !== null && dueAmt > 0 && <label className="block text-sm">Due date (default: customer's credit days)<input type="date" className={box + ' w-full'} value={due} onChange={e => setDue(e.target.value)} /></label>}
            <div className="text-xl">Total <b>{total === null ? '…' : bdt(total)}</b>{total !== null && !quote && <span className="text-sm text-slate-500"> (estimate)</span>}{quote?.vatTotal > 0 && <span className="text-sm text-slate-500"> (incl. VAT {bdt(quote.vatTotal)})</span>}</div>
            {total === null && <p role="alert" className="text-sm text-red-700">Check the quantity, price and discount boxes (numbers only).</p>}
            <div className="text-sm">Full payment by:</div>
            <div className="grid grid-cols-4 gap-2">{methods.map(m => <button key={m.code} type="button" disabled={total === null} className="rounded-md border border-sky-300 bg-sky-50 py-2 text-sm"
              onClick={() => setPays([{ ...emptyLine(m.code), amount: ((total || 0) / 100).toFixed(2) }])}>{m.label}</button>)}</div>
            <PayLines methods={methods} lines={pays} onChange={setPays} />
            <div className="text-sm">Paid {bdt(paid)}{dueAmt !== null && (dueAmt > 0 ? <b className="text-amber-700"> · Due {bdt(dueAmt)} (credit)</b> : dueAmt < 0 ? <b className="text-red-700"> · Paid more than the total</b> : ' · Fully paid')}</div>
            <button className={btn + ' w-full'} disabled={busy || total === null} onClick={sell}>{busy ? 'Saving…' : 'Sell'}</button></>}
        </section>
      </div>
    </div>
  );
}
