import { useMemo } from 'react';
import { useStore, type Unit } from '../state/store';

/** Wymiary w jednostce wybranej przez użytkownika. Funkcje zmieniają się tylko z jednostką, więc nie wymuszają rysowania od nowa. */
export function useUnits() {
  const unit = useStore(s => s.unit); return useMemo(() => units(unit), [unit]);
}
/** Cale jak na miarce: całe i ułamek z dokładnością do 1/16, na przykład „47 1/4”. */
export function fraction(mm: number): string {
  const n = Math.round(mm / 25.4 * 16), a = Math.abs(n), whole = Math.floor(a / 16), r = a % 16, g = r & -r;
  return (n < 0 ? '-' : '') + (r ? `${whole ? `${whole} ` : ''}${r / g}/${16 / g}` : String(whole));
}
export function units(unit: Unit) {
  const inch = (mm: number) => `${fraction(mm)} in`;
  /** wymiar w wybranej jednostce */
  const len = (mm: number) => (unit === 'in' ? inch(mm) : `${Math.round(mm)} mm`);
  /** komunikat silnika: „123 mm” zamienia na cale, gdy trzeba */
  const msg = (s: string) => (unit === 'in' ? s.replace(/(?:(\d+(?:\.\d+)?)×)?(\d+(?:\.\d+)?) mm/g, (_, a: string | undefined, b: string) => (a ? `${fraction(Number(a))}×${inch(Number(b))}` : inch(Number(b)))) : s);
  const long = (mm: number) => (unit === 'in' ? `${(mm / 304.8).toFixed(1)} ft` : `${(mm / 1000).toFixed(1)} m`);
  /** długość kabla: 1.5 m, 1.25 m */
  const metres = (mm: number) => (unit === 'in' ? `${Math.round(mm / 304.8 * 10) / 10} ft` : `${Math.round(mm / 10) / 100} m`);
  return { unit, len, msg, long, metres };
}
