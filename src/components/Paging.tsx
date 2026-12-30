// Sortable column heading and page buttons shared by the long lists.
export type Sort = { sort: string; dir: 'asc' | 'desc' };
export const PAGE_SIZE = 50;

export function SortTh({ label, k, sort, onSort, right }: { label: string; k: string; sort: Sort; onSort: (s: Sort) => void; right?: boolean }) {
  const on = sort.sort === k;
  return (
    <th className={'p-2 ' + (right ? 'text-right' : '')} aria-sort={on ? (sort.dir === 'asc' ? 'ascending' : 'descending') : 'none'}>
      <button type="button" className="font-semibold" onClick={() => onSort({ sort: k, dir: on && sort.dir === 'desc' ? 'asc' : 'desc' })}>
        {label} {on ? (sort.dir === 'asc' ? '↑' : '↓') : '↕'}
      </button>
    </th>
  );
}

export function Pager({ page, pages, total, onPage }: { page: number; pages: number; total: number; onPage: (n: number) => void }) {
  const btn = 'rounded-lg border border-slate-200 bg-white px-3 py-1.5 disabled:opacity-40';
  return (
    <div className="flex flex-wrap items-center justify-between gap-2 py-2 text-sm text-slate-600">
      <span>{total} record{total === 1 ? '' : 's'} · page {page} of {pages}</span>
      <span className="flex gap-2">
        <button type="button" className={btn} disabled={page <= 1} onClick={() => onPage(page - 1)}>Previous</button>
        <button type="button" className={btn} disabled={page >= pages} onClick={() => onPage(page + 1)}>Next</button>
      </span>
    </div>
  );
}

// Orders the loaded rows in the browser too, so sorting works even with an older server.
export function sortLocal<T>(rows: T[], s: Sort, keys: Record<string, (r: any) => string | number>): T[] {
  const get = keys[s.sort];
  if (!get) return rows;
  const dir = s.dir === 'asc' ? 1 : -1;
  return [...rows].sort((a, b) => { const x = get(a), y = get(b); return x < y ? -dir : x > y ? dir : 0; });
}
