
import { useEffect, useState } from 'react';
import { NavLink, useLocation } from 'react-router-dom';

// ---------------------------------------------------------
// NAVIGATION TYPES
// ---------------------------------------------------------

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

// ---------------------------------------------------------
// NAVIGATION CONFIGURATION
// ---------------------------------------------------------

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
      {
        to: '/sell',
        label: 'Sell',
        hint: 'Create a new sale',
      },
      {
        to: '/sales',
        label: 'Sales',
        hint: 'Invoices and payments',
      },
      {
        to: '/customers',
        label: 'Customers',
        hint: 'Contacts and balances',
      },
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
      {
        to: '/account',
        label: 'Account',
        hint: 'Your profile and password',
      },
    ],
  },
];

// ---------------------------------------------------------
// NAVIGATION ICON
// ---------------------------------------------------------

function Icon({ d }: { d: string }) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      className="h-5 w-5 shrink-0"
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

// ---------------------------------------------------------
// NAVIGATION LINK STYLE
// ---------------------------------------------------------

const row = ({ isActive }: { isActive: boolean }) =>
  [
    'flex min-h-11 items-center gap-3 rounded-lg px-3 py-2',
    'font-medium transition-all duration-150',
    isActive
      ? 'bg-accent text-white shadow-sm'
      : 'text-slate-300 hover:bg-white/10 hover:text-white',
  ].join(' ');

// ---------------------------------------------------------
// SIDEBAR COMPONENT
// ---------------------------------------------------------

export default function NavBar({
  admin,
}: {
  admin: boolean;
}) {
  const { pathname } = useLocation();

  const [menu, setMenu] = useState(false);
  const [slim, setSlim] = useState(false);

  const [open, setOpen] = useState<Record<string, boolean>>({});

  // Update current page identifier.
  useEffect(() => {
    document.documentElement.dataset.page =
      pathname.split('/')[1] || 'home';
  }, [pathname]);

  // Close mobile navigation after route changes.
  useEffect(() => {
    setMenu(false);
  }, [pathname]);

  // Handle the global header navigation toggle.
  //
  // Desktop: collapse or expand sidebar.
  // Mobile/tablet: open or close navigation.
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

  // Keep navigation expanded when changing to mobile.
  useEffect(() => {
    const media = window.matchMedia('(min-width: 64rem)');

    const handleChange = (event: MediaQueryListEvent) => {
      if (!event.matches) {
        setSlim(false);
      } else {
        setMenu(false);
      }
    };

    media.addEventListener('change', handleChange);

    return () => {
      media.removeEventListener('change', handleChange);
    };
  }, []);

  // -------------------------------------------------------
  // RENDER
  // -------------------------------------------------------

  return (
    <aside
      className={[
        'sidebar relative z-30 shrink-0',
        'border-r border-white/10',
        'bg-slate-950 text-white',
        'transition-[width] duration-200 ease-in-out',

        // Desktop sidebar dimensions.
        'lg:sticky lg:top-[60px]',
        'lg:h-[calc(100vh-60px)]',
        'lg:self-start lg:overflow-y-auto',

        slim ? 'lg:w-[76px]' : 'lg:w-[256px]',
      ].join(' ')}
    >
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
            // -------------------------------------------------
            // DIRECT NAVIGATION ITEM
            // -------------------------------------------------

            if (group.to) {
              return (
                <NavLink
                  key={group.label}
                  to={group.to}
                  end={group.to === '/'}
                  title={slim ? group.label : undefined}
                  className={row}
                >
                  <Icon d={group.icon} />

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

            // -------------------------------------------------
            // GROUP NAVIGATION ITEM
            // -------------------------------------------------

            const items = group.items!.filter(
              item => admin || !item.admin
            );

            if (!items.length) return null;

            const activeGroup = items.some(
              item =>
                pathname === item.to ||
                pathname.startsWith(item.to + '/')
            );

            const shown =
              open[group.label] ?? activeGroup;

            return (
              <div key={group.label}>
                <button
                  type="button"
                  title={slim ? group.label : undefined}
                  aria-expanded={slim ? false : shown}
                  onClick={() => {
                    if (slim) {
                      setSlim(false);
                      setOpen({
                        ...open,
                        [group.label]: true,
                      });
                      return;
                    }

                    setOpen({
                      ...open,
                      [group.label]: !shown,
                    });
                  }}
                  className={[
                    'flex min-h-11 w-full items-center gap-3',
                    'rounded-lg px-3 text-left',
                    'font-semibold transition-all duration-150',
                    activeGroup
                      ? 'bg-white/10 text-white'
                      : 'text-slate-300 hover:bg-white/10 hover:text-white',
                  ].join(' ')}
                >
                  <Icon d={group.icon} />

                  <span
                    className={
                      slim
                        ? 'lg:sr-only'
                        : 'min-w-0 flex-1 truncate'
                    }
                  >
                    {group.label}
                  </span>

                  <span
                    aria-hidden="true"
                    className={[
                      'text-xs text-slate-400',
                      slim ? 'lg:hidden' : '',
                    ].join(' ')}
                  >
                    {shown ? '▾' : '▸'}
                  </span>
                </button>

                {/* GROUP CHILDREN */}

                {shown && (
                  <div
                    className={[
                      'mt-1 space-y-1',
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
                            'flex min-h-10 items-center',
                            'rounded-lg py-2 pr-3',
                            'text-sm transition-all duration-150',
                            'border-l-2',
                            isActive
                              ? 'border-teal-300 bg-teal-500/20 text-white font-semibold'
                              : 'border-transparent pl-0 text-slate-400 hover:bg-white/10 hover:text-white',
                          ].join(' ')
                        }
                      >
                        <span className="pl-10">
                          {item.label}
                        </span>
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
