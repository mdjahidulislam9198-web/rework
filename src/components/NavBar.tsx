import { useEffect, useState } from 'react';
import { NavLink, useLocation } from 'react-router-dom';

// Side navigation. Every page is visible at once; phones use a Menu button. The server enforces permissions.
type Item = { to: string; label: string; hint: string; admin?: boolean };
type Group = { label: string; icon: string; to?: string; items?: Item[] };

const GROUPS: Group[] = [
  { label: 'Dashboard', icon: 'M3 3h8v8H3zM13 3h8v5h-8zM13 12h8v9h-8zM3 15h8v6H3z', to: '/' },
  { label: 'Sales & Orders', icon: 'M3 4h2l2 12h11l2-8H6M9 20h.01M17 20h.01', items: [
    { to: '/sell', label: 'Sell', hint: 'Create a new sale' },
    { to: '/sales', label: 'Sales', hint: 'Invoices and payments' },
    { to: '/customers', label: 'Customers', hint: 'Contacts and balances' }
  ] },
  { label: 'Procurement', icon: 'M3 6h11v10H3zM14 10h4l3 3v3h-7M7 19h.01M17 19h.01', items: [
    { to: '/purchases', label: 'Purchases', hint: 'Stock bought from vendors', admin: true },
    { to: '/vendors', label: 'Vendors', hint: 'Supplier list', admin: true }
  ] },
  { label: 'Inventory', icon: 'M12 3l9 5v8l-9 5-9-5V8zM3 8l9 5 9-5M12 13v8', to: '/inventory' },
  { label: 'Financial Management', icon: 'M3 7h18v12H3zM3 7l12-4v4M16 13h.01', items: [
    { to: '/receivables', label: 'Receivables', hint: 'Money customers owe you', admin: true },
    { to: '/payables', label: 'Payables', hint: 'Money you owe vendors', admin: true },
    { to: '/expenses', label: 'Expenses', hint: 'Rent, salaries and other costs', admin: true },
    { to: '/accounting', label: 'Accounting', hint: 'Reports, journal and accounts', admin: true }
  ] },
  { label: 'Administration', icon: 'M4 6h16M4 12h16M4 18h16M9 4v4M15 10v4M7 16v4', items: [
    { to: '/users', label: 'Users', hint: 'Staff accounts and roles', admin: true },
    { to: '/settings', label: 'Settings', hint: 'Store configuration', admin: true },
    { to: '/opening', label: 'Opening balances', hint: 'What you had on day one', admin: true },
    { to: '/account', label: 'Account', hint: 'Your profile and password' }
  ] },
];

const Icon = ({ d }: { d: string }) => (
  <svg aria-hidden="true" viewBox="0 0 24 24" className="h-5 w-5 shrink-0" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d={d} />
  </svg>
);

const row = ({ isActive }: { isActive: boolean }) =>
  'flex min-h-11 items-center gap-3 rounded-lg px-3 py-2 font-medium ' +
  (isActive ? 'bg-accent text-white' : 'hover:bg-white/10');

function readSize() {
  try { return localStorage.getItem('unio-text') === 'large'; } catch { return false; }
}

export default function NavBar({ admin }: { admin: boolean }) {
  const { pathname } = useLocation();
  const [menu, setMenu] = useState(false);
  const [large, setLarge] = useState(readSize);
  const [slim, setSlim] = useState(false);
  const [open, setOpen] = useState<Record<string, boolean>>({});

  useEffect(() => {
    document.documentElement.dataset.page = pathname.split('/')[1] || 'home';
  }, [pathname]);

  useEffect(() => setMenu(false), [pathname]);

  useEffect(() => {
    document.documentElement.dataset.text = large ? 'large' : 'normal';
    try { localStorage.setItem('unio-text', large ? 'large' : 'normal'); } catch { /* storage blocked */ }
  }, [large]);

  return (
    <div className={'sidebar border-b border-slate-200 bg-white lg:sticky lg:top-[3.75rem] lg:max-h-[calc(100vh-3.75rem)] lg:shrink-0 ' + (slim ? 'lg:w-20' : 'lg:w-64') + ' lg:self-start lg:overflow-y-auto lg:border-b-0 lg:border-r'}>
      <button
        type="button"
        className="m-3 min-h-11 rounded-lg border border-slate-400 px-4 font-medium lg:hidden"
        aria-expanded={menu}
        aria-controls="primary-navigation"
        onClick={() => setMenu(!menu)}
      >
        {menu ? '✕ Close menu' : '☰ Menu'}
      </button>

      <button type="button" aria-pressed={slim} onClick={() => setSlim(!slim)} title={slim ? 'Expand menu' : 'Minimise menu'} className="m-3 hidden min-h-11 rounded-lg border border-slate-500 px-4 lg:block">
        {slim ? '»' : '« Minimise'}
      </button>

      <div id="primary-navigation" className={(menu ? 'block' : 'hidden') + ' p-3 lg:block'}>
        <nav aria-label="Main" className="space-y-4">
          {GROUPS.map(g => {
            if (g.to) {
              return (
                <NavLink key={g.label} to={g.to} end={g.to === '/'} className={row}>
                  <Icon d={g.icon} />
                  <span className={slim ? 'lg:sr-only' : ''}>{g.label}</span>
                </NavLink>
              );
            }

            const items = g.items!.filter(i => admin || !i.admin);
            if (!items.length) return null;

            const shown = open[g.label] ?? items.some(i => pathname.startsWith(i.to));

            return (
              <div key={g.label}>
                <button type="button" title={g.label} aria-expanded={shown && !slim} onClick={() => { setOpen({ ...open, [g.label]: slim || !shown }); setSlim(false); }} className="flex min-h-11 w-full items-center gap-3 rounded-lg px-3 font-semibold">
                  <Icon d={g.icon} />
                  <span className={slim ? 'lg:sr-only' : 'flex-1 text-left'}>{g.label}</span>
                  <span aria-hidden="true" className={slim ? 'lg:hidden' : ''}>{shown ? '▾' : '▸'}</span>
                </button>
                {shown && items.map(i => (
                  <NavLink key={i.to} to={i.to} title={i.hint} className={p => row(p) + (slim ? ' lg:hidden' : '')}>
                    <span className="pl-8">{i.label}</span>
                  </NavLink>
                ))}
              </div>
            );
          })}
        </nav>

        <button
          type="button"
          aria-pressed={large}
          onClick={() => setLarge(!large)}
          className={'mt-5 min-h-11 w-full rounded-lg border border-slate-500 px-3 font-medium hover:bg-white/10' + (slim ? ' lg:hidden' : '')}
        >
          {large ? 'Normal text size' : 'Bigger text (A+)'}
        </button>
      </div>
    </div>
  );
}
