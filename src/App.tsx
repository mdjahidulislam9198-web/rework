import { useEffect, useState, type ReactElement } from 'react';
import { Navigate, NavLink, Outlet, Route, Routes } from 'react-router-dom';
import { useAuth } from './auth';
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
  return <span className="text-xs text-slate-500">Session ends in {h}h {m}m</span>;
}

// ═══ App layout: top bar + page area. CUSTOMIZE: add menu links here as modules arrive ═══
function Layout() {
  const { user, logout } = useAuth();
  const link = ({ isActive }: { isActive: boolean }) => 'rounded px-3 py-1 ' + (isActive ? 'bg-slate-900 text-white' : 'hover:bg-slate-200');
  return (
    <div className="mx-auto max-w-5xl px-4">
      <header className="flex flex-wrap items-center justify-between gap-2 py-3">
        <nav className="flex gap-1">
          <NavLink to="/" end className={link}>Dashboard</NavLink>
          <NavLink to="/sell" className={link}>Sell</NavLink>
          <NavLink to="/sales" className={link}>Sales</NavLink>
          <NavLink to="/customers" className={link}>Customers</NavLink>
          <NavLink to="/inventory" className={link}>Inventory</NavLink>
          {user?.role === 'ADMIN' && <NavLink to="/purchases" className={link}>Purchases</NavLink>}
          {user?.role === 'ADMIN' && <NavLink to="/vendors" className={link}>Vendors</NavLink>}
          {user?.role === 'ADMIN' && <NavLink to="/receivables" className={link}>Receivables</NavLink>}
          {user?.role === 'ADMIN' && <NavLink to="/payables" className={link}>Payables</NavLink>}
          {user?.role === 'ADMIN' && <NavLink to="/users" className={link}>Users</NavLink>}
          {user?.role === 'ADMIN' && <NavLink to="/settings" className={link}>Settings</NavLink>}
          <NavLink to="/account" className={link}>Account</NavLink>
        </nav>
        <div className="flex items-center gap-3"><Countdown /><span className="text-sm">{user?.username}</span>
          <button className="text-sm underline" onClick={logout}>Sign out</button></div>
      </header>
      <main className="py-4"><Outlet /></main>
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
