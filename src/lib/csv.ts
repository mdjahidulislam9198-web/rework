// Spreadsheet export (CSV that Excel opens, including Bangla text).
type Cell = string | number | null | undefined;

export function downloadCsv(name: string, rows: Cell[][]) {
  const cell = (v: Cell) => {
    let s = String(v ?? '');
    if (typeof v === 'string' && /^[=+\-@]/.test(s)) s = "'" + s; // stop spreadsheet formulas
    return '"' + s.replace(/"/g, '""') + '"';
  };
  const blob = new Blob(['\ufeff' + rows.map(r => r.map(cell).join(',')).join('\r\n')], { type: 'text/csv;charset=utf-8' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `${name}-${new Date().toLocaleDateString('en-CA')}.csv`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

// Exports every table currently shown on the page.
export function exportTables(name: string) {
  const rows: string[][] = [];
  document.querySelectorAll('main table').forEach(t => {
    t.querySelectorAll('tr').forEach(tr => rows.push(Array.from(tr.children, c => (c as HTMLElement).innerText.replace(/\s+[↑↓↕]$/, '').trim())));
    rows.push([]);
  });
  if (rows.length) downloadCsv(name, rows);
  else window.alert('There is no table to export yet.');
}
