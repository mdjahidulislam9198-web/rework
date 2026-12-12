// ═══ Units: ONE list used by Inventory, Sell and Purchases.
//     whole = countable units. They must not take decimals (2.5 pcs makes no sense; 2.5 ft does).
//     To add a unit, add one line here. ═══
export const UNITS: { v: string; label: string; whole: boolean }[] = [
  { v: 'pcs', label: 'pcs (pieces)', whole: true }, { v: 'm', label: 'm (metre)', whole: false }, { v: 'ft', label: 'ft (feet)', whole: false },
  { v: 'kg', label: 'kg', whole: false }, { v: 'box', label: 'box', whole: false }, { v: 'roll', label: 'roll', whole: false },
  { v: 'set', label: 'set', whole: true }, { v: 'pair', label: 'pair', whole: true }, { v: 'pack', label: 'pack', whole: false }, { v: 'ltr', label: 'ltr (litre)', whole: false },
];
export const isWhole = (unit: string) => !!UNITS.find(u => u.v === unit)?.whole;
// qty is in thousandths (1.5 = 1500), exactly as parseQty returns it.
export const notWhole = (unit: string, qty: number | null) => qty !== null && isWhole(unit) && qty % 1000 !== 0;
