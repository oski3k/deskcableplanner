import type { SystemPack } from '../systems/types';
import { portWorld } from './devices';
import { channelZ } from './ends';
import type { Grid } from './grid';
import { bundleOf } from './bundles';
import type { BundleInst, Cable, CableRoute, Coil, P3, Project, Solution } from './types';
import { spoolPath } from './spools';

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

const dist = (a: P3, b: P3) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
/** Gładka krzywa przez punkty (Catmull–Rom, wariant centripetalny), próbkowana co `step` mm. */
export function smooth(p: P3[], step = 5): P3[] {
  if (p.length < 3) return p; const out: P3[] = [p[0]], ext = [p[0].map((v, k) => 2 * v - p[1][k]) as P3, ...p, p[p.length - 1].map((v, k) => 2 * v - p[p.length - 2][k]) as P3];
  for (let i = 1; i + 2 < ext.length; i++) {
    const [a, b, c, d] = [ext[i - 1], ext[i], ext[i + 1], ext[i + 2]], t1 = Math.sqrt(dist(a, b)) || 1, t2 = t1 + (Math.sqrt(dist(b, c)) || 1), t3 = t2 + (Math.sqrt(dist(c, d)) || 1), n = Math.max(1, Math.ceil(dist(b, c) / step));
    for (let k = 1; k <= n; k++) {
      // Liczone na zwykłych liczbach, bo podczas przeciągania to tysiące punktów na klatkę.
      const t = t1 + (t2 - t1) * k / n, o: [number, number, number] = [0, 0, 0];
      for (let m = 0; m < 3; m++) { const A = (a[m] * (t1 - t) + b[m] * t) / t1, B = (b[m] * (t2 - t) + c[m] * (t - t1)) / (t2 - t1), C = (c[m] * (t3 - t) + d[m] * (t - t2)) / (t3 - t2), D = (A * (t2 - t) + B * t) / t2, E = (B * (t3 - t) + C * (t - t1)) / (t3 - t1); o[m] = (D * (t2 - t) + E * (t - t1)) / (t2 - t1); }
      out.push(o);
    }
  }
  return out;
}
/** Zwój nadmiaru: pętle ułożone w pęczek, od strony, z której kabel przychodzi, do strony, w którą odchodzi. */
export function coilPoints(o: Coil, from: P3, to: P3, d: number, z: number): P3[] {
  const [cx, cy] = o.at!, a0 = Math.atan2(from[1] - cy, from[0] - cx), a1 = Math.atan2(to[1] - cy, to[0] - cx), all = o.loops * 2 * Math.PI + ((a1 - a0) % (2 * Math.PI) + 2 * Math.PI) % (2 * Math.PI), n = Math.ceil(all / (Math.PI / 10)), rows = o.rows ?? Math.ceil(Math.sqrt(o.loops)), out: P3[] = [];
  const row = (k: number) => k % rows, col = (k: number) => Math.floor(k / rows) - (Math.ceil(o.loops / rows) - 1) / 2;
  for (let i = 0; i <= n; i++) { const t = i / n * all / (2 * Math.PI), k = Math.min(o.loops - 1, Math.floor(t)), f = Math.min(1, Math.max(0, (t - k - 0.8) / 0.2)), m = Math.min(o.loops - 1, k + 1), a = a0 + i / n * all, R = o.r + (col(k) + (col(m) - col(k)) * f) * d; out.push([cx + Math.cos(a) * R, cy + Math.sin(a) * R, z - (row(k) + (row(m) - row(k)) * f) * d]); }
  return out;
}
/** Wolny odcinek: lekki zwis i łagodna fala zamiast prostej kreski. Ten sam odcinek zawsze wygląda tak samo, w obie strony. */
const hang = (l: P3[]) => l.flatMap((p, i): P3[] => {
  const b = l[i + 1]; if (!b) return [p]; const L = dist(p, b); if (L <= 70) return [p];
  const n = Math.min(9, Math.round(L / 45)), sag = Math.min(p[2], b[2]) < 0 ? Math.min(34, L * 0.09) : 0, lx = -(b[1] - p[1]) / L, ly = (b[0] - p[0]) / L;
  return [p, ...Array.from({ length: n - 1 }, (_, k): P3 => { const t = (k + 1) / n, w = Math.min(16, L * 0.05) * Math.sin(Math.PI * 2 * t); return [p[0] + (b[0] - p[0]) * t + lx * w, p[1] + (b[1] - p[1]) * t + ly * w, p[2] + (b[2] - p[2]) * t - sag * Math.sin(Math.PI * t)]; })];
});
/** Przebieg plecionki: ta sama linia, po której w jej środku biegną kable. */
export const bundleShape = (b: BundleInst): P3[] => smooth(hang(b.path));
/** Prawdziwy przebieg każdego kabla: na dnie kanału, z lekkim zwisem na wolnych końcach i rozsunięty w przelotkach. Ta sama linia służy modelowi i rysunkowi. */
export function cableShapes(pr: Project, s: Solution, g: Grid, pack: SystemPack): Map<string, P3[]> {
  const out = new Map<string, P3[]>(), ln = lanes(pr, s, pack), H = pr.desk.thickness;
  s.routes.forEach((r, ri) => {
    const c = pr.cables.find(q => q.id === r.id); if (!c) return;
    const q = routePoints(r, g, pack, s.width, ln.get(r.id) ?? 0), back = (e: Cable['from']) => pr.devices.some(o => o.id === e.device && o.template === 'monitor' && o.zone === 'top' && !o.arm);
    // przy monitorze ostatni odcinek w górę rysujemy niżej, prosto w jego plecy
    // spięte kable wchodzą w plecy monitora prosto z plecionki
    const tied = [c.from, c.to].map(e => !!bundleOf(s, e.device, c.id)), plugIn = (e: Cable['from'], p: P3): P3 => { const d = pr.devices.find(o => o.id === e.device)!, at = s.devices.find(o => o.id === e.device), port = d.ports.find(o => o.id === e.port); if (!at || !port) return p; const w = portWorld(d, port, at.rect, at.rot); return w.u ? [w.x - w.u[0] * d.d * 0.46, w.y - w.u[1] * d.d * 0.46, p[2]] : p; };
    if (tied[0] && back(c.from)) q.from = [plugIn(c.from, q.from[0]), ...q.from.slice(1)]; if (tied[1] && back(c.to)) q.to = [...q.to.slice(0, -1), plugIn(c.to, q.to[q.to.length - 1])];
    if (back(c.from) && !tied[0]) q.from = q.from.slice(1); if (back(c.to) && !tied[1]) { if (q.to.length) q.to = q.to.slice(0, -1); else q.from = q.from.slice(0, -1); }
    const zc = -(pack.plate.thickness + pack.channel.standoff + pack.channel.floor + c.diameter / 2 + 0.3), sp = r.coil?.spool ? s.spools.find(o => o.id === r.coil!.spool) : null, mids = q.mid.map((p): P3 => [p[0], p[1], zc]); let axis = rounded(mids, g.p / 2, 6);
    if (sp?.inline) {
      // szpula w linii kanału: zamiast prostego odcinka kabel robi pętle i idzie dalej
      const row = new Set(sp.cells.slice(0, sp.spec.n).map(String)), i0 = r.nodes.findIndex(n => row.has(String(n))), i1 = i0 + sp.spec.n - 1, a = mids.slice(0, i0), b = mids.slice(i1 + 1);
      const l = spoolPath(pack, g, sp, r.coil!.loops, c, a[a.length - 1] ?? r.startFree[r.startFree.length - 2] ?? mids[i0], b[0] ?? r.endFree[1] ?? mids[i1], zc); axis = [...(a.length ? rounded([...a, l[0]], g.p / 2, 6) : []), ...l, ...(b.length ? rounded([l[l.length - 1], ...b], g.p / 2, 6) : [])];
      if (!a.length && q.from.length) q.from[q.from.length - 1] = l[0]; if (!b.length && q.to.length) q.to[0] = l[l.length - 1];
    } else if (sp) { const l = r.coil!.end === 'a' ? q.from : q.to, at = r.direct ? 2 : r.coil!.end === 'a' ? l.length - 1 : 1; l.splice(at, 0, ...spoolPath(pack, g, sp, r.coil!.loops, c, l[at - 1], l[at], zc)); }
    else if (r.coil?.at) { const l = r.coil.end === 'a' ? q.from : q.to, at = r.direct ? 2 : r.coil.end === 'a' ? l.length - 1 : 1; const o = r.coil, z = -(pack.plate.thickness + (o.inside ? pack.holder.back + 1 + o.z! : 3) + c.diameter / 2);
      // do pudełka kabel wchodzi i wychodzi przez wycięcia w jego końcach
      const gate = (p: P3): P3[] => (o.inside ? [[...[...o.gates!].sort((a, b) => Math.hypot(a[0] - p[0], a[1] - p[1]) - Math.hypot(b[0] - p[0], b[1] - p[1]))[0], z - o.rows! * c.diameter / 2]] : []), into = gate(l[at - 1]), back = gate(l[at]);
      l.splice(at, 0, ...into, ...coilPoints(o, into[0] ?? l[at - 1], back[0] ?? l[at], c.diameter, z), ...back); }
    const a = ri * 1.55 + 0.4;
    const spread = (p: P3): P3 => { const h = pr.desk.cutouts.find(o => Math.hypot(p[0] - o.x - o.w / 2, p[1] - o.y - o.d / 2) < Math.min(o.w, o.d) / 3); return h ? [p[0] + h.w * 0.26 * Math.cos(a), p[1] + h.d * 0.26 * Math.sin(a), p[2]] : p; };
    const pts = [...hang(tied[0] ? q.from : q.from.map(spread)), ...axis, ...hang(tied[1] ? q.to : q.to.map(spread))];
    // Kabel monitora wchodzi w jego plecy, a nie kończy się w powietrzu za blatem.
    ([[c.from, 0], [c.to, 1]] as const).forEach(([e, end]) => {
      const d = pr.devices.find(o => o.id === e.device), at = s.devices.find(o => o.id === e.device), port = d?.ports.find(o => o.id === e.port); if (!d || !at || !port || d.template !== 'monitor' || d.zone !== 'top' || d.arm || tied[end]) return;
      const w = portWorld(d, port, at.rect, at.rot); if (!w.u) return; const [ux, uy] = w.u; const p = end ? pts[pts.length - 1] : pts[0], x: P3[] = [[p[0] - ux * 26, p[1] - uy * 26, H + d.lift + d.h * 0.2], [w.x - ux * d.d * 0.46, w.y - uy * d.d * 0.46, H + d.lift + d.h * 0.44]];
      if (end) pts.push(...x); else pts.unshift(...x.reverse());
    });
    const keep: P3[] = []; for (const p of pts) if (!keep.length || dist(keep[keep.length - 1], p) > 5) keep.push(p);
    if (keep.length > 1) out.set(r.id, smooth(keep));
  });
  return out;
}
