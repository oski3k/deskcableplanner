import { isOutlet } from './plugs';
import type { Cable, Device, Port, Project } from './types';

/** Strip sockets are interchangeable if they differ only by the number in their name. A name of its own, for example “Lamp”, means the socket is meant for something. */
const family = (p: Port) => `${p.side} ${p.name.replace(/\s*\d+\s*$/, '')}`;
/** Whether the engine may move a cable from socket a to socket b of the same device. */
export const alike = (d: Device, a: Port, b: Port) => d.strip && isOutlet(d, a) && isOutlet(d, b) && family(a) === family(b);
/** Cables from the strip whose socket the app chooses, in groups of interchangeable sockets. A socket chosen by the person or shared by two cables stays as it is. */
export function openOutlets(pr: Project, d: Device): { cables: Cable[]; ports: Port[] }[] {
  if (!d.strip) return [];
  const on = new Map<string, Cable[]>(); for (const c of pr.cables) for (const e of [c.from, c.to]) if (e.device === d.id) on.set(e.port, [...(on.get(e.port) ?? []), c]);
  const groups = new Map<string, Port[]>(); for (const p of d.ports) if (isOutlet(d, p)) groups.set(family(p), [...(groups.get(family(p)) ?? []), p]);
  return [...groups.values()].map(l => {
    const ports = l.filter(p => { const cs = on.get(p.id) ?? []; return cs.length < 2 && !cs.some(c => c.from.device !== d.id || c.to.device === d.id || c.from.kept); });
    return { ports, cables: ports.flatMap(p => on.get(p.id) ?? []) };
  }).filter(q => q.cables.length && q.ports.length > 1);
}

/** The socket the layout chose for a cable. The cable id comes from a file, so it may even be “constructor”. */
export const portIn = (s: { ports?: Record<string, string> }, id: string): string | undefined => (s.ports && Object.hasOwn(s.ports, id) ? s.ports[id] : undefined);
const WIRED = new WeakMap<Project, Map<string, Project>>();
/** Czy zapamiętany projekt q nadal odpowiada pr. Ten sam obiekt ktoś mógł w międzyczasie zmienić w miejscu, na przykład podmienić listę kabli. */
const current = (q: Project, pr: Project, moved: Cable[]) => { const same = <T extends object>(a: T, b: T, but: keyof T) => (Object.keys(b) as (keyof T)[]).every(k => k === but || a[k] === b[k]) && Object.keys(a).length === Object.keys(b).length; return same(q, pr, 'cables') && q.cables.length === pr.cables.length && pr.cables.every((c, i) => { const o = q.cables[i]; return moved.includes(c) ? o !== c && same(o, c, 'from') && same(o.from, c.from, 'port') : o === c; }); };
/** The project with cables in the sockets the layout chose. Without changes it returns the same object, and for the same sockets always the same one, because the engine cache is keyed by objects. */
export function wired(pr: Project, s: { ports?: Record<string, string> }): Project {
  const moved = pr.cables.filter(c => { const q = portIn(s, c.id); return q !== undefined && q !== c.from.port; }); if (!moved.length) return pr;
  const k = moved.map(c => `${c.id}:${s.ports![c.id]}`).join(' '), m = WIRED.get(pr) ?? new Map<string, Project>(); WIRED.set(pr, m);
  const old = m.get(k), q = old && current(old, pr, moved) ? old : { ...pr, cables: pr.cables.map(c => (moved.includes(c) ? { ...c, from: { ...c.from, port: s.ports![c.id] } } : c)) }; m.set(k, q); return q;
}

/** The value used for a cost that cannot be computed or is beyond reason, for example with a lock cell far outside the desk. */
const HUGE = 1e9;
/** The cheapest assignment of rows to columns, by the Hungarian method. Returns the column of each row, and -1 when there were not enough columns. It terminates for any data: infinity and NaN count as HUGE. */
export function assign(raw: number[][]): number[] {
  const cost = raw.map(r => r.map(v => (Math.abs(v) < HUGE ? v : HUGE))), n = cost.length, m = cost[0]?.length ?? 0, u = new Float64Array(n + 1), v = new Float64Array(m + 1), row = new Int32Array(m + 1), way = new Int32Array(m + 1);
  for (let i = 1; i <= n; i++) {
    const least = new Float64Array(m + 1).fill(Infinity), seen = new Uint8Array(m + 1); let j = 0; row[0] = i;
    do {
      seen[j] = 1; const r = row[j]; let step = Infinity, to = 0;
      for (let k = 1; k <= m; k++) if (!seen[k]) { const c = cost[r - 1][k - 1] - u[r] - v[k]; if (c < least[k]) { least[k] = c; way[k] = j; } if (least[k] < step) { step = least[k]; to = k; } }
      if (!to) { j = 0; break; } // no free column: the row stays unassigned
      for (let k = 0; k <= m; k++) if (seen[k]) { u[row[k]] += step; v[k] -= step; } else least[k] -= step;
      j = to;
    } while (row[j]);
    while (j) { row[j] = row[way[j]]; j = way[j]; }
  }
  const out = new Array<number>(n).fill(-1); for (let k = 1; k <= m; k++) if (row[k]) out[row[k] - 1] = k - 1; return out;
}
