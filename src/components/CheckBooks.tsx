import { useState } from 'react';
import { call } from '../api/client';

// Runs the server's reconciliation: ledger problems are reported, stock totals are recalculated if they drifted.
export default function CheckBooks() {
  const [result, setResult] = useState<{ ok: boolean; issues: string[]; repaired: string[] } | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function run() {
    setBusy(true); setError(''); setResult(null);
    try { setResult(await call('runReconcile')); }
    catch (e) { setError(e instanceof Error ? e.message : 'Could not check the books.'); }
    finally { setBusy(false); }
  }

  return (
    <div className="space-y-2 print:hidden">
      <button type="button" className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm font-semibold text-slate-700 disabled:opacity-50" disabled={busy} onClick={run}>{busy ? 'Checking…' : 'Check books'}</button>
      {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
      {result && (
        <div role="status" className={'rounded-xl border p-3 text-sm ' + (result.ok ? 'border-emerald-200 bg-emerald-50 text-emerald-800' : 'border-red-200 bg-red-50 text-red-800')}>
          <p className="font-semibold">{result.ok ? 'Books are consistent.' : 'Problems found. Do not edit the sheets by hand; note these and get them reviewed.'}</p>
          {[...result.issues, ...result.repaired].map((line, i) => <p key={i}>{line}</p>)}
        </div>
      )}
    </div>
  );
}
