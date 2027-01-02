import { BRAND } from '../config/brand';
import { hash, layoutPrint } from '../engine/imprint';
import type { SolveResult } from '../engine/types';

/** Finished layouts in IndexedDB, so that a refresh does not compute them again. The cache is only a shortcut: without it, with a damaged entry or after an engine change the layout is computed as usual. */
declare const __ENGINE__: string;
/** Hash of the engine code from build time. In dev mode there is none, so there is no cache either: a change in the algorithm should be visible at once. */
const engine = () => (typeof __ENGINE__ === 'string' ? __ENGINE__ : '');
interface Entry { id: string; sig: string; at: number; result: SolveResult }
/** How many recent layouts to keep, and how long to wait for a read before starting to compute. */
const KEEP = 8, WAIT = 1500, STORE = 'layouts';
const ask = <T>(r: IDBRequest<T>) => new Promise<T>((ok, no) => { r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });
async function open() {
  const r = indexedDB.open(`${BRAND.storageKey}:layouts`, 1); r.onupgradeneeded = () => { r.result.createObjectStore(STORE, { keyPath: 'id' }).createIndex('at', 'at'); };
  const db = await ask(r); db.onversionchange = () => db.close(); return db;
}
const on = () => !!engine() && typeof indexedDB !== 'undefined', idOf = (sig: string) => `${engine()}:${hash(sig)}`;
/** An entry with another project, without layouts or one that cannot be read is treated as missing. */
export function valid(e: Partial<Entry> | undefined, sig: string): SolveResult | null {
  try { const r = e?.sig === sig ? e.result : null; if (!r || !Array.isArray(r.issues) || !Array.isArray(r.solutions)) return null; for (const s of r.solutions) { layoutPrint(s); if (s.twin) layoutPrint(s.twin); if (![s.plates, s.bom, s.issues, s.failed, s.cells].every(Array.isArray) || !s.metrics) return null; } return r; } catch { return null; }
}
async function find(sig: string) {
  const db = await open(); try {
    const t = db.transaction(STORE, 'readwrite').objectStore(STORE), e: Entry | undefined = await ask(t.get(idOf(sig))), r = valid(e, sig);
    if (e) { if (r) t.put({ ...e, at: Date.now() }); else t.delete(e.id); } return r;
  } finally { db.close(); }
}
/** A layout already computed for such a project. null at once: there is nowhere to look. The promise never rejects and never waits forever. */
export function recall(sig: string): Promise<SolveResult | null> | null {
  if (!on()) return null; return Promise.race([find(sig).catch(() => null), new Promise<null>(ok => setTimeout(() => ok(null), WAIT))]);
}
/** The example, computed while the app was being built, so it opens at once. null: a dev build, where a change in the algorithm should be visible. */
export function readyExample(): Promise<SolveResult | null> | null {
  if (!engine()) return null;
  return Promise.race([import('virtual:example').then(m => m.default as SolveResult | null).catch(() => null), new Promise<null>(ok => setTimeout(() => ok(null), 5000))]);
}
/** Removes a remembered layout, for example one that could not be drawn. */
export async function forget(sig: string): Promise<void> {
  if (!on()) return; try { const db = await open(); try { await ask(db.transaction(STORE, 'readwrite').objectStore(STORE).delete(idOf(sig))); } finally { db.close(); } } catch { /* nothing to remove */ }
}
export async function remember(sig: string, result: SolveResult): Promise<void> {
  if (!on()) return;
  try {
    const db = await open(); try {
      const t = db.transaction(STORE, 'readwrite').objectStore(STORE); await ask(t.put({ id: idOf(sig), sig, at: Date.now(), result } satisfies Entry));
      // oldest first, by keys alone, without loading the layouts
      let extra = await ask(t.count()) - KEEP; const c = t.index('at').openKeyCursor();
      await new Promise<void>(ok => { c.onerror = () => ok(); c.onsuccess = () => { const q = c.result; if (!q || extra-- <= 0) return ok(); t.delete(q.primaryKey); q.continue(); }; });
    } finally { db.close(); }
  } catch { /* no space or storage blocked: it will be computed next time */ }
}
