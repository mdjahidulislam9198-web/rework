
import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { ApiError, call } from '../api/client';
import { ask, downloadCsv } from '../lib/ui';
import { bdt, parseBdt } from '../lib/money';

type ExpenseCategory = {
  categoryId: string;
  name: string;
  accountCode?: string;
  isActive: boolean;
};

type PaymentMethod = {
  code: string;
  label: string;
};

type Account = {
  code: string;
  name: string;
  type: string;
  isActive: boolean;
};

type ExpenseRow = {
  expenseId: string;
  txnId: string;
  date: string;
  category: string;
  description: string;
  method: string;
  reference?: string;
  amount: number;
  status: string;
  journalId?: string;
  createdBy?: string;
};

type ExpenseData = {
  total: number;
  count: number;
  rows: ExpenseRow[];
};

const inputClass =
  'mt-1 block w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-800 outline-none transition placeholder:text-slate-400 focus:border-indigo-400 focus:ring-2 focus:ring-indigo-100';

const primaryButton =
  'inline-flex items-center justify-center rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-50';

const secondaryButton =
  'inline-flex items-center justify-center rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 transition hover:bg-slate-50';

const blank = {
  date: '',
  categoryId: '',
  amount: '',
  method: 'CASH',
  reference: '',
  description: '',
};

const initialCategory = {
  name: '',
  accountCode: '5200',
};

function money(value: number | undefined) {
  return bdt(Number(value || 0));
}

function dateLabel(value: string) {
  if (!value) return '—';
  const date = new Date(value + 'T00:00:00');
  return Number.isNaN(date.getTime())
    ? value
    : date.toLocaleDateString('en-GB', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
      });
}

function Status({ value }: { value: string }) {
  const reversed = value === 'REVERSED';

  return (
    <span
      className={
        'inline-flex items-center rounded-full px-2.5 py-1 text-xs font-semibold ' +
        (reversed
          ? 'bg-slate-100 text-slate-500'
          : 'bg-emerald-50 text-emerald-700')
      }
    >
      <span
        className={
          'mr-1.5 h-1.5 w-1.5 rounded-full ' +
          (reversed ? 'bg-slate-400' : 'bg-emerald-500')
        }
      />
      {value === 'POSTED' ? 'Posted' : value}
    </span>
  );
}

function SummaryCard({
  label,
  value,
  detail,
  icon,
}: {
  label: string;
  value: string;
  detail: string;
  icon: string;
}) {
  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-sm font-medium text-slate-500">{label}</p>
          <p className="mt-2 text-2xl font-bold tracking-tight text-slate-900">
            {value}
          </p>
          <p className="mt-1 text-xs text-slate-400">{detail}</p>
        </div>
        <div className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-indigo-50 text-lg text-indigo-600">
          {icon}
        </div>
      </div>
    </div>
  );
}

export default function Expenses() {
  const [cats, setCats] = useState<ExpenseCategory[]>([]);
  const [methods, setMethods] = useState<PaymentMethod[]>([]);
  const [accounts, setAccounts] = useState<Account[]>([]);

  const [form, setForm] = useState(blank);
  const [categoryForm, setCategoryForm] = useState(initialCategory);

  const [filter, setFilter] = useState({
    from: '',
    to: '',
    categoryId: '',
    search: '',
  });

  const [data, setData] = useState<ExpenseData | null>(null);
  const [selected, setSelected] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [categorySaving, setCategorySaving] = useState(false);
  const [showCategoryForm, setShowCategoryForm] = useState(false);

  const requestKey = useRef(crypto.randomUUID());
  const listRequestRef = useRef(0);

  // A changed expense form represents a new user action.
  // A retry without changing the form reuses the same request key.
  useEffect(() => {
    requestKey.current = crypto.randomUUID();
  }, [form]);

  function fail(reason: unknown) {
    setError(
      reason instanceof Error
        ? reason.message
        : 'Something went wrong. Please try again.'
    );
  }

  async function loadCategories() {
    try {
      const result = await call<ExpenseCategory[]>('listExpenseCategories');
      setCats(result || []);
    } catch (reason) {
      fail(reason);
    }
  }

  async function loadExpenses() {
    const requestId = ++listRequestRef.current;
    setLoading(true);
    try {
      const result = await call<ExpenseData>('listExpenses', {
        from: filter.from || undefined,
        to: filter.to || undefined,
        categoryId: filter.categoryId || undefined,
        search: filter.search.trim(),
      });

      if (requestId !== listRequestRef.current) return;
      setData({
        total: Number(result?.total || 0),
        count: Number(result?.count || 0),
        rows: Array.isArray(result?.rows) ? result.rows : [],
      });
    } catch (reason) {
      if (requestId === listRequestRef.current) fail(reason);
    } finally {
      if (requestId === listRequestRef.current) setLoading(false);
    }
  }

  useEffect(() => {
    loadCategories();

    call<PaymentMethod[]>('listPaymentMethods')
      .then(result => setMethods(result || []))
      .catch(fail);

    call<Account[]>('listAccounts')
      .then(result => setAccounts(result || []))
      .catch(fail);
  }, []);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      loadExpenses();
    }, 300);

    return () => {
      window.clearTimeout(timer);
      listRequestRef.current += 1;
    };
  }, [filter]);

  const rows = data?.rows || [];

  const postedRows = useMemo(
    () => rows.filter(row => row.status === 'POSTED'),
    [rows]
  );

  const categoryTotals = useMemo(() => {
    const totals = new Map<string, number>();

    for (const row of postedRows) {
      totals.set(
        row.category,
        (totals.get(row.category) || 0) + Number(row.amount || 0)
      );
    }

    return Array.from(totals.entries())
      .map(([name, amount]) => ({ name, amount }))
      .sort((a, b) => b.amount - a.amount)
      .slice(0, 4);
  }, [postedRows]);

  const averageExpense =
    postedRows.length > 0
      ? postedRows.reduce((sum, row) => sum + Number(row.amount || 0), 0) /
        postedRows.length
      : 0;

  const selectedExpense = rows.find(row => row.expenseId === selected);

  function updateForm(key: keyof typeof blank, value: string) {
    setForm(current => ({ ...current, [key]: value }));
  }

  function updateFilter(
    key: keyof typeof filter,
    value: string
  ) {
    setFilter(current => ({ ...current, [key]: value }));
  }

  async function saveExpense(event: FormEvent) {
    event.preventDefault();
    setError('');

    const amount = parseBdt(form.amount);

    if (!amount || amount <= 0) {
      setError('Enter an amount above zero, with up to 2 decimal places.');
      return;
    }

    if (!form.categoryId) {
      setError('Please choose an expense category.');
      return;
    }

    if (form.description.trim().length < 3) {
      setError('Please enter a description of at least 3 characters.');
      return;
    }

    setSaving(true);

    try {
      await call(
        'createExpense',
        {
          ...form,
          description: form.description.trim(),
          reference: form.reference.trim(),
          date: form.date || undefined,
          amount,
        },
        requestKey.current
      );

      setForm(blank);
      setSelected('');
      await loadExpenses();
    } catch (reason) {
      const message =
        reason instanceof Error ? reason.message : 'Unable to save expense.';

      setError(
        message +
          (reason instanceof ApiError && reason.code === 'NETWORK'
            ? ' You can press Save again to retry safely.'
            : '')
      );
    } finally {
      setSaving(false);
    }
  }

  async function addCategory(event: FormEvent) {
    event.preventDefault();
    setError('');

    if (!categoryForm.name.trim()) {
      setError('Enter a category name.');
      return;
    }

    setCategorySaving(true);

    try {
      await call('createExpenseCategory', {
        name: categoryForm.name.trim(),
        accountCode: categoryForm.accountCode,
      });

      setCategoryForm(initialCategory);
      setShowCategoryForm(false);
      await loadCategories();
    } catch (reason) {
      fail(reason);
    } finally {
      setCategorySaving(false);
    }
  }

  async function reverseExpense(txnId: string) {
    const reason = await ask(
      'Reason for reversing this expense (required):'
    );

    if (!reason) return;

    setError('');

    try {
      await call('reverseDocument', { txnId, reason });
      setSelected('');
      await loadExpenses();
    } catch (problem) {
      fail(problem);
    }
  }

  function exportCsv() {
    if (!data) return;

    downloadCsv('expenses.csv', [
      [
        'ID',
        'Date',
        'Category',
        'Description',
        'Method',
        'Reference',
        'Amount',
        'Status',
      ],
      ...rows.map(row => [
        row.expenseId,
        row.date,
        row.category,
        row.description,
        row.method,
        row.reference || '',
        Number(row.amount || 0) / 100,
        row.status,
      ]),
    ]);
  }

  function clearFilters() {
    setFilter({
      from: '',
      to: '',
      categoryId: '',
      search: '',
    });
  }

  return (
    <div className="space-y-6 pb-8">
      {/* Page heading */}
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-widest text-indigo-600">
            <span className="h-2 w-2 rounded-full bg-indigo-500" />
            Finance management
          </div>

          <h1 className="mt-2 text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
            Expenses
          </h1>

          <p className="mt-1 text-sm text-slate-500">
            Record business spending and keep track of where your money goes.
          </p>
        </div>

        <button
          type="button"
          className={secondaryButton}
          onClick={() => {
            setError('');
            loadExpenses();
            loadCategories();
          }}
        >
          ↻ Refresh data
        </button>
      </div>

      {/* Error message */}
      {error && (
        <div
          role="alert"
          className="flex items-start justify-between gap-3 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700"
        >
          <span>{error}</span>
          <button
            type="button"
            className="shrink-0 font-bold"
            onClick={() => setError('')}
            aria-label="Dismiss error"
          >
            ×
          </button>
        </div>
      )}

      {/* Summary */}
      <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <SummaryCard
          label="Total expenses"
          value={money(data?.total)}
          detail="Posted expenses in current results"
          icon="৳"
        />

        <SummaryCard
          label="Transactions"
          value={String(data?.count ?? '—')}
          detail="Matching expense records"
          icon="▤"
        />

        <SummaryCard
          label="Average expense"
          value={money(averageExpense)}
          detail="Based on posted records shown"
          icon="↗"
        />

        <SummaryCard
          label="Active categories"
          value={String(cats.filter(category => category.isActive).length)}
          detail="Available for new expenses"
          icon="▦"
        />
      </section>

      {/* Main content */}
      <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1.5fr)_minmax(320px,0.85fr)]">
        {/* Expense form */}
        <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
          <div className="border-b border-slate-100 px-5 py-4">
            <div className="flex items-center justify-between gap-3">
              <div>
                <h2 className="font-bold text-slate-900">
                  Record an expense
                </h2>
                <p className="mt-1 text-xs text-slate-500">
                  Add a new business expense.
                </p>
              </div>

              <span className="rounded-lg bg-indigo-50 px-3 py-1.5 text-xs font-semibold text-indigo-700">
                New entry
              </span>
            </div>
          </div>

          <form onSubmit={saveExpense} className="space-y-4 p-5">
            <div className="grid gap-4 sm:grid-cols-2">
              <label className="block text-sm font-medium text-slate-700">
                Expense date
                <input
                  type="date"
                  className={inputClass}
                  value={form.date}
                  onChange={event =>
                    updateForm('date', event.target.value)
                  }
                />
                <span className="mt-1 block text-xs font-normal text-slate-400">
                  Leave blank to use today.
                </span>
              </label>

              <label className="block text-sm font-medium text-slate-700">
                Category <span className="text-red-500">*</span>
                <select
                  className={inputClass}
                  value={form.categoryId}
                  onChange={event =>
                    updateForm('categoryId', event.target.value)
                  }
                  required
                >
                  <option value="">Choose a category</option>
                  {cats
                    .filter(category => category.isActive)
                    .map(category => (
                      <option
                        key={category.categoryId}
                        value={category.categoryId}
                      >
                        {category.name}
                      </option>
                    ))}
                </select>
              </label>
            </div>

            <label className="block text-sm font-medium text-slate-700">
              Amount (৳) <span className="text-red-500">*</span>
              <div className="relative mt-1">
                <span className="absolute left-3 top-1/2 -translate-y-1/2 font-semibold text-slate-400">
                  ৳
                </span>
                <input
                  className="block w-full rounded-xl border border-slate-200 bg-white py-3 pl-9 pr-3 text-lg font-semibold text-slate-900 outline-none transition placeholder:text-slate-300 focus:border-indigo-400 focus:ring-2 focus:ring-indigo-100"
                  inputMode="decimal"
                  placeholder="0.00"
                  value={form.amount}
                  onChange={event =>
                    updateForm('amount', event.target.value)
                  }
                  required
                />
              </div>
            </label>

            <div className="grid gap-4 sm:grid-cols-2">
              <label className="block text-sm font-medium text-slate-700">
                Paid by
                <select
                  className={inputClass}
                  value={form.method}
                  onChange={event =>
                    updateForm('method', event.target.value)
                  }
                >
                  {methods.map(method => (
                    <option key={method.code} value={method.code}>
                      {method.label}
                    </option>
                  ))}
                </select>
              </label>

              <label className="block text-sm font-medium text-slate-700">
                Reference
                <input
                  className={inputClass}
                  placeholder="Receipt or transaction reference"
                  value={form.reference}
                  onChange={event =>
                    updateForm('reference', event.target.value)
                  }
                />
              </label>
            </div>

            <label className="block text-sm font-medium text-slate-700">
              Description <span className="text-red-500">*</span>
              <textarea
                className={inputClass + ' min-h-24 resize-y'}
                placeholder="What was this expense for?"
                value={form.description}
                onChange={event =>
                  updateForm('description', event.target.value)
                }
                minLength={3}
                required
              />
            </label>

            <div className="flex flex-col-reverse gap-2 border-t border-slate-100 pt-4 sm:flex-row sm:justify-between">
              <button
                type="button"
                className={secondaryButton}
                onClick={() => {
                  setForm(blank);
                  setError('');
                }}
              >
                Clear form
              </button>

              <button
                type="submit"
                className={primaryButton}
                disabled={saving}
              >
                {saving ? 'Saving expense…' : '＋ Save expense'}
              </button>
            </div>
          </form>
        </section>

        {/* Category overview */}
        <section className="space-y-4">
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <div className="flex items-center justify-between gap-3">
              <div>
                <h2 className="font-bold text-slate-900">
                  Spending by category
                </h2>
                <p className="mt-1 text-xs text-slate-500">
                  Based on posted records in the current results.
                </p>
              </div>
              <span className="grid h-9 w-9 place-items-center rounded-xl bg-amber-50 text-lg text-amber-600">
                ◉
              </span>
            </div>

            {categoryTotals.length ? (
              <div className="mt-5 space-y-4">
                {categoryTotals.map((item, index) => {
                  const percentage =
                    data?.total > 0
                      ? Math.min(100, (item.amount / data.total) * 100)
                      : 0;

                  return (
                    <div key={item.name}>
                      <div className="mb-1.5 flex items-center justify-between gap-3 text-sm">
                        <span className="font-medium text-slate-700">
                          {item.name}
                        </span>
                        <span className="font-semibold text-slate-900">
                          {money(item.amount)}
                        </span>
                      </div>

                      <div className="h-2 overflow-hidden rounded-full bg-slate-100">
                        <div
                          className="h-full rounded-full bg-indigo-500"
                          style={{
                            width: percentage + '%',
                            opacity: 1 - index * 0.12,
                          }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            ) : (
              <div className="mt-5 rounded-xl bg-slate-50 px-4 py-8 text-center">
                <p className="text-sm font-medium text-slate-600">
                  No category data yet
                </p>
                <p className="mt-1 text-xs text-slate-400">
                  Posted expenses will appear here.
                </p>
              </div>
            )}
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <div className="flex items-center justify-between gap-3">
              <div>
                <h2 className="font-bold text-slate-900">
                  Expense categories
                </h2>
                <p className="mt-1 text-xs text-slate-500">
                  Manage the categories used when recording expenses.
                </p>
              </div>
              <span className="rounded-lg bg-slate-100 px-2.5 py-1 text-xs font-semibold text-slate-600">
                {cats.length} total
              </span>
            </div>

            <div className="mt-4 flex flex-wrap gap-2">
              {cats
                .filter(category => category.isActive)
                .slice(0, 6)
                .map(category => (
                  <span
                    key={category.categoryId}
                    className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-medium text-slate-600"
                  >
                    {category.name}
                  </span>
                ))}
              {!cats.some(category => category.isActive) && (
                <p className="text-sm text-slate-400">
                  No active categories.
                </p>
              )}
            </div>

            <button
              type="button"
              className="mt-4 w-full rounded-xl border border-dashed border-indigo-300 bg-indigo-50/50 px-4 py-3 text-sm font-semibold text-indigo-700 transition hover:bg-indigo-50"
              onClick={() => setShowCategoryForm(value => !value)}
            >
              {showCategoryForm ? '− Close category form' : '＋ Add expense category'}
            </button>

            {showCategoryForm && (
              <form onSubmit={addCategory} className="mt-4 space-y-3">
                <label className="block text-sm font-medium text-slate-700">
                  Category name
                  <input
                    className={inputClass}
                    placeholder="e.g. Office supplies"
                    value={categoryForm.name}
                    onChange={event =>
                      setCategoryForm(current => ({
                        ...current,
                        name: event.target.value,
                      }))
                    }
                    required
                  />
                </label>

                <label className="block text-sm font-medium text-slate-700">
                  Expense account
                  <select
                    className={inputClass}
                    value={categoryForm.accountCode}
                    onChange={event =>
                      setCategoryForm(current => ({
                        ...current,
                        accountCode: event.target.value,
                      }))
                    }
                  >
                    {accounts
                      .filter(
                        account =>
                          account.type === 'EXPENSE' &&
                          account.isActive &&
                          account.code !== '5100' &&
                          account.code !== '5300'
                      )
                      .map(account => (
                        <option key={account.code} value={account.code}>
                          {account.code} — {account.name}
                        </option>
                      ))}
                  </select>
                </label>

                <button
                  type="submit"
                  className={primaryButton + ' w-full'}
                  disabled={categorySaving}
                >
                  {categorySaving ? 'Adding…' : 'Save category'}
                </button>
              </form>
            )}
          </div>
        </section>
      </div>

      {/* Expense history */}
      <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        <div className="flex flex-col justify-between gap-3 border-b border-slate-100 px-5 py-4 sm:flex-row sm:items-center">
          <div>
            <h2 className="font-bold text-slate-900">Expense history</h2>
            <p className="mt-1 text-xs text-slate-500">
              Search, review and export recorded expenses.
            </p>
          </div>

          <button
            type="button"
            className={secondaryButton}
            onClick={exportCsv}
            disabled={!data || rows.length === 0}
          >
            ↓ Export CSV
          </button>
        </div>

        {/* Filters */}
        <div className="grid gap-3 border-b border-slate-100 bg-slate-50/70 p-4 sm:grid-cols-2 xl:grid-cols-5">
          <label className="block text-xs font-semibold text-slate-500">
            From date
            <input
              type="date"
              className={inputClass}
              value={filter.from}
              onChange={event =>
                updateFilter('from', event.target.value)
              }
            />
          </label>

          <label className="block text-xs font-semibold text-slate-500">
            To date
            <input
              type="date"
              className={inputClass}
              value={filter.to}
              onChange={event =>
                updateFilter('to', event.target.value)
              }
            />
          </label>

          <label className="block text-xs font-semibold text-slate-500">
            Category
            <select
              className={inputClass}
              value={filter.categoryId}
              onChange={event =>
                updateFilter('categoryId', event.target.value)
              }
            >
              <option value="">All categories</option>
              {cats.map(category => (
                <option
                  key={category.categoryId}
                  value={category.categoryId}
                >
                  {category.name}
                </option>
              ))}
            </select>
          </label>

          <label className="block text-xs font-semibold text-slate-500 sm:col-span-2">
            Search expenses
            <input
              className={inputClass}
              placeholder="Search description, reference..."
              value={filter.search}
              onChange={event =>
                updateFilter('search', event.target.value)
              }
            />
          </label>

          <div className="flex items-end xl:col-span-5">
            <button
              type="button"
              className="text-xs font-semibold text-indigo-600 hover:text-indigo-800"
              onClick={clearFilters}
            >
              Clear all filters
            </button>
          </div>
        </div>

        {/* Selected expense details */}
        {selectedExpense && (
          <div className="border-b border-indigo-100 bg-indigo-50/50 px-5 py-4">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <p className="text-xs font-semibold uppercase tracking-wider text-indigo-600">
                  Selected expense
                </p>
                <p className="mt-1 font-semibold text-slate-900">
                  {selectedExpense.description}
                </p>
                <p className="mt-1 text-xs text-slate-500">
                  ID: {selectedExpense.expenseId}
                  {selectedExpense.journalId &&
                    ' · Journal: ' + selectedExpense.journalId}
                  {selectedExpense.createdBy &&
                    ' · Created by: ' + selectedExpense.createdBy}
                </p>
              </div>

              <button
                type="button"
                className="text-sm font-semibold text-slate-500 hover:text-slate-800"
                onClick={() => setSelected('')}
              >
                Close ×
              </button>
            </div>

            <div className="mt-3 grid gap-3 text-sm sm:grid-cols-3">
              <div>
                <span className="text-xs text-slate-500">Payment method</span>
                <p className="font-medium text-slate-800">
                  {selectedExpense.method}
                </p>
              </div>
              <div>
                <span className="text-xs text-slate-500">Reference</span>
                <p className="font-medium text-slate-800">
                  {selectedExpense.reference || '—'}
                </p>
              </div>
              <div>
                <span className="text-xs text-slate-500">Amount</span>
                <p className="font-semibold text-slate-900">
                  {money(selectedExpense.amount)}
                </p>
              </div>
            </div>
          </div>
        )}

        {/* Table */}
        {loading && !data ? (
          <div className="px-5 py-12 text-center text-sm text-slate-500">
            Loading expenses…
          </div>
        ) : !data ? (
          <div className="px-5 py-12 text-center text-sm text-slate-500">
            Expense records could not be loaded.
            <button
              type="button"
              className="ml-2 font-semibold text-indigo-600"
              onClick={loadExpenses}
            >
              Try again
            </button>
          </div>
        ) : rows.length === 0 ? (
          <div className="px-5 py-14 text-center">
            <div className="mx-auto grid h-12 w-12 place-items-center rounded-2xl bg-slate-100 text-xl text-slate-500">
              ▤
            </div>
            <p className="mt-3 font-semibold text-slate-800">
              No expenses found
            </p>
            <p className="mt-1 text-sm text-slate-500">
              Try changing your filters or record a new expense.
            </p>
          </div>
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[760px] text-left text-sm">
                <thead className="bg-slate-50 text-xs uppercase tracking-wider text-slate-500">
                  <tr>
                    <th className="px-5 py-3 font-semibold">Date</th>
                    <th className="px-5 py-3 font-semibold">Expense</th>
                    <th className="px-5 py-3 font-semibold">Category</th>
                    <th className="px-5 py-3 text-right font-semibold">
                      Amount
                    </th>
                    <th className="px-5 py-3 font-semibold">Status</th>
                    <th className="px-5 py-3 text-right font-semibold">
                      Actions
                    </th>
                  </tr>
                </thead>

                <tbody className="divide-y divide-slate-100">
                  {rows.map(row => (
                    <tr
                      key={row.expenseId}
                      className={
                        'transition hover:bg-slate-50/80 ' +
                        (selected === row.expenseId ? 'bg-indigo-50/40' : '')
                      }
                    >
                      <td className="whitespace-nowrap px-5 py-4 text-slate-500">
                        {dateLabel(row.date)}
                      </td>

                      <td className="max-w-xs px-5 py-4">
                        <p className="truncate font-semibold text-slate-800">
                          {row.description}
                        </p>
                        <p className="mt-1 text-xs text-slate-400">
                          {row.method}
                          {row.reference ? ' · Ref ' + row.reference : ''}
                        </p>
                      </td>

                      <td className="px-5 py-4">
                        <span className="rounded-lg bg-slate-100 px-2.5 py-1.5 text-xs font-medium text-slate-600">
                          {row.category}
                        </span>
                      </td>

                      <td className="whitespace-nowrap px-5 py-4 text-right font-bold text-slate-900">
                        {money(row.amount)}
                      </td>

                      <td className="px-5 py-4">
                        <Status value={row.status} />
                      </td>

                      <td className="whitespace-nowrap px-5 py-4 text-right">
                        <button
                          type="button"
                          className="rounded-lg px-2 py-1.5 text-xs font-semibold text-indigo-600 hover:bg-indigo-50"
                          onClick={() =>
                            setSelected(
                              selected === row.expenseId ? '' : row.expenseId
                            )
                          }
                        >
                          Details
                        </button>

                        {row.status === 'POSTED' && (
                          <button
                            type="button"
                            className="ml-1 rounded-lg px-2 py-1.5 text-xs font-semibold text-red-600 hover:bg-red-50"
                            onClick={() => reverseExpense(row.txnId)}
                          >
                            Reverse
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="flex flex-col justify-between gap-2 border-t border-slate-100 px-5 py-3 text-xs text-slate-500 sm:flex-row sm:items-center">
              <span>
                Showing {rows.length} of {data.count} matching expenses
              </span>
              <span>
                Total: <strong className="text-slate-800">{money(data.total)}</strong>
              </span>
            </div>
          </>
        )}
      </section>
    </div>
  );
}
