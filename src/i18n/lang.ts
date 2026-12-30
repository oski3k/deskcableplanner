import { pick, type Lang } from './both';
import { enName, plName } from './names';

/** The language on the screen. The store keeps it too, so that a change redraws the app (`live` in App.tsx, `useUnits`). */
let lang: Lang = 'en';
/** What the shown Polish texts are in English, so that statistics have one name for one button in both languages. */
const back = new Map<string, string>();
const seen = (shown: string, en: () => string) => { if (shown.length <= 100 && back.size < 3000 && !back.has(shown)) back.set(shown, en()); return shown; };
export const setLang = (l: Lang) => { lang = l; if (typeof document !== 'undefined' && document.documentElement) document.documentElement.lang = l; };
export const getLang = () => lang;
/** One text of the interface: English, then Polish. */
export function tr(en: string, pl: string): string {
  return lang === 'en' ? pick(en, 'en') : seen(pick(pl, 'pl'), () => pick(en, 'en'));
}
/** A message of the engine or the data layer in the language on the screen. */
export const inLang = (s: string) => { const t = pick(s, lang); return lang === 'pl' && t !== s ? seen(t, () => pick(s, 'en')) : t; };
/** A name stored in the project, as shown on the screen. */
export const nm = (name: string) => { if (lang === 'en') return name; const s = plName(name); return s === name ? s : seen(s, () => name); };
/** A name typed on the screen, as stored in the project. */
export const stored = (name: string) => (lang === 'pl' ? enName(name) : name);
export const inEnglish = (shown: string) => back.get(shown) ?? shown;
/** A number with the decimal mark of the language. */
export const dec = (v: number | string) => (lang === 'pl' ? String(v).replace('.', ',') : String(v));
/** The language to start with: the one chosen before, otherwise Polish for a Polish browser. Without a page (tests, scripts) always English, whatever the computer speaks. */
export const firstLang = (saved: string | null): Lang => (saved === 'pl' || saved === 'en' ? saved : typeof document !== 'undefined' && /^pl\b/i.test(navigator.languages?.[0] ?? navigator.language ?? '') ? 'pl' : 'en');
