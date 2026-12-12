// ═══ Money and quantity helpers: the browser shows/enters decimals; the server only ever sees integers ═══
// Money = integer poisha (1 BDT = 100). Quantity = integer thousandths (1.5 = 1500).
export const bdt = (p: number) => '৳' + (p / 100).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
export const qtyFmt = (m: number) => (m / 1000).toLocaleString('en-IN', { maximumFractionDigits: 3 });
// Commas are accepted only as thousand or lakh separators, so "12,50" is rejected instead of read as 1250.
const plain = (t: string) => (/^-?(\d{1,3}(,\d{3})+|\d{1,2}(,\d{2})*,\d{3})(\.\d+)?$/.test(t) ? t.replace(/,/g, '') : t);
export function parseBdt(s: string): number | null {          // "1,234.5" → 123450; invalid → null
  const t = plain(s.trim());
  if (!/^\d+(\.\d{1,2})?$/.test(t)) return null;
  const [i, f = ''] = t.split('.');
  return Number(i) * 100 + Number((f + '00').slice(0, 2));
}
export function parseQty(s: string, signed = false): number | null {   // "2.5" → 2500; "-3" (if signed) → -3000
  const t = plain(s.trim());
  if (!(signed ? /^-?\d+(\.\d{1,3})?$/ : /^\d+(\.\d{1,3})?$/).test(t)) return null;
  const [i, f = ''] = t.replace('-', '').split('.');
  const v = Number(i) * 1000 + Number((f + '000').slice(0, 3));
  return t.startsWith('-') ? -v : v;
}
