import { useEffect, useState, type FormEvent } from 'react';
import { call } from '../api/client';
import { bdt } from '../lib/money';
import { downloadCsv } from '../lib/ui';

const box = 'rounded-md border border-slate-300 px-3 py-2', btn = 'rounded-md bg-slate-900 px-4 py-2 text-white';
const TABS = ['Trial Balance', 'Profit & Loss', 'Balance Sheet', 'General Ledger', 'Journal', 'Chart of Accounts'];
const TYPES: [string, string][] = [['ASSET', '1'], ['LIABILITY', '2'], ['EQUITY', '3'], ['REVENUE', '4'], ['EXPENSE', '5']];
type Cell = string | number;                       // numbers are money in poisha
type Table = { head: string[]; rows: { c: Cell[]; bold?: boolean }[]; ok?: boolean; note?: string };
const row = (...c: Cell[]) => ({ c }), bold = (...c: Cell[]) => ({ c, bold: true });

// Lays out what the server calculated. No accounting is done here.
function toTable(tab: string, d: any): Table {
  const section = (title: string, list: any[], total: number) => [bold(title, ''), ...list.map(x => row(x.code + ' ' + x.name, x.amount)), bold('Total ' + title.toLowerCase(), total)];
  if (tab === 'Trial Balance') return { head: ['Code', 'Account', 'Debit', 'Credit'], ok: d.balanced, rows: [...d.rows.map((x: any) => row(x.code, x.name, x.debit || '', x.credit || '')), bold('', 'Total', d.totalDebit, d.totalCredit)] };
  if (tab === 'Profit & Loss') return { head: ['Item', 'Amount'], rows: [...section('Revenue', d.revenue, d.totalRevenue), ...section('Cost of goods', d.costOfGoods, d.totalCostOfGoods), bold('Gross profit', d.grossProfit), ...section('Expenses', d.expenses, d.totalExpenses), bold(d.netProfit < 0 ? 'Net loss' : 'Net profit', d.netProfit)] };
  if (tab === 'Balance Sheet') return { head: ['Item', 'Amount'], ok: d.balanced, rows: [...section('Assets', d.assets, d.totalAssets), ...section('Liabilities', d.liabilities, d.totalLiabilities),
    bold('Equity', ''), ...d.equity.map((x: any) => row(x.code + ' ' + x.name, x.amount)), row('Profit to date', d.profitToDate), bold('Total equity', d.totalEquity), bold('Liabilities + equity', d.totalLiabilities + d.totalEquity)] };
  if (tab === 'General Ledger') return { head: ['Date', 'Journal', 'Description', 'Debit', 'Credit', 'Balance'], rows: [bold('', '', 'Opening balance', '', '', d.opening),
    ...d.rows.map((x: any) => row(x.date, x.journalId, x.description, x.debit || '', x.credit || '', x.balance)), bold('', '', 'Closing balance', d.totalDebit, d.totalCredit, d.closing)] };
  return { head: ['Date', 'Journal', 'Details', 'Debit', 'Credit'], note: d.total > d.rows.length ? `Showing the newest ${d.rows.length} of ${d.total}. Narrow the dates or search.` : '',
    rows: d.rows.flatMap((j: any) => [bold(j.date, j.journalId, `${j.description} · Ref ${j.reference}` + (j.isReversal ? ` · REVERSAL of ${j.reverses}` : j.isReversed ? ' · REVERSED' : ''), '', ''),
      ...j.lines.map((l: any) => row('', '', l.code + ' ' + l.name, l.debit || '', l.credit || ''))]) };
}

function Report({ tab }: { tab: string }) {
  const [from, setFrom] = useState(''); const [to, setTo] = useState(''); const [search, setSearch] = useState(''); const [account, setAccount] = useState('1010');
  const [accounts, setAccounts] = useState<any[]>([]); const [t, setT] = useState<Table | null>(null); const [err, setErr] = useState('');
  const asOf = tab === 'Trial Balance' || tab === 'Balance Sheet', ledger = tab === 'General Ledger', journal = tab === 'Journal';
  useEffect(() => { if (ledger) call<any[]>('listAccounts').then(setAccounts).catch(e => setErr(e.message)); }, []);
  useEffect(() => {
    setT(null); setErr(''); let stale = false;
    const action = { 'Trial Balance': 'trialBalance', 'Profit & Loss': 'profitLoss', 'Balance Sheet': 'balanceSheet', 'General Ledger': 'generalLedger', Journal: 'listJournals' }[tab]!;
    const body = asOf ? { asOf: to || undefined } : { from: from || undefined, to: to || undefined, account: ledger ? account : undefined, search: journal ? search : undefined };
    const timer = setTimeout(() => call(action, body).then(d => !stale && setT(toTable(tab, d))).catch((e: any) => !stale && setErr(e.message)), 400);
    return () => { stale = true; clearTimeout(timer); };
  }, [from, to, search, account]);
  const isMoney = (h: string) => ['Debit', 'Credit', 'Balance', 'Amount'].includes(h);
  const period = asOf ? 'As of ' + (to || 'today') : (from || 'Beginning') + ' to ' + (to || 'today');
  const csv = () => downloadCsv(tab.replace(/\W+/g, '-') + '.csv', [t!.head, ...t!.rows.map(r => r.c.map(v => (typeof v === 'number' ? v / 100 : v)))]);
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-end gap-2 print:hidden">
        {ledger && <label className="text-sm">Account<select className={box + ' block'} value={account} onChange={e => setAccount(e.target.value)}>{accounts.map(a => <option key={a.code} value={a.code}>{a.code} {a.name}</option>)}</select></label>}
        {!asOf && <label className="text-sm">From<input type="date" className={box + ' block'} value={from} onChange={e => setFrom(e.target.value)} /></label>}
        <label className="text-sm">{asOf ? 'As of' : 'To'}<input type="date" className={box + ' block'} value={to} onChange={e => setTo(e.target.value)} /></label>
        {journal && <input aria-label="Search journal" placeholder="Search description or reference" className={box} value={search} onChange={e => setSearch(e.target.value)} />}
        {t && <><button type="button" className="py-2 underline" onClick={csv}>Download CSV</button><button type="button" className="py-2 underline" onClick={() => window.print()}>Print</button></>}
      </div>
      <p className="font-medium">{tab} · {period}</p>
      {err && <p role="alert" className="text-sm text-red-700">{err}</p>}
      {!t && !err && <p className="text-slate-500">Loading…</p>}
      {t && <>{t.ok !== undefined && <p className={t.ok ? 'text-green-700' : 'font-semibold text-red-700'}>{t.ok ? '✓ Balanced' : '✗ NOT balanced: run Check books'}</p>}
        {t.note && <p className="text-sm text-amber-700">{t.note}</p>}
        <div className="overflow-x-auto"><table className="w-full text-left text-sm"><thead><tr className="border-b">{t.head.map(h => <th key={h} className={isMoney(h) ? 'text-right' : ''}>{h}</th>)}</tr></thead>
          <tbody>{t.rows.map((r, i) => <tr key={i} className={'border-b ' + (r.bold ? 'font-semibold' : '')}>{r.c.map((v, k) => <td key={k} className={isMoney(t.head[k]) ? 'text-right' : ''}>{typeof v === 'number' ? bdt(v) : v}</td>)}</tr>)}</tbody></table></div></>}
    </div>
  );
}

function Chart() {
  const [list, setList] = useState<any[]>([]); const [err, setErr] = useState(''); const [edit, setEdit] = useState({ code: '', name: '' });
  const [f, setF] = useState({ code: '', name: '', type: 'EXPENSE' });
  const load = () => call<any[]>('listAccounts').then(setList).catch(e => setErr(e.message));
  useEffect(() => { load(); }, []);
  const save = async (action: string, body: object) => { setErr(''); try { await call(action, body); setEdit({ code: '', name: '' }); await load(); return true; } catch (e: any) { setErr(e.message); return false; } };
  async function add(e: FormEvent) { e.preventDefault(); if (await save('createAccount', f)) setF({ ...f, code: '', name: '' }); }
  return (
    <div className="space-y-3">{err && <p role="alert" className="text-sm text-red-700">{err}</p>}
      <form onSubmit={add} className="flex flex-wrap items-end gap-2">
        <label className="text-sm">Type<select className={box + ' block'} value={f.type} onChange={e => setF({ ...f, type: e.target.value })}>{TYPES.map(([v]) => <option key={v}>{v}</option>)}</select></label>
        <label className="text-sm">Code (4 digits, starts with {TYPES.find(x => x[0] === f.type)![1]})<input className={box + ' block'} inputMode="numeric" value={f.code} onChange={e => setF({ ...f, code: e.target.value })} required /></label>
        <label className="text-sm">Name<input className={box + ' block'} value={f.name} onChange={e => setF({ ...f, name: e.target.value })} required /></label>
        <button className={btn}>Add account</button></form>
      <div className="overflow-x-auto"><table className="w-full text-left text-sm"><thead><tr className="border-b"><th>Code</th><th>Name</th><th>Type</th><th>Status</th><th></th></tr></thead>
        <tbody>{list.map(a => <tr key={a.code} className="border-b"><td>{a.code}</td>
          <td>{edit.code === a.code ? <input aria-label="Account name" className={box} value={edit.name} onChange={e => setEdit({ code: a.code, name: e.target.value })} /> : a.name}</td>
          <td>{a.type}</td><td>{a.isActive ? 'Active' : 'Disabled'}{a.isSystem ? ' · System' : ''}</td>
          <td className="space-x-3 whitespace-nowrap">{edit.code === a.code ? <><button className="underline" onClick={() => save('updateAccount', edit)}>Save</button><button className="underline" onClick={() => setEdit({ code: '', name: '' })}>Cancel</button></>
            : <button className="underline" onClick={() => setEdit({ code: a.code, name: a.name })}>Rename</button>}
            {!a.isSystem && <button className="underline" onClick={() => save('updateAccount', { code: a.code, isActive: !a.isActive })}>{a.isActive ? 'Disable' : 'Enable'}</button>}</td></tr>)}</tbody></table></div></div>
  );
}

export default function Accounting() {
  const [tab, setTab] = useState(TABS[0]);
  return (
    <div className="space-y-4"><style>{'@media print{[role=banner]{display:none!important}}'}</style>
      <h2 className="text-xl font-semibold print:hidden">Accounting</h2>
      <div className="flex flex-wrap gap-1 print:hidden">{TABS.map(x => <button key={x} onClick={() => setTab(x)} className={'rounded px-3 py-1 text-sm ' + (tab === x ? 'bg-sky-700 text-white' : 'hover:bg-slate-200')}>{x}</button>)}</div>
      {tab === 'Chart of Accounts' ? <Chart /> : <Report key={tab} tab={tab} />}
    </div>
  );
}
