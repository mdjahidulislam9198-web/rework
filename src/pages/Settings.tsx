import { useEffect, useState, type FormEvent } from 'react';
import { call } from '../api/client';

const box = 'w-full rounded-md border border-slate-300 px-3 py-2';
const FIELDS: [string, string, string][] = [
  ['BusinessName', 'Business name', 'Printed at the top of every invoice'], ['BusinessAddress', 'Address', ''], ['BusinessPhone', 'Phone', ''],
  ['BIN', 'BIN (VAT registration number)', 'Printed only when VAT is switched on'], ['InvoicePrefix', 'Invoice number prefix', 'Letters/digits, e.g. INV → INV-000001'],
  ['LogoFileId', 'Logo (Drive file id, optional)', 'Upload a small image (under 200 KB) to the Invoices folder in Google Drive; paste its file id'],
];

// ═══ Business details (Admin). These appear on invoices. ═══
export default function Settings() {
  const [v, setV] = useState<Record<string, string>>({}); const [msg, setMsg] = useState(''); const [err, setErr] = useState('');
  useEffect(() => { call<Record<string, any>>('getSettings', {}).then(s => { const o: Record<string, string> = {}; FIELDS.forEach(([k]) => (o[k] = s[k] === undefined ? '' : String(s[k]))); setV(o); }).catch(e => setErr(e.message)); }, []);
  async function save(e: FormEvent) {
    e.preventDefault(); setErr(''); setMsg('');
    try { await call('updateSettings', { values: v }); setMsg('Saved. New invoices use these details. (Settings can take up to 2 minutes to show everywhere.)'); } catch (x: any) { setErr(x.message); }
  }
  return (
    <form onSubmit={save} className="max-w-lg space-y-3"><h2 className="text-xl font-semibold">Business details</h2>
      {err && <p role="alert" className="text-sm text-red-700">{err}</p>}{msg && <p className="text-sm text-green-700">{msg}</p>}
      {FIELDS.map(([k, label, hint]) => (<div key={k}><label className="block text-sm text-slate-600">{label}</label>
        <input className={box} value={v[k] ?? ''} onChange={e => setV({ ...v, [k]: e.target.value })} />{hint && <p className="text-xs text-slate-500">{hint}</p>}</div>))}
      <button className="rounded-md bg-slate-900 px-4 py-2 text-white">Save</button></form>
  );
}
