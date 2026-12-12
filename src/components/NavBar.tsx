import { useEffect, useRef, useState } from 'react';
import { NavLink, useLocation } from 'react-router-dom';

// ═══ Grouped navigation. Hiding links is for convenience only; routes and the server enforce permissions ═══
type Item = { to: string; label: string; admin?: boolean };
type Group = { label: string; icon: string; to?: string; items?: Item[] };

const GROUPS: Group[] = [
  { label: 'Dashboard', icon: 'M3 3h8v8H3zM13 3h8v5h-8zM13 12h8v9h-8zM3 15h8v6H3z', to: '/' },
  { label: 'Sales & Orders', icon: 'M3 4h2l2 12h11l2-8H6M9 20h.01M17 20h.01', items: [{ to: '/sell', label: 'Sell' }, { to: '/sales', label: 'Sales' }, { to: '/customers', label: 'Customers' }] },
  { label: 'Procurement', icon: 'M3 6h11v10H3zM14 10h4l3 3v3h-7M7 19h.01M17 19h.01', items: [{ to: '/purchases', label: 'Purchases', admin: true }, { to: '/vendors', label: 'Vendors', admin: true }] },
  { label: 'Inventory', icon: 'M12 3l9 5v8l-9 5-9-5V8zM3 8l9 5 9-5M12 13v8', to: '/inventory' },
  { label: 'Financial Management', icon: 'M3 7h18v12H3zM3 7l12-4v4M16 13h.01', items: [{ to: '/receivables', label: 'Receivables', admin: true }, { to: '/payables', label: 'Payables', admin: true }] },
  { label: 'Administration', icon: 'M4 6h16M4 12h16M4 18h16M9 4v4M15 10v4M7 16v4', items: [{ to: '/users', label: 'Users', admin: true }, { to: '/settings', label: 'Settings', admin: true }, { to: '/account', label: 'Account' }] },
];

const Icon = ({ d }: { d: string }) => (
  <svg aria-hidden="true" viewBox="0 0 24 24" className="h-4 w-4 shrink-0" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d={d} /></svg>
);
const top = 'flex w-full items-center gap-2 whitespace-nowrap rounded-md px-3 py-2 text-sm ';
const tone = (on: boolean) => (on ? 'bg-[#2563EB] text-white' : 'text-slate-200 hover:bg-white/10');

export default function NavBar({ admin }: { admin: boolean }) {
  const { pathname } = useLocation();
  const [menu, setMenu] = useState(false);   // mobile menu
  const [open, setOpen] = useState('');      // open group
  const root = useRef<HTMLDivElement>(null);
  const close = () => { setMenu(false); setOpen(''); };
  useEffect(close, [pathname]);
  useEffect(() => {
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') close(); };
    const click = (e: PointerEvent) => { if (!root.current?.contains(e.target as Node)) close(); };
    document.addEventListener('keydown', key); document.addEventListener('pointerdown', click);
    return () => { document.removeEventListener('keydown', key); document.removeEventListener('pointerdown', click); };
  }, []);

  return (
    <div ref={root} className="contents">
      <button type="button" className="rounded-md border border-white/30 px-3 py-2 text-sm lg:hidden" aria-expanded={menu} onClick={() => setMenu(!menu)}>☰ Menu</button>
      <nav className={(menu ? 'flex' : 'hidden') + ' order-last w-full flex-col gap-1 lg:order-first lg:flex lg:w-auto lg:flex-row lg:flex-wrap'}>
        {GROUPS.map(g => {
          if (g.to) return <NavLink key={g.label} to={g.to} end={g.to === '/'} onClick={close} className={({ isActive }) => top + tone(isActive)}><Icon d={g.icon} />{g.label}</NavLink>;
          const items = g.items!.filter(i => admin || !i.admin);
          if (!items.length) return null;
          const active = items.some(i => i.to === pathname), shown = open === g.label;
          return (
            <div key={g.label} className="relative">
              <button type="button" className={top + tone(active)} aria-expanded={shown} onClick={() => setOpen(shown ? '' : g.label)}><Icon d={g.icon} />{g.label}<span aria-hidden="true" className="ml-auto text-xs">▾</span></button>
              {shown && <div className="mt-1 rounded-md border border-[#E5E7EB] bg-white py-1 text-[#263238] lg:absolute lg:left-0 lg:z-30 lg:min-w-48 lg:shadow-lg">
                {items.map(i => <NavLink key={i.to} to={i.to} onClick={close} className={({ isActive }) => 'block px-4 py-2 text-sm ' + (isActive ? 'bg-blue-50 font-semibold text-[#2563EB]' : 'hover:bg-slate-100')}>{i.label}</NavLink>)}
              </div>}
            </div>
          );
        })}
      </nav>
    </div>
  );
}
