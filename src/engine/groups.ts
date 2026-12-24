import { footprint } from './devices';
import type { Cable, CableRoute, Device, Project } from './types';

/** Strona biurka, do której należy kabel, patrząc oczami osoby przy biurku. */
export type Side3 = 'left' | 'center' | 'right';
const middle = (d: Device) => d.x + footprint(d).w / 2;

/**
 * Dzieli kable na te z lewej, ze środka i z prawej strony biurka. Liczy się sprzęt na blacie, któremu kabel służy, a nie listwa czy komputer, z którego wychodzi.
 * Zasilacz i hub pod blatem należą tam, gdzie sprzęt, który obsługują. Kabel, który niczemu na blacie nie służy, idzie za swoim końcem przy ścianie, podłodze lub przykręconym na stałe,
 * a gdy i tego nie ma, nie należy nigdzie i może iść z każdym.
 */
export function cableGroups(pr: Project): Map<string, Side3> {
  const dev = new Map(pr.devices.map(d => [d.id, d])), at = new Map<string, string[]>(); for (const c of pr.cables) for (const e of [c.from, c.to]) at.set(e.device, [...(at.get(e.device) ?? []), c.id]);
  const W = pr.desk.width, side = (x: number): Side3 => (x < W / 3 ? 'left' : x > W * 2 / 3 ? 'right' : 'center'), cab = new Map(pr.cables.map(c => [c.id, c]));
  const far = (c: Cable, id: string) => (c.from.device === id ? c.to.device : c.from.device), degree = (id: string) => at.get(id)?.length ?? 0;
  /** Strona, po której stoi cały sprzęt na blacie obsługiwany przez urządzenie spod blatu. Komputer albo listwa obsługują różne strony, więc tu nic nie wynika. */
  const served = (id: string, but: string) => { const l = new Set((at.get(id) ?? []).filter(k => k !== but).map(k => dev.get(far(cab.get(k)!, id))).filter((d): d is Device => d?.zone === 'top').map(d => side(middle(d)))); return l.size === 1 ? [...l][0] : null; };
  const out = new Map<string, Side3>();
  for (const c of pr.cables) {
    const a = dev.get(c.from.device), b = dev.get(c.to.device); if (!a || !b) continue;
    // z dwóch urządzeń na blacie kabel służy temu, do którego idzie mniej kabli, a przy remisie temu, w którym się kończy
    const tops = [b, a].filter(d => d.zone === 'top').sort((p, q) => degree(p.id) - degree(q.id)); if (tops.length) { out.set(c.id, side(middle(tops[0]))); continue; }
    // rozdzielacz, od którego idzie najwięcej kabli, jest źródłem, więc patrzymy na drugi koniec
    const ends = [b, a].sort((p, q) => degree(p.id) - degree(q.id)), s = ends.filter(d => d.zone === 'under' && !d.strip).map(d => served(d.id, c.id)).find(v => v !== null), still = ends.find(d => d.zone !== 'under' || d.pinned);
    if (s) out.set(c.id, s); else if (still) out.set(c.id, side(middle(still)));
  }
  return out;
}
/** Ile pól kanałów dzielą kable z różnych stron biurka i ile pól ma więcej niż jeden kabel. */
export function mixing(groups: Map<string, Side3>, routes: Pick<CableRoute, 'id' | 'nodes'>[]) {
  const edges = new Map<string, string[]>(); for (const r of routes) r.nodes.forEach((n, i) => { if (!i) return; const k = [String(r.nodes[i - 1]), String(n)].sort().join(' '); edges.set(k, [...(edges.get(k) ?? []), r.id]); });
  let mixed = 0, shared = 0; for (const l of edges.values()) { if (l.length > 1) shared++; if (new Set(l.flatMap(id => groups.get(id) ?? [])).size > 1) mixed++; }
  return { mixed, shared, all: edges.size };
}
