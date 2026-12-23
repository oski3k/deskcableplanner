import type { SystemPack } from '../systems/types';
import { channelZ } from './ends';
import type { Grid } from './grid';
import type { CableRoute, P3, Project, Solution } from './types';

/** Przesunięcie każdego kabla w bok, żeby w kanale leżały obok siebie, a nie w jednej linii. */
export function lanes(pr: Project, s: Solution, pack: SystemPack): Map<string, number> {
  const out = new Map<string, number>(), dia = new Map(pr.cables.map(c => [c.id, c.diameter])), comp = new Map<number, Set<string>>();
  for (const c of s.channels) { const q = comp.get(c.comp) ?? new Set(); c.cables.forEach(i => q.add(i)); comp.set(c.comp, q); }
  for (const q of comp.values()) {
    const ids = [...q].sort(), room = pack.channel.innerWidth(s.width) - 2, sum = ids.reduce((a, i) => a + dia.get(i)!, 0), k = Math.min(1.25, room / Math.max(sum, 1));
    let x = -sum * k / 2; for (const i of ids) { const d = dia.get(i)! * k; out.set(i, x + d / 2); x += d; }
  }
  return out;
}
export function routePoints(r: CableRoute, g: Grid, pack: SystemPack, w: number, lane: number): { from: P3[]; mid: P3[]; to: P3[] } {
  const z = channelZ(pack), mid = r.nodes.map(([i, j]): P3 => [g.ox + (i + w / 2) * g.p + lane, g.oy + (j + w / 2) * g.p + lane, z]);
  if (!mid.length) return { from: r.startFree, mid: [], to: [] };
  return { from: [...r.startFree.slice(0, -1), mid[0]], mid, to: [mid[mid.length - 1], ...r.endFree.slice(1)] };
}
/** Zaokrągla załamania łamanej promieniem r. */
export function rounded(p: P3[], r: number, n = 5): P3[] {
  const q = p.filter((a, i) => !i || Math.hypot(a[0] - p[i - 1][0], a[1] - p[i - 1][1], a[2] - p[i - 1][2]) > 0.5); if (q.length < 3) return q;
  const out: P3[] = [q[0]];
  for (let i = 1; i + 1 < q.length; i++) {
    const [a, b, c] = [q[i - 1], q[i], q[i + 1]], d = (u: P3, v: P3) => Math.hypot(u[0] - v[0], u[1] - v[1], u[2] - v[2]), da = d(a, b), dc = d(b, c), t = Math.min(r, da / 2, dc / 2);
    const A = b.map((v, k) => v + (a[k] - v) * t / da), C = b.map((v, k) => v + (c[k] - v) * t / dc);
    for (let k = 0; k <= n; k++) { const u = k / n; out.push(b.map((v, m) => A[m] * (1 - u) ** 2 + 2 * v * u * (1 - u) + C[m] * u * u) as P3); }
  }
  out.push(q[q.length - 1]); return out;
}
