import { useEffect, useState, type ReactElement } from 'react';
import { Navigate, Outlet, Route, Routes, useLocation } from 'react-router-dom';
import { useAuth } from './auth';
import TopTools from './components/TopTools';
import NavBar from './components/NavBar';
import Login from './pages/Login';
import Dashboard from './pages/Dashboard';
import Users from './pages/Users';
import Account from './pages/Account';
import Settings from './pages/Settings';
import Receivables from './pages/Receivables';
import Purchases from './pages/Purchases';
import Vendors from './pages/Vendors';
import Payables from './pages/Payables';
import Inventory from './pages/Inventory';
import Pos from './pages/Pos';
import Customers from './pages/Customers';
import Sales from './pages/Sales';

// ═══ Session countdown: logs out cleanly when the 6-hour session ends ═══
function Countdown() {
  const { user, logout } = useAuth();
  const [left, setLeft] = useState(0);
  useEffect(() => {
    const tick = () => { const s = Math.floor((Date.parse(user!.expiresAt) - Date.now()) / 1000); setLeft(s); if (s <= 0) logout(); };
    tick(); const id = setInterval(tick, 1000); return () => clearInterval(id);
  }, [user]);
  const h = Math.floor(left / 3600), m = Math.floor((left % 3600) / 60);
  return <span className="text-xs text-slate-600">Session ends in {h}h {m}m</span>;
}

// ═══ App layout: top bar + page area. CUSTOMIZE: add menu links in components/NavBar.tsx ═══
function Layout() {
  const { user, logout } = useAuth();
  const at = useLocation();
  return (
    <div className="min-h-screen lg:flex">
      <header className="p-3 text-white lg:w-60 lg:shrink-0"><div className="mb-3 px-3 text-lg font-semibold">⚡ Electrical Store</div><NavBar admin={user?.role === 'ADMIN'} /></header>
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center justify-end gap-3 border-b border-sky-200 bg-white px-4 py-2"><TopTools admin={user?.role === 'ADMIN'} /><Countdown /><span className="text-sm">{user?.username}</span>
          <button className="text-sm underline" onClick={logout}>Sign out</button></div>
        <main className="mx-auto max-w-7xl px-4 py-6"><div key={at.pathname + at.search}><Outlet /></div></main>
      </div>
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
        <Route path="payables" element={<AdminOnly><Payables /></AdminOnly>} />
        <Route path="users" element={<AdminOnly><Users /></AdminOnly>} />
        <Route path="settings" element={<AdminOnly><Settings /></AdminOnly>} />
        <Route path="account" element={<Account />} />
      </Route>
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}
