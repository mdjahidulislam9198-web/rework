import { useEffect, useState } from 'react';
import { call } from '../api/client';
import { bdt, qtyFmt } from '../lib/money';

// Newest 200 stock movements of one product. The server sends value columns to Admins only.
export default function StockHistory({ productId, name, onClose }: { productId: string; name: string; onClose: () => void }) {
  const [rows, setRows] = useState<any[] | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    call<any[]>('getProductHistory', { productId }).then(setRows).catch(e => setError(e.message));
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    document.addEventListener('keydown', key);
    return () => document.removeEventListener('keydown', key);
  }, [productId]);

  const value = !!rows?.some(r => r.valueChange !== undefined);
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/40 p-3" onMouseDown={e => { if (e.target === e.currentTarget) onClose(); }}>
      <div role="dialog" aria-modal="true" aria-label={'Stock history of ' + name} className="flex max-h-[85vh] w-full max-w-3xl flex-col rounded-2xl bg-white shadow-2xl">
        <div className="flex items-center justify-between gap-3 border-b border-slate-200 p-4">
          <h3 className="font-bold text-slate-900">Stock history: {name}</h3>
          <button type="button" autoFocus className="rounded-lg border border-slate-200 px-3 py-1.5 text-sm" onClick={onClose}>Close</button>
        </div>
        <div className="overflow-auto p-4">
          {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
          {!rows && !error && <p className="text-sm text-slate-500">Loading…</p>}
          {rows && !rows.length && <p className="text-sm text-slate-500">No stock movements yet.</p>}
          {!!rows?.length && (
            <table className="w-full text-left text-sm">
              <thead><tr><th>Date</th><th>Type</th><th>Reference</th><th className="text-right">Change</th><th className="text-right">Balance</th>{value && <th className="text-right">Value change</th>}</tr></thead>
              <tbody>{rows.map((r, i) => (
                <tr key={i} className="border-t">
                  <td className="whitespace-nowrap">{r.date}</td><td>{String(r.type).replace(/_/g, ' ').toLowerCase()}</td><td>{r.refId}</td>
                  <td className="text-right">{r.qtyChange > 0 ? '+' : ''}{qtyFmt(r.qtyChange)}</td><td className="text-right">{qtyFmt(r.qtyAfter)}</td>
                  {value && <td className="text-right">{bdt(r.valueChange)}</td>}
                </tr>
              ))}</tbody>
            </table>
          )}
        </div>
      </div>
    </div>
  );
}
