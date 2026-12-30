import { plName } from './names';

/**
 * A text in both languages at once. The engine and the data layer do not know which language is on, and a finished layout
 * must not be computed again after a switch, so their messages carry both versions, and `inLang` picks one on the screen.
 * The marks are control characters that no one can type. Texts may be nested and joined like any others.
 */
const A = '\u0002', B = '\u0003', C = '\u0004';
export type Lang = 'en' | 'pl';
export const both = (en: string, pl: string) => `${A}${en}${B}${pl}${C}`;
/** A stored name inside a message. */
export const nom = (name: string) => { const pl = plName(name); return pl === name ? name : both(name, pl); };
/** A stored name in the quotation marks of each language. */
export const quo = (name: string) => both(`“${name}”`, `„${plName(name)}”`);
/** The Polish form of a word after a number: 1 kabel, 2 kable, 5 kabli, 22 kable. */
export const plural = (n: number, one: string, few: string, many: string) => { const u = n % 10, d = n % 100; return n === 1 ? one : u >= 2 && u <= 4 && !(d >= 12 && d <= 14) ? few : many; };
/** One language out of a text made with `both`. A text without marks comes back unchanged. */
export function pick(s: string, lang: Lang): string {
  if (!s.includes(A)) return s; let i = 0;
  const read = (end: string): string => { let o = ''; while (i < s.length) { const c = s[i++]; if (c === end) return o; if (c === A) { const en = read(B), pl = read(C); o += lang === 'pl' ? pl : en; } else o += c; } return o; };
  return read('');
}
