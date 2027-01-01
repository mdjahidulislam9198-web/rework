import { useEffect, useRef, useState } from 'react';
import { call, mayHaveSaved } from '../api/client';
import { useAuth } from '../auth';
import { bdt, parseBdt, parseQty, qtyFmt } from '../lib/money';
import { notWhole } from '../lib/units';
import PayLines, { emptyLine, toPayload, type Method, type PayLine } from '../components/PayLines';

type Status = 'draft' | 'in_review' | 'approved' | 'settled';
type Item = { productId: string; name: string; qty: number; unitPrice: number; discount: number; lineGross: number };
type Quote = {
  quoteId: string; status: Status; version: number; date: string; customerId: string; customerName: string;
  note: string; invoiceDiscount: number; total: number; vatTotal: number; createdBy: string; approvedBy: string;
  invoiceNo: string; items?: Item[];
};
type Prod = { productId: string; name: string; sku: string; unit: string; sellingPrice: number };
type Cust = { customerId: string; name: string };
type Line = { productId: string; qty: string; price: string; disc: string };

const LABEL: Record<Status, string> = { draft: 'Draft', in_review: 'In review', approved: 'Approved', settled: 'Settled' };
const TONE: Record<Status, string> = { draft: 'bg-slate-100 text-slate-800', in_review: 'bg-amber-100 text-amber-800', approved: 'bg-sky-100 text-sky-800', settled: 'bg-green-100 text-green-800' };
const input = 'w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm';
const primary = 'rounded-xl bg-sky-700 px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-50';
const secondary = 'rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 disabled:opacity-50';
const panel = 'rounded-2xl border border-slate-200 bg-white p-4 sm:p-5';
const money = (v: number) => (v / 100).toFixed(2);
const Badge = ({ s }: { s: Status }) => <span className={'rounded-full px-2.5 py-1 text-xs font-semibold ' + TONE[s]}>{LABEL[s]}</span>;

export default function Quotes() {
  const { can } = useAuth();
  const [list, setList] = useState<Quote[]>([]);
  const [filter, setFilter] = useState('');
  const [open, setOpen] = useState<Quote | 'new' | null>(null);
  const [err, setErr] = useState('');
  const [msg, setMsg] = useState('');
  const latest = useRef(0);

  const load = () => {
    const id = ++latest.current;
    return call<Quote[]>('listQuotes', { status: filter || undefined })
      .then(r => { if (id === latest.current) setList(r); })
      .catch((e: any) => setErr(e.message));
  };
  useEffect(() => { load(); }, [filter]);

  async function view(quoteId: string) {
    setErr(''); setMsg('');
    try { setOpen(await call<Quote>('getQuote', { quoteId })); } catch (e: any) { setErr(e.message); }
  }

  return (
    <div className="space-y-4">
      {err && <p role="alert" className="border border-red-200 bg-red-50 p-3 text-sm text-red-800">{err}</p>}
      {msg && <p role="status" className="border border-green-200 bg-green-50 p-3 text-sm text-green-800">{msg}</p>}
      {open ? (
        <Editor
          key={open === 'new' ? 'new' : open.quoteId + ':' + open.version}
          quote={open === 'new' ? null : open}
          approver={can('quotes.approve')}
          pricing={can('sales.pricing')}
          onSaved={(q, text) => { setOpen(q); setMsg(text); load(); }}
          onClose={() => { setOpen(null); setMsg(''); load(); }}
        />
      ) : (
        <div className={panel}>
          <div className="flex flex-wrap justify-between gap-3">
            <select aria-label="Filter by status" className={input + ' max-w-[200px]'} value={filter} onChange={e => setFilter(e.target.value)}>
              <option value="">All statuses</option>
              {Object.entries(LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
            </select>
            <button className={primary} onClick={() => { setMsg(''); setOpen('new'); }}>New quote</button>
          </div>
          {!list.length ? <p className="py-8 text-center text-sm text-slate-500">No quotes here yet. Create one with New quote.</p> : (
            <div className="mt-4 overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead><tr><th>Quote</th><th>Date</th><th>Customer</th><th>Status</th><th className="text-right">Total</th></tr></thead>
                <tbody>
                  {list.map(q => (
                    <tr key={q.quoteId} className="border-t border-slate-100">
                      <td className="py-3"><button className="font-semibold text-sky-700 underline" onClick={() => view(q.quoteId)}>{q.quoteId}</button></td>
                      <td>{q.date}</td><td>{q.customerName}</td><td><Badge s={q.status} /></td><td className="text-right">{bdt(q.total)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

function Editor({ quote, approver, pricing, onSaved, onClose }: {
  quote: Quote | null; approver: boolean; pricing: boolean;
  onSaved: (q: Quote, text: string) => void; onClose: () => void;
}) {
  const locked = quote?.status === 'settled';
  const [prods, setProds] = useState<Prod[]>([]);
  const [custs, setCusts] = useState<Cust[]>([]);
  const [methods, setMethods] = useState<Method[]>([{ code: 'CASH', label: 'Cash' }]);
  const [cid, setCid] = useState(quote?.customerId || 'CUS-000001');
  const [note, setNote] = useState(quote?.note || '');
  const [invDisc, setInvDisc] = useState(quote?.invoiceDiscount ? money(quote.invoiceDiscount) : '');
  const [lines, setLines] = useState<Line[]>(quote?.items?.map(i => ({
    productId: i.productId, qty: String(i.qty / 1000), price: money(i.unitPrice), disc: i.discount ? money(i.discount) : '',
  })) || []);
  const [pays, setPays] = useState<PayLine[]>([emptyLine()]);
  const [due, setDue] = useState('');
  const [dirty, setDirty] = useState(!quote);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const createKey = useRef(crypto.randomUUID());
  const saleKey = useRef(crypto.randomUUID());

  useEffect(() => {
    call<Prod[]>('listProducts', {}).then(setProds).catch((e: any) => setErr(e.message));
    call<Cust[]>('listCustomers', {}).then(setCusts).catch((e: any) => setErr(e.message));
    call<Method[]>('listPaymentMethods', {}).then(m => { if (m.length) { setMethods(m); setPays([emptyLine(m[0].code)]); } }).catch(() => {});
  }, []);
  useEffect(() => { createKey.current = crypto.randomUUID(); }, [cid, note, invDisc, lines]);
  useEffect(() => { saleKey.current = crypto.randomUUID(); }, [pays, due]);

  const edit = (fn: () => void) => { fn(); setDirty(true); };
  const setLine = (i: number, patch: Partial<Line>) => edit(() => setLines(lines.map((l, j) => (j === i ? { ...l, ...patch } : l))));

  function body() {
    if (!lines.length) return 'Add at least one product.';
    const items: any[] = [];
    for (const l of lines) {
      const p = prods.find(x => x.productId === l.productId);
      const qty = parseQty(l.qty);
      const discount = l.disc.trim() ? parseBdt(l.disc) : 0;
      if (!p || !qty || notWhole(p.unit, qty) || discount === null) return 'Check the quantity and discount on each line.';
      const item: any = { productId: l.productId, qty };
      if (discount) item.discount = discount;
      if (pricing) {
        const price = parseBdt(l.price);
        if (price === null) return 'Check the price on each line.';
        item.unitPrice = price;
      }
      items.push(item);
    }
    const inv = invDisc.trim() ? parseBdt(invDisc) : 0;
    if (inv === null) return 'Check the quote discount.';
    return { customerId: cid, items, invoiceDiscount: inv, note };
  }

  async function run(fn: () => Promise<void>) {
    if (busy) return;
    setBusy(true); setErr('');
    try { await fn(); }
    catch (e: any) { setErr(e.message + (mayHaveSaved(e) ? ' It may have saved. Retry, or reload to check.' : '')); }
    finally { setBusy(false); }
  }

  const save = () => run(async () => {
    const b = body();
    if (typeof b === 'string') { setErr(b); return; }
    const q = quote
      ? await call<Quote>('updateQuote', { ...b, quoteId: quote.quoteId, version: quote.version })
      : await call<Quote>('createQuote', b, createKey.current);
    onSaved(q, 'Quote saved.' + (quote?.status === 'approved' && q.status === 'in_review' ? ' It needs approval again.' : ''));
  });

  const move = (action: 'setQuoteStatus' | 'approveQuote', status: string, text: string) => run(async () => {
    const q = await call<Quote>(action, { quoteId: quote!.quoteId, version: quote!.version, status });
    onSaved(q, text);
  });

  const convert = () => run(async () => {
    const pay = toPayload(pays);
    if (!pay.ok) { setErr(pay.error); return; }
    const r: any = await call('convertQuote', { quoteId: quote!.quoteId, version: quote!.version, payments: pay.lines, dueDate: due || undefined }, saleKey.current);
    onSaved(await call<Quote>('getQuote', { quoteId: quote!.quoteId }), 'Converted to sale ' + r.invoiceNo + '.');
  });

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <h2 className="text-xl font-bold">{quote ? quote.quoteId : 'New quote'}</h2>
          {quote && <Badge s={quote.status} />}
        </div>
        <button className={secondary} onClick={onClose}>Back to quotes</button>
      </div>
      {locked && <p className="text-sm text-slate-600">Converted to sale {quote!.invoiceNo}. This quote is locked.</p>}
      {err && <p role="alert" className="border border-red-200 bg-red-50 p-3 text-sm text-red-800">{err}</p>}

      <fieldset disabled={locked || busy} className={panel + ' space-y-3'}>
        <label className="block text-sm font-semibold">Customer
          <select className={input + ' mt-1'} value={cid} onChange={e => edit(() => setCid(e.target.value))}>
            {custs.map(c => <option key={c.customerId} value={c.customerId}>{c.name}</option>)}
          </select>
        </label>
        {lines.map((l, i) => {
          const p = prods.find(x => x.productId === l.productId);
          const name = p?.name || quote?.items?.find(x => x.productId === l.productId)?.name || l.productId;
          return (
            <div key={l.productId} className="grid grid-cols-2 items-end gap-2 border-t border-slate-100 pt-3 sm:grid-cols-[1fr_100px_120px_120px_auto]">
              <div className="col-span-2 text-sm font-semibold sm:col-span-1">{name}
                <div className="text-xs font-normal text-slate-500">{p ? p.unit + ', list price ' + bdt(p.sellingPrice) : ''}</div>
              </div>
              <label className="text-xs">Quantity<input className={input} inputMode="decimal" value={l.qty} onChange={e => setLine(i, { qty: e.target.value })} /></label>
              <label className="text-xs">Unit price<input className={input} inputMode="decimal" value={pricing || !p ? l.price : money(p.sellingPrice)} disabled={!pricing} onChange={e => setLine(i, { price: e.target.value })} /></label>
              <label className="text-xs">Discount<input className={input} inputMode="decimal" value={l.disc} onChange={e => setLine(i, { disc: e.target.value })} /></label>
              {!locked && <button type="button" className="py-2 text-sm text-red-700 underline" onClick={() => edit(() => setLines(lines.filter((_, j) => j !== i)))}>Remove</button>}
            </div>
          );
        })}
        {!locked && (
          <select aria-label="Add product" className={input} value="" onChange={e => {
            const p = prods.find(x => x.productId === e.target.value);
            if (p) edit(() => setLines([...lines, { productId: p.productId, qty: '1', price: money(p.sellingPrice), disc: '' }]));
          }}>
            <option value="">Add a product…</option>
            {prods.filter(p => !lines.some(l => l.productId === p.productId)).map(p => <option key={p.productId} value={p.productId}>{p.name} ({p.sku})</option>)}
          </select>
        )}
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="text-sm font-semibold">Quote discount<input className={input + ' mt-1'} inputMode="decimal" value={invDisc} onChange={e => edit(() => setInvDisc(e.target.value))} /></label>
          <label className="text-sm font-semibold">Note<input className={input + ' mt-1'} maxLength={500} value={note} onChange={e => edit(() => setNote(e.target.value))} /></label>
        </div>
        {quote && (
          <p className="text-right text-lg font-bold">
            {dirty ? 'Save to update the total' : 'Total ' + bdt(quote.total)}
            {!dirty && quote.items && <span className="block text-xs font-normal text-slate-500">VAT {bdt(quote.vatTotal)}, {qtyFmt(quote.items.reduce((s, x) => s + x.qty, 0))} units</span>}
          </p>
        )}
      </fieldset>

      {!locked && (
        <div className="flex flex-wrap gap-2">
          <button className={primary} disabled={busy || !dirty} onClick={save}>Save quote</button>
          {quote?.status === 'draft' && <button className={secondary} disabled={busy || dirty} onClick={() => move('setQuoteStatus', 'in_review', 'Sent for review.')}>Send for review</button>}
          {quote?.status === 'in_review' && approver && <button className={secondary} disabled={busy || dirty} onClick={() => move('approveQuote', 'approved', 'Quote approved.')}>Approve quote</button>}
          {quote && quote.status !== 'draft' && <button className={secondary} disabled={busy || dirty} onClick={() => move('setQuoteStatus', 'draft', 'Returned to draft.')}>Return to draft</button>}
        </div>
      )}

      {quote?.status === 'approved' && !dirty && (
        <div className={panel + ' space-y-3'}>
          <h3 className="font-bold">Convert to sale</h3>
          <PayLines methods={methods} lines={pays} onChange={setPays} />
          <label className="block max-w-xs text-sm">Due date, if not paid in full<input type="date" className={input + ' mt-1'} value={due} onChange={e => setDue(e.target.value)} /></label>
          <button className={primary} disabled={busy} onClick={convert}>Convert to sale</button>
        </div>
      )}
    </div>
  );
}
