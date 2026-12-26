import type { Grid } from './grid';
import type { CableRoute, Cell, P3, Solution } from './types';

/** Koniec kabla tam, gdzie wychodzi z kanału: ile obcych pól kanałów mija luzem i o ile stopni odchodzi od osi wylotu. */
export interface Mouth { cable: string; end: 'a' | 'b'; /** pola kanałów, nad którymi kabel przechodzi luzem */ over: number; /** odchylenie od osi wylotu w stopniach, null gdy kanał ma jedno pole albo kabel schodzi pionowo */ turn: number | null }

/** Kabel wiszący niżej niż tyle milimetrów pod blatem mija kanały z zapasem, więc im nie przeszkadza. Tak schodzą kable do gniazd komputera. */
export const BELOW = 90;
/** Odcinek pod blatem. Pionowe zejścia i droga po podłodze się nie liczą. */
const low = (a: P3, b: P3) => a[2] < 0 && b[2] < 0 && Math.max(a[2], b[2]) > -200;
/** Numery kanałów i szpul, nad którymi kabel przechodzi luzem. Tam leży na pokrywie, a nie w środku. */
export function crossed(g: Grid, r: Pick<CableRoute, 'id' | 'direct' | 'nodes' | 'startFree' | 'endFree' | 'exitA' | 'exitB'>, s: Pick<Solution, 'channels' | 'spools' | 'width'>): string[] {
  if (r.direct) return []; const own = (i: number, j: number) => [r.exitA, r.exitB].some(e => e && i >= e[0] && i < e[0] + s.width && j >= e[1] && j < e[1] + s.width), of = new Map<string, string>(), out = new Set<string>();
  for (const c of [...s.channels, ...s.spools.filter(q => q.cable !== r.id)]) for (const q of c.cells) of.set(String(q), c.id);
  for (const l of [r.startFree, r.endFree]) for (let k = 1; k < l.length; k++) {
    const a = l[k - 1], b = l[k]; if (!low(a, b)) continue; const m = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 5);
    for (let t = 0; t <= m && m; t++) { if (a[2] + (b[2] - a[2]) * t / m < -BELOW) continue; const i = Math.floor((a[0] + (b[0] - a[0]) * t / m - g.ox) / g.p), j = Math.floor((a[1] + (b[1] - a[1]) * t / m - g.oy) / g.p), id = of.get(`${i},${j}`); if (id && !own(i, j)) out.add(id); }
  }
  return [...out].sort((a, b) => a.localeCompare(b, 'en', { numeric: true }));
}
/**
 * Czy kable naturalnie wychodzą z kanałów. Dobry wylot patrzy na wtyczkę: kabel idzie z niego prosto albo lekko na skos i nie przechodzi nad żadnym kanałem.
 * Liczone z gotowych tras i zajętych pól, więc tak samo dla szkicu i gotowego układu.
 */
export function mouths(g: Grid, routes: Pick<CableRoute, 'id' | 'direct' | 'nodes' | 'startFree' | 'endFree'>[], channels: Pick<Solution['channels'][number], 'cells'>[], w: number): Mouth[] {
  const taken = new Set<number>(); for (const c of channels) for (const [i, j] of c.cells) taken.add(j * g.nx + i);
  return routes.flatMap((r): Mouth[] => {
    if (r.direct || !r.nodes.length) return [];
    const N = r.nodes, one = (end: 'a' | 'b', l: P3[], at: Cell, next: Cell | undefined): Mouth => {
      // l biegnie od środka wylotu do wtyczki
      const over = new Set<number>(), inside = (i: number, j: number) => i >= at[0] && i < at[0] + w && j >= at[1] && j < at[1] + w;
      for (let k = 1; k < l.length; k++) {
        const a = l[k - 1], b = l[k]; if (!low(a, b)) continue; const m = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 5);
        for (let t = 0; t <= m && m; t++) { if (a[2] + (b[2] - a[2]) * t / m < -BELOW) continue; const i = Math.floor((a[0] + (b[0] - a[0]) * t / m - g.ox) / g.p), j = Math.floor((a[1] + (b[1] - a[1]) * t / m - g.oy) / g.p), q = j * g.nx + i; if (i >= 0 && j >= 0 && i < g.nx && j < g.ny && taken.has(q) && !inside(i, j)) over.add(q); }
      }
      const dx = l[1][0] - l[0][0], dy = l[1][1] - l[0][1], d = Math.hypot(dx, dy), ox = next ? Math.sign(at[0] - next[0]) : 0, oy = next ? Math.sign(at[1] - next[1]) : 0;
      return { cable: r.id, end, over: over.size, turn: next && d > 1 ? Math.acos(Math.min(1, Math.max(-1, (dx * ox + dy * oy) / d))) * 180 / Math.PI : null };
    };
    return [one('a', [...r.startFree].reverse(), N[0], N[1]), one('b', r.endFree, N[N.length - 1], N[N.length - 2])];
  });
}
