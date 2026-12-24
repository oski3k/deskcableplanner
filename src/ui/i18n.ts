import { useMemo } from 'react';
import { useStore, type Lang, type Unit } from '../state/store';
import type { Text } from '../systems/types';

/** Teksty stoją obok miejsca użycia: t('po polsku', 'in English') albo t(Text). Funkcje zmieniają się tylko z językiem i jednostką, więc nie wymuszają rysowania od nowa. */
export function useT() {
  const lang = useStore(s => s.lang), unit = useStore(s => s.unit); return useMemo(() => texts(lang, unit), [lang, unit]);
}
function texts(lang: Lang, unit: Unit) {
  const t = (a: string | Text, b?: string) => (typeof a === 'string' ? (lang === 'pl' ? a : b ?? a) : a[lang]);
  const dot = (v: string) => (lang === 'pl' ? v.replace('.', ',') : v), inch = (mm: number) => `${dot((mm / 25.4).toFixed(2))} in`;
  /** wymiar w wybranej jednostce */
  const len = (mm: number) => (unit === 'in' ? inch(mm) : `${Math.round(mm)} mm`);
  /** komunikat silnika: „123 mm” zamienia na cale, gdy trzeba */
  const msg = (x: Text) => { const s = x[lang]; return unit === 'in' ? s.replace(/(\d+(?:[.,]\d+)?) mm/g, (_, v: string) => inch(Number(v.replace(',', '.')))) : s; };
  const long = (mm: number) => (unit === 'in' ? `${dot((mm / 304.8).toFixed(1))} ft` : `${dot((mm / 1000).toFixed(1))} m`);
  /** długość kabla: 1,5 m, 1,25 m */
  const metres = (mm: number) => (unit === 'in' ? `${dot(String(Math.round(mm / 304.8 * 10) / 10))} ft` : `${dot(String(Math.round(mm / 10) / 100))} m`);
  return { t, lang, unit, len, msg, long, metres };
}
export const plural = (n: number, one: string, few: string, many: string) => { const d = n % 10, h = n % 100; return `${n} ${n === 1 ? one : d >= 2 && d <= 4 && (h < 12 || h > 14) ? few : many}`; };
