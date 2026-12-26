import type { Grid } from './grid';
import type { CableRoute, Cell, P3, Solution } from './types';

/** The end of a cable where it leaves its channel: how many cells of other channels it passes loosely and by how many degrees it departs from the axis of the mouth. */
export interface Mouth { cable: string; end: 'a' | 'b'; /** channel cells the cable passes over loosely */ over: number; /** deviation from the axis of the mouth in degrees, null when the channel has one cell or the cable goes down vertically */ turn: number | null }

/** A cable hanging lower than this many millimetres under the desktop clears the channels with room to spare, so it does not get in their way. This is how cables go down to the ports of a computer. */
export const BELOW = 90;
/** A stretch under the desktop. Vertical drops and the path along the floor do not count. */
const low = (a: P3, b: P3) => a[2] < 0 && b[2] < 0 && Math.max(a[2], b[2]) > -200;
/**
 * Whether cables leave their channels naturally. A good mouth faces the plug: the cable goes out of it straight or at a slight angle and does not pass over any channel.
 * Computed from finished routes and occupied cells, so it is the same for a draft and a finished layout.
 */
export function mouths(g: Grid, routes: Pick<CableRoute, 'id' | 'direct' | 'nodes' | 'startFree' | 'endFree'>[], channels: Pick<Solution['channels'][number], 'cells'>[], w: number): Mouth[] {
  const taken = new Set<number>(); for (const c of channels) for (const [i, j] of c.cells) taken.add(j * g.nx + i);
  return routes.flatMap((r): Mouth[] => {
    if (r.direct || !r.nodes.length) return [];
    const N = r.nodes, one = (end: 'a' | 'b', l: P3[], at: Cell, next: Cell | undefined): Mouth => {
      // l runs from the centre of the mouth to the plug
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
