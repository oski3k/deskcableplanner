import { portWorld, type Placement } from './devices';
import { floorZ } from './heights';
import { OBSTACLE, CUT, OFF, OK, type Grid } from './grid';
import type { Cable, CableRoute, Cell, ChannelInst, Coil, Issue, P3, Plug, Project } from './types';
import { mm, overlap, T } from './util';

/** Długości, w których zwykle sprzedaje się kable. Służą tylko do podpowiedzi zakupu. */
const SHOP = [500, 1000, 1500, 2000, 3000, 5000, 7500, 10000, 15000, 20000, 30000];
export const shopLength = (need: number) => SHOP.find(l => l >= need) ?? Math.ceil(need / 5000) * 5000;
/** Mniejszy nadmiar rozkłada się sam na luz przy wtyczkach. */
export const COIL_FROM = 300;
/** 0: starcza z zapasem, 1: sięga na styk, 2: nie sięga. */
export const shortage = (c: Cable, length: number, slack: number) => (c.owned === null || c.owned >= length + 2 * slack ? 0 : c.owned >= length ? 1 : 2);

const behind = (p: Plug, gap: number) => Math.min(p.w, p.h) + 2 <= gap;
/** Droga bez kanału, gdy żaden koniec nie jest pod blatem: po blacie, za tylną krawędzią, po ścianie lub podłodze. */
export function freePath(pr: Project, pl: Placement, c: Cable): P3[] | null {
  const ends = [c.from, c.to].map(e => { const d = pr.devices.find(q => q.id === e.device), o = d?.ports.find(q => q.id === e.port), at = d && pl.placed.get(d.id); return d && o && at ? { d, w: portWorld(d, o, at.rect, at.rot) } : null; });
  const [a, b] = ends; if (!a || !b || a.d.zone === 'under' || b.d.zone === 'under') return null;
  const t = pr.desk.thickness, D = pr.desk.depth, fz = floorZ(pr), z = (e: typeof a) => (e.d.zone === 'top' ? t : fz + (e.d.zone === 'wall' ? e.d.z : 0)) + e.w.z;
  const A: P3 = [a.w.x, a.w.y, z(a)], B: P3 = [b.w.x, b.w.y, z(b)], topA = a.d.zone === 'top', topB = b.d.zone === 'top';
  if (!topA && !topB) return [A, [A[0], A[1], fz + 5], [B[0], B[1], fz + 5], B];
  if (topA && topB) { const y = Math.min(D - 5, Math.max(A[1], B[1]) + 15); return [A, [A[0], A[1], t + 5], [A[0], y, t + 5], [B[0], y, t + 5], [B[0], B[1], t + 5], B]; }
  if (!behind(c.plugA, pr.desk.wallGap) && !behind(c.plugB, pr.desk.wallGap)) return null;
  const [u, v] = topA ? [A, B] : [B, A], yb = D + Math.min(pr.desk.wallGap / 2, 10), path: P3[] = [u, [u[0], u[1], t + 5], [u[0], yb, t + 5], [u[0], yb, v[2]], v];
  return topA ? path : path.reverse();
}

export interface Busy { a: Uint8Array; /** czy pole ma siatkę, w którą wejdzie łącznik */ grid(i: number, j: number): boolean }
export function busyCells(g: Grid, pl: Placement, channels: ChannelInst[]): Busy {
  const a = new Uint8Array(g.nx * g.ny); for (let k = 0; k < a.length; k++) a[k] = pl.used[k] || pl.plug[k] || g.s[k] === OBSTACLE || g.s[k] === CUT || g.s[k] === OFF ? 1 : 0;
  for (const c of channels) for (const [i, j] of c.cells) a[j * g.nx + i] = 1;
  return { a, grid: (i, j) => g.s[j * g.nx + i] === OK };
}
/** Miejsca pod blatem, w których kabel jest poza kanałem i można od niego odprowadzić zapas. */
export function coilRefs(pr: Project, g: Grid, r: CableRoute, W: number): { end: 'a' | 'b'; p: [number, number] }[] {
  const mid = ([i, j]: Cell): [number, number] => [g.ox + (i + W / 2) * g.p, g.oy + (j + W / 2) * g.p], under = (p: P3) => p[2] < 0 && p[2] > -120 && p[0] >= 0 && p[1] >= 0 && p[0] <= pr.desk.width && p[1] <= pr.desk.depth;
  return r.why === 'near' ? [{ end: 'a', p: [(r.startFree[1][0] + r.startFree[2][0]) / 2, (r.startFree[1][1] + r.startFree[2][1]) / 2] }] : r.direct ? [] : [{ end: 'a', p: mid(r.exitA!) }, { end: 'b', p: mid(r.exitB!) }, ...r.startFree.filter(under).map(p => ({ end: 'a' as const, p: [p[0], p[1]] as [number, number] })), ...r.endFree.filter(under).map(p => ({ end: 'b' as const, p: [p[0], p[1]] as [number, number] }))];
}
/** Przewód 230 V zwijamy luźniej, bo ciasny zwój się grzeje. */
export const leastRadius = (c: Cable) => Math.max(c.minBend, c.kind === 'power' ? 55 : 35) + 5;

/** Szuka pod blatem miejsca na zwinięty nadmiar każdego za długiego kabla, blisko miejsca, w którym kabel wychodzi z kanału. */
export function planCoils(pr: Project, g: Grid, routes: CableRoute[], { a: busy }: Busy, W: number) {
  for (const r of routes) {
    const c = pr.cables.find(q => q.id === r.id)!; if (c.owned === null || c.owned - r.needed < COIL_FROM || r.coil) continue;
    const spare = c.owned - r.needed, refs = coilRefs(pr, g, r, W);
    const least = leastRadius(c), wide = Math.min(least * 1.6, Math.max(least, spare / (2 * Math.PI * 5)));
    const avoid = pr.avoid.filter(z => !z.cables.length || z.cables.includes(c.id)); let best = null as Coil | null, bs = Infinity;
    for (const R of wide > least + 1 ? [wide, least] : [least]) {
      const loops = Math.max(1, Math.round(spare / (2 * Math.PI * R))), n = Math.ceil((2 * R + (Math.ceil(Math.sqrt(loops)) + 1) * c.diameter + 4) / g.p);
      for (let j = 0; j + n <= g.ny; j++) for (let i = 0; i + n <= g.nx; i++) {
        const x = g.ox + (i + n / 2) * g.p, y = g.oy + (j + n / 2) * g.p; let near = refs[0], d = Infinity; for (const q of refs) { const e = Math.hypot(q.p[0] - x, q.p[1] - y); if (e < d) { d = e; near = q; } }
        if (d > n * g.p / 2 + 200) continue; const s = d + Math.max(0, pr.desk.depth * 0.45 - y) * 0.4; if (s >= bs) continue;
        let free = true; for (let v = 0; v < n && free; v++) for (let u = 0; u < n; u++) if (busy[(j + v) * g.nx + i + u]) { free = false; break; }
        const box = { x: g.ox + i * g.p, y: g.oy + j * g.p, w: n * g.p, d: n * g.p }; if (!free || avoid.some(z => overlap(z, box, 1))) continue;
        bs = s; best = { end: near.end, at: [x, y], r: R, loops, spare, box };
      }
      if (best) break;
    }
    r.coil = best ?? { end: 'a', at: null, r: least, loops: Math.max(1, Math.round(spare / (2 * Math.PI * least))), spare, box: null };
    if (best?.box) { const b = best.box, n = Math.round(b.w / g.p), i0 = Math.round((b.x - g.ox) / g.p), j0 = Math.round((b.y - g.oy) / g.p); for (let v = 0; v < n; v++) for (let u = 0; u < n; u++) busy[(j0 + v) * g.nx + i0 + u] = 1; }
  }
}

/** Komunikaty o długości: czego brakuje, co z tym zrobić i gdzie podziać nadmiar. */
export function lengthIssues(pr: Project, routes: CableRoute[]): Issue[] {
  const out: Issue[] = [], cab = new Map(pr.cables.map(c => [c.id, c])), need = new Map(routes.map(r => [r.id, r])), zone = (id: string) => pr.devices.find(d => d.id === id)?.zone;
  for (const r of routes) {
    const c = cab.get(r.id)!, k = shortage(c, r.length, pr.rules.slack);
    if (r.why === 'short') out.push({ level: 'info', code: 'outside', refs: [c.id], text: T(`„${c.name}” jest za krótki na drogę pod blatem, więc idzie poza kanałem.`, `“${c.name}” is too short to go under the desk, so it runs outside the channels.`), fix: T('Z dłuższym kablem można go schować w kanale.', 'With a longer cable it could be hidden in a channel.') });
    if (r.why === 'nopass') out.push({ level: 'warn', code: 'outside', refs: [c.id], text: T(`„${c.name}” nie ma jak zejść pod blat, więc idzie po wierzchu.`, `“${c.name}” has no way to get under the desk, so it runs on top.`), fix: T('Dodaj przelotkę albo odsuń biurko od ściany, żeby schować ten kabel.', 'Add a grommet or move the desk away from the wall to hide this cable.') });
    if (!k) continue;
    const swap = pr.cables.find(o => { const q = need.get(o.id); return o.id !== c.id && q && o.kind === c.kind && o.diameter === c.diameter && JSON.stringify([o.plugA, o.plugB]) === JSON.stringify([c.plugA, c.plugB]) && o.owned !== null && o.owned >= r.needed && c.owned! >= q.needed; });
    const off = [zone(c.from.device), zone(c.to.device)].filter(z => z === 'floor' || z === 'wall').length === 1, reach = pr.desk.heightMax - (r.length - c.owned!), low = pr.desk.sitStand && off && k === 2 && reach >= pr.desk.heightMin;
    const buy = shopLength(r.needed), end = swap ? T(`Zamień go z kablem „${swap.name}”: wtedy oba wystarczą.`, `Swap it with “${swap.name}”: then both are long enough.`) : T(`Użyj kabla o długości co najmniej ${mm(buy)} albo przysuń urządzenia.`, `Use a cable at least ${mm(buy)} long, or move the devices closer.`);
    const pre = low ? T(`Sięgnie tylko do wysokości blatu ${mm(reach)}. `, `It only reaches up to a desk height of ${mm(reach)}. `) : T('', '');
    out.push(k === 2 ? { level: 'error', code: 'too-short', refs: [c.id], text: T(`„${c.name}” nie sięgnie: masz ${mm(c.owned!)}, a najkrótsza znaleziona droga z zapasem ma ${mm(r.needed)}.`, `“${c.name}” will not reach: you have ${mm(c.owned!)}, and the shortest route found, including slack, is ${mm(r.needed)}.`), fix: T(pre.pl + end.pl, pre.en + end.en) }
      : { level: 'warn', code: 'tight', refs: [c.id], text: T(`„${c.name}” sięgnie na styk: masz ${mm(c.owned!)}, z zapasem potrzeba ${mm(r.needed)}.`, `“${c.name}” only just reaches: you have ${mm(c.owned!)}, with slack it needs ${mm(r.needed)}.`), fix: end });
  }
  const long = routes.filter(r => r.coil), lost = long.filter(r => !r.coil!.at && !r.direct);
  if (long.length) out.push({ level: 'info', code: 'too-long', refs: long.slice(0, 1).map(r => r.id), text: T(`Za długie kable: ${long.length}. Do zwinięcia zostaje razem ${mm(long.reduce((a, r) => a + r.coil!.spare, 0))}.`, `Cables longer than needed: ${long.length}. Total spare length to coil: ${mm(long.reduce((a, r) => a + r.coil!.spare, 0))}.`), fix: T('Krótszy kabel nie potrzebuje miejsca na zwój. Miejsca na zapas są na rysunku. Przewodów 230 V nie zwijaj ciasno, bo mogą się grzać.', 'A shorter cable needs no place for a coil. The drawing shows where the spare goes. Do not coil mains leads tightly, they can heat up.') });
  if (lost.length) out.push({ level: 'warn', code: 'coil-place', refs: [lost[0].id], text: T(`Pod blatem nie ma miejsca na zwój: ${lost.map(r => `„${cab.get(r.id)!.name}”`).join(', ')}.`, `There is no room under the desk for the coil of: ${lost.map(r => `“${cab.get(r.id)!.name}”`).join(', ')}.`), fix: T('Zostaw nadmiar poza biurkiem albo użyj krótszego kabla.', 'Leave the spare length outside the desk or use a shorter cable.') });
  return out;
}
