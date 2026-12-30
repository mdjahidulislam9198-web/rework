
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
import Pos from './pages/Pos';
import Customers from './pages/Customers';
import Sales from './pages/Sales';
import OpeningBalances from './pages/OpeningBalances';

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
      const seconds = Math.floor((exp - Date.now()) / 1000);

      setLeft(seconds);

      if (seconds <= 0 && !logoutStarted.current) {
        logoutStarted.current = true;
        void logout();
      }
    };

    tick();

    const id = setInterval(tick, 1000);

    return () => clearInterval(id);
  }, [exp]);

  if (Number.isNaN(exp)) return null;

  const h = Math.floor(left / 3600);
  const m = Math.floor((left % 3600) / 60);
  const soon = left < 600;

  return (
    <span
      className={
        'hidden text-xs md:inline ' +
        (soon
          ? 'font-semibold text-amber-200'
          : 'text-sky-100')
      }
      title="You will be signed out automatically"
    >
      Session ends in {h > 0 ? h + 'h ' : ''}{m}m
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
        className="rounded-xl border border-red-200 bg-red-50 p-5 text-red-800"
      >
        <h3 className="mb-2 font-semibold text-red-900">
          Unable to display this page
        </h3>

        <p className="text-sm">
          Your data is safe. Try another page or refresh
          (Ctrl + F5). If the problem continues, contact
          your administrator.
        </p>
      </div>
    ) : (
      this.props.children
    );
  }
}

// ---------------------------------------------------------
// PAGE TITLES
// ---------------------------------------------------------

const TITLES: Record<string, string> = {
  '/': 'Dashboard',
  '/sell': 'New sale',
  '/sales': 'Sales',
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
    <div className="min-h-screen text-slate-800">
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:fixed focus:left-2 focus:top-2 focus:z-50 focus:rounded-md focus:bg-white focus:px-3 focus:py-2"
      >
        Skip to content
      </a>

      {/* GLOBAL APPLICATION HEADER */}

      <header className="sticky top-0 z-40">
        <div className="topbar bg-brand text-white">
          <div
            className="
              flex min-h-[60px] flex-wrap items-center
              gap-x-4 gap-y-2 px-4 py-2
              lg:flex-nowrap lg:gap-x-6
            "
          >
            {/* BRAND AREA — NO DESKTOP HAMBURGER */}

            <Link
              to="/"
              aria-label="UNIO home"
              className="
                group flex shrink-0 items-center gap-2.5
                rounded-lg py-1
                transition-opacity hover:opacity-90
              "
            >
              <span
                className="
                  grid h-9 w-9 place-items-center
                  rounded-lg bg-white p-0.5 shadow-sm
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

            {/* BRAND / SEARCH SEPARATOR */}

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
                gap-2.5 text-sm sm:gap-3
              "
            >
              {/* MOBILE MENU BUTTON ONLY */}

              <button
                type="button"
                aria-label="Open navigation"
                aria-controls="primary-navigation"
                title="Open navigation"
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

              <span
                aria-hidden="true"
                className="
                  grid h-8 w-8 place-items-center
                  rounded-full border border-white/15
                  bg-white/15 text-xs font-semibold uppercase
                "
              >
                {user?.username?.[0] ?? '?'}
              </span>

              <span className="hidden text-sm font-medium text-white/90 sm:inline">
                {user?.username}
              </span>

              <button
                type="button"
                className="
                  rounded-lg border border-white/25
                  px-3 py-2 text-xs font-semibold
                  text-white transition-colors
                  hover:border-white/50 hover:bg-white/10
                "
                onClick={() => void logout()}
              >
                Sign out
              </button>
            </div>
          </div>
        </div>
      </header>

      {/* APPLICATION BODY */}

      <div className="lg:flex lg:items-start">
        <NavBar admin={user?.role === 'ADMIN'} />

        <main
          id="main"
          tabIndex={-1}
          className="
            min-w-0 flex-1 px-4 py-6
            outline-none lg:px-8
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
      <p className="p-6 text-slate-600">
        Loading…
      </p>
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
  return useAuth().user?.role === 'ADMIN'
    ? children
    : <Navigate to="/" replace />;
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
