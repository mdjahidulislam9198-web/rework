import { useState, type FormEvent } from 'react';
import { call } from '../api/client';
import { useAuth } from '../auth';
import { deriveKey, randomSalt, ITERATIONS } from '../lib/crypto';

const field = 'mt-1 w-full rounded-md border border-slate-300 px-3 py-2';

// ═══ Your profile and password. The password never leaves the browser; only derived keys are sent. ═══
export default function Account() {
  const { user } = useAuth();
  const [current, setCurrent] = useState(''); const [next, setNext] = useState(''); const [confirm, setConfirm] = useState('');
  const [error, setError] = useState(''); const [message, setMessage] = useState(''); const [busy, setBusy] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault(); setError(''); setMessage('');
    if (next.length < 10) return setError('Choose a new password of at least 10 characters.');
    if (next !== confirm) return setError('The two new passwords do not match.');
    setBusy(true);
    try {
      const p = await call<{ salt: string; iterations: number }>('getLoginParams', { username: user!.username });
      const oldKey = await deriveKey(current, p.salt, p.iterations);
      const newSalt = randomSalt();
      const newKey = await deriveKey(next, newSalt, ITERATIONS);
      await call('changePassword', { oldKey, newKey, newSalt, iterations: ITERATIONS });
      setCurrent(''); setNext(''); setConfirm('');
      setMessage('Password changed. Any other signed-in devices have been signed out.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not change the password.');
    } finally { setBusy(false); }
  }

  return (
    <div className="max-w-lg space-y-4">
      <h2 className="font-bold">Account</h2>
      <div className="rounded-md border border-slate-200 bg-white p-4 text-sm">
        <p className="font-semibold">{user?.fullName}</p>
        <p className="text-slate-600">@{user?.username} · {user?.role === 'ADMIN' ? 'Admin' : 'Staff'}</p>
      </div>
      <form onSubmit={submit} className="space-y-3 rounded-md border border-slate-200 bg-white p-4">
        <h3 className="font-semibold">Change password</h3>
        <label className="block text-sm font-medium">Current password<input type="password" autoComplete="current-password" className={field} value={current} onChange={e => setCurrent(e.target.value)} required /></label>
        <label className="block text-sm font-medium">New password (10+ characters)<input type="password" autoComplete="new-password" className={field} value={next} onChange={e => setNext(e.target.value)} required /></label>
        <label className="block text-sm font-medium">Repeat new password<input type="password" autoComplete="new-password" className={field} value={confirm} onChange={e => setConfirm(e.target.value)} required /></label>
        {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
        {message && <p role="status" className="text-sm text-green-700">{message}</p>}
        <button disabled={busy} className="w-full rounded-lg bg-slate-900 px-4 py-2 font-semibold text-white disabled:opacity-60">{busy ? 'Please wait…' : 'Change password'}</button>
      </form>
    </div>
  );
}
