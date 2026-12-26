import { useMemo } from 'react';
import { useStore, type Unit } from '../state/store';

/** Dimensions in the unit chosen by the user. The functions change only with the unit, so they do not force a redraw. */
export function useUnits() {
  const unit = useStore(s => s.unit); return useMemo(() => units(unit), [unit]);
}
/** Inches as on a tape measure: whole ones and a fraction to 1/16, for example “47 1/4”. */
export function fraction(mm: number): string {
  const n = Math.round(mm / 25.4 * 16), a = Math.abs(n), whole = Math.floor(a / 16), r = a % 16, g = r & -r;
  return (n < 0 ? '-' : '') + (r ? `${whole ? `${whole} ` : ''}${r / g}/${16 / g}` : String(whole));
}
export function units(unit: Unit) {
  const inch = (mm: number) => `${fraction(mm)} in`;
  /** a dimension in the chosen unit */
  const len = (mm: number) => (unit === 'in' ? inch(mm) : `${Math.round(mm)} mm`);
  /** an engine message: “123 mm” becomes inches when needed */
  const msg = (s: string) => (unit === 'in' ? s.replace(/(?:(\d+(?:\.\d+)?)×)?(\d+(?:\.\d+)?) mm/g, (_, a: string | undefined, b: string) => (a ? `${fraction(Number(a))}×${inch(Number(b))}` : inch(Number(b)))) : s);
  const long = (mm: number) => (unit === 'in' ? `${(mm / 304.8).toFixed(1)} ft` : `${(mm / 1000).toFixed(1)} m`);
  /** cable length: 1.5 m, 1.25 m */
  const metres = (mm: number) => (unit === 'in' ? `${Math.round(mm / 304.8 * 10) / 10} ft` : `${Math.round(mm / 10) / 100} m`);
  return { unit, len, msg, long, metres };
}
