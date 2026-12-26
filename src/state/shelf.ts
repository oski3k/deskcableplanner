import { BRAND } from '../config/brand';
import type { Project } from '../engine/types';

/** Browser storage: the current project with a version stamp, a shelf with previous desks and an unreadable save put aside. */
export const keyOf = (k: string) => `${BRAND.storageKey}:${k}`;
export const read = (k: string) => { try { return localStorage.getItem(keyOf(k)); } catch { return null; } };
/** false: the storage is full or blocked. Whoever saves a project has to tell the user. */
export const write = (k: string, v: string) => { try { localStorage.setItem(keyOf(k), v); return true; } catch { return false; } };
const drop = (k: string) => { try { localStorage.removeItem(keyOf(k)); } catch { /* nothing to remove */ } };
export const mark = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);

/** Where a project that the user has not changed even once came from. Missing: it is their own work. */
export type From = 'link' | 'file';
/** rev: stamp of the saved version, by which a tab knows that another tab has saved something after it. line: the desk the version belongs to. */
export interface Stamp { rev: string; line: string; from?: From }
/** The stamp is at the start of the save, so comparing versions does not require reading the whole project. Older saves do not have it. */
export const seal = (p: Project, s: Stamp) => `{"saved":${JSON.stringify(s)},${JSON.stringify(p).slice(1)}`;
export const stampOf = (raw: string | null): Stamp => { const m = /^\{"saved":\{"rev":"(\w*)","line":"(\w*)"(?:,"from":"(link|file)")?\},/.exec(raw ?? ''); return m ? { rev: m[1], line: m[2], ...(m[3] ? { from: m[3] as From } : {}) } : { rev: '', line: 'first' }; };

export interface Kept { id: string; name: string; at: number; project: Project; from?: From }
/** How many previous desks to keep. */
export const SHELF = 6;
/** Most recently shelved first. Projects from the shelf are read only by `readProject`, when opening them. */
export function shelf(): Kept[] {
  const raw = read('earlier'); if (!raw) return [];
  try { const l: unknown = JSON.parse(raw); return Array.isArray(l) ? l.filter((k): k is Kept => !!k && typeof k.id === 'string' && typeof k.name === 'string' && typeof k.at === 'number' && !!k.project && typeof k.project === 'object') : []; } catch { return []; }
}
const store = (l: Kept[]) => write('earlier', JSON.stringify(l));
/** Puts a desk on the shelf. The same desk and an identical project share one place on it. When the shelf is full, the oldest project the user never changed goes first, even if it is the one being shelved. null: it did not fit, false: the browser did not save it. */
export function shelve(id: string, p: Project, from?: From): boolean | null {
  const body = JSON.stringify(p), all = shelf(), twin = all.filter(k => k.id !== id && JSON.stringify(k.project) === body), mine = !from || twin.some(k => !k.from);
  const l: Kept[] = [{ id, name: p.name, at: Date.now(), project: p, ...(mine ? {} : { from }) }, ...all.filter(k => k.id !== id && !twin.includes(k))];
  while (l.length > SHELF) { const i = l.findLastIndex(k => k.from); l.splice(i < 0 ? l.length - 1 : i, 1); }
  return store(l) && (l[0]?.id === id || null);
}
export const unshelve = (id: string) => { const l = shelf(), left = l.filter(k => k.id !== id); if (left.length < l.length) store(left); };
export const relabel = (from: string, to: string) => store(shelf().map(k => (k.id === from ? { ...k, id: to } : k)));

/** An unreadable save makes room for the new project but stays available for download. */
export const setAside = (raw: string) => { drop('project'); if (!write('unreadable', raw)) write('project', raw); };
export const unreadable = () => read('unreadable');
