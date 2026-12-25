import { BRAND } from '../config/brand';
import type { Project } from '../engine/types';

/** Pamięć przeglądarki: bieżący projekt ze znakiem wersji, półka z poprzednimi biurkami i odłożony nieczytelny zapis. */
export const keyOf = (k: string) => `${BRAND.storageKey}:${k}`;
export const read = (k: string) => { try { return localStorage.getItem(keyOf(k)); } catch { return null; } };
/** false: pamięć jest pełna albo zablokowana. Kto zapisuje projekt, musi o tym powiedzieć użytkownikowi. */
export const write = (k: string, v: string) => { try { localStorage.setItem(keyOf(k), v); return true; } catch { return false; } };
const drop = (k: string) => { try { localStorage.removeItem(keyOf(k)); } catch { /* nic do usunięcia */ } };
export const mark = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);

/** Skąd wziął się projekt, którego użytkownik jeszcze ani razu nie zmienił. Brak: to jego praca. */
export type From = 'link' | 'file';
/** rev: znak zapisanej wersji, po nim karta poznaje, że inna karta zapisała coś po niej. line: biurko, do którego należy wersja. */
export interface Stamp { rev: string; line: string; from?: From }
/** Znak stoi na początku zapisu, więc do porównania wersji nie trzeba czytać całego projektu. Starsze zapisy go nie mają. */
export const seal = (p: Project, s: Stamp) => `{"saved":${JSON.stringify(s)},${JSON.stringify(p).slice(1)}`;
export const stampOf = (raw: string | null): Stamp => { const m = /^\{"saved":\{"rev":"(\w*)","line":"(\w*)"(?:,"from":"(link|file)")?\},/.exec(raw ?? ''); return m ? { rev: m[1], line: m[2], ...(m[3] ? { from: m[3] as From } : {}) } : { rev: '', line: 'first' }; };

export interface Kept { id: string; name: string; at: number; project: Project; from?: From }
/** Ile poprzednich biurek pamiętamy. */
export const SHELF = 6;
/** Od ostatnio odłożonego. Projekty z półki czyta dopiero `readProject`, przy otwieraniu. */
export function shelf(): Kept[] {
  const raw = read('earlier'); if (!raw) return [];
  try { const l: unknown = JSON.parse(raw); return Array.isArray(l) ? l.filter((k): k is Kept => !!k && typeof k.id === 'string' && typeof k.name === 'string' && typeof k.at === 'number' && !!k.project && typeof k.project === 'object') : []; } catch { return []; }
}
const store = (l: Kept[]) => write('earlier', JSON.stringify(l));
/** Odkłada biurko na półkę. To samo biurko i taki sam projekt mają na niej jedno miejsce. Z pełnej półki najpierw spada najstarszy projekt, którego użytkownik nie zmieniał, choćby to był ten odkładany. null: nie zmieścił się, false: przeglądarka nie zapisała. */
export function shelve(id: string, p: Project, from?: From): boolean | null {
  const body = JSON.stringify(p), all = shelf(), twin = all.filter(k => k.id !== id && JSON.stringify(k.project) === body), mine = !from || twin.some(k => !k.from);
  const l: Kept[] = [{ id, name: p.name, at: Date.now(), project: p, ...(mine ? {} : { from }) }, ...all.filter(k => k.id !== id && !twin.includes(k))];
  while (l.length > SHELF) { const i = l.findLastIndex(k => k.from); l.splice(i < 0 ? l.length - 1 : i, 1); }
  return store(l) && (l[0]?.id === id || null);
}
export const unshelve = (id: string) => { const l = shelf(), left = l.filter(k => k.id !== id); if (left.length < l.length) store(left); };
export const relabel = (from: string, to: string) => store(shelf().map(k => (k.id === from ? { ...k, id: to } : k)));

/** Nieczytelny zapis zwalnia miejsce dla nowego projektu, ale zostaje do pobrania. */
export const setAside = (raw: string) => { drop('project'); if (!write('unreadable', raw)) write('project', raw); };
export const unreadable = () => read('unreadable');
