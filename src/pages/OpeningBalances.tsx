import { useEffect, useRef, useState } from 'react';
import { call } from '../api/client';
import { bdt, parseBdt, parseQty } from '../lib/money';

const box = 'rounded-md border border-slate-300 px-3 py-2', btn = 'rounded-md bg-slate-900 px-4 py-2 text-white disabled:opacity-60';
type Row = Record<string, string>;
type Field = { k: string; label: string; type?: string; options?: [string, string][] };

function Rows({ title, hint, fields, rows, onChange }: { title: string; hint: string; fields: Field[]; rows: Row[]; onChange: (r: Row[]) => void }) {
  const set = (i: number, k: string, v: string) => onChange(rows.map((r, j) => (j === i ? { ...r, [k]: v } : r)));
  return (
    <section className="space-y-2 rounded-md border border-slate-200 bg-white p-3"><h3 className="font-medium">{title}</h3><p className="text-xs text-slate-500">{hint}</p>
      {rows.map((r, i) => <div key={i} className="flex flex-wrap items-end gap-2">
        {fields.map(f => <label key={f.k} className="text-xs text-slate-500">{f.label}<br />
          {f.options ? <select className={box} value={r[f.k] || ''} onChange={e => set(i, f.k, e.target.value)}><option value="">Choose…</option>{f.options.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select>
            : <input className={box + (f.type === 'date' ? '' : ' w-36')} type={f.type || 'text'} value={r[f.k] || ''} onChange={e => set(i, f.k, e.target.value)} />}</label>)}
        <button className="py-2 text-sm underline" onClick={() => onChange(rows.filter((_, j) => j !== i))}>Remove</button></div>)}
      <button className="text-sm underline" onClick={() => onChange([...rows, {}])}>+ Add row</button>
    </section>
  );
}

// ═══ Opening balances (Admin): what the business had and owed on the day you start using the app ═══
export default function OpeningBalances() {
  const [status, setStatus] = useState<{ posted: boolean; txnId: string; date: string } | null>(null);
  const [date, setDate] = useState(new Date(Date.now() + 6 * 3600000).toISOString().slice(0, 10));
  const [accounts, setAccounts] = useState<any[]>([]); const [prods, setProds] = useState<[string, string][]>([]); const [custs, setCusts] = useState<[string, string][]>([]); const [vends, setVends] = useState<[string, string][]>([]);
  const [amounts, setAmounts] = useState<Row>({}); const [stock, setStock] = useState<Row[]>([]); const [cRows, setC] = useState<Row[]>([]); const [vRows, setV] = useState<Row[]>([]);
  const [preview, setPreview] = useState<any>(null); const [err, setErr] = useState(''); const [busy, setBusy] = useState(false);
  const version = useRef(0);
  const fail = (e: any) => setErr(e.message);
  const loadStatus = () => call('openingStatus').then(setStatus).catch(fail);
  useEffect(() => {
    loadStatus();
    call<any[]>('listAccounts').then(a => setAccounts(a.filter(x => x.isActive && ['ASSET', 'LIABILITY', 'EQUITY'].includes(x.type) && !['1100', '1200', '2100', '3900'].includes(x.code)))).catch(fail);
    call<any[]>('listProducts').then(p => setProds(p.map(x => [x.productId, `${x.name} (${x.sku})`]))).catch(fail);
    call<any[]>('listCustomers').then(c => setCusts(c.filter(x => !x.isWalkIn).map(x => [x.customerId, x.name]))).catch(fail);
    call<any[]>('listVendors').then(v => setVends(v.map(x => [x.vendorId, x.name]))).catch(fail);
  }, []);
  // Any change cancels the preview, so only checked figures can be posted.
  useEffect(() => { version.current++; setPreview(null); setErr(''); }, [date, amounts, stock, cRows, vRows]);

  function body(): any {
    const money = (s: string | undefined, what: string) => { const n = parseBdt(s || ''); if (!n) throw new Error(what + ': enter an amount above zero.'); return n; };
    const used = (rows: Row[]) => rows.filter(r => Object.values(r).some(v => v.trim()));
    const bills = (rows: Row[], idKey: string) => used(rows).map(r => {
      if (!r.party || !r.invoiceNo?.trim()) throw new Error('Each old bill needs a name and an invoice number.');
      const d = r.date || date;
      return { [idKey]: r.party, invoiceNo: r.invoiceNo, date: d, dueDate: r.dueDate || d, amount: money(r.amount, 'Invoice ' + r.invoiceNo) };
    });
    return { date,
      accounts: accounts.filter(a => amounts[a.code]?.trim()).map(a => ({ code: a.code, amount: money(amounts[a.code], a.name) })),
      stock: used(stock).map(r => { const qty = parseQty(r.qty || ''); if (!r.productId || !qty) throw new Error('Each stock row needs a product and a quantity.'); return { productId: r.productId, qty, value: money(r.value, 'Stock value') }; }),
      customers: bills(cRows, 'customerId'), vendors: bills(vRows, 'vendorId') };
  }
  async function run(action: 'previewOpening' | 'postOpening') {
    setErr(''); const at = version.current; setBusy(true);
    try {
      const r = await call(action, body());
      if (action === 'postOpening') loadStatus(); else if (at === version.current) setPreview(r);
    } catch (e: any) { setErr(e.message); } finally { setBusy(false); }
  }
  async function reverse() {
    const reason = window.prompt('This removes ALL opening balances. Reason (required):'); if (!reason) return;
    setBusy(true); setErr('');
    try { await call('reverseDocument', { txnId: status!.txnId, reason, wholeOpening: true }); setPreview(null); await loadStatus(); }
    catch (e: any) { setErr(e.message); } finally { setBusy(false); }
  }

  if (!status) return <p className="text-slate-500">{err || 'Loading…'}</p>;
  const error = err && <p role="alert" className="text-sm text-red-700">{err}</p>;
  if (status.posted) return (
    <div className="space-y-3"><h2 className="text-xl font-semibold">Opening balances</h2>{error}
      <p>Posted as of <b>{status.date}</b>.</p>
      <button className="text-sm underline" disabled={busy} onClick={reverse}>Reverse and enter again</button></div>
  );
  const bill = (party: string, options: [string, string][]): Field[] => [{ k: 'party', label: party, options }, { k: 'invoiceNo', label: 'Invoice no.' }, { k: 'date', label: 'Invoice date', type: 'date' }, { k: 'dueDate', label: 'Due date', type: 'date' }, { k: 'amount', label: 'Unpaid ৳' }];
  return (
    <div className="space-y-4"><h2 className="text-xl font-semibold">Opening balances</h2>
      <p className="text-sm text-slate-600">Add your products, customers and vendors first. Choose a date on or before your first transaction. Nothing is saved until you press Post.</p>
      <label className="block text-sm">Opening date<br /><input type="date" className={box} value={date} onChange={e => setDate(e.target.value)} /></label>
      <section className="space-y-2 rounded-md border border-slate-200 bg-white p-3"><h3 className="font-medium">Cash, bank and other accounts</h3>
        {accounts.map(a => <label key={a.code} className="flex items-center justify-between gap-2 text-sm sm:w-96"><span>{a.name}</span><input className={box + ' w-36 text-right'} inputMode="decimal" placeholder="৳" value={amounts[a.code] || ''} onChange={e => setAmounts({ ...amounts, [a.code]: e.target.value })} /></label>)}</section>
      <Rows title="Stock on hand" hint="Value is the TOTAL cost of that quantity, not the unit price." fields={[{ k: 'productId', label: 'Product', options: prods }, { k: 'qty', label: 'Quantity' }, { k: 'value', label: 'Total cost ৳' }]} rows={stock} onChange={setStock} />
      <Rows title="Customers who owe you" hint="Blank dates use the opening date." fields={bill('Customer', custs)} rows={cRows} onChange={setC} />
      <Rows title="Vendors you owe" hint="Blank dates use the opening date." fields={bill('Vendor', vends)} rows={vRows} onChange={setV} />
      {error}
      {preview && <p className="rounded-md bg-amber-100 p-3 text-sm">Checked. Owner capital as of {preview.date}: <b>{bdt(preview.capital)}</b>. Confirm it matches your own figures, then post.</p>}
      <div className="flex gap-3"><button className={btn} disabled={busy} onClick={() => run('previewOpening')}>{busy ? 'Please wait…' : 'Check'}</button>
        <button className={btn} disabled={busy || !preview} onClick={() => run('postOpening')}>Post opening balances</button></div>
    </div>
  );
}
