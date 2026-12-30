import { useMemo } from 'react';
import type { Lang } from '../i18n/both';
import { dec, getLang, inLang } from '../i18n/lang';
import { useStore, type Unit } from '../state/store';

/** Dimensions in the unit chosen by the user. The functions change only with the unit and the language, so they do not force a redraw. */
export function useUnits() {
  const unit = useStore(s => s.unit), lang = useStore(s => s.lang); return useMemo(() => units(unit, lang), [unit, lang]);
}
/** Inches as on a tape measure: whole ones and a fraction to 1/16, for example “47 1/4”. */
export function fraction(mm: number): string {
  const n = Math.round(mm / 25.4 * 16), a = Math.abs(n), whole = Math.floor(a / 16), r = a % 16, g = r & -r;
  return (n < 0 ? '-' : '') + (r ? `${whole ? `${whole} ` : ''}${r / g}/${16 / g}` : String(whole));
}
export function units(unit: Unit, lang: Lang = getLang()) {
  const inch = (mm: number) => `${fraction(mm)}${lang === 'pl' ? '″' : ' in'}`;
  /** a dimension in the chosen unit */
  const len = (mm: number) => (unit === 'in' ? inch(mm) : `${Math.round(mm)} mm`);
  /** an engine message in the language on the screen: “123 mm” becomes inches when needed, and Polish gets a decimal comma */
  const msg = (text: string) => { const s = inLang(text); return unit === 'in' ? s.replace(/(?:(\d+(?:\.\d+)?)×)?(\d+(?:\.\d+)?) mm/g, (_, a: string | undefined, b: string) => (a ? `${fraction(Number(a))}×${inch(Number(b))}` : inch(Number(b)))) : lang === 'pl' ? s.replace(/(\d)\.(\d+(?=(?:×[\d.]+)? mm))/g, '$1,$2') : s; };
  const long = (mm: number) => (unit === 'in' ? `${dec((mm / 304.8).toFixed(1))} ft` : `${dec((mm / 1000).toFixed(1))} m`);
  /** cable length: 1.5 m, 1.25 m */
  const metres = (mm: number) => (unit === 'in' ? `${dec(Math.round(mm / 304.8 * 10) / 10)} ft` : `${dec(Math.round(mm / 10) / 100)} m`);
  return { unit, len, msg, long, metres };
}
