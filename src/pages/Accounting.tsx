import { exportTables } from '../lib/csv';
import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import { call } from '../api/client';
import { bdt } from '../lib/money';
import { downloadCsv } from '../lib/ui';
import CheckBooks from '../components/CheckBooks';

const TABS = [
  'Trial Balance',
  'Profit & Loss',
  'Balance Sheet',
  'General Ledger',
  'Journal',
  'Chart of Accounts',
];

const TYPES: [string, string][] = [
  ['ASSET', '1'],
  ['LIABILITY', '2'],
  ['EQUITY', '3'],
  ['REVENUE', '4'],
  ['EXPENSE', '5'],
];

type Cell = string | number;

type TableRow = {
  c: Cell[];
  bold?: boolean;
};

type ReportTable = {
  head: string[];
  rows: TableRow[];
  ok?: boolean;
  note?: string;
};

type Account = {
  code: string;
  name: string;
  type: string;
  isActive: boolean;
  isSystem: boolean;
};

const inputClass =
  'w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm outline-none transition focus:border-sky-500 focus:ring-2 focus:ring-sky-100';

const buttonClass =
  'rounded-xl bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-slate-700 disabled:opacity-50';

const row = (...c: Cell[]): TableRow => ({ c });
const bold = (...c: Cell[]): TableRow => ({ c, bold: true });

const money = (value: number | undefined) => bdt(Number(value || 0));

function toTable(tab: string, d: any): ReportTable {
  const section = (title: string, list: any[], total: number) => [
    bold(title, ''),
    ...list.map((item) => row(item.code + ' ' + item.name, item.amount)),
    bold('Total ' + title.toLowerCase(), total),
  ];

  if (tab === 'Trial Balance') {
    return {
      head: ['Code', 'Account', 'Debit', 'Credit'],
      ok: d.balanced,
      rows: [
        ...d.rows.map((item: any) =>
          row(item.code, item.name, item.debit || '', item.credit || ''),
        ),
        bold('', 'Total', d.totalDebit, d.totalCredit),
      ],
    };
  }

  if (tab === 'Profit & Loss') {
    return {
      head: ['Item', 'Amount'],
      rows: [
        ...section('Revenue', d.revenue, d.totalRevenue),
        ...section('Cost of goods', d.costOfGoods, d.totalCostOfGoods),
        bold('Gross profit', d.grossProfit),
        ...section('Expenses', d.expenses, d.totalExpenses),
        bold(d.netProfit < 0 ? 'Net loss' : 'Net profit', d.netProfit),
      ],
    };
  }

  if (tab === 'Balance Sheet') {
    return {
      head: ['Item', 'Amount'],
      ok: d.balanced,
      rows: [
        ...section('Assets', d.assets, d.totalAssets),
        ...section('Liabilities', d.liabilities, d.totalLiabilities),
        bold('Equity', ''),
        ...d.equity.map((item: any) => row(item.code + ' ' + item.name, item.amount)),
        row('Profit to date', d.profitToDate),
        bold('Total equity', d.totalEquity),
        bold('Liabilities + equity', d.totalLiabilities + d.totalEquity),
      ],
    };
  }

  if (tab === 'General Ledger') {
    return {
      head: ['Date', 'Journal', 'Description', 'Debit', 'Credit', 'Balance'],
      rows: [
        bold('', '', 'Opening balance', '', '', d.opening),
        ...d.rows.map((item: any) =>
          row(
            item.date,
            item.journalId,
            item.description,
            item.debit || '',
            item.credit || '',
            item.balance,
          ),
        ),
        bold('', '', 'Closing balance', d.totalDebit, d.totalCredit, d.closing),
      ],
    };
  }

  return {
    head: ['Date', 'Journal', 'Details', 'Debit', 'Credit'],
    note:
      d.total > d.rows.length
        ? `Showing the newest ${d.rows.length} of ${d.total}. Narrow the dates or search.`
        : '',
    rows: d.rows.flatMap((journal: any) => [
      bold(
        journal.date,
        journal.journalId,
        `${journal.description} · Ref ${journal.reference}${
          journal.isReversal
            ? ` · REVERSAL of ${journal.reverses}`
            : journal.isReversed
              ? ' · REVERSED'
              : ''
        }`,
        '',
        '',
      ),
      ...journal.lines.map((line: any) =>
        row(
          '',
          '',
          line.code + ' ' + line.name,
          line.debit || '',
          line.credit || '',
        ),
      ),
    ]),
  };
}

function SectionHeading({
  eyebrow,
  title,
  description,
}: {
  eyebrow: string;
  title: string;
  description: string;
}) {
  return (
    <div>
      <p className="text-xs font-semibold text-sky-700">
        {eyebrow}
      </p>
      <div className="flex flex-wrap items-center justify-between gap-3"><h2 className="mt-1 text-lg font-bold text-slate-900">{title}</h2><button type="button" className="rounded-lg border border-emerald-700 bg-white px-4 py-2 font-semibold text-emerald-800" onClick={() => exportTables('accounting')}>⬇ Export to Excel</button></div>
      <p className="mt-1 text-sm text-slate-500">{description}</p>
    </div>
  );
}

function Report({ tab }: { tab: string }) {
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [search, setSearch] = useState('');
  const [account, setAccount] = useState('1010');
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [report, setReport] = useState<ReportTable | null>(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const requestRef = useRef(0);

  const asOf = tab === 'Trial Balance' || tab === 'Balance Sheet';
  const ledger = tab === 'General Ledger';
  const journal = tab === 'Journal';

  useEffect(() => {
    if (!ledger) return;

    call<Account[]>('listAccounts')
      .then(setAccounts)
      .catch((e) => setError(e.message));
  }, [ledger]);

  const run = useCallback(async () => {
    const requestId = ++requestRef.current;
    setLoading(true);
    setReport(null);
    setError('');

    const actionMap: Record<string, string> = {
      'Trial Balance': 'trialBalance',
      'Profit & Loss': 'profitLoss',
      'Balance Sheet': 'balanceSheet',
      'General Ledger': 'generalLedger',
      Journal: 'listJournals',
    };

    const body = asOf
      ? { asOf: to || undefined }
      : {
          from: from || undefined,
          to: to || undefined,
          account: ledger ? account : undefined,
          search: journal ? search : undefined,
        };

    try {
      const data = await call(actionMap[tab], body);
      if (requestId !== requestRef.current) return;
      setReport(toTable(tab, data));
    } catch (e) {
      if (requestId === requestRef.current) {
        setError(e instanceof Error ? e.message : 'Could not load accounting report.');
      }
    } finally {
      if (requestId === requestRef.current) setLoading(false);
    }
  }, [account, asOf, from, journal, ledger, search, tab, to]);

  useEffect(() => {
    const timer = window.setTimeout(() => void run(), 400);
    return () => {
      window.clearTimeout(timer);
      requestRef.current += 1;
    };
  }, [run]);

  const isMoney = (heading: string) =>
    ['Debit', 'Credit', 'Balance', 'Amount'].includes(heading);

  const period = asOf
    ? 'As of ' + (to || 'today')
    : (from || 'Beginning') + ' to ' + (to || 'today');

  const exportReport = () => {
    if (!report) return;

    downloadCsv(
      tab.replace(/\W+/g, '-') + '.csv',
      [
        report.head,
        ...report.rows.map((item) =>
          item.c.map((value) =>
            typeof value === 'number' ? value / 100 : value,
          ),
        ),
      ],
    );
  };

  return (
    <div className="space-y-5">
      <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
          <div>
            <SectionHeading
              eyebrow="Financial reports"
              title={tab}
              description="Review your financial records using the selected reporting period."
            />
          </div>

          <div className="grid gap-3 sm:grid-cols-2 lg:flex lg:items-end">
            {ledger && (
              <label className="space-y-1.5 text-sm font-medium text-slate-600">
                Account
                <select
                  className={inputClass}
                  value={account}
                  onChange={(e) => setAccount(e.target.value)}
                >
                  {accounts.map((item) => (
                    <option key={item.code} value={item.code}>
                      {item.code} {item.name}
                    </option>
                  ))}
                </select>
              </label>
            )}

            {!asOf && (
              <label className="space-y-1.5 text-sm font-medium text-slate-600">
                From
                <input
                  type="date"
                  className={inputClass}
                  value={from}
                  onChange={(e) => setFrom(e.target.value)}
                />
              </label>
            )}

            <label className="space-y-1.5 text-sm font-medium text-slate-600">
              {asOf ? 'As of date' : 'To'}
              <input
                type="date"
                className={inputClass}
                value={to}
                onChange={(e) => setTo(e.target.value)}
              />
            </label>

            {journal && (
              <label className="space-y-1.5 text-sm font-medium text-slate-600">
                Search journal
                <input
                  className={inputClass}
                  placeholder="Description or reference"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                />
              </label>
            )}
          </div>
        </div>

        <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-4">
          <p className="text-sm text-slate-500">
            Reporting period: <span className="font-semibold text-slate-800">{period}</span>
          </p>

          <div className="flex gap-2">
            <button
              className="rounded-xl border border-slate-200 px-3 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50"
              onClick={() => window.print()}
              disabled={!report}
            >
              Print
            </button>
            <button
              className="rounded-xl border border-slate-200 px-3 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-40"
              onClick={exportReport}
              disabled={!report}
            >
              ↓ Export CSV
            </button>
            <button className={buttonClass} onClick={() => void run()} disabled={loading}>
              {loading ? 'Loading…' : 'Refresh'}
            </button>
          </div>
        </div>
      </div>

      {error && (
        <div role="alert" className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {error}
        </div>
      )}

      {loading && (
        <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center">
          <p className="font-medium text-slate-700">Loading {tab.toLowerCase()}…</p>
          <p className="mt-1 text-sm text-slate-500">Retrieving the latest report.</p>
        </div>
      )}

      {!loading && !error && report && (
        <>
          {report.ok !== undefined && (
            <div
              className={`rounded-2xl border p-4 ${
                report.ok
                  ? 'border-emerald-200 bg-emerald-50'
                  : 'border-amber-200 bg-amber-50'
              }`}
            >
              <p className={`font-semibold ${report.ok ? 'text-emerald-900' : 'text-amber-900'}`}>
                {report.ok ? '✓ Accounts are balanced' : 'Attention: accounts are not balanced'}
              </p>
              <p className={`mt-1 text-sm ${report.ok ? 'text-emerald-800' : 'text-amber-800'}`}>
                {report.ok
                  ? 'The report confirms that the accounting totals are balanced.'
                  : 'The report totals do not balance. Review the records and run Check Books.'}
              </p>
            </div>
          )}

          {report.note && (
            <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800">
              {report.note}
            </div>
          )}

          <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
            <div className="border-b border-slate-100 px-4 py-4 sm:px-5">
              <h3 className="font-semibold text-slate-900">{tab} details</h3>
              <p className="mt-1 text-xs text-slate-500">
                Amounts are displayed in Bangladeshi Taka.
              </p>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full min-w-[600px] text-left text-sm">
                <thead className="bg-slate-50 text-xs text-slate-500">
                  <tr>
                    {report.head.map((heading, index) => (
                      <th
                        key={`${heading}-${index}`}
                        className={`px-4 py-3 ${isMoney(heading) ? 'text-right' : ''}`}
                      >
                        {heading}
                      </th>
                    ))}
                  </tr>
                </thead>

                <tbody className="divide-y divide-slate-100">
                  {report.rows.map((item, index) => (
                    <tr
                      key={index}
                      className={`transition hover:bg-slate-50 ${
                        item.bold ? 'bg-slate-50/70 font-semibold text-slate-900' : 'text-slate-700'
                      }`}
                    >
                      {item.c.map((value, cellIndex) => (
                        <td
                          key={cellIndex}
                          className={`px-4 py-3 ${
                            isMoney(report.head[cellIndex]) ? 'text-right tabular-nums' : ''
                          }`}
                        >
                          {typeof value === 'number' ? money(value) : value}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {report.rows.length === 0 && (
              <div className="p-8 text-center text-sm text-slate-500">
                No records found for this reporting period.
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
}

function ChartOfAccounts() {
  const [list, setList] = useState<Account[]>([]);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [filter, setFilter] = useState('ALL');
  const [search, setSearch] = useState('');
  const [edit, setEdit] = useState({ code: '', name: '' });
  const [form, setForm] = useState({
    code: '',
    name: '',
    type: 'EXPENSE',
  });

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const result = await call<Account[]>('listAccounts');
      setList(result);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not load accounts.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const save = async (action: string, body: object) => {
    setSaving(true);
    setError('');

    try {
      await call(action, body);
      setEdit({ code: '', name: '' });
      await load();
      return true;
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not save account.');
      return false;
    } finally {
      setSaving(false);
    }
  };

  async function addAccount(e: FormEvent) {
    e.preventDefault();

    if (!/^\d{4}$/.test(form.code)) {
      setError('Account code must contain exactly four digits.');
      return;
    }

    const prefix = TYPES.find(([type]) => type === form.type)?.[1];

    if (!prefix || !form.code.startsWith(prefix)) {
      setError(`Account code for ${form.type} must start with ${prefix || 'the correct type digit'}.`);
      return;
    }

    if (!form.name.trim()) {
      setError('Please enter an account name.');
      return;
    }

    const success = await save('createAccount', {
      ...form,
      name: form.name.trim(),
    });

    if (success) {
      setForm({ ...form, code: '', name: '' });
    }
  }

  const filtered = list.filter((item) => {
    const matchesType = filter === 'ALL' || item.type === filter;
    const term = search.trim().toLowerCase();
    const matchesSearch =
      !term ||
      item.code.toLowerCase().includes(term) ||
      item.name.toLowerCase().includes(term);

    return matchesType && matchesSearch;
  });

  const activeCount = list.filter((item) => item.isActive).length;
  const inactiveCount = list.length - activeCount;

  return (
    <div className="space-y-5">
      <div className="grid gap-3 sm:grid-cols-3">
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <p className="text-sm text-slate-500">Total accounts</p>
          <p className="mt-2 text-2xl font-bold text-slate-900">{list.length}</p>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <p className="text-sm text-slate-500">Active accounts</p>
          <p className="mt-2 text-2xl font-bold text-emerald-700">{activeCount}</p>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <p className="text-sm text-slate-500">Disabled accounts</p>
          <p className="mt-2 text-2xl font-bold text-slate-500">{inactiveCount}</p>
        </div>
      </div>

      {error && (
        <div role="alert" className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {error}
        </div>
      )}

      <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
        <SectionHeading
          eyebrow="Account setup"
          title="Add a new account"
          description="Create an account using the correct four-digit account code."
        />

        <form onSubmit={addAccount} className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <label className="space-y-1.5 text-sm font-medium text-slate-600">
            Account type
            <select
              className={inputClass}
              value={form.type}
              onChange={(e) => {
                const type = e.target.value;
                setForm({ ...form, type, code: '' });
              }}
            >
              {TYPES.map(([type]) => (
                <option key={type} value={type}>{type}</option>
              ))}
            </select>
          </label>

          <label className="space-y-1.5 text-sm font-medium text-slate-600">
            Account code
            <input
              className={inputClass}
              inputMode="numeric"
              maxLength={4}
              placeholder={`${TYPES.find(([type]) => type === form.type)?.[1]}000`}
              value={form.code}
              onChange={(e) =>
                setForm({ ...form, code: e.target.value.replace(/\D/g, '').slice(0, 4) })
              }
              required
            />
          </label>

          <label className="space-y-1.5 text-sm font-medium text-slate-600">
            Account name
            <input
              className={inputClass}
              placeholder="e.g. Office supplies"
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              required
            />
          </label>

          <div className="flex items-end">
            <button className={`${buttonClass} w-full`} disabled={saving}>
              {saving ? 'Saving…' : '+ Add account'}
            </button>
          </div>
        </form>
      </div>

      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        <div className="space-y-4 border-b border-slate-100 p-4 sm:p-5">
          <SectionHeading
            eyebrow="Account directory"
            title="Chart of Accounts"
            description="Review account names, types and availability."
          />

          <div className="grid gap-3 sm:grid-cols-[1fr_220px]">
            <input
              className={inputClass}
              placeholder="Search account code or name…"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />

            <select
              className={inputClass}
              value={filter}
              onChange={(e) => setFilter(e.target.value)}
            >
              <option value="ALL">All account types</option>
              {TYPES.map(([type]) => (
                <option key={type} value={type}>{type}</option>
              ))}
            </select>
          </div>
        </div>

        {loading ? (
          <div className="p-8 text-center text-sm text-slate-500">Loading accounts…</div>
        ) : filtered.length === 0 ? (
          <div className="p-8 text-center">
            <p className="font-semibold text-slate-800">No matching accounts</p>
            <p className="mt-1 text-sm text-slate-500">Try another search or account type.</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[680px] text-left text-sm">
              <thead className="bg-slate-50 text-xs text-slate-500">
                <tr>
                  <th className="px-4 py-3">Code</th>
                  <th className="px-4 py-3">Account name</th>
                  <th className="px-4 py-3">Type</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filtered.map((item) => (
                  <tr key={item.code} className="hover:bg-slate-50">
                    <td className="px-4 py-4 font-mono font-semibold text-slate-700">{item.code}</td>
                    <td className="px-4 py-4">
                      {edit.code === item.code ? (
                        <input
                          aria-label="Account name"
                          className={inputClass}
                          value={edit.name}
                          onChange={(e) => setEdit({ code: item.code, name: e.target.value })}
                        />
                      ) : (
                        <div>
                          <span className="font-semibold text-slate-800">{item.name}</span>
                          {item.isSystem && (
                            <span className="ml-2 rounded-full bg-slate-100 px-2 py-0.5 text-xs font-semibold text-slate-500">
                              SYSTEM
                            </span>
                          )}
                        </div>
                      )}
                    </td>
                    <td className="px-4 py-4">
                      <span className="rounded-full bg-blue-50 px-2.5 py-1 text-xs font-semibold text-blue-700">
                        {item.type}
                      </span>
                    </td>
                    <td className="px-4 py-4">
                      <span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${
                        item.isActive
                          ? 'bg-emerald-50 text-emerald-700'
                          : 'bg-slate-100 text-slate-500'
                      }`}>
                        {item.isActive ? 'Active' : 'Disabled'}
                      </span>
                    </td>
                    <td className="px-4 py-4 text-right">
                      <div className="flex justify-end gap-2">
                        {edit.code === item.code ? (
                          <>
                            <button
                              className="rounded-lg bg-emerald-600 px-3 py-2 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
                              disabled={saving || !edit.name.trim()}
                              onClick={() => void save('updateAccount', edit)}
                            >
                              Save
                            </button>
                            <button
                              className="rounded-lg border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-50"
                              onClick={() => setEdit({ code: '', name: '' })}
                            >
                              Cancel
                            </button>
                          </>
                        ) : (
                          <>
                            <button
                              className="rounded-lg border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                              onClick={() => setEdit({ code: item.code, name: item.name })}
                            >
                              Rename
                            </button>

                            {!item.isSystem && (
                              <button
                                className="rounded-lg border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-50 disabled:opacity-50"
                                disabled={saving}
                                onClick={() =>
                                  void save('updateAccount', {
                                    code: item.code,
                                    isActive: !item.isActive,
                                  })
                                }
                              >
                                {item.isActive ? 'Disable' : 'Enable'}
                              </button>
                            )}
                          </>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}

export default function Accounting() {
  const [tab, setTab] = useState(TABS[0]);

  return (
    <div className="space-y-6">
      <div className="overflow-hidden rounded-3xl bg-slate-950 p-5 text-white shadow-sm sm:p-7 print:hidden">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
          <div>
            <p className="text-xs font-semibold text-sky-300">
              Financial management
            </p>
            <h1 className="mt-2 text-2xl font-bold tracking-tight sm:text-3xl">
              Accounting Centre
            </h1>
            <p className="mt-2 max-w-2xl text-sm leading-6 text-slate-300">
              Review your financial position, understand business performance
              and manage your accounting structure.
            </p>
          </div>
          <div className="rounded-2xl border border-white/10 bg-white/5 px-4 py-3">
            <p className="text-xs text-slate-400">Accounting workspace</p>
            <p className="mt-1 font-semibold">Reports & accounts</p>
          </div>
        </div>

        <div className="mt-6 flex gap-2 overflow-x-auto pb-1">
          {TABS.map((item) => (
            <button
              key={item}
              onClick={() => setTab(item)}
              className={`shrink-0 rounded-xl px-4 py-2.5 text-sm font-semibold transition ${
                tab === item
                  ? 'bg-white text-slate-950'
                  : 'border border-white/15 text-slate-300 hover:bg-white/10'
              }`}
            >
              {item}
            </button>
          ))}
        </div>
      </div>

      <CheckBooks />

      <div className="hidden print:block">
        <h1 className="text-2xl font-bold">UNIO — {tab}</h1>
      </div>

      {tab === 'Chart of Accounts' ? (
        <ChartOfAccounts />
      ) : (
        <Report key={tab} tab={tab} />
      )}
    </div>
  );
}
