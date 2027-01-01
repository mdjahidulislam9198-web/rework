import { useEffect, useState } from 'react';
import { call } from '../api/client';

type U = { id: string; username: string; fullName: string; role: 'ADMIN' | 'STAFF'; isActive: boolean; permissions: string[] };
type Data = { catalog: { key: string; label: string }[]; mine: string[]; me: string; users: U[] };

export default function Access() {
  const [data, setData] = useState<Data | null>(null);
  const [uid, setUid] = useState('');
  const [changes, setChanges] = useState<Record<string, boolean>>({});
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [msg, setMsg] = useState('');

  const load = () => call<Data>('listAccess', {}).then(setData).catch((e: any) => setErr(e.message));
  useEffect(() => { load(); }, []);

  if (!data) return <p className="text-sm text-slate-600">{err || 'Loading permissions…'}</p>;
  const user = data.users.find(u => u.id === uid);
  const on = (k: string) => changes[k] ?? !!user?.permissions.includes(k);
  const locked = !user || user.id === data.me || !user.isActive
    || (user.role === 'ADMIN' && !user.permissions.every(p => data.mine.includes(p)));
  const promotes = user?.role === 'STAFF' && data.catalog.every(p => on(p.key));

  async function save() {
    setBusy(true); setErr(''); setMsg('');
    try {
      const r = await call<{ promoted: boolean }>('setAccess', { userId: uid, changes });
      setChanges({});
      setMsg(r.promoted ? user!.fullName + ' is now an Admin.' : 'Permissions saved.');
      await load();
    } catch (e: any) { setErr(e.message); }
    finally { setBusy(false); }
  }

  return (
    <div className="max-w-2xl space-y-4">
      {err && <p role="alert" className="border border-red-200 bg-red-50 p-3 text-sm text-red-800">{err}</p>}
      {msg && <p role="status" className="border border-green-200 bg-green-50 p-3 text-sm text-green-800">{msg}</p>}
      <label className="block text-sm font-semibold">User
        <select className="mt-1 w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5" value={uid}
          onChange={e => { setUid(e.target.value); setChanges({}); setMsg(''); setErr(''); }}>
          <option value="">Choose a user…</option>
          {data.users.map(u => <option key={u.id} value={u.id}>{u.fullName} ({u.username}, {u.role === 'ADMIN' ? 'Admin' : 'Staff'}{u.isActive ? '' : ', disabled'})</option>)}
        </select>
      </label>
      {user && (
        <div className="rounded-2xl border border-slate-200 bg-white p-4">
          {user.id === data.me && <p className="mb-3 text-sm text-slate-600">You cannot change your own permissions.</p>}
          <ul className="divide-y divide-slate-100">
            {data.catalog.map(p => (
              <li key={p.key}>
                <label className="flex items-center justify-between gap-3 py-3 text-sm">
                  <span>{p.label}{!data.mine.includes(p.key) && <span className="block text-xs text-slate-500">You do not hold this one</span>}</span>
                  <input type="checkbox" className="h-5 w-5" checked={on(p.key)}
                    disabled={busy || locked || !data.mine.includes(p.key)}
                    onChange={e => setChanges({ ...changes, [p.key]: e.target.checked })} />
                </label>
              </li>
            ))}
          </ul>
          {promotes && <p className="mt-3 border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">Saving gives {user.fullName} every permission and makes them an Admin.</p>}
          <button className="mt-4 rounded-xl bg-sky-700 px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-50"
            disabled={busy || locked || !Object.keys(changes).length} onClick={save}>
            {promotes ? 'Save and make Admin' : 'Save permissions'}
          </button>
        </div>
      )}
    </div>
  );
}
