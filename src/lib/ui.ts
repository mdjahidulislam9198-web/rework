// ═══ Small shared helpers: success message, reason box, CSV download ═══
export function toast(text: string) {
  const d = document.createElement('div'); d.setAttribute('role', 'status'); d.textContent = text;
  d.className = 'fixed bottom-4 left-1/2 z-50 -translate-x-1/2 rounded-md bg-green-800 px-4 py-2 text-white shadow-lg';
  document.body.appendChild(d); setTimeout(() => d.remove(), 3000);
}
export function ask(question: string): Promise<string | null> {
  return new Promise(done => {
    const d = document.createElement('dialog'); d.className = 'm-auto w-80 rounded-lg p-4 shadow-xl backdrop:bg-black/40';
    d.innerHTML = '<form method="dialog" class="space-y-3"><label class="block text-sm font-medium"><span></span><textarea required class="mt-1 w-full rounded-md border border-slate-300 p-2"></textarea></label><div class="flex justify-end gap-3"><button value="no" formnovalidate class="px-3 py-2">Cancel</button><button value="yes" class="rounded-md bg-red-700 px-4 py-2 text-white">Reverse</button></div></form>';
    d.querySelector('span')!.textContent = question;
    d.onclose = () => { const v = d.querySelector('textarea')!.value.trim(); d.remove(); done(d.returnValue === 'yes' && v ? v : null); };
    document.body.appendChild(d); d.showModal();
  });
}
export function downloadCsv(name: string, rows: (string | number)[][]) {
  const cell = (v: string | number) => { let s = String(v); if (typeof v === 'string' && /^[=+\-@]/.test(s)) s = "'" + s; return '"' + s.replace(/"/g, '""') + '"'; };
  const url = URL.createObjectURL(new Blob(['\ufeff' + rows.map(r => r.map(cell).join(',')).join('\n')], { type: 'text/csv' }));
  const a = document.createElement('a'); a.href = url; a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(url), 10000);
}
