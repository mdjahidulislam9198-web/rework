import { useEffect, useState } from 'react';
import { NavLink, useLocation } from 'react-router-dom'; /*qa*/
import { useAuth } from '../auth';
import { PAGE_PERM } from '../lib/perms';

// =========================================================
// NAVIGATION TYPES
// =========================================================

type Item = {
  to: string;
  label: string;
  hint: string;
  admin?: boolean;
};

type Group = {
  label: string;
  icon: string;
  to?: string;
  items?: Item[];
};

// =========================================================
// NAVIGATION CONFIGURATION
// =========================================================

const GROUPS: Group[] = [
  {
    label: 'Dashboard',
    icon: 'M3 3h8v8H3zM13 3h8v5h-8zM13 12h8v9h-8zM3 15h8v6H3z',
    to: '/',
  },
  {
    label: 'Sales & Orders',
    icon: 'M3 4h2l2 12h11l2-8H6M9 20h.01M17 20h.01',
    items: [
      { to: '/sell', label: 'Sell', hint: 'Create a new sale' },
      { to: '/sales', label: 'Sales', hint: 'Invoices and payments' }, /*qa*/ { to: '/quotes', label: 'Quotes', hint: 'Prices awaiting a sale' },
      { to: '/customers', label: 'Customers', hint: 'Contacts and balances' },
    ],
  },
  {
    label: 'Procurement',
    icon: 'M3 6h11v10H3zM14 10h4l3 3v3h-7M7 19h.01M17 19h.01',
    items: [
      {
        to: '/purchases',
        label: 'Purchases',
        hint: 'Stock bought from vendors',
        admin: true,
      },
      {
        to: '/vendors',
        label: 'Vendors',
        hint: 'Supplier list',
        admin: true,
      },
    ],
  },
  {
    label: 'Inventory',
    icon: 'M12 3l9 5v8l-9 5-9-5V8zM3 8l9 5 9-5M12 13v8',
    to: '/inventory',
  },
  {
    label: 'Financial Management',
    icon: 'M3 7h18v12H3zM3 7l12-4v4M16 13h.01',
    items: [
      {
        to: '/receivables',
        label: 'Receivables',
        hint: 'Money customers owe you',
        admin: true,
      },
      {
        to: '/payables',
        label: 'Payables',
        hint: 'Money you owe vendors',
        admin: true,
      },
      {
        to: '/expenses',
        label: 'Expenses',
        hint: 'Rent, salaries and other costs',
        admin: true,
      },
      {
        to: '/accounting',
        label: 'Accounting',
        hint: 'Reports, journal and accounts',
        admin: true,
      },
    ],
  },
  {
    label: 'Administration',
    icon: 'M4 6h16M4 12h16M4 18h16M9 4v4M15 10v4M7 16v4',
    items: [
      {
        to: '/users',
        label: 'Users',
        hint: 'Staff accounts and roles',
        admin: true,
      },
      {
        to: '/settings',
        label: 'Settings',
        hint: 'Store configuration',
        admin: true,
      },
      {
        to: '/opening',
        label: 'Opening balances',
        hint: 'What you had on day one',
        admin: true,
      },
      /*qa*/ { to: '/access', label: 'Access manager', hint: 'Who can do what', admin: true }, {
        to: '/account',
        label: 'Account',
        hint: 'Your profile and password',
      },
    ],
  },
];

// =========================================================
// ICONS
// =========================================================

function Icon({ d }: { d: string }) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      className="h-6 w-6 shrink-0"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d={d} />
    </svg>
  );
}

function CollapseIcon({ collapsed }: { collapsed: boolean }) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      className="h-[18px] w-[18px]"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {collapsed ? (
        <>
          <rect x="3" y="4" width="18" height="16" rx="2" />
          <path d="M9 4v16M14 9l3 3-3 3" />
        </>
      ) : (
        <>
          <rect x="3" y="4" width="18" height="16" rx="2" />
          <path d="M9 4v16M15 9l-3 3 3 3" />
        </>
      )}
    </svg>
  );
}

// =========================================================
// NAVIGATION LINK STYLE
// =========================================================

const row = ({ isActive }: { isActive: boolean }) =>
  [
    'flex min-h-[54px] items-center gap-3 rounded-xl px-3 py-2',
    'text-[13px] font-semibold tracking-[0.01em] transition-all duration-150',
    'focus-visible:outline focus-visible:outline-2',
    'focus-visible:outline-offset-2 focus-visible:outline-teal-300',
    isActive
      ? 'bg-gradient-to-r from-teal-600 to-teal-700 text-white shadow-md shadow-black/10'
      : 'text-slate-300 hover:bg-white/[0.08] hover:text-white',
  ].join(' ');

// =========================================================
// SIDEBAR
// =========================================================

/*qa*/ const visibleGroups = (can: (p: string) => boolean): Group[] =>
  GROUPS.map(g => g.items ? { ...g, items: g.items.filter(i => !i.admin || can(PAGE_PERM[i.to])).map(i => ({ ...i, admin: false })) } : g)
    .filter(g => g.to || g.items?.length);

export default function NavBar({
  admin,
}: {
  admin: boolean;
}) {
  const { pathname } = useLocation(); /*qa*/
  const { can } = useAuth();
  const GROUPS = visibleGroups(can);

  const [menu, setMenu] = useState(false);
  const [slim, setSlim] = useState(false);
  const [open, setOpen] = useState<Record<string, boolean>>({});

  // Keep current page information available globally.
  useEffect(() => {
    document.documentElement.dataset.page =
      pathname.split('/')[1] || 'home';
  }, [pathname]);

  // Close mobile navigation after navigating.
  useEffect(() => {
    setMenu(false);
  }, [pathname]);

  // Mobile header button communicates with the sidebar.
  useEffect(() => {
    const toggle = () => {
      if (window.matchMedia('(min-width: 64rem)').matches) {
        setSlim(current => !current);
      } else {
        setMenu(current => !current);
      }
    };

    window.addEventListener('unio-menu', toggle);

    return () => {
      window.removeEventListener('unio-menu', toggle);
    };
  }, []);

  // Reset mobile and collapsed states when screen size changes.
  useEffect(() => {
    const media = window.matchMedia('(min-width: 64rem)');

    const handleChange = (event: MediaQueryListEvent) => {
      setMenu(false);

      if (!event.matches) {
        setSlim(false);
      }
    };

    media.addEventListener('change', handleChange);

    return () => {
      media.removeEventListener('change', handleChange);
    };
  }, []);

  // Close the mobile menu with Escape.
  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setMenu(false);
      }
    };

    document.addEventListener('keydown', handleKeyDown);

    return () => {
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, []);

  const toggleDesktopSidebar = () => {
    setSlim(current => !current);
  };

  return (
    <aside
      className={[
        'sidebar relative z-30 shrink-0',
        'border-r border-white/10',
        'bg-slate-950 text-white',
        'transition-[width] duration-200 ease-in-out',
        'lg:sticky lg:top-[60px]',
        'lg:h-[calc(100vh-60px)]',
        'lg:self-start lg:overflow-y-auto',
        slim ? 'lg:w-[76px]' : 'lg:w-[256px]',
      ].join(' ')}
    >
      {/* SIDEBAR CONTROL BAR */}

      <div
        className={[
          'hidden h-[58px] items-center border-b',
          'border-white/[0.08] px-3 lg:flex',
          slim ? 'justify-center' : 'justify-between',
        ].join(' ')}
      >
        <button
          type="button"
          onClick={toggleDesktopSidebar}
          aria-label={
            slim ? 'Expand sidebar' : 'Collapse sidebar'
          }
          title={
            slim ? 'Expand sidebar' : 'Collapse sidebar'
          }
          className="
            grid h-9 w-9 shrink-0 place-items-center
            rounded-lg border border-white/10
            text-slate-300 transition-all duration-150
            hover:border-white/20 hover:bg-white/10
            hover:text-white active:scale-95
            focus-visible:outline focus-visible:outline-2
            focus-visible:outline-offset-2
            focus-visible:outline-teal-300
          "
        >
          <CollapseIcon collapsed={slim} />
        </button>
      </div>

      {/* MOBILE NAVIGATION STATUS */}

      <div className="flex items-center justify-between border-b border-white/[0.08] px-4 py-3 lg:hidden">
        <span className="text-[10px] font-bold uppercase tracking-[0.18em] text-slate-400">
          Workspace navigation
        </span>

        {menu && (
          <button
            type="button"
            onClick={() => setMenu(false)}
            className="rounded-lg px-2 py-1 text-xs font-semibold text-slate-300 hover:bg-white/10 hover:text-white"
            aria-label="Close navigation"
          >
            Close
          </button>
        )}
      </div>

      {/* NAVIGATION CONTENT */}

      <div
        id="primary-navigation"
        className={[
          menu ? 'block' : 'hidden',
          'p-3 lg:block',
        ].join(' ')}
      >
        <nav
          aria-label="Main navigation"
          className="space-y-2"
        >
          {GROUPS.map(group => {
            const groupId = group.label
              .toLowerCase()
              .replace(/[^a-z0-9]+/g, '-');

            if (group.to) {
              return (
                <NavLink
                  key={group.label}
                  to={group.to}
                  end={group.to === '/'}
                  title={slim ? group.label : undefined}
                  className={row}
                >
                  <span className="sidebar-icon"><Icon d={group.icon} /></span>

                  <span
                    className={
                      slim
                        ? 'lg:sr-only'
                        : 'min-w-0 flex-1 truncate'
                    }
                  >
                    {group.label}
                  </span>
                </NavLink>
              );
            }

            const items = group.items!.filter(
              item => admin || !item.admin
            );

            if (!items.length) return null;

            const activeGroup = items.some(
              item =>
                pathname === item.to ||
                pathname.startsWith(item.to + '/')
            );

            const shown = open[group.label] ?? activeGroup;

            return (
              <div key={group.label}>
                <button
                  type="button"
                  title={slim ? group.label : undefined}
                  aria-expanded={slim ? false : shown}
                  aria-controls={`navigation-${groupId}`}
                  onClick={() => {
                    if (slim) {
                      setSlim(false);

                      setOpen(current => ({
                        ...current,
                        [group.label]: true,
                      }));

                      return;
                    }

                    setOpen(current => ({
                      ...current,
                      [group.label]: !shown,
                    }));
                  }}
                  data-active={activeGroup}
                  className={[
                    'flex min-h-[54px] w-full items-center gap-3',
                    'rounded-xl px-3 text-left',
                    'text-[13px] font-semibold tracking-[0.01em]',
                    'transition-all duration-150',
                    'focus-visible:outline focus-visible:outline-2',
                    'focus-visible:outline-offset-2',
                    'focus-visible:outline-teal-300',
                    activeGroup
                      ? 'bg-white/[0.10] text-white'
                      : 'text-slate-200 hover:bg-white/[0.08] hover:text-white',
                    slim ? 'lg:justify-center' : '',
                  ].join(' ')}
                >
                  <span className="sidebar-icon"><Icon d={group.icon} /></span>

                  <span
                    className={
                      slim
                        ? 'lg:sr-only'
                        : 'min-w-0 flex-1 truncate'
                    }
                  >
                    {group.label}
                  </span>

                  <svg
                    aria-hidden="true"
                    viewBox="0 0 20 20"
                    className={[
                      'h-4 w-4 shrink-0 text-slate-400',
                      'transition-transform duration-150',
                      shown ? 'rotate-180' : '',
                      slim ? 'lg:hidden' : '',
                    ].join(' ')}
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.8"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  >
                    <path d="m5 7 5 5 5-5" />
                  </svg>
                </button>

                {shown && (
                  <div
                    id={`navigation-${groupId}`}
                    className={[
                      'mt-2 space-y-1.5',
                      'border-l border-white/15 ml-[25px] pl-3',
                      slim ? 'lg:hidden' : '',
                    ].join(' ')}
                  >
                    {items.map(item => (
                      <NavLink
                        key={item.to}
                        to={item.to}
                        title={item.hint}
                        className={({ isActive }) =>
                          [
                            'flex min-h-[42px] items-center',
                            'rounded-lg px-3 py-2.5',
                            'text-[13px] font-medium tracking-[0.005em] transition-all duration-150',
                            'focus-visible:outline focus-visible:outline-2',
                            'focus-visible:outline-offset-2',
                            'focus-visible:outline-teal-300',
                            isActive
                              ? 'bg-teal-500/20 text-white font-semibold shadow-[inset_2px_0_0_#65C8CE]'
                              : 'text-slate-300 hover:bg-white/[0.08] hover:text-white',
                          ].join(' ')
                        }
                      >
                        {item.label}
                      </NavLink>
                    ))}
                  </div>
                )}
              </div>
            );
          })}
        </nav>

      </div>
    </aside>
  );
}
