import { Fragment, useEffect, useState } from 'react';
import { call } from '../api/client';
import { bdt } from '../lib/money';

const box = 'rounded-md border border-slate-300 px-3 py-2', btn = 'rounded-md bg-slate-900 px-4 py-2 text-white';

// ═══ Vendor payable report: purchased / paid / outstanding per vendor, filterable ═══
function Report() {
  const [from, setFrom] = useState(''); const [to, setTo] = useState(''); const [vid, setVid] = useState(''); const [vendors, setVendors] = useState<any[]>([]); const [r, setR] = useState<any>(null); const [err, setErr] = useState('');
  const run = () => { setErr(''); call('vendorPayables', { from: from || undefined, to: to || undefined, vendorId: vid || undefined }).then(setR).catch((e: any) => setErr(e.message)); };
  useEffect(() => { call<any[]>('listVendors', {}).then(setVendors); run(); }, []);
  return (
    <div className="space-y-3"><div className="flex flex-wrap items-center gap-2"><label className="flex flex-col text-sm font-medium">Vendor<select className={box} value={vid} onChange={e => setVid(e.target.value)}><option value="">All vendors</option>{vendors.map(v => <option key={v.vendorId} value={v.vendorId}>{v.name}</option>)}</select></label>
      <input aria-label="From" title="From" type="date" className={box} value={from} onChange={e => setFrom(e.target.value)} /><input aria-label="To" title="To" type="date" className={box} value={to} onChange={e => setTo(e.target.value)} /><button className={btn} onClick={run}>Show</button></div>
      {err && <p role="alert" className="text-sm text-red-700">{err}</p>}
      {r && <div className="overflow-x-auto"><table className="w-full text-left text-sm"><thead><tr className="border-b"><th className="p-2">Vendor</th><th className="text-right">Total purchases</th><th className="text-right">Total paid</th><th className="text-right">Outstanding</th></tr></thead>
        <tbody>{r.rows.map((x: any) => <tr key={x.vendorId} className="border-b"><td className="p-2">{x.name}</td><td className="text-right">{bdt(x.totalPurchases)}</td><td className="text-right">{bdt(x.totalPaid)}</td><td className="text-right font-medium">{bdt(x.outstanding)}</td></tr>)}</tbody>
        <tfoot><tr className="border-t font-semibold"><td className="p-2">Total</td><td className="text-right">{bdt(r.totals.totalPurchases)}</td><td className="text-right">{bdt(r.totals.totalPaid)}</td><td className="text-right">{bdt(r.totals.outstanding)}</td></tr></tfoot></table>
        {!r.rows.length && <p className="p-3 text-slate-500">No purchases in this range.</p>}</div>}
    </div>
  );
}

// ═══ Payable aging: what we owe, by how overdue each bill is ═══
function Aging() {
  const [asOf, setAsOf] = useState(''); const [r, setR] = useState<any>(null); const [open, setOpen] = useState(''); const [err, setErr] = useState('');
  const run = () => { setErr(''); call('payablesAging', asOf ? { asOf } : {}).then(setR).catch((e: any) => setErr(e.message)); };
  useEffect(run, []);
  return (
    <div className="space-y-3"><div className="flex flex-wrap items-center gap-2"><label className="text-sm">As of</label><input aria-label="As of" title="As of" type="date" className={box} value={asOf} onChange={e => setAsOf(e.target.value)} /><button className={btn} onClick={run}>Show</button></div>
      {err && <p role="alert" className="text-sm text-red-700">{err}</p>}
      {r && <><p className="text-sm">We owe <b>{bdt(r.total)}</b> as of {r.asOf}. Accounts Payable in the ledger: {bdt(r.ledgerValue)} <span className={r.matches ? 'text-green-700' : 'font-semibold text-red-700'}>{r.matches ? '✓ matches' : '✗ DIFFERS: run Check books'}</span></p>
        <div className="overflow-x-auto"><table className="w-full text-left text-sm"><thead><tr className="border-b"><th className="p-2">Vendor</th>{r.labels.map((l: string) => <th key={l} className="text-right">{l}</th>)}<th className="text-right">Total</th></tr></thead>
          <tbody>{r.rows.map((c: any) => <Fragment key={c.vendorId}><tr className="cursor-pointer border-b hover:bg-slate-100" onClick={() => setOpen(open === c.vendorId ? '' : c.vendorId)}><td className="p-2">{c.name}</td>{c.buckets.map((b: number, i: number) => <td key={i} className="text-right">{b ? bdt(b) : '-'}</td>)}<td className="text-right font-medium">{bdt(c.total)}</td></tr>
            {open === c.vendorId && <tr><td colSpan={r.labels.length + 2} className="bg-slate-50 p-2"><table className="w-full text-sm"><tbody>{c.invoices.map((i: any) => <tr key={i.invoiceNo + i.date}><td>{i.invoiceNo}</td><td>{i.date}</td><td>pay by {i.dueDate}</td><td>{i.daysPastDue ? i.daysPastDue + ' days overdue' : 'not yet due'}</td><td className="text-right">{bdt(i.open)}</td></tr>)}</tbody></table></td></tr>}</Fragment>)}</tbody>
          <tfoot><tr className="border-t font-semibold"><td className="p-2">Total</td>{r.totals.map((b: number, i: number) => <td key={i} className="text-right">{bdt(b)}</td>)}<td className="text-right">{bdt(r.total)}</td></tr></tfoot></table>
          {!r.rows.length && <p className="p-3 text-slate-500">We owe nothing on this date.</p>}</div></>}
    </div>
  );
}

export default function Payables() {
  const [tab, setTab] = useState<'report' | 'aging'>('report');
  const b = (k: 'report' | 'aging', l: string) => <button onClick={() => setTab(k)} className={'rounded px-3 py-1 ' + (tab === k ? 'bg-slate-900 text-white' : 'hover:bg-slate-200')}>{l}</button>;
  return <div className="space-y-4"><h2 className="text-xl font-semibold">Payables (what we owe vendors)</h2><div className="flex gap-1">{b('report', 'Vendor report')}{b('aging', 'Aging')}</div>{tab === 'report' ? <Report /> : <Aging />}</div>;
}
