
import { useEffect, useRef, useState } from 'react';
import { NavLink, useLocation } from 'react-router-dom';

// Top navigation. Desktop: hover (or keyboard focus) opens a dropdown.
// Phones: tap to expand. The server enforces permissions.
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
  <svg aria-hidden="true" viewBox="0 0 24 24" className="h-4 w-4 shrink-0" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d={d} />
  </svg>
);

const isWide = () => window.matchMedia('(min-width: 1024px)').matches;

const top = 'flex w-full items-center gap-2 whitespace-nowrap px-3 py-2.5 text-sm font-medium transition-colors lg:w-auto lg:border-b-2 ';
const tone = (on: boolean) => (on ? 'border-accent bg-sky-50 text-accent lg:bg-transparent' : 'border-transparent text-slate-700 hover:bg-sky-50 hover:text-accent');

export default function NavBar({ admin }: { admin: boolean }) {
  const { pathname } = useLocation();
  const [menu, setMenu] = useState(false);
  const [open, setOpen] = useState('');
  const timer = useRef<number | undefined>(undefined);

  const cancel = () => window.clearTimeout(timer.current);
  const close = () => {
    cancel();
    setMenu(false);
    setOpen('');
  };

  const later = () => {
    cancel();
    timer.current = window.setTimeout(() => setOpen(''), 150);
  };

  useEffect(close, [pathname]);

  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.key === 'Escape') close();
    };

    document.addEventListener('keydown', key);
    return () => {
      document.removeEventListener('keydown', key);
      cancel();
    };
  }, []);

  return (
    <div>
      <button
        type="button"
        className="my-2 rounded-md border border-slate-300 px-3 py-2 text-sm text-slate-700 lg:hidden"
        aria-expanded={menu}
        aria-controls="primary-navigation"
        aria-label={menu ? 'Close navigation menu' : 'Open navigation menu'}
        onClick={() => setMenu(!menu)}
      >
        {menu ? '☰ Close' : '☰ Menu'}
      </button>

      <nav
        id="primary-navigation"
        aria-label="Main"
        className={(menu ? 'flex' : 'hidden') + ' max-h-[70vh] flex-col overflow-y-auto pb-2 lg:flex lg:max-h-none lg:flex-row lg:items-center lg:gap-1 lg:overflow-visible lg:pb-0'}
      >
        {GROUPS.map(g => {
          if (g.to) {
            return (
              <NavLink
                key={g.label}
                to={g.to}
                end={g.to === '/'}
                onClick={close}
                className={({ isActive }) => top + tone(isActive)}
              >
                <Icon d={g.icon} />
                {g.label}
              </NavLink>
            );
          }

          const items = g.items!.filter(i => admin || !i.admin);
          if (!items.length) return null;

          const active = items.some(i => pathname === i.to || pathname.startsWith(i.to + '/'));
          const shown = open === g.label;

          return (
            <div
              key={g.label}
              className="relative"
              onMouseEnter={() => {
                if (isWide()) {
                  cancel();
                  setOpen(g.label);
                }
              }}
              onMouseLeave={() => {
                if (isWide()) later();
              }}
              onFocus={() => {
                if (isWide()) {
                  cancel();
                  setOpen(g.label);
                }
              }}
              onBlur={e => {
                if (isWide() && !e.currentTarget.contains(e.relatedTarget as Node | null)) {
                  setOpen('');
                }
              }}
            >
              <button
                type="button"
                aria-haspopup="true"
                aria-expanded={shown}
                className={top + tone(active || shown)}
                onClick={() => setOpen(isWide() ? g.label : shown ? '' : g.label)}
              >
                <Icon d={g.icon} />
                {g.label}
                <span aria-hidden="true" className={'ml-auto text-[10px] transition-transform lg:ml-1 ' + (shown ? 'rotate-180' : '')}>
                  ▾
                </span>
              </button>

              {shown && (
                <div className="bg-sky-50/60 py-1 lg:absolute lg:left-0 lg:top-full lg:z-50 lg:w-64 lg:rounded-b-lg lg:border lg:border-sky-200 lg:bg-white lg:py-1.5 lg:shadow-xl">
                  {items.map(i => (
                    <NavLink
                      key={i.to}
                      to={i.to}
                      onClick={close}
                      className={({ isActive }) => 'block border-l-2 px-5 py-2 lg:px-4 ' + (isActive ? 'border-accent bg-sky-50 text-accent' : 'border-transparent text-slate-700 hover:bg-sky-50')}
                    >
                      <span className="block text-sm font-medium">{i.label}</span>
                      <span className="block text-xs text-slate-500">{i.hint}</span>
                    </NavLink>
                  ))}
                </div>
              )}
            </div>
          );
        })}
      </nav>
    </div>
  );
}
