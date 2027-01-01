import { useState, type FormEvent } from 'react';
import { call } from '../api/client';
import { useAuth } from '../auth';

type Party = { name: string; phone?: string; address?: string; notes?: string; isActive?: boolean; creditDays?: number; termsDays?: number };
const box = 'mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm';
const btn = 'rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm font-semibold text-slate-700 disabled:opacity-50';

// Edit or disable a customer or vendor. The server enforces permissions and refuses to disable anyone with a balance.
export default function PartyEditor({ kind, id, party, onSaved, onStatus }: {
  kind: 'customer' | 'vendor'; id: string; party: Party; onSaved: () => void; onStatus: (active: boolean) => void;
}) {
  const admin = useAuth().can(kind === 'customer' ? 'customers.manage' : 'purchases.manage');
  const Kind = kind === 'customer' ? 'Customer' : 'Vendor';
  const daysKey = kind === 'customer' ? 'creditDays' : 'termsDays';
  const [form, setForm] = useState<Record<string, string> | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const active = party.isActive !== false;

  async function run(action: string, body: object, after?: () => void) {
    setBusy(true); setError('');
    try {
      await call(action, { [kind + 'Id']: id, ...body });
      setForm(null); after?.(); onSaved();
    } catch (e) { setError(e instanceof Error ? e.message : 'Could not save.'); }
    finally { setBusy(false); }
  }

  function save(e: FormEvent) {
    e.preventDefault();
    const days = form!.days.trim();
    if (!/^\d+$/.test(days) || Number(days) > 365) return setError('Days must be a whole number from 0 to 365.');
    void run('update' + Kind, { name: form!.name, phone: form!.phone, address: form!.address, notes: form!.notes, [daysKey]: Number(days) });
  }

  function toggle() {
    if (active && !window.confirm(`Disable ${party.name}? You can enable them again later.`)) return;
    void run(`set${Kind}Active`, { isActive: !active }, () => onStatus(!active));
  }

  const field = (key: string, label: string, required = false) => (
    <label className="text-sm font-medium text-slate-600">{label}
      <input className={box} required={required} value={form![key]} onChange={e => setForm({ ...form!, [key]: e.target.value })} />
    </label>
  );

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap gap-2">
        {!form && <button type="button" className={btn} onClick={() => { setError(''); setForm({ name: party.name, phone: party.phone || '', address: party.address || '', notes: party.notes || '', days: String(party[daysKey] ?? 0) }); }}>Edit details</button>}
        {admin && <button type="button" className={btn} disabled={busy} onClick={toggle}>{active ? 'Disable' : 'Enable'} {kind}</button>}
      </div>
      {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
      {form && (
        <form onSubmit={save} className="grid gap-3 rounded-xl border border-slate-200 bg-white p-4 sm:grid-cols-2">
          {field('name', 'Name', true)}
          {field('phone', 'Phone')}
          {field('address', 'Address')}
          {field('days', kind === 'customer' ? 'Credit days' : 'Payment terms (days)', true)}
          <div className="sm:col-span-2">{field('notes', 'Notes')}</div>
          <div className="flex gap-2 sm:col-span-2">
            <button className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50" disabled={busy}>{busy ? 'Saving…' : 'Save changes'}</button>
            <button type="button" className={btn} onClick={() => { setForm(null); setError(''); }}>Cancel</button>
          </div>
        </form>
      )}
    </div>
  );
}
