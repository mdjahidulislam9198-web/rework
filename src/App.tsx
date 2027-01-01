import {
  Component,
  useEffect,
  useRef,
  useState,
  type ErrorInfo,
  type ReactElement,
  type ReactNode,
} from 'react';

import {
  Link,
  Navigate,
  Outlet,
  Route,
  Routes,
  useLocation,
} from 'react-router-dom';

import { useAuth } from './auth';
import TopTools from './components/TopTools';
import NavBar from './components/NavBar';
import mark from './assets/unio-mark.png';

import Login from './pages/Login';
import Dashboard from './pages/Dashboard';
import Users from './pages/Users';
import Account from './pages/Account';
import Settings from './pages/Settings';
import Receivables from './pages/Receivables';
import Purchases from './pages/Purchases';
import Vendors from './pages/Vendors';
import Accounting from './pages/Accounting';
import Expenses from './pages/Expenses';
import Payables from './pages/Payables';
import Inventory from './pages/Inventory';
import Pos from './pages/Pos'; /*qa*/
import Quotes from './pages/Quotes';
import Access from './pages/Access';
import { PAGE_PERM } from './lib/perms';
import Customers from './pages/Customers';
import Sales from './pages/Sales';
import OpeningBalances from './pages/OpeningBalances';

// ---------------------------------------------------------
// PAGE TITLES
// ---------------------------------------------------------

const TITLES: Record<string, string> = {
  '/': 'Dashboard',
  '/sell': 'New sale',
  '/sales': 'Sales', /*qa*/ '/quotes': 'Quotes', '/access': 'Access manager',
  '/customers': 'Customers',
  '/inventory': 'Inventory',
  '/purchases': 'Purchases',
  '/vendors': 'Vendors',
  '/receivables': 'Receivables',
  '/payables': 'Payables',
  '/expenses': 'Expenses',
  '/accounting': 'Accounting',
  '/opening': 'Opening balances',
  '/users': 'Users',
  '/settings': 'Settings',
  '/account': 'Account',
};

// ---------------------------------------------------------
// SESSION COUNTDOWN
// ---------------------------------------------------------

function Countdown() {
  const { user, logout } = useAuth();

  const exp = Date.parse(user?.expiresAt ?? '');
  const [left, setLeft] = useState(0);
  const logoutStarted = useRef(false);

  useEffect(() => {
    logoutStarted.current = false;

    if (Number.isNaN(exp)) return;

    const tick = () => {
      const seconds = Math.max(
        0,
        Math.floor((exp - Date.now()) / 1000)
      );

      setLeft(seconds);

      if (seconds <= 0 && !logoutStarted.current) {
        logoutStarted.current = true;
        void logout();
      }
    };

    tick();

    const id = window.setInterval(tick, 1000);

    return () => window.clearInterval(id);
  }, [exp, logout]);

  if (Number.isNaN(exp)) return null;

  const h = Math.floor(left / 3600);
  const m = Math.floor((left % 3600) / 60);
  const s = left % 60;
  const soon = left < 600;

  const display =
    h > 0
      ? `${h}h ${m}m`
      : left < 60
        ? `${s}s`
        : `${m}m`;

  return (
    <span
      className={
        'hidden items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs md:inline-flex ' +
        (soon
          ? 'border-amber-300/30 bg-amber-400/10 font-semibold text-amber-100'
          : 'border-white/10 bg-white/5 text-sky-100')
      }
      title="You will be signed out automatically when your session expires"
      aria-label={`Session ends in ${h > 0 ? `${h} hours and ` : ''}${m} minutes`}
    >
      <svg
        aria-hidden="true"
        viewBox="0 0 24 24"
        className="h-3.5 w-3.5 shrink-0"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <circle cx="12" cy="12" r="9" />
        <path d="M12 7v5l3 2" />
      </svg>

      <span>Session {display}</span>
    </span>
  );
}

// ---------------------------------------------------------
// PAGE ERROR BOUNDARY
// ---------------------------------------------------------

class PageGuard extends Component<
  { children: ReactNode },
  { failed: boolean }
> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error(error, info.componentStack);
  }

  render() {
    return this.state.failed ? (
      <div
        role="alert"
        className="mx-auto max-w-3xl rounded-2xl border border-red-200 bg-red-50 p-6 text-red-800 shadow-sm"
      >
        <div className="flex items-start gap-3">
          <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-red-100">
            <svg
              aria-hidden="true"
              viewBox="0 0 24 24"
              className="h-5 w-5"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.8"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <circle cx="12" cy="12" r="9" />
              <path d="M12 7v5M12 16h.01" />
            </svg>
          </span>

          <div>
            <h3 className="font-semibold text-red-900">
              Unable to display this page
            </h3>

            <p className="mt-1 text-sm leading-6">
              Your data is safe. Try refreshing the page or
              navigating to another section. If the problem
              continues, contact your administrator.
            </p>

            <button
              type="button"
              onClick={() => window.location.reload()}
              className="mt-4 rounded-lg border border-red-300 bg-white px-3 py-2 text-sm font-semibold text-red-800 transition-colors hover:bg-red-100 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-600"
            >
              Refresh page
            </button>
          </div>
        </div>
      </div>
    ) : (
      this.props.children
    );
  }
}

// ---------------------------------------------------------
// PAGE QUALITY HELPERS
// ---------------------------------------------------------

function usePageQuality(pathname: string) {
  useEffect(() => {
    document.title =
      (TITLES[pathname] ? TITLES[pathname] + ' · ' : '') +
      'UNIO';
  }, [pathname]);

  useEffect(() => {
    const fix = () => {
      document
        .querySelectorAll<HTMLElement>(
          'main .overflow-x-auto:not([tabindex]), main .overflow-auto:not([tabindex])'
        )
        .forEach(el => {
          el.tabIndex = 0;
          el.setAttribute('role', 'region');
          el.setAttribute('aria-label', 'Scrollable table');
        });
    };

    fix();

    const main = document.querySelector('main');

    if (!main) return;

    const observer = new MutationObserver(fix);

    observer.observe(main, {
      childList: true,
      subtree: true,
    });

    return () => observer.disconnect();
  }, [pathname]);
}

// ---------------------------------------------------------
// MOBILE NAVIGATION ICON
// ---------------------------------------------------------

function MobileMenuIcon() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      className="h-5 w-5"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M4 6h16M4 12h16M4 18h16" />
    </svg>
  );
}

// ---------------------------------------------------------
// MAIN AUTHENTICATED APPLICATION LAYOUT
// ---------------------------------------------------------

function Layout() {
  const { user, logout } = useAuth();
  const location = useLocation();

  usePageQuality(location.pathname);

  return (
    <div className="min-h-screen bg-slate-50 text-slate-800">
      {/* ACCESSIBILITY: SKIP NAVIGATION */}

      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-[100] focus:rounded-lg focus:bg-white focus:px-4 focus:py-3 focus:font-semibold focus:text-slate-900 focus:shadow-lg"
      >
        Skip to content
      </a>

      {/* GLOBAL APPLICATION HEADER */}

      <header className="sticky top-0 z-40">
        <div className="topbar bg-brand text-white shadow-sm">
          <div
            className="
              flex min-h-[64px] flex-wrap items-center
              gap-x-4 gap-y-2 px-4 py-2.5
              sm:px-5
              lg:flex-nowrap lg:gap-x-6 lg:px-6
          "
          >
            {/* BRAND */}

            <Link
              to="/"
              aria-label="UNIO home"
              className="
                group flex shrink-0 items-center gap-2.5
                rounded-lg py-1
                transition-opacity hover:opacity-90
                focus-visible:outline
                focus-visible:outline-2
                focus-visible:outline-offset-4
                focus-visible:outline-white
              "
            >
              <span
                className="
                  grid h-9 w-9 place-items-center
                  rounded-xl bg-white p-0.5 shadow-sm
                "
              >
                <img
                  src={mark}
                  alt=""
                  className="h-full w-full object-contain"
                />
              </span>

              <span
                className="
                  text-xl font-bold tracking-[0.16em]
                  text-white
                "
              >
                UNIO
              </span>
            </Link>

            {/* DESKTOP SEPARATOR */}

            <div
              aria-hidden="true"
              className="hidden h-8 w-px shrink-0 bg-white/15 lg:block"
            />

            {/* GLOBAL SEARCH */}

            <div
              className="
                order-last w-full min-w-0
                lg:order-none lg:ml-1 lg:w-auto lg:flex-1
              "
            >
              <div className="max-w-[680px]">
                <TopTools />
              </div>
            </div>

            {/* USER SESSION AND ACCOUNT */}

            <div
              className="
                ml-auto flex shrink-0 items-center
                gap-2 sm:gap-3
              "
            >
              {/* MOBILE NAVIGATION */}

              <button
                type="button"
                aria-label="Toggle navigation"
                aria-controls="primary-navigation"
                title="Toggle navigation"
                onClick={() =>
                  window.dispatchEvent(new Event('unio-menu'))
                }
                className="
                  grid h-9 w-9 shrink-0 place-items-center
                  rounded-lg border border-white/15
                  text-white transition-colors
                  hover:border-white/30 hover:bg-white/10
                  active:scale-95
                  focus-visible:outline
                  focus-visible:outline-2
                  focus-visible:outline-offset-2
                  focus-visible:outline-white
                  lg:hidden
                "
              >
                <MobileMenuIcon />
              </button>

              <Countdown />

              {/* USER AVATAR */}

              <span
                aria-hidden="true"
                className="
                  grid h-9 w-9 shrink-0 place-items-center
                  rounded-full border border-white/15
                  bg-white/15 text-sm font-semibold uppercase
                "
              >
                {user?.username?.[0] ?? '?'}
              </span>

              {/* USERNAME */}

              <span
                className="
                  hidden max-w-[140px] truncate
                  text-sm font-medium text-white/90
                  sm:inline
                "
                title={user?.username ?? ''}
              >
                {user?.username}
              </span>

              {/* SIGN OUT */}

              <button
                type="button"
                className="
                  rounded-lg border border-white/25
                  px-3 py-2 text-xs font-semibold
                  text-white transition-colors
                  hover:border-white/50 hover:bg-white/10
                  focus-visible:outline
                  focus-visible:outline-2
                  focus-visible:outline-offset-2
                  focus-visible:outline-white
                  active:scale-[0.98]
                "
                onClick={() => void logout()}
              >
                Sign out
              </button>
            </div>
          </div>
        </div>
      </header>

      {/* APPLICATION WORKSPACE */}

      <div className="lg:flex lg:items-start">
        <NavBar admin={user?.role === 'ADMIN'} />

        <main
          id="main"
          tabIndex={-1}
          aria-label="Main workspace"
          className="
            min-h-[calc(100vh-64px)]
            min-w-0 flex-1
            px-4 py-5
            outline-none
            sm:px-5 sm:py-6
            lg:px-8 lg:py-7
            xl:px-9
          "
        >
          <PageGuard
            key={location.pathname + location.search}
          >
            <Outlet />
          </PageGuard>
        </main>
      </div>
    </div>
  );
}

// ---------------------------------------------------------
// AUTHENTICATION GUARD
// ---------------------------------------------------------

function RequireAuth() {
  const { user, loading } = useAuth();

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50 px-4">
        <div
          className="flex items-center gap-3 rounded-2xl border border-slate-200 bg-white px-5 py-4 shadow-sm"
          role="status"
          aria-live="polite"
        >
          <span
            className="h-5 w-5 animate-spin rounded-full border-2 border-slate-200 border-t-teal-700"
            aria-hidden="true"
          />

          <span className="text-sm font-medium text-slate-600">
            Loading your workspace…
          </span>
        </div>
      </div>
    );
  }

  return user
    ? <Layout />
    : <Navigate to="/login" replace />;
}

// ---------------------------------------------------------
// ADMIN GUARD
// ---------------------------------------------------------

function AdminOnly({
  children,
}: {
  children: ReactElement;
}) {
  /*qa*/ const { can } = useAuth();
  const { pathname } = useLocation();
  return can(PAGE_PERM[pathname.replace(/\/$/, '')] ?? 'access.manage') ? children : <Navigate to="/" replace />;
}

// ---------------------------------------------------------
// APPLICATION ROUTES
// ---------------------------------------------------------

export default function App() {
  return (
    <Routes>
      <Route
        path="/login"
        element={<Login />}
      />

      <Route element={<RequireAuth />}>
        <Route index element={<Dashboard />} />

        <Route path="sell" element={<Pos />} />
        <Route path="sales" element={<Sales />} />
        <Route path="quotes" element={<Quotes />} />
        <Route path="access" element={<AdminOnly><Access /></AdminOnly>} />{/*qa*/}
        <Route path="customers" element={<Customers />} />
        <Route path="inventory" element={<Inventory />} />

        <Route
          path="purchases"
          element={
            <AdminOnly>
              <Purchases />
            </AdminOnly>
          }
        />

        <Route
          path="vendors"
          element={
            <AdminOnly>
              <Vendors />
            </AdminOnly>
          }
        />

        <Route
          path="receivables"
          element={
            <AdminOnly>
              <Receivables />
            </AdminOnly>
          }
        />

        <Route
          path="accounting"
          element={
            <AdminOnly>
              <Accounting />
            </AdminOnly>
          }
        />

        <Route
          path="expenses"
          element={
            <AdminOnly>
              <Expenses />
            </AdminOnly>
          }
        />

        <Route
          path="payables"
          element={
            <AdminOnly>
              <Payables />
            </AdminOnly>
          }
        />

        <Route
          path="users"
          element={
            <AdminOnly>
              <Users />
            </AdminOnly>
          }
        />

        <Route
          path="opening"
          element={
            <AdminOnly>
              <OpeningBalances />
            </AdminOnly>
          }
        />

        <Route
          path="settings"
          element={
            <AdminOnly>
              <Settings />
            </AdminOnly>
          }
        />

        <Route
          path="account"
          element={<Account />}
        />
      </Route>

      <Route
        path="*"
        element={<Navigate to="/" replace />}
      />
    </Routes>
  );
}
