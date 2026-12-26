import { BRAND } from '../config/brand';
import { hash, layoutPrint } from '../engine/imprint';
import type { SolveResult } from '../engine/types';

/** Gotowe układy w IndexedDB, żeby po odświeżeniu nie liczyć od nowa. Pamięć jest tylko skrótem: bez niej, z uszkodzonym wpisem albo po zmianie silnika układ liczy się jak zwykle. */
declare const __ENGINE__: string;
/** Odcisk kodu silnika z chwili budowania. W trybie dev go nie ma, więc nie ma też pamięci: zmiana algorytmu ma być widoczna od razu. */
const engine = () => (typeof __ENGINE__ === 'string' ? __ENGINE__ : '');
interface Entry { id: string; sig: string; at: number; result: SolveResult }
/** Ile ostatnich układów pamiętamy i ile czekamy na odczyt, zanim zaczniemy liczyć. */
const KEEP = 8, WAIT = 1500, STORE = 'layouts';
const ask = <T>(r: IDBRequest<T>) => new Promise<T>((ok, no) => { r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });
async function open() {
  const r = indexedDB.open(`${BRAND.storageKey}:layouts`, 1); r.onupgradeneeded = () => { r.result.createObjectStore(STORE, { keyPath: 'id' }).createIndex('at', 'at'); };
  const db = await ask(r); db.onversionchange = () => db.close(); return db;
}
const on = () => !!engine() && typeof indexedDB !== 'undefined', idOf = (sig: string) => `${engine()}:${hash(sig)}`;
/** Wpis z innym projektem, bez układów albo taki, którego nie da się przeczytać, traktujemy jak brak. */
export function valid(e: Partial<Entry> | undefined, sig: string): SolveResult | null {
  try { const r = e?.sig === sig ? e.result : null; if (!r || !Array.isArray(r.issues) || !Array.isArray(r.solutions)) return null; for (const s of r.solutions) { layoutPrint(s); if (s.twin) layoutPrint(s.twin); if (![s.plates, s.bom, s.issues, s.failed, s.cells].every(Array.isArray) || !s.metrics) return null; } return r; } catch { return null; }
}
async function find(sig: string) {
  const db = await open(); try {
    const t = db.transaction(STORE, 'readwrite').objectStore(STORE), e: Entry | undefined = await ask(t.get(idOf(sig))), r = valid(e, sig);
    if (e) { if (r) t.put({ ...e, at: Date.now() }); else t.delete(e.id); } return r;
  } finally { db.close(); }
}
/** Układ policzony już dla takiego projektu. null od razu: nie ma gdzie szukać. Obietnica nigdy nie jest odrzucona i nie czeka bez końca. */
export function recall(sig: string): Promise<SolveResult | null> | null {
  if (!on()) return null; return Promise.race([find(sig).catch(() => null), new Promise<null>(ok => setTimeout(() => ok(null), WAIT))]);
}
/** Usuwa zapamiętany układ, na przykład taki, którego nie dało się narysować. */
export async function forget(sig: string): Promise<void> {
  if (!on()) return; try { const db = await open(); try { await ask(db.transaction(STORE, 'readwrite').objectStore(STORE).delete(idOf(sig))); } finally { db.close(); } } catch { /* nie ma czego usuwać */ }
}
export async function remember(sig: string, result: SolveResult): Promise<void> {
  if (!on()) return;
  try {
    const db = await open(); try {
      const t = db.transaction(STORE, 'readwrite').objectStore(STORE); await ask(t.put({ id: idOf(sig), sig, at: Date.now(), result } satisfies Entry));
      // od najstarszych, po samych kluczach, bez wczytywania układów
      let extra = await ask(t.count()) - KEEP; const c = t.index('at').openKeyCursor();
      await new Promise<void>(ok => { c.onerror = () => ok(); c.onsuccess = () => { const q = c.result; if (!q || extra-- <= 0) return ok(); t.delete(q.primaryKey); q.continue(); }; });
    } finally { db.close(); }
  } catch { /* brak miejsca lub zablokowana pamięć: następnym razem policzymy */ }
}
