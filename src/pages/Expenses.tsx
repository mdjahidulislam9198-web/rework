import { exportTables } from '../lib/csv';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { call, mayHaveSaved } from '../api/client';
import { ask, downloadCsv } from '../lib/ui';
import { bdt, parseBdt } from '../lib/money';
import { Pager, SortTh, sortLocal, PAGE_SIZE, type Sort } from '../components/Paging';

const box = 'block w-full rounded-md border border-slate-300 px-3 py-2', btn = 'rounded-md bg-slate-900 px-4 py-2 text-white disabled:opacity-60';
const blank = { date: '', categoryId: '', amount: '', method: 'CASH', reference: '', description: '' };

export default function Expenses() {
  const [cats, setCats] = useState<any[]>([]); const [methods, setMethods] = useState<any[]>([]); const [accounts, setAccounts] = useState<any[]>([]);
  const [f, setF] = useState(blank); const [cat, setCat] = useState({ name: '', accountCode: '5200' }); const [filter, setFilter] = useState({ from: '', to: '', categoryId: '', search: '' });
  const [sort, setSort] = useState<Sort>({ sort: 'date', dir: 'desc' }); const [page, setPage] = useState(1); const latest = useRef(0); const [data, setData] = useState<any>(null); const [sel, setSel] = useState(''); const [err, setErr] = useState(''); const [busy, setBusy] = useState(false);
  const key = useRef(crypto.randomUUID());
  useEffect(() => { key.current = crypto.randomUUID(); }, [f]);      // changed input = new expense; a retry reuses the key
  const fail = (e: any) => setErr(e.message);
  const loadCats = () => call<any[]>('listExpenseCategories').then(setCats).catch(fail);
  const query = () => ({ from: filter.from || undefined, to: filter.to || undefined, categoryId: filter.categoryId || undefined, search: filter.search, ...sort });
  const load = () => {
    const id = ++latest.current;
    return call('listExpenses', { ...query(), page, size: PAGE_SIZE }).then(r => { if (id !== latest.current) return; setData(r); if (r.page && r.page !== page) setPage(r.page); }).catch(fail);
  };
  useEffect(() => { loadCats(); call<any[]>('listPaymentMethods').then(setMethods).catch(fail); call<any[]>('listAccounts').then(setAccounts).catch(fail); }, []);
  useEffect(() => { const t = setTimeout(load, 300); return () => clearTimeout(t); }, [filter, sort, page]);
  useEffect(() => { setPage(1); }, [filter, sort]);

  async function save(e: FormEvent) {
    e.preventDefault(); setErr('');
    const amount = parseBdt(f.amount); if (!amount) return setErr('Enter an amount above zero, with up to 2 decimals.');
    setBusy(true);
    try { await call('createExpense', { ...f, date: f.date || undefined, amount }, key.current); setF(blank); load(); }
    catch (x: any) { setErr(x.message + (mayHaveSaved(x) ? ' Press Save again. It will not be saved twice.' : '')); }
    finally { setBusy(false); }
  }
  async function addCategory(e: FormEvent) {
    e.preventDefault(); setErr('');
    try { await call('createExpenseCategory', cat); setCat({ name: '', accountCode: '5200' }); loadCats(); } catch (x: any) { fail(x); }
  }
  async function reverse(txnId: string) {
    const reason = await ask('Reason for reversing this expense (required):'); if (!reason) return;
    setErr(''); try { await call('reverseDocument', { txnId, reason }); load(); } catch (x: any) { fail(x); }
  }
  const set = (k: keyof typeof blank) => (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value });
  const find = (k: keyof typeof filter) => (e: { target: { value: string } }) => setFilter({ ...filter, [k]: e.target.value });
  // The export holds every matching expense, not just the page on screen.
  async function csv() {
    try {
      let rows: any[] = [], n = 1, pages = 1;
      do { const r: any = await call('listExpenses', { ...query(), page: n, size: 500 }); rows = rows.concat(r.rows); pages = r.pages || 1; } while (++n <= pages);
    downloadCsv('expenses.csv', [['ID', 'Date', 'Category', 'Description', 'Method', 'Reference', 'Amount', 'Status'], ...rows.map((r: any) => [r.expenseId, r.date, r.category, r.description, r.method, r.reference, r.amount / 100, r.status])]);
    } catch (e) { fail(e); }
  }

  return (
    <div className="space-y-4"><div className="flex flex-wrap items-center justify-between gap-3"><h2 className="font-bold">Expenses</h2><button type="button" className="rounded-lg border border-emerald-700 bg-white px-4 py-2 font-semibold text-emerald-800" onClick={() => exportTables('expenses')}>⬇ Export this page</button></div>
      {err && <p role="alert" className="text-sm text-red-700">{err}</p>}
      <form onSubmit={save} aria-label="Add expense" className="grid gap-4 rounded-xl border border-slate-200 bg-white p-4 sm:grid-cols-2 xl:grid-cols-3">
        <h3 className="col-span-full font-semibold">Add an expense</h3>
        <label className="text-sm">Date (blank = today)<input type="date" className={box} value={f.date} onChange={set('date')} /></label>
        <label className="text-sm">Category *<select className={box} value={f.categoryId} onChange={set('categoryId')} required><option value="">Choose…</option>{cats.filter(c => c.isActive).map(c => <option key={c.categoryId} value={c.categoryId}>{c.name}</option>)}</select></label>
        <label className="text-sm">Amount ৳ *<input className={box} inputMode="decimal" value={f.amount} onChange={set('amount')} required /></label>
        <label className="text-sm">Paid by<select className={box} value={f.method} onChange={set('method')}>{methods.map(m => <option key={m.code} value={m.code}>{m.label}</option>)}</select></label>
        <label className="text-sm">Reference<input className={box} value={f.reference} onChange={set('reference')} /></label>
        <label className="text-sm">Description *<input className={box} value={f.description} onChange={set('description')} required minLength={3} /></label>
        <div className="col-span-full"><button className={btn} disabled={busy}>{busy ? 'Saving…' : 'Save expense'}</button></div></form>
      <details><summary className="cursor-pointer text-sm underline">Add expense category</summary>
        <form onSubmit={addCategory} className="mt-2 flex flex-wrap items-end gap-2">
          <label className="text-sm">Name<input className={box} value={cat.name} onChange={e => setCat({ ...cat, name: e.target.value })} required /></label>
          <label className="text-sm">Account<select className={box} value={cat.accountCode} onChange={e => setCat({ ...cat, accountCode: e.target.value })}>{accounts.filter(a => a.type === 'EXPENSE' && a.isActive && a.code !== '5100' && a.code !== '5300').map(a => <option key={a.code} value={a.code}>{a.code} {a.name}</option>)}</select></label>
          <button className={btn}>Add category</button></form></details>
      <h3 className="pt-2 font-semibold">Expense history</h3>
      <div className="grid gap-3 rounded-xl border border-slate-200 bg-white p-4 sm:grid-cols-2 xl:grid-cols-4">
        <label className="text-sm">From<input type="date" className={box} value={filter.from} onChange={find('from')} /></label>
        <label className="text-sm">To<input type="date" className={box} value={filter.to} onChange={find('to')} /></label>
        <label className="text-sm">Category<select className={box} value={filter.categoryId} onChange={find('categoryId')}><option value="">All</option>{cats.map(c => <option key={c.categoryId} value={c.categoryId}>{c.name}</option>)}</select></label>
        <label className="text-sm">Search<input className={box} value={filter.search} onChange={find('search')} /></label></div>
      {!data ? <p className="text-slate-500">Loading…</p> : <>
        <p className="rounded-xl border border-slate-200 bg-white p-4">Total <b className="block text-3xl tabular-nums">{bdt(data.total)}</b> Reversed expenses are not counted. <button type="button" className="underline" onClick={csv}>Download CSV</button></p>
        <div className="overflow-x-auto"><table className="w-full text-left text-sm"><thead><tr className="border-b"><SortTh label="Date" k="date" sort={sort} onSort={setSort} /><SortTh label="Category" k="category" sort={sort} onSort={setSort} /><th>Description</th><SortTh label="Amount" k="amount" sort={sort} onSort={setSort} right /><th>Status</th><th></th></tr></thead>
          <tbody>{sortLocal(data.rows, sort, { date: r => r.date, category: r => String(r.category).toLowerCase(), amount: r => r.amount }).map((r: any) => <tr key={r.expenseId} className="border-b"><td>{r.date}</td><td>{r.category}</td>
            <td>{r.description}{sel === r.expenseId && <div className="text-xs text-slate-500">{r.expenseId} · {r.method}{r.reference && ' · Ref ' + r.reference} · {r.journalId} · by {r.createdBy}</div>}</td>
            <td className="text-right">{bdt(r.amount)}</td><td>{r.status}</td>
            <td className="space-x-3 whitespace-nowrap"><button className="underline" onClick={() => setSel(sel === r.expenseId ? '' : r.expenseId)}>Details</button>{r.status === 'POSTED' && <button className="underline" onClick={() => reverse(r.txnId)}>Reverse</button>}</td></tr>)}</tbody></table>
          {!data.rows.length && <p className="p-3 text-slate-500">No expenses found.</p>}</div>
        <Pager page={data.page || 1} pages={data.pages || 1} total={data.count} onPage={setPage} /></>}
    </div>
  );
}
