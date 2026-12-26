import { isOutlet } from './plugs';
import type { Cable, Device, Port, Project } from './types';

/** Gniazda listwy są zamienne, jeśli różnią się tylko numerem w nazwie. Własna nazwa, na przykład „Lampa”, znaczy, że gniazdo jest do czegoś przeznaczone. */
const family = (p: Port) => `${p.side} ${p.name.replace(/\s*\d+\s*$/, '')}`;
/** Czy silnik może przełożyć kabel z gniazda a do gniazda b tego samego urządzenia. */
export const alike = (d: Device, a: Port, b: Port) => d.strip && isOutlet(d, a) && isOutlet(d, b) && family(a) === family(b);
/** Kable z listwy, którym gniazdo wybiera aplikacja, w grupach zamiennych gniazd. Gniazdo wskazane przez osobę i wspólne dla dwóch kabli zostaje, jak jest. */
export function openOutlets(pr: Project, d: Device): { cables: Cable[]; ports: Port[] }[] {
  if (!d.strip) return [];
  const on = new Map<string, Cable[]>(); for (const c of pr.cables) for (const e of [c.from, c.to]) if (e.device === d.id) on.set(e.port, [...(on.get(e.port) ?? []), c]);
  const groups = new Map<string, Port[]>(); for (const p of d.ports) if (isOutlet(d, p)) groups.set(family(p), [...(groups.get(family(p)) ?? []), p]);
  return [...groups.values()].map(l => {
    const ports = l.filter(p => { const cs = on.get(p.id) ?? []; return cs.length < 2 && !cs.some(c => c.from.device !== d.id || c.to.device === d.id || c.from.kept); });
    return { ports, cables: ports.flatMap(p => on.get(p.id) ?? []) };
  }).filter(q => q.cables.length && q.ports.length > 1);
}

/** Gniazdo, które kablowi wybrał układ. Id kabla pochodzi z pliku, więc bywa nim też „constructor”. */
export const portIn = (s: { ports?: Record<string, string> }, id: string): string | undefined => (s.ports && Object.hasOwn(s.ports, id) ? s.ports[id] : undefined);
const WIRED = new WeakMap<Project, Map<string, Project>>();
/** Czy zapamiętany projekt q nadal odpowiada pr. Ten sam obiekt ktoś mógł w międzyczasie zmienić w miejscu, na przykład podmienić listę kabli. */
const current = (q: Project, pr: Project, moved: Cable[]) => { const same = <T extends object>(a: T, b: T, but: keyof T) => (Object.keys(b) as (keyof T)[]).every(k => k === but || a[k] === b[k]) && Object.keys(a).length === Object.keys(b).length; return same(q, pr, 'cables') && q.cables.length === pr.cables.length && pr.cables.every((c, i) => { const o = q.cables[i]; return moved.includes(c) ? o !== c && same(o, c, 'from') && same(o.from, c.from, 'port') : o === c; }); };
/** Projekt z kablami w gniazdach, które wybrał układ. Bez zmian oddaje ten sam obiekt, a dla tych samych gniazd zawsze ten sam, bo pamięć podręczna silnika trzyma się obiektów. */
export function wired(pr: Project, s: { ports?: Record<string, string> }): Project {
  const moved = pr.cables.filter(c => { const q = portIn(s, c.id); return q !== undefined && q !== c.from.port; }); if (!moved.length) return pr;
  const k = moved.map(c => `${c.id}:${s.ports![c.id]}`).join(' '), m = WIRED.get(pr) ?? new Map<string, Project>(); WIRED.set(pr, m);
  const old = m.get(k), q = old && current(old, pr, moved) ? old : { ...pr, cables: pr.cables.map(c => (moved.includes(c) ? { ...c, from: { ...c.from, port: s.ports![c.id] } } : c)) }; m.set(k, q); return q;
}

/** Tyle liczy się koszt, którego nie da się policzyć albo wychodzi poza rozsądek, na przykład z polem blokady daleko poza biurkiem. */
const HUGE = 1e9;
/** Najtańsze przypisanie wierszy do kolumn, metoda węgierska. Zwraca kolumnę każdego wiersza, a -1, gdy kolumn zabrakło. Kończy się dla każdych danych: nieskończoność i NaN liczą się jako HUGE. */
export function assign(raw: number[][]): number[] {
  const cost = raw.map(r => r.map(v => (Math.abs(v) < HUGE ? v : HUGE))), n = cost.length, m = cost[0]?.length ?? 0, u = new Float64Array(n + 1), v = new Float64Array(m + 1), row = new Int32Array(m + 1), way = new Int32Array(m + 1);
  for (let i = 1; i <= n; i++) {
    const least = new Float64Array(m + 1).fill(Infinity), seen = new Uint8Array(m + 1); let j = 0; row[0] = i;
    do {
      seen[j] = 1; const r = row[j]; let step = Infinity, to = 0;
      for (let k = 1; k <= m; k++) if (!seen[k]) { const c = cost[r - 1][k - 1] - u[r] - v[k]; if (c < least[k]) { least[k] = c; way[k] = j; } if (least[k] < step) { step = least[k]; to = k; } }
      if (!to) { j = 0; break; } // nie ma wolnej kolumny: wiersz zostaje bez przypisania
      for (let k = 0; k <= m; k++) if (seen[k]) { u[row[k]] += step; v[k] -= step; } else least[k] -= step;
      j = to;
    } while (row[j]);
    while (j) { row[j] = row[way[j]]; j = way[j]; }
  }
  const out = new Array<number>(n).fill(-1); for (let k = 1; k <= m; k++) if (row[k]) out[row[k] - 1] = k - 1; return out;
}
