
import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { call } from '../api/client';

// ---------------------------------------------------------
// TYPES AND CONFIGURATION
// ---------------------------------------------------------

type Hit = {
  to: string;
  text: string;
  kind: 'Product' | 'Customer' | 'Invoice';
};

const BADGE: Record<Hit['kind'], string> = {
  Product: 'bg-sky-100 text-sky-800',
  Customer: 'bg-emerald-100 text-emerald-800',
  Invoice: 'bg-amber-100 text-amber-800',
};

// ---------------------------------------------------------
// GLOBAL SEARCH
// ---------------------------------------------------------

export default function TopTools() {
  const [q, setQ] = useState('');
  const [all, setAll] = useState<Hit[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [focus, setFocus] = useState(false);
  const [pick, setPick] = useState(0);

  const loadingRef = useRef(false);
  const input = useRef<HTMLInputElement>(null);
  const nav = useNavigate();

  // -------------------------------------------------------
  // LOAD SEARCH DATA
  // -------------------------------------------------------

  const load = () => {
    if (loadingRef.current) return;

    loadingRef.current = true;
    setFailed(false);

    Promise.all([
      call<any[]>('listProducts', {}),
      call<any[]>('listCustomers', {}),
      call<any[]>('listSales', {}),
    ])
      .then(([products, customers, sales]) => {
        const results: Hit[] = [
          ...products.map(
            (x): Hit => ({
              kind: 'Product',
              text: `${x.name ?? 'Unnamed product'} · ${x.sku ?? ''}`,
              to:
                '/inventory?q=' +
                encodeURIComponent(x.sku ?? ''),
            })
          ),

          ...customers.map(
            (x): Hit => ({
              kind: 'Customer',
              text: `${x.name ?? 'Unnamed customer'} ${x.phone ?? ''}`.trim(),
              to:
                '/customers?id=' +
                encodeURIComponent(x.customerId ?? ''),
            })
          ),

          ...sales.map(
            (x): Hit => ({
              kind: 'Invoice',
              text: `${x.invoiceNo ?? 'Invoice'} · ${x.customerName ?? ''}`,
              to:
                '/sales?q=' +
                encodeURIComponent(x.invoiceNo ?? ''),
            })
          ),
        ];

        setAll(results);
      })
      .catch(() => {
        setFailed(true);
        setAll([]);
      })
      .finally(() => {
        loadingRef.current = false;
      });
  };

  // -------------------------------------------------------
  // KEYBOARD SHORTCUT
  // -------------------------------------------------------

  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;

      const isTyping =
        target &&
        (
          /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName) ||
          target.isContentEditable
        );

      if (e.key === '/' && !isTyping) {
        e.preventDefault();
        input.current?.focus();
      }
    };

    document.addEventListener('keydown', key);

    return () => {
      document.removeEventListener('keydown', key);
    };
  }, []);

  // -------------------------------------------------------
  // SEARCH RESULTS
  // -------------------------------------------------------

  const term = q.trim().toLowerCase();

  const hits = term
    ? (all ?? [])
        .filter(hit =>
          hit.text.toLowerCase().includes(term)
        )
        .slice(0, 8)
    : [];

  const dropdownOpen = focus && Boolean(term);

  // -------------------------------------------------------
  // ACTIONS
  // -------------------------------------------------------

  const done = () => {
    setQ('');
    setPick(0);
    setFocus(false);
    input.current?.blur();
  };

  const handleKeyDown = (
    e: React.KeyboardEvent<HTMLInputElement>
  ) => {
    if (e.key === 'Escape') {
      done();
      return;
    }

    if (e.key === 'ArrowDown' && hits.length > 0) {
      e.preventDefault();
      setPick(current =>
        Math.min(current + 1, hits.length - 1)
      );
      return;
    }

    if (e.key === 'ArrowUp' && hits.length > 0) {
      e.preventDefault();
      setPick(current =>
        Math.max(current - 1, 0)
      );
      return;
    }

    if (e.key === 'Enter' && hits[pick]) {
      e.preventDefault();
      nav(hits[pick].to);
      done();
    }
  };

  // -------------------------------------------------------
  // UI
  // -------------------------------------------------------

  return (
    <div className="relative w-full max-w-xl">
      {/* SEARCH FIELD */}

      <div className="relative">
        <input
          ref={input}
          type="search"
          role="combobox"
          aria-label="Search products, customers and invoices"
          aria-expanded={dropdownOpen}
          aria-controls="unio-global-search-results"
          aria-autocomplete="list"
          aria-activedescendant={
            dropdownOpen && hits[pick]
              ? `unio-search-result-${pick}`
              : undefined
          }
          autoComplete="off"
          placeholder="Search products, customers, invoices…"
          className="
            peer w-full rounded-xl
            border border-white/10
            bg-white/10
            py-2.5 pl-10 pr-10
            text-sm text-white
            placeholder:text-sky-100/80
            transition-all
            hover:bg-white/15
            focus:border-white/30
            focus:bg-white
            focus:text-slate-900
            focus:placeholder:text-slate-400
            focus:outline-none
            focus:ring-2
            focus:ring-sky-300/70
          "
          value={q}
          onFocus={() => {
            setFocus(true);
            load();
          }}
          onBlur={() => setFocus(false)}
          onChange={e => {
            setQ(e.target.value);
            setPick(0);
          }}
          onKeyDown={handleKeyDown}
        />

        {/* SEARCH ICON */}

        <svg
          aria-hidden="true"
          viewBox="0 0 24 24"
          className="
            pointer-events-none absolute left-3
            top-1/2 h-4 w-4 -translate-y-1/2
            text-sky-100
            peer-focus:text-slate-400
          "
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
        >
          <circle cx="11" cy="11" r="7" />
          <path d="M20 20l-3.5-3.5" />
        </svg>

        {/* KEYBOARD SHORTCUT */}

        {!q && (
          <kbd
            aria-hidden="true"
            className="
              pointer-events-none absolute right-3
              top-1/2 hidden -translate-y-1/2
              rounded-md border border-white/30
              px-1.5 py-0.5
              text-xs text-sky-100
              sm:block
              peer-focus:hidden
            "
          >
            /
          </kbd>
        )}

        {/* CLEAR SEARCH */}

        {q && (
          <button
            type="button"
            aria-label="Clear search"
            title="Clear search"
            onMouseDown={e => e.preventDefault()}
            onClick={() => {
              setQ('');
              setPick(0);
              input.current?.focus();
            }}
            className="
              absolute right-2 top-1/2
              grid h-7 w-7 -translate-y-1/2
              place-items-center rounded-md
              text-slate-400 transition-colors
              hover:bg-slate-100 hover:text-slate-700
              focus-visible:outline
              focus-visible:outline-2
              focus-visible:outline-sky-600
            "
          >
            <svg
              aria-hidden="true"
              viewBox="0 0 24 24"
              className="h-4 w-4"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
            >
              <path d="m18 6-12 12M6 6l12 12" />
            </svg>
          </button>
        )}
      </div>

      {/* SEARCH RESULTS */}

      {dropdownOpen && (
        <div
          id="unio-global-search-results"
          role="listbox"
          aria-label="Search results"
          className="
            absolute inset-x-0 top-full z-50
            mt-2 max-h-[min(420px,70vh)]
            overflow-y-auto
            rounded-xl border border-slate-200
            bg-white py-2 text-slate-800
            shadow-xl shadow-slate-900/15
          "
          onMouseDown={e => e.preventDefault()}
        >
          {/* RESULT HEADER */}

          <div className="flex items-center justify-between border-b border-slate-100 px-3 pb-2">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-400">
              Search results
            </span>

            {all && (
              <span className="text-xs text-slate-400">
                {hits.length} {hits.length === 1 ? 'match' : 'matches'}
              </span>
            )}
          </div>

          {/* MATCHES */}

          {hits.map((hit, index) => (
            <Link
              id={`unio-search-result-${index}`}
              key={hit.kind + hit.to}
              to={hit.to}
              role="option"
              aria-selected={index === pick}
              onClick={done}
              onMouseEnter={() => setPick(index)}
              className={
                'flex items-center justify-between gap-3 px-3 py-3 text-sm transition-colors ' +
                (
                  index === pick
                    ? 'bg-sky-50'
                    : 'hover:bg-slate-50'
                )
              }
            >
              <span className="flex min-w-0 items-center gap-2.5">
                <span
                  aria-hidden="true"
                  className="
                    grid h-8 w-8 shrink-0
                    place-items-center rounded-lg
                    bg-slate-100 text-slate-500
                  "
                >
                  {hit.kind === 'Product' && (
                    <svg
                      viewBox="0 0 24 24"
                      className="h-4 w-4"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="1.8"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    >
                      <path d="M4 7.5 12 3l8 4.5v9L12 21l-8-4.5z" />
                      <path d="m4.5 7.5 7.5 4 7.5-4M12 12v9M8 5.2l8 4.5" />
                    </svg>
                  )}

                  {hit.kind === 'Customer' && (
                    <svg
                      viewBox="0 0 24 24"
                      className="h-4 w-4"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="1.8"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    >
                      <circle cx="12" cy="8" r="4" />
                      <path d="M4 21a8 8 0 0 1 16 0" />
                    </svg>
                  )}

                  {hit.kind === 'Invoice' && (
                    <svg
                      viewBox="0 0 24 24"
                      className="h-4 w-4"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="1.8"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    >
                      <path d="M6 3h12v18l-3-2-3 2-3-2-3 2z" />
                      <path d="M9 8h6M9 12h6M9 16h3" />
                    </svg>
                  )}
                </span>

                <span className="min-w-0 truncate font-medium text-slate-700">
                  {hit.text}
                </span>
              </span>

              <span
                className={
                  'shrink-0 rounded-full px-2.5 py-1 text-[11px] font-semibold ' +
                  BADGE[hit.kind]
                }
              >
                {hit.kind}
              </span>
            </Link>
          ))}

          {/* EMPTY / LOADING / ERROR STATES */}

          {!hits.length && (
            <div className="px-4 py-6 text-center">
              {failed ? (
                <>
                  <p className="text-sm font-medium text-slate-700">
                    Search is unavailable
                  </p>

                  <p className="mt-1 text-xs text-slate-500">
                    Check your connection and try again.
                  </p>

                  <button
                    type="button"
                    onClick={load}
                    className="
                      mt-3 rounded-lg border
                      border-slate-200 bg-white
                      px-3 py-2 text-xs font-semibold
                      text-slate-700
                      hover:bg-slate-50
                    "
                  >
                    Try again
                  </button>
                </>
              ) : all ? (
                <>
                  <p className="text-sm font-medium text-slate-700">
                    No matches found
                  </p>

                  <p className="mt-1 text-xs text-slate-500">
                    Try another product, customer or invoice.
                  </p>
                </>
              ) : (
                <div
                  className="flex items-center justify-center gap-2 text-sm text-slate-500"
                  role="status"
                  aria-live="polite"
                >
                  <span
                    aria-hidden="true"
                    className="h-4 w-4 animate-spin rounded-full border-2 border-slate-200 border-t-teal-700"
                  />
                  Loading search data…
                </div>
              )}
            </div>
          )}

          {/* KEYBOARD HINT */}

          {hits.length > 0 && (
            <div className="border-t border-slate-100 px-3 pt-2 text-[11px] text-slate-400">
              Use ↑ ↓ to navigate and Enter to open
            </div>
          )}
        </div>
      )}
    </div>
  );
}
