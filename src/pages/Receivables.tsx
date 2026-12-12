import { Fragment, useEffect, useState } from 'react';
import { call } from '../api/client';
import { bdt } from '../lib/money';

const box = 'rounded-md border border-slate-300 px-3 py-2';
type Rep = { asOf: string; labels: string[]; totals: number[]; total: number; ledgerValue: number; matches: boolean;
  rows: { customerId: string; name: string; phone: string; buckets: number[]; total: number; invoices: { invoiceNo: string; date: string; dueDate: string; open: number; daysPastDue: number; bucket: string }[] }[] };

// ═══ Receivable aging (Admin): who owes what, grouped by how overdue the invoices are on a chosen date ═══
export default function Receivables() {
  const [asOf, setAsOf] = useState(''); const [r, setR] = useState<Rep | null>(null); const [open, setOpen] = useState(''); const [err, setErr] = useState('');
  const run = () => { setErr(''); call<Rep>('receivablesAging', asOf ? { asOf } : {}).then(setR).catch(e => setErr(e.message)); };
  useEffect(run, []);
  return (
    <div className="space-y-3"><h2 className="text-xl font-semibold">Receivables (who owes what)</h2>
      <div className="flex flex-wrap items-center gap-2"><label className="text-sm">As of</label><input aria-label="As of" title="As of" type="date" className={box} value={asOf} onChange={e => setAsOf(e.target.value)} />
        <button className="rounded-md bg-slate-900 px-4 py-2 text-white" onClick={run}>Show</button></div>
      {err && <p role="alert" className="text-sm text-red-700">{err}</p>}
      {r && <>
        <p className="text-sm">Total owed <b>{bdt(r.total)}</b> as of {r.asOf}. Accounts Receivable in the ledger: {bdt(r.ledgerValue)}{' '}
          <span className={r.matches ? 'text-green-700' : 'font-semibold text-red-700'}>{r.matches ? '✓ matches' : '✗ DIFFERS: run Check books'}</span></p>
        <div className="overflow-x-auto"><table className="w-full text-left text-sm"><thead><tr className="border-b"><th className="p-2">Customer</th>{r.labels.map(l => <th key={l} className="text-right">{l}</th>)}<th className="text-right">Total</th></tr></thead>
          <tbody>{r.rows.map(c => (<Fragment key={c.customerId}>
            <tr className="cursor-pointer border-b hover:bg-slate-100" onClick={() => setOpen(open === c.customerId ? '' : c.customerId)}><td className="p-2">{c.name}<div className="text-slate-500">{c.phone}</div></td>
              {c.buckets.map((b, i) => <td key={i} className="text-right">{b ? bdt(b) : '-'}</td>)}<td className="text-right font-medium">{bdt(c.total)}</td></tr>
            {open === c.customerId && <tr><td colSpan={r.labels.length + 2} className="bg-slate-50 p-2"><table className="w-full text-sm"><tbody>{c.invoices.map(i => <tr key={i.invoiceNo}>
              <td>{i.invoiceNo}</td><td>{i.date}</td><td>due {i.dueDate}</td><td>{i.daysPastDue ? i.daysPastDue + ' days overdue' : 'not yet due'}</td><td className="text-right">{bdt(i.open)}</td></tr>)}</tbody></table></td></tr>}
          </Fragment>))}</tbody>
          <tfoot><tr className="border-t font-semibold"><td className="p-2">Total</td>{r.totals.map((b, i) => <td key={i} className="text-right">{bdt(b)}</td>)}<td className="text-right">{bdt(r.total)}</td></tr></tfoot></table>
          {!r.rows.length && <p className="p-3 text-slate-500">Nobody owes anything on this date.</p>}</div></>}
    </div>
  );
}
