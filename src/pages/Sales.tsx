import { useSearchParams } from 'react-router-dom';
import { useEffect, useRef, useState } from 'react';
import { call } from '../api/client';
import { downloadCsv } from '../lib/csv';
import { Pager, SortTh, sortLocal, PAGE_SIZE, type Sort } from '../components/Paging';
import { ask } from '../lib/ui';
import { useAuth } from '../auth';
import { bdt, qtyFmt } from '../lib/money';
import { downloadPdf } from '../lib/pdf';
import ReturnItems from '../components/ReturnItems';

const box = 'rounded-md border border-slate-300 px-3 py-2';
const badge: Record<string, string> = { PAID: 'bg-green-100 text-green-800', PARTIAL: 'bg-amber-100 text-amber-800', UNPAID: 'bg-red-100 text-red-800', RETURNED: 'bg-slate-200 text-slate-800' };
const statusOf = (s: any) => (s.returned && s.returned >= s.total ? 'RETURNED' : s.payStatus);

// ═══ Sales list and invoice detail, with returns. Admins can reverse a sale or a return (a reason is required) ═══
export default function Sales() {
  const { can } = useAuth(); const canReverse = can('documents.reverse'), canReturn = can('sales.returns');
  const [list, setList] = useState<any[]>([]); const [sort, setSort] = useState<Sort>({ sort: 'date', dir: 'desc' }); const [page, setPage] = useState(1); const [info, setInfo] = useState({ total: 0, pages: 1 }); const latest = useRef(0); const [url] = useSearchParams(); const [search, setSearch] = useState(url.get('q') || ''); const [from, setFrom] = useState(''); const [to, setTo] = useState('');
  const [d, setD] = useState<any>(null); const [err, setErr] = useState(''); const [pdfBusy, setPdfBusy] = useState(false);
  async function invoice(force = false) {
    setErr(''); setPdfBusy(true);
    try { const r: any = await call('getInvoice', { saleId: d.sale.saleId, force }); downloadPdf(r.base64, r.name); } catch (e: any) { setErr(e.message); } finally { setPdfBusy(false); }
  }
  async function exportAll() {
    setErr('');
    try {
      const all: any[] = [];
      for (let n = 1, pages = 1; n <= pages; n++) {
        const r: any = await call('listSales', { search, from: from || undefined, to: to || undefined, page: n, size: 500, limit: 500, ...sort });
        if (Array.isArray(r)) { all.push(...r); break; }
        all.push(...r.rows); pages = r.pages;
      }
      downloadCsv('sales', [['Invoice', 'Date', 'Customer', 'Total (BDT)', 'Paid', 'Due', 'VAT', 'Discount', 'Status'],
        ...all.map(x => [x.invoiceNo, x.date, x.customerName, x.total / 100, x.paid / 100, x.due / 100, x.vatTotal / 100, x.discount / 100, x.payStatus])]);
    } catch (e: any) { setErr(e.message); }
  }
  const load = () => {
    const id = ++latest.current;                                   // a slow older reply must not replace a newer one
    return call<any>('listSales', { search, from: from || undefined, to: to || undefined, page, size: PAGE_SIZE, ...sort }).then(r => {
      if (id !== latest.current) return;
      const rows = Array.isArray(r) ? r : r.rows;                  // a backend that is not updated yet returns a plain list
      setList(rows); setInfo(Array.isArray(r) ? { total: rows.length, pages: 1 } : { total: r.total, pages: r.pages });
      if (!Array.isArray(r) && r.page !== page) setPage(r.page);
    }).catch(e => setErr(e.message));
  };
  useEffect(() => { load(); }, [search, from, to, sort, page]);
  useEffect(() => { setPage(1); }, [search, from, to, sort]);
  const open = (id: string) => call('getSale', { saleId: id }).then(setD).catch((e: any) => setErr(e.message));
  const refresh = () => { open(d.sale.saleId); load(); };
  async function reverse() {
    const reason = await ask('Reason for reversing this sale (required):'); if (!reason) return;
    try { await call('reverseDocument', { txnId: d.sale.txnId, reason }); setD(null); load(); } catch (e: any) { setErr(e.message); }
  }
  async function creditNote(returnId: string) {
    setErr(''); setPdfBusy(true);
    try { const r: any = await call('getCreditNote', { returnId }); downloadPdf(r.base64, r.name); } catch (e: any) { setErr(e.message); } finally { setPdfBusy(false); }
  }
  async function reverseReturn(txnId: string) {
    const reason = await ask('Reason for reversing this return (required):'); if (!reason) return;
    setErr(''); try { await call('reverseDocument', { txnId, reason }); refresh(); } catch (e: any) { setErr(e.message); }
  }
  return (
    <div className="space-y-4"><div className="flex flex-wrap items-center justify-between gap-3"><h2 className="font-bold">Sales</h2><button type="button" className="rounded-lg border border-emerald-700 bg-white px-4 py-2 font-semibold text-emerald-800" onClick={exportAll}>⬇ Export to Excel</button></div>
      {err && <p role="alert" className="text-sm text-red-700">{err}</p>}
      <div className="grid gap-3 rounded-xl border border-slate-200 bg-white p-4 sm:grid-cols-[minmax(0,1fr)_auto_auto]"><label>Search<input aria-label="Search invoice or customer" className={box} placeholder="Search invoice or customer" value={search} onChange={e => setSearch(e.target.value)} /></label>
        <label>From<input type="date" className={box} value={from} onChange={e => setFrom(e.target.value)} /></label><label>To<input type="date" className={box} value={to} onChange={e => setTo(e.target.value)} /></label></div>
      <div className={'grid items-start gap-4 ' + (d ? 'xl:grid-cols-[minmax(0,1fr)_28rem]' : '')}>
        <div className="overflow-x-auto"><table className="w-full text-left text-sm"><thead><tr className="border-b"><SortTh label="Invoice" k="invoice" sort={sort} onSort={setSort} /><SortTh label="Date" k="date" sort={sort} onSort={setSort} /><SortTh label="Customer" k="customer" sort={sort} onSort={setSort} /><SortTh label="Total" k="total" sort={sort} onSort={setSort} right /><th>Status</th></tr></thead>
          <tbody>{sortLocal(list, sort, { invoice: r => r.invoiceNo, date: r => r.date, customer: r => String(r.customerName).toLowerCase(), total: r => r.total, due: r => r.due }).map(s => <tr key={s.saleId} className="cursor-pointer border-b hover:bg-slate-100" onClick={() => open(s.saleId)}><td className="p-2">{s.invoiceNo}{s.docType === 'OPENING' && ' (opening)'}</td><td>{s.date}</td><td>{s.customerName}</td><td className="text-right">{bdt(s.total)}</td>
            <td><span className={'rounded px-1 ' + (badge[statusOf(s)] || '')}>{statusOf(s)}</span>{s.returned > 0 && s.returned < s.total && <span className="ml-1 text-xs text-slate-500">part returned</span>}</td></tr>)}</tbody></table>
          {!list.length && <p className="p-3 text-slate-500">No sales found.</p>}
          <Pager page={page} pages={info.pages} total={info.total} onPage={setPage} /></div>
        {d && <div className="order-first space-y-3 rounded-xl border border-slate-200 bg-white p-4 xl:order-none">
          <div><h3 className="text-lg font-semibold">{d.sale.invoiceNo}</h3><p className="text-sm text-slate-600">{d.sale.date} · {d.sale.customer?.name} · due {d.sale.dueDate}</p></div>
          <table className="w-full text-left text-sm"><tbody>{d.items.map((i: any, k: number) => <tr key={k} className="border-b"><td className="py-1">{i.name}</td><td className="text-right">{qtyFmt(i.qty)} × {bdt(i.unitPrice)}</td><td className="text-right">{bdt(i.lineGross)}</td></tr>)}</tbody></table>
          <div className="text-sm">{d.sale.vatTotal > 0 && <div>VAT {bdt(d.sale.vatTotal)}</div>}{d.sale.discount > 0 && <div>Discount {bdt(d.sale.discount)}</div>}
            <div><b>Total {bdt(d.sale.total)}</b>{d.sale.returned > 0 && <> · Returned {bdt(d.sale.returned)}</>} · Paid {bdt(d.sale.paid)} · Due {bdt(d.sale.due)}</div>
            {d.sale.cogsTotal !== undefined && <div className="text-slate-500">Cost {bdt(d.sale.cogsTotal - (d.sale.returnedCogs || 0))} · Profit {bdt(d.sale.netTotal - (d.sale.returnedNet || 0) - (d.sale.cogsTotal - (d.sale.returnedCogs || 0)))}{d.sale.returned > 0 && ' (after returns)'}</div>}</div>
          {d.payments.map((p: any) => <div key={p.paymentId} className="text-sm text-slate-600">{p.date}: {bdt(p.amount)} ({p.lines.map((l: any) => l.method + ' ' + bdt(l.amount)).join(', ')})</div>)}
          {!!d.returns?.length && <div className="space-y-1 text-sm"><h4 className="font-medium">Returns</h4>{d.returns.map((r: any) => <div key={r.returnId} className={'border-b pb-1 ' + (r.status === 'REVERSED' ? 'text-slate-400' : '')}>
            <div>{r.date} · {r.returnId} · {bdt(r.total)}{r.status === 'REVERSED' && ' · REVERSED'}</div>
            <div>{r.items.map((i: any) => i.name + ' × ' + qtyFmt(i.qty)).join(', ')}</div>
            <div className="text-slate-500">Off the due {bdt(r.credit)} · Refunded {bdt(r.refund)} · {r.saleable ? 'Back in stock' : 'Not restocked'} · {r.reason}</div>
            {canReturn && <button className="mr-3 underline disabled:opacity-50" disabled={pdfBusy} onClick={() => creditNote(r.returnId)}>Credit note (PDF)</button>}
            {canReverse && r.status === 'POSTED' && <button className="underline" onClick={() => reverseReturn(r.txnId)}>Reverse return</button>}</div>)}</div>}
          {canReturn && d.sale.status === 'POSTED' && d.sale.docType !== 'OPENING' && <ReturnItems key={d.sale.saleId} saleId={d.sale.saleId} onDone={refresh} />}
          <div className="flex flex-wrap gap-2"><button className="rounded-lg border border-slate-400 px-4 font-medium disabled:opacity-50" disabled={pdfBusy} onClick={() => invoice()}>{pdfBusy ? 'Preparing…' : 'Download invoice (PDF)'}</button>
            {canReverse && <button className="rounded-lg border border-slate-400 px-4 font-medium disabled:opacity-50" disabled={pdfBusy} onClick={() => invoice(true)} title="Rebuild with the current business details">Rebuild PDF</button>}
            {canReverse && d.sale.status === 'POSTED' && d.sale.docType !== 'OPENING' && <button className="rounded-lg border border-red-700 px-4 font-medium text-red-700" onClick={reverse}>Reverse this sale</button>}</div></div>}</div></div>
  );
}
