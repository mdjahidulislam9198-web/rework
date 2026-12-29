
import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { call } from '../api/client';
import { useAuth } from '../auth';

type User = {
  id: string;
  username: string;
  fullName: string;
  role: string;
  isActive: boolean;
  activated: boolean;
  locked: boolean;
};

const field =
  'mt-1 w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm outline-none transition focus:border-indigo-400 focus:ring-2 focus:ring-indigo-100';

const primary =
  'inline-flex items-center justify-center rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-indigo-700 disabled:opacity-50';

const secondary =
  'inline-flex items-center justify-center rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 transition hover:bg-slate-50 disabled:opacity-50';

function userStatus(user: User) {
  if (!user.isActive) return 'Disabled';
  if (user.locked) return 'Locked';
  if (!user.activated) return 'Awaiting activation';
  return 'Active';
}

function Status({ user }: { user: User }) {
  const status = userStatus(user);

  const styles: Record<string, string> = {
    Active: 'bg-emerald-50 text-emerald-700',
    Disabled: 'bg-slate-100 text-slate-500',
    Locked: 'bg-red-50 text-red-700',
    'Awaiting activation': 'bg-amber-50 text-amber-700',
  };

  return (
    <span
      className={
        'inline-flex items-center rounded-full px-2.5 py-1 text-xs font-semibold ' +
        (styles[status] || styles.Disabled)
      }
    >
      <span className="mr-1.5 h-1.5 w-1.5 rounded-full bg-current" />
      {status}
    </span>
  );
}

function Metric({
  label,
  value,
  description,
  icon,
}: {
  label: string;
  value: number;
  description: string;
  icon: string;
}) {
  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-sm font-medium text-slate-500">{label}</p>
          <p className="mt-2 text-3xl font-bold tracking-tight text-slate-900">
            {value}
          </p>
          <p className="mt-1 text-xs text-slate-400">{description}</p>
        </div>
        <span className="grid h-10 w-10 place-items-center rounded-xl bg-indigo-50 text-lg text-indigo-600">
          {icon}
        </span>
      </div>
    </div>
  );
}

export default function Users() {
  const me = useAuth().user;
  const [users, setUsers] = useState<User[]>([]);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [showForm, setShowForm] = useState(false);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState('');
  const [creating, setCreating] = useState(false);
  const [search, setSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState('ALL');
  const [statusFilter, setStatusFilter] = useState('ALL');

  const [username, setUsername] = useState('');
  const [fullName, setFullName] = useState('');
  const [role, setRole] = useState('STAFF');

  async function load() {
    try {
      const result = await call<User[]>('listUsers');
      setUsers(result || []);
      setError('');
    } catch (reason) {
      setError(
        reason instanceof Error ? reason.message : 'Unable to load users.'
      );
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    load();
  }, []);

  const activeCount = users.filter(
    user => user.isActive && user.activated && !user.locked
  ).length;

  const pendingCount = users.filter(
    user => user.isActive && !user.activated && !user.locked
  ).length;

  const disabledCount = users.filter(user => !user.isActive).length;

  const filteredUsers = useMemo(() => {
    const term = search.trim().toLowerCase();

    return users.filter(user => {
      const matchesSearch =
        !term ||
        user.username.toLowerCase().includes(term) ||
        user.fullName.toLowerCase().includes(term);

      const matchesRole =
        roleFilter === 'ALL' || user.role === roleFilter;

      const matchesStatus =
        statusFilter === 'ALL' || userStatus(user) === statusFilter;

      return matchesSearch && matchesRole && matchesStatus;
    });
  }, [users, search, roleFilter, statusFilter]);

  async function createUser(event: FormEvent) {
    event.preventDefault();
    setError('');
    setNotice('');

    setCreating(true);

    try {
      const result = await call<{ setupCode: string }>('createUser', {
        username: username.trim().toLowerCase(),
        fullName: fullName.trim(),
        role,
      });

      setNotice(
        `Setup code for ${username.trim()}: ${result.setupCode} (shown once, valid for 24 hours). Give it to the user privately.`
      );

      setUsername('');
      setFullName('');
      setRole('STAFF');
      setShowForm(false);
      await load();
    } catch (reason) {
      setError(
        reason instanceof Error ? reason.message : 'Unable to create user.'
      );
    } finally {
      setCreating(false);
    }
  }

  async function runUserAction(
    user: User,
    action: 'reset' | 'toggle'
  ) {
    const question =
      action === 'reset'
        ? `Reset ${user.username}? Their password stops working at once.`
        : user.isActive
          ? `Disable ${user.username}? They are signed out at once.`
          : '';
    if (question && !window.confirm(question)) return;

    setError('');
    setNotice('');
    setBusyId(user.id);

    try {
      if (action === 'reset') {
        const result = await call<{ setupCode: string }>('resetSetupCode', {
          userId: user.id,
        });

        setNotice(
          `New setup code for ${user.username}: ${result.setupCode} (shown once, valid for 24 hours). Give it to the user privately.`
        );
      } else {
        await call('setUserActive', {
          userId: user.id,
          isActive: !user.isActive,
        });
      }

      await load();
    } catch (reason) {
      setError(
        reason instanceof Error ? reason.message : 'The action failed.'
      );
    } finally {
      setBusyId('');
    }
  }

  return (
    <div className="space-y-6 pb-8">
      {/* Header */}
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <p className="text-xs font-semibold uppercase tracking-widest text-indigo-600">
            Administration
          </p>
          <h1 className="mt-2 text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
            User management
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Manage staff accounts, roles and account access.
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            className={secondary}
            onClick={load}
            disabled={loading}
          >
            ↻ Refresh
          </button>

          <button
            type="button"
            className={primary}
            onClick={() => {
              setShowForm(value => !value);
              setError('');
              setNotice('');
            }}
          >
            {showForm ? 'Close form' : '＋ Add user'}
          </button>
        </div>
      </div>

      {/* Feedback */}
      {error && (
        <div
          role="alert"
          className="flex items-start justify-between gap-3 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700"
        >
          <span>{error}</span>
          <button
            type="button"
            onClick={() => setError('')}
            aria-label="Dismiss error"
            className="font-bold"
          >
            ×
          </button>
        </div>
      )}

      {notice && (
        <div
          role="status"
          className="rounded-2xl border border-amber-200 bg-amber-50 p-4"
        >
          <div className="flex items-start gap-3">
            <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-amber-100 text-amber-700">
              !
            </span>
            <div className="min-w-0">
              <p className="font-semibold text-amber-900">
                One-time setup code
              </p>
              <p className="mt-1 break-words font-mono text-sm text-amber-800">
                {notice}
              </p>
              <p className="mt-2 text-xs text-amber-700">
                Store this securely. The code is valid for 24 hours.
              </p>
              <button
                type="button"
                className="mt-2 text-xs font-semibold text-amber-900 underline"
                onClick={() => setNotice('')}
              >
                Dismiss
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Overview */}
      <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Metric
          label="Total accounts"
          value={users.length}
          description="All registered users"
          icon="♙"
        />
        <Metric
          label="Active users"
          value={activeCount}
          description="Activated and enabled"
          icon="✓"
        />
        <Metric
          label="Awaiting activation"
          value={pendingCount}
          description="Setup code not yet used"
          icon="◷"
        />
        <Metric
          label="Disabled accounts"
          value={disabledCount}
          description="Access switched off"
          icon="⊘"
        />
      </section>

      {/* Create user */}
      {showForm && (
        <section className="overflow-hidden rounded-2xl border border-indigo-100 bg-white shadow-sm">
          <div className="border-b border-slate-100 bg-indigo-50/50 px-5 py-4">
            <h2 className="font-bold text-slate-900">Create a staff account</h2>
            <p className="mt-1 text-xs text-slate-500">
              The new user will receive a one-time setup code.
            </p>
          </div>

          <form onSubmit={createUser} className="space-y-4 p-5">
            <div className="grid gap-4 md:grid-cols-3">
              <label className="block text-sm font-medium text-slate-700">
                Username *
                <input
                  className={field}
                  value={username}
                  onChange={event => setUsername(event.target.value)}
                  autoComplete="off"
                  required
                />
              </label>

              <label className="block text-sm font-medium text-slate-700">
                Full name *
                <input
                  className={field}
                  value={fullName}
                  onChange={event => setFullName(event.target.value)}
                  required
                />
              </label>

              <label className="block text-sm font-medium text-slate-700">
                Account role
                <select
                  className={field}
                  value={role}
                  onChange={event => setRole(event.target.value)}
                >
                  <option value="STAFF">Staff</option>
                  <option value="ADMIN">Admin</option>
                </select>
              </label>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-4">
              <p className="text-xs text-slate-500">
                Only assign Admin access when it is genuinely required.
              </p>
              <button
                type="submit"
                className={primary}
                disabled={creating}
              >
                {creating ? 'Creating account…' : 'Create account'}
              </button>
            </div>
          </form>
        </section>
      )}

      {/* User list */}
      <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        <div className="border-b border-slate-100 px-5 py-4">
          <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
            <div>
              <h2 className="font-bold text-slate-900">Staff accounts</h2>
              <p className="mt-1 text-xs text-slate-500">
                {filteredUsers.length} of {users.length} accounts shown
              </p>
            </div>
          </div>

          <div className="mt-4 grid gap-3 sm:grid-cols-3">
            <label className="block text-xs font-semibold text-slate-500 sm:col-span-1">
              Search users
              <input
                className={field}
                placeholder="Name or username..."
                value={search}
                onChange={event => setSearch(event.target.value)}
              />
            </label>

            <label className="block text-xs font-semibold text-slate-500">
              Role
              <select
                className={field}
                value={roleFilter}
                onChange={event => setRoleFilter(event.target.value)}
              >
                <option value="ALL">All roles</option>
                <option value="ADMIN">Admin</option>
                <option value="STAFF">Staff</option>
              </select>
            </label>

            <label className="block text-xs font-semibold text-slate-500">
              Account status
              <select
                className={field}
                value={statusFilter}
                onChange={event => setStatusFilter(event.target.value)}
              >
                <option value="ALL">All statuses</option>
                <option value="Active">Active</option>
                <option value="Awaiting activation">Awaiting activation</option>
                <option value="Locked">Locked</option>
                <option value="Disabled">Disabled</option>
              </select>
            </label>
          </div>
        </div>

        {loading && users.length === 0 ? (
          <div className="px-5 py-12 text-center text-sm text-slate-500">
            Loading user accounts…
          </div>
        ) : filteredUsers.length === 0 ? (
          <div className="px-5 py-14 text-center">
            <div className="mx-auto grid h-12 w-12 place-items-center rounded-2xl bg-slate-100 text-xl text-slate-500">
              ♙
            </div>
            <p className="mt-3 font-semibold text-slate-800">
              No matching users
            </p>
            <p className="mt-1 text-sm text-slate-500">
              Try changing your search or filters.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[760px] text-left text-sm">
              <thead className="bg-slate-50 text-xs uppercase tracking-wider text-slate-500">
                <tr>
                  <th className="px-5 py-3 font-semibold">User</th>
                  <th className="px-5 py-3 font-semibold">Role</th>
                  <th className="px-5 py-3 font-semibold">Status</th>
                  <th className="px-5 py-3 text-right font-semibold">
                    Account actions
                  </th>
                </tr>
              </thead>

              <tbody className="divide-y divide-slate-100">
                {filteredUsers.map(user => (
                  <tr key={user.id} className="transition hover:bg-slate-50/70">
                    <td className="px-5 py-4">
                      <div className="flex items-center gap-3">
                        <div className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-indigo-50 font-bold uppercase text-indigo-700">
                          {(user.fullName || user.username || '?')
                            .charAt(0)}
                        </div>
                        <div className="min-w-0">
                          <p className="font-semibold text-slate-900">
                            {user.fullName}
                          </p>
                          <p className="mt-0.5 text-xs text-slate-500">
                            @{user.username}
                          </p>
                        </div>
                      </div>
                    </td>

                    <td className="px-5 py-4">
                      <span
                        className={
                          'rounded-lg px-2.5 py-1.5 text-xs font-semibold ' +
                          (user.role === 'ADMIN'
                            ? 'bg-violet-50 text-violet-700'
                            : 'bg-slate-100 text-slate-600')
                        }
                      >
                        {user.role === 'ADMIN' ? 'Admin' : 'Staff'}
                      </span>
                    </td>

                    <td className="px-5 py-4">
                      <Status user={user} />
                    </td>

                    <td className="px-5 py-4">
                      <div className="flex justify-end gap-2">
                        <button
                          type="button"
                          className="rounded-lg border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-100 disabled:opacity-50"
                          disabled={busyId === user.id || user.id === me?.id}
                          title={user.id === me?.id ? 'You cannot do this to your own account' : undefined}
                          onClick={() => runUserAction(user, 'reset')}
                        >
                          {busyId === user.id
                            ? 'Please wait…'
                            : 'Reset setup code'}
                        </button>

                        <button
                          type="button"
                          className={
                            'rounded-lg px-3 py-2 text-xs font-semibold transition disabled:opacity-50 ' +
                            (user.isActive
                              ? 'border border-red-200 text-red-600 hover:bg-red-50'
                              : 'border border-emerald-200 text-emerald-700 hover:bg-emerald-50')
                          }
                          disabled={busyId === user.id || user.id === me?.id}
                          title={user.id === me?.id ? 'You cannot do this to your own account' : undefined}
                          onClick={() => runUserAction(user, 'toggle')}
                        >
                          {user.isActive ? 'Disable' : 'Enable'}
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        <div className="border-t border-slate-100 px-5 py-3 text-xs text-slate-400">
          Account permissions are enforced by the server. Changes may affect
          the user's ability to sign in.
        </div>
      </section>
    </div>
  );
}
