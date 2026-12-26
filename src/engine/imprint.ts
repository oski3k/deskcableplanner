import type { SystemPack } from '../systems/types';
import { bundleKey, channelKey, holderKey, plateKey, straps } from './bom';
import { buildGrid } from './grid';
import type { Step } from './instructions';
import { crossed } from './mouths';
import { wired } from './outlets';
import type { BomRow, Cell, Progress, Project, Solution } from './types';

/** Krótki odcisk tekstu (cyrb53). Ten sam tekst daje go zawsze i wszędzie taki sam, więc można go zapisać w projekcie. */
export function hash(s: string): string {
  let a = 0xdeadbeef, b = 0x41c6ce57;
  for (let i = 0; i < s.length; i++) { const c = s.charCodeAt(i); a = Math.imul(a ^ c, 2654435761); b = Math.imul(b ^ c, 1597334677); }
  a = Math.imul(a ^ (a >>> 16), 2246822507) ^ Math.imul(b ^ (b >>> 13), 3266489909); b = Math.imul(b ^ (b >>> 16), 2246822507) ^ Math.imul(a ^ (a >>> 13), 3266489909);
  return (4294967296 * (2097151 & b) + (a >>> 0)).toString(36);
}
const mark = (v: unknown) => hash(JSON.stringify(v)), R = Math.round;

const PRINTS = new WeakMap<Solution, string>();
/** Odcisk układu: gdzie stoi sprzęt, którędy idą kable i z jakich części są kanały. Bez siatki, bo pełna i oszczędna to ten sam układ, i bez tekstów, które zmieniają się między wersjami aplikacji. */
export function layoutPrint(s: Solution): string {
  let k = PRINTS.get(s); if (k) return k;
  k = mark([s.devices.map(d => [d.id, R(d.rect.x), R(d.rect.y), R(d.rot)]), s.routes.map(r => [r.id, r.direct, r.nodes]), s.channels.map(c => [channelKey(c.spec), c.at, c.dirs]), s.holders.map(h => [holderKey(h), R(h.rect.x), R(h.rect.y)]),
    s.spools.map(q => [q.cable, q.spec.n, q.at, q.dir]), /* 'sleeve' i 0 zostały po odrzuconym łańcuchu, żeby odciski starych układów się nie zmieniły */ s.drops.map(q => ['sleeve', q.cables, R(q.rect.x), R(q.rect.y)]), s.bundles.map(b => [b.device, b.cables, b.way, b.hole]), Object.entries(s.ports ?? {}).sort(([a], [b]) => (a < b ? -1 : 1))]);
  PRINTS.set(s, k); return k;
}

/** Opis części po numerze: co to jest i gdzie dokładnie wisi, mierzone od tych krawędzi biurka, od których mierzy je instrukcja. */
function pieces(pr: Project, s: Solution, pack: SystemPack) {
  const g = buildGrid(pr, pack), W = pr.desk.width, D = pr.desk.depth, at = (x: number, y: number) => [x <= W / 2 ? R(x) : `r${R(W - x)}`, R(y)], cell = ([i, j]: Cell) => at(g.ox + (i + 0.5) * g.p, g.oy + (j + 0.5) * g.p), rel = (l: Cell[], [i, j]: Cell) => l.map(q => [q[0] - i, q[1] - j]);
  const m = new Map<string, unknown>(), dev = new Map(pr.devices.map(d => [d.id, d]));
  for (const p of s.plates) m.set(p.id, [plateKey(p), R(g.ox + p.i * g.p), R(D - g.oy - (p.j + p.spec.ny) * g.p), rel(p.screws, [p.i, p.j])]);
  for (const c of s.channels) m.set(c.id, [channelKey(c.spec), c.spec.cuts ?? [], cell(c.at), c.dirs, rel(c.snaps, c.at)]);
  for (const h of s.holders) m.set(h.id, [holderKey(h), at(h.rect.x + h.rect.w / 2, h.rect.y + h.rect.d / 2), h.closed, h.snaps.map(cell)]);
  for (const q of s.spools) m.set(q.id, [q.spec.n, cell(q.at), q.dir, q.cable, rel(q.snaps, q.at)]);
  for (const q of s.drops) m.set(q.id, ['sleeve', at(q.rect.x + q.rect.w / 2, q.rect.y + q.rect.d / 2), q.cables, 0, q.d, R(q.length), R(q.foot)]);
  for (const b of s.bundles) m.set(b.id, [bundleKey(b), b.device, b.cables, b.way, b.hole, b.path.map(q => [...at(q[0], q[1]), R(q[2])])]);
  // sprzęt i część mogą mieć ten sam numer, więc sprzęt ma własny przedrostek
  for (const d of s.devices) m.set(`dev:${d.id}`, [at(d.rect.x + d.rect.w / 2, d.rect.y + d.rect.d / 2), R(d.rot), dev.get(d.id)?.airGap]);
  return { m, cell, of: (ids: string[]) => ids.map(i => m.get(i) ?? i) };
}

/** Klucz odhaczenia każdego kroku montażu. Zawiera odcisk tego, co krok każe zrobić, więc po zmianie układu odhaczone zostają tylko kroki, które się nie zmieniły.
 * Skład kabli w kanale nie zmienia kroku z podstawami, bo te wiszą tak samo; zmienia kroki tych kabli. Ostatni krok sprawdza całość, więc zależy od wszystkich. */
export function stepKeys(pr0: Project, s: Solution, pack: SystemPack, steps: Step[]): string[] {
  const pr = wired(pr0, s), { m, cell, of } = pieces(pr, s, pack), all: string[] = [];
  const what = (st: Step): unknown => {
    if (st.phase === 'prepare') return [straps(s), [s.plates, s.channels, s.holders, s.spools, s.bundles, s.drops].map(l => l.length > 0)];
    if (st.phase === 'check') return [all, pr.desk.sitStand, pr.devices.some(d => d.strip)];
    if (st.phase === 'devices') return [m.get(`dev:${st.ids[0]}`), of(st.ids.slice(1))];
    if (st.phase !== 'cables') return of(st.ids);
    const c = pr.cables.find(q => q.id === st.cables[0])!, r = s.routes.find(q => q.id === c.id)!, k = r.coil, over = crossed(buildGrid(pr, pack), r, s);
    return [[c.from, c.to].map(e => [e.device, e.port]), r.direct, r.why, r.nodes.map(cell), of(st.ids), R(r.needed), R(pr.rules.slack), R(c.minBend), k && [k.end, k.at && k.at.map(R), k.loops, R(k.spare), R(k.left), k.spools.map(q => [q.loops, q.under > 0])], /* dopisane tylko, gdy jest, żeby klucze pozostałych kroków się nie zmieniły */ ...(over.length ? [of(over)] : [])];
  };
  return steps.map(st => { const k = `${STEP}${mark(what(st))}:${st.id}`; all.push(k); return k; });
}
/** Klucz licznika zamontowanych sztuk jednej pozycji listy. Wydrukowana część istnieje bez względu na układ, więc jej licznik zostaje przy rodzaju części, ale zamontowana jest tylko w swoim miejscu. */
export function mountKey(pr: Project, s: Solution, pack: SystemPack, r: BomRow): string { const { m, of } = pieces(pr, s, pack); return `${MOUNT}${mark(r.ids.length ? of(r.ids) : [...m])}:${r.key}`; }
const STEP = 'krok@', MOUNT = 'mont@';
export const isStep = (key: string) => key.startsWith(STEP);
/** Odhaczony krok albo licznik zamontowanych z dawnej wersji. Nie wiadomo, którego układu dotyczyły, więc się nie liczą. */
export const isOldTick = (key: string, v: Progress) => v.mounted > 0 && !isStep(key) && !key.startsWith(MOUNT);
