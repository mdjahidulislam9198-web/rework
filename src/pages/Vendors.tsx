import { useSearchParams } from 'react-router-dom';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { call } from '../api/client';
import { ask } from '../lib/ui';
import { bdt, parseBdt } from '../lib/money';
import { downloadPdf } from '../lib/pdf';
import PayLines, { emptyLine, toPayload, type Method, type PayLine } from '../components/PayLines';

const box = 'rounded-md border border-slate-300 px-3 py-2', btn = 'rounded-md bg-slate-900 px-4 py-2 text-white disabled:opacity-60';

function Statement({ id }: { id: string }) {
  const [from, setFrom] = useState(''); const [to, setTo] = useState(''); const [s, setS] = useState<any>(null); const [err, setErr] = useState(''); const [busy, setBusy] = useState(false);
  const body = () => ({ vendorId: id, from: from || undefined, to: to || undefined });
  async function pdf() { setBusy(true); setErr(''); try { const r: any = await call('getVendorStatementPdf', body()); downloadPdf(r.base64, r.name); } catch (e: any) { setErr(e.message); } finally { setBusy(false); } }
  useEffect(() => { setS(null); }, [id]);
  return (
    <div className="space-y-2 rounded-md border border-slate-200 p-3"><h4 className="font-medium">Statement (ledger)</h4>
      <div className="flex flex-wrap items-center gap-2 text-sm"><input aria-label="From" title="From" type="date" className={box} value={from} onChange={e => setFrom(e.target.value)} /> to <input aria-label="To" title="To" type="date" className={box} value={to} onChange={e => setTo(e.target.value)} />
        <button className={btn} onClick={() => call('getVendorStatement', body()).then(setS).catch((e: any) => setErr(e.message))}>Show</button>{s && <button className="underline disabled:opacity-50" disabled={busy} onClick={pdf}>{busy ? 'Preparing…' : 'Download PDF'}</button>}</div>
      {err && <p role="alert" className="text-sm text-red-700">{err}</p>}
      {s && <div className="overflow-x-auto"><table className="w-full text-left text-sm"><thead><tr className="border-b"><th className="p-1">Date</th><th>Description</th><th className="text-right">Bills</th><th className="text-right">Paid</th><th className="text-right">We owe</th></tr></thead>
        <tbody><tr className="border-b italic"><td className="p-1"></td><td>Opening balance</td><td></td><td></td><td className="text-right">{bdt(s.opening)}</td></tr>
          {s.rows.map((r: any, i: number) => <tr key={i} className="border-b"><td className="p-1">{r.date}</td><td>{r.text}</td><td className="text-right">{r.debit ? bdt(r.debit) : ''}</td><td className="text-right">{r.credit ? bdt(r.credit) : ''}</td><td className="text-right">{bdt(r.balance)}</td></tr>)}</tbody>
        <tfoot><tr className="font-semibold"><td className="p-1" colSpan={4}>We owe</td><td className="text-right">{bdt(s.closing)}</td></tr></tfoot></table></div>}
    </div>
  );
}

// ═══ One vendor: open bills, pay (oldest bill first, or choose bills), history, statement ═══
function Detail({ id, onChange }: { id: string; onChange: () => void }) {
  const [d, setD] = useState<any>(null); const [methods, setMethods] = useState<Method[]>([]); const [pays, setPays] = useState<PayLine[]>([emptyLine()]);
  const [mode, setMode] = useState<'AUTO' | 'MANUAL'>('AUTO'); const [alloc, setAlloc] = useState<Record<string, string>>({}); const [msg, setMsg] = useState(''); const [err, setErr] = useState('');
  const key = useRef(crypto.randomUUID());
  const [busy, setBusy] = useState(false);
  const load = () => call('getVendor', { vendorId: id }).then(setD).catch((e: any) => setErr(e.message));
  useEffect(() => { setD(null); setMsg(''); load(); call<Method[]>('listPaymentMethods', {}).then(m => { setMethods(m); setPays([emptyLine(m[0]?.code)]); }); }, [id]);
  useEffect(() => { key.current = crypto.randomUUID(); }, [pays, mode, alloc]);
  if (!d) return <p className="text-slate-500">{err || 'Loading…'}</p>;
  async function payNow(e: FormEvent) {
    e.preventDefault(); setErr(''); setMsg(''); const pp = toPayload(pays); if (!pp.ok) return setErr(pp.error); if (!pp.total) return setErr('Enter the amount paid.');
    const body: any = { vendorId: id, lines: pp.lines, mode };
    if (mode === 'MANUAL') body.allocations = Object.entries(alloc).filter(([, v]) => v.trim()).map(([billId, v]) => ({ billId, amount: parseBdt(v) }));
    setBusy(true);
    try { const r: any = await call('payVendor', body, key.current); setMsg(`Paid ${bdt(r.total)} (${r.paymentId}).`); setAlloc({}); setPays([emptyLine(methods[0]?.code)]); load(); onChange(); } catch (x: any) { setErr(x.message); } finally { setBusy(false); }
  }
  async function reverse(txnId: string) { const reason = await ask('Reason for reversing this payment (required):'); if (!reason) return; try { await call('reverseDocument', { txnId, reason }); load(); onChange(); } catch (x: any) { setErr(x.message); } }
  const v = d.vendor;
  return (
    <div className="space-y-4 rounded-md border border-slate-200 bg-white p-4">
      <div><h3 className="text-lg font-semibold">{v.name}</h3><p className="text-sm text-slate-600">{v.phone} {v.address && '· ' + v.address} · terms {v.termsDays} days</p><p>We owe: <b>{bdt(v.outstanding)}</b></p></div>
      {err && <p role="alert" className="text-sm text-red-700">{err}</p>}{msg && <p className="text-sm text-green-700">{msg}</p>}
      {!!d.openBills.length && <form onSubmit={payNow} className="space-y-3 rounded-md bg-slate-50 p-3"><h4 className="font-medium">Pay vendor</h4><PayLines methods={methods} lines={pays} onChange={setPays} />
        <div className="text-sm"><label><input type="radio" checked={mode === 'AUTO'} onChange={() => setMode('AUTO')} /> Oldest bill first</label>{' '}<label className="ml-4"><input type="radio" checked={mode === 'MANUAL'} onChange={() => setMode('MANUAL')} /> I choose the bills</label></div><button className={btn} disabled={busy}>{busy ? 'Saving…' : 'Pay'}</button></form>}
      <div className="overflow-x-auto"><table className="w-full text-left text-sm"><thead><tr className="border-b"><th className="p-2">Open bill</th><th>Date</th><th>Pay by</th><th className="text-right">Total</th><th className="text-right">Owed</th>{mode === 'MANUAL' && <th>Pay ৳</th>}</tr></thead>
        <tbody>{d.openBills.map((b: any) => <tr key={b.billId} className="border-b"><td className="p-2">{b.invoiceNo}{b.docType === 'OPENING' && ' (opening)'}</td><td>{b.date}</td><td>{b.dueDate}</td><td className="text-right">{bdt(b.total)}</td><td className="text-right">{bdt(b.open)}</td>
          {mode === 'MANUAL' && <td><input className={box + ' w-24'} inputMode="decimal" value={alloc[b.billId] || ''} onChange={e => setAlloc({ ...alloc, [b.billId]: e.target.value })} /></td>}</tr>)}</tbody></table>
        {!d.openBills.length && <p className="p-2 text-slate-500">No open bills.</p>}</div>
      <Statement id={id} />
      <div className="grid gap-4 sm:grid-cols-2">
        <div><h4 className="font-medium">Recent purchases</h4><ul className="text-sm">{d.purchases.slice(0, 8).map((s: any) => <li key={s.purchaseId}>{s.date} · {s.invoiceNo} · {bdt(s.total)} {s.due > 0 && <span className="text-amber-700">(owed {bdt(s.due)})</span>}</li>)}</ul></div>
        <div><h4 className="font-medium">Recent payments</h4><ul className="text-sm">{d.payments.slice(0, 8).map((p: any) => <li key={p.paymentId}>{p.date} · {bdt(p.total)} {p.initial ? '(at purchase)' : <button className="ml-2 underline" onClick={() => reverse(p.txnId)}>Reverse</button>}</li>)}</ul></div></div>
    </div>
  );
}

export default function Vendors() {
  const [url] = useSearchParams(); const [show, setShow] = useState(url.has('new'));
  const [list, setList] = useState<any[]>([]); const [search, setSearch] = useState(''); const [sel, setSel] = useState(''); const [err, setErr] = useState('');
  const [f, setF] = useState({ name: '', phone: '', address: '', days: '' });
  const load = () => call<any[]>('listVendors', { search }).then(setList).catch(e => setErr(e.message));
  useEffect(() => { load(); }, [search]);
  async function add(e: FormEvent) { e.preventDefault(); setErr(''); try { const v: any = await call('createVendor', { name: f.name, phone: f.phone, address: f.address, ...(f.days ? { termsDays: Number(f.days) } : {}) }); setF({ name: '', phone: '', address: '', days: '' }); load(); setSel(v.vendorId); } catch (x: any) { setErr(x.message); } }
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value });
  return (
    <div className="space-y-4"><h2 className="text-xl font-semibold">Vendors</h2>{err && <p role="alert" className="text-sm text-red-700">{err}</p>}
      {!show && <button type="button" className="rounded-md bg-slate-900 px-4 py-2 text-white" onClick={() => setShow(true)}>+ Add vendor</button>}
      {show && <form onSubmit={add} className="flex flex-wrap gap-2 rounded-md border border-slate-200 bg-white p-3"><label className="flex flex-col text-sm font-medium">Name *<input className={box} value={f.name} onChange={set('name')} required /></label><label className="flex flex-col text-sm font-medium">Phone (01XXXXXXXXX)<input className={box} value={f.phone} onChange={set('phone')} /></label>
        <label className="flex flex-col text-sm font-medium">Address<input className={box} value={f.address} onChange={set('address')} /></label><label className="flex flex-col text-sm font-medium">Terms (days)<input className={box + ' w-32'} inputMode="numeric" value={f.days} onChange={set('days')} /></label><button className={btn + ' self-end'}>Add vendor</button> <button type="button" className="self-end py-2 underline" onClick={() => setShow(false)}>Close</button></form>}
      <input aria-label="Search name or phone" className={box} placeholder="Search name or phone" value={search} onChange={e => setSearch(e.target.value)} />
      <div className="grid gap-4 lg:grid-cols-2"><div className="overflow-x-auto"><table className="w-full text-left text-sm"><thead><tr className="border-b"><th className="p-2">Vendor</th><th>Phone</th><th className="text-right">We owe</th></tr></thead>
        <tbody>{list.map(v => <tr key={v.vendorId} className={'cursor-pointer border-b hover:bg-slate-100 ' + (sel === v.vendorId ? 'bg-slate-100' : '')} onClick={() => setSel(v.vendorId)}><td className="p-2">{v.name}</td><td>{v.phone}</td><td className="text-right">{v.outstanding ? bdt(v.outstanding) : '-'}</td></tr>)}</tbody></table></div>
        {sel && <Detail key={sel} id={sel} onChange={load} />}</div></div>
  );
}
