import { Component, useEffect, useState, type ErrorInfo, type ReactElement, type ReactNode } from 'react';
import { Link, Navigate, Outlet, Route, Routes, useLocation } from 'react-router-dom';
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

// ═══ Session countdown: logs out cleanly when the 6-hour session ends ═══
function Countdown() {
  const { user, logout } = useAuth();
  const exp = Date.parse(user?.expiresAt ?? '');
  const [left, setLeft] = useState(0);
  useEffect(() => {
    if (Number.isNaN(exp)) return;
    const tick = () => { const s = Math.floor((exp - Date.now()) / 1000); setLeft(s); if (s <= 0) logout(); };
    tick(); const id = setInterval(tick, 1000); return () => clearInterval(id);
  }, [exp]);
  if (Number.isNaN(exp)) return null;
  const h = Math.floor(left / 3600), m = Math.floor((left % 3600) / 60), soon = left < 600;
  return <span className={'hidden text-xs md:inline ' + (soon ? 'font-semibold text-amber-200' : 'text-sky-100')} title="You will be signed out automatically">Session ends in {h > 0 ? h + 'h ' : ''}{m}m</span>;
}

// ═══ Quality helpers: a failing page shows a message instead of a blank app, and every screen gets a tab title ═══
class PageGuard extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  componentDidCatch(error: Error, info: ErrorInfo) { console.error(error, info.componentStack); }
  render() {
    return this.state.failed
      ? <div role="alert" className="rounded-lg border border-red-200 bg-red-50 p-4 text-red-800">This page could not be shown. Your data is safe. Try another page or refresh (Ctrl + F5). If it keeps happening, tell your administrator.</div>
      : this.props.children;
  }
}
const TITLES: Record<string, string> = { '/': 'Dashboard', '/sell': 'New sale', '/sales': 'Sales', '/customers': 'Customers', '/inventory': 'Inventory', '/purchases': 'Purchases', '/vendors': 'Vendors',
  '/receivables': 'Receivables', '/payables': 'Payables', '/expenses': 'Expenses', '/accounting': 'Accounting', '/opening': 'Opening balances', '/users': 'Users', '/settings': 'Settings', '/account': 'Account' };
function usePageQuality(pathname: string) {
  useEffect(() => { document.title = (TITLES[pathname] ? TITLES[pathname] + ' · ' : '') + 'UNIO'; }, [pathname]);
  useEffect(() => {   // scrollable tables must be reachable with the keyboard
    const fix = () => document.querySelectorAll<HTMLElement>('main .overflow-x-auto:not([tabindex]), main .overflow-auto:not([tabindex])').forEach(el => { el.tabIndex = 0; el.setAttribute('role', 'region'); el.setAttribute('aria-label', 'Scrollable table'); });
    fix(); const mo = new MutationObserver(fix); mo.observe(document.querySelector('main')!, { childList: true, subtree: true }); return () => mo.disconnect();
  }, [pathname]);
}

// ═══ App layout: dark brand bar (logo, search, user) + light menu strip + page area.
//     CUSTOMIZE: add menu links in components/NavBar.tsx.
//     NOTE: <div role="banner"> is used instead of <header> so any global `header {}` rule in index.css cannot restyle it. ═══
function Layout() {
  const { user, logout } = useAuth();
  const at = useLocation();
  usePageQuality(at.pathname);
  return (
    <div className="min-h-screen text-slate-800">
      <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:left-2 focus:top-2 focus:z-50 focus:rounded-md focus:bg-white focus:px-3 focus:py-2">Skip to content</a>
      <div role="banner" className="sticky top-0 z-40 shadow-sm">
        <div className="topbar bg-brand text-white">
          <div className="mx-auto flex max-w-7xl flex-wrap items-center gap-x-4 gap-y-2 px-4 py-2.5">
            <Link to="/" className="flex shrink-0 items-center gap-2"><span className="rounded-md bg-white p-0.5"><img src={mark} alt="" className="h-8 w-8 object-contain" /></span><span className="text-xl font-bold tracking-widest">UNIO</span></Link>
            <div className="order-last w-full md:order-none md:w-auto md:flex-1"><TopTools /></div>
            <div className="ml-auto flex shrink-0 items-center gap-3 text-sm">
              <Countdown />
              <span aria-hidden="true" className="grid h-7 w-7 place-items-center rounded-full bg-white/20 text-xs font-semibold uppercase">{user?.username?.[0]}</span>
              <span className="hidden sm:inline">{user?.username}</span>
              <button type="button" className="rounded-md border border-white/40 px-3 py-1 text-xs font-medium hover:bg-white/10" onClick={logout}>Sign out</button>
            </div>
          </div>
        </div>
        <div className="border-b border-sky-200 bg-white"><div className="mx-auto max-w-7xl px-4"><NavBar admin={user?.role === 'ADMIN'} /></div></div>
      </div>
      <main id="main" tabIndex={-1} className="mx-auto max-w-7xl px-4 py-6 outline-none"><PageGuard key={at.pathname + at.search}><Outlet /></PageGuard></main>
    </div>
  );
}

// Guards are for convenience only; the SERVER enforces every permission.
function RequireAuth() {
  const { user, loading } = useAuth();
  if (loading) return <p className="p-6 text-slate-600">Loading…</p>;
  return user ? <Layout /> : <Navigate to="/login" replace />;
}
function AdminOnly({ children }: { children: ReactElement }) { return useAuth().user?.role === 'ADMIN' ? children : <Navigate to="/" replace />; }

export default function App() {
  return (
    <Routes>
      <Route path="/login" element={<Login />} />
      <Route element={<RequireAuth />}>
        <Route index element={<Dashboard />} />
        <Route path="sell" element={<Pos />} />
        <Route path="sales" element={<Sales />} />
        <Route path="customers" element={<Customers />} />
        <Route path="inventory" element={<Inventory />} />
        <Route path="purchases" element={<AdminOnly><Purchases /></AdminOnly>} />
        <Route path="vendors" element={<AdminOnly><Vendors /></AdminOnly>} />
        <Route path="receivables" element={<AdminOnly><Receivables /></AdminOnly>} />
        <Route path="accounting" element={<AdminOnly><Accounting /></AdminOnly>} />
        <Route path="expenses" element={<AdminOnly><Expenses /></AdminOnly>} />
        <Route path="payables" element={<AdminOnly><Payables /></AdminOnly>} />
        <Route path="users" element={<AdminOnly><Users /></AdminOnly>} />
        <Route path="opening" element={<AdminOnly><OpeningBalances /></AdminOnly>} />
        <Route path="settings" element={<AdminOnly><Settings /></AdminOnly>} />
        <Route path="account" element={<Account />} />
      </Route>
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}
