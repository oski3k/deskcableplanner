import { dot, span, unit } from './curve';
import { stackRows } from './stack';
import type { P3, Project } from './types';

/** Droga kabla z silnika, od gniazda. d: średnica; pin: pęk, który zostaje na środku, a inne układają się obok; lo i hi: punkty, które wolno odsunąć. */
export interface Strand { id: string; d: number; l: P3[]; pin?: boolean; lo: number; hi: number }
/** Miejsce, w którym kable schodzą pionowo razem: przelotka albo osłona zejścia. room: średnica na cały pęk. */
export interface Well { x: number; y: number; room: number }
/** Luz między kablami biegnącymi obok siebie [mm]. */
const GAP = 0.8;

/** Za którą krawędzią blatu leży punkt: 1 tylna, 2 lewa, 3 prawa, 0 żadna. */
export const edgeOf = (pr: Project, p: P3) => (p[1] > pr.desk.depth ? 1 : p[0] < 0 ? 2 : p[0] > pr.desk.width ? 3 : 0);
const name = (p: P3) => `${Math.round(p[0])},${Math.round(p[1])},${Math.round(p[2])}`;
const key = (a: P3, b: P3) => { const x = name(a), y = name(b); return x < y ? `${x}|${y}` : `${y}|${x}`; };
/** Kierunek, w którym kable na tym odcinku leżą obok siebie: na płasko w bok, za krawędzią jeden pod drugim, w pionie wzdłuż krawędzi. */
function across(pr: Project, a: P3, b: P3): P3 {
  const x = b[0] - a[0], y = b[1] - a[1], h = Math.hypot(x, y), e = edgeOf(pr, a); if (h < 1) return e > 1 ? [0, 1, 0] : [1, 0, 0]; if (e && e === edgeOf(pr, b)) return [0, 0, 1];
  const n: P3 = [-y / h, x / h, 0]; return n[0] > 0.1 || (n[0] >= -0.1 && n[1] > 0) ? n : [-n[0], -n[1], 0];
}
/** Czy strona dodatnia po zakręcie dalej jest dodatnia. */
const carry = (n: P3, d: P3, e: P3, m: P3) => { const c = 1 + dot(d, e), k = c < 0.05 ? 0 : dot(e, n) / c, v: P3 = [n[0] - k * (d[0] + e[0]), n[1] - k * (d[1] + e[1]), n[2] - k * (d[2] + e[2])]; return dot(v, m) < -0.1 ? -1 : 1; };

interface On { s: number; i: number; up: boolean }
/**
 * Rozsuwa kable, które poza kanałem idą tą samą drogą: obok siebie, w stałej kolejności, takiej, w jakiej się potem rozchodzą.
 * Zwraca przesunięcie każdego punktu drogi. Do dróg za krawędzią dodaje punkty tam, gdzie dołącza inny kabel.
 */
export function lanes(pr: Project, S: Strand[], wells: Well[]): P3[][] {
  const rim = S.flatMap(s => s.l.filter((p, i) => i >= s.lo && i <= s.hi && edgeOf(pr, p)));
  for (const s of S) for (let i = s.lo; i < s.hi; i++) {
    const a = s.l[i], b = s.l[i + 1]; if (!edgeOf(pr, a) || edgeOf(pr, a) !== edgeOf(pr, b) || span(a, b) < 20 || Math.hypot(a[0] - b[0], a[1] - b[1]) < 1) continue;
    const u = unit(a, b), L = span(a, b); let best = Infinity, at: P3 | null = null; for (const p of rim) { const t = dot([p[0] - a[0], p[1] - a[1], p[2] - a[2]], u); if (t > 3 && t < L - 3 && t < best && span(p, [a[0] + u[0] * t, a[1] + u[1] * t, a[2] + u[2] * t]) < 1) { best = t; at = p; } }
    if (at) { s.l.splice(i + 1, 0, at); s.hi++; }
  }
  const on = new Map<string, On[]>(), K = S.map(s => s.l.slice(1).map((b, i) => (i >= s.lo && i < s.hi && span(s.l[i], b) > 1 ? key(s.l[i], b) : '')));
  K.forEach((l, s) => l.forEach((k, i) => { if (!k) return; const o = { s, i, up: k.startsWith(`${name(S[s].l[i])}|`) }, q = on.get(k); if (!q) on.set(k, [o]); else if (!q.some(v => v.s === s)) q.push(o); }));
  const seg = (s: number, i: number) => across(pr, S[s].l[i], S[s].l[i + 1]), run = (s: number, i: number, f: number) => (f > 0 ? unit(S[s].l[i], S[s].l[i + 1]) : unit(S[s].l[i + 1], S[s].l[i]));
  /** 1, gdy pierwszy kabel leży po dodatniej stronie. Wynik jest ten sam na całym wspólnym odcinku. */
  const side = (a: On, b: On): number => {
    const A = S[a.s].l, B = S[b.s].l;
    for (const f of [1, -1]) {
      const g = a.up === b.up ? f : -f; let i = a.i, j = b.i, sign = 1, n = seg(a.s, i);
      while (K[a.s][i + f] && K[a.s][i + f] === K[b.s][j + g]) { const m = seg(a.s, i + f); sign *= carry(n, run(a.s, i, f), run(a.s, i + f, f), m); n = m; i += f; j += g; }
      const v = A[f > 0 ? i + 1 : i], to = (p: P3 | undefined) => (p ? dot(n, unit(v, p)) : 0), k = to(A[f > 0 ? i + 2 : i - 1]) - to(B[g > 0 ? j + 2 : j - 1]); if (Math.abs(k) > 0.03) return Math.sign(k) * sign;
    }
    return 1;
  };
  const by = S.map(s => s.l.map((): { n: P3; v: P3 } | null => null));
  for (const l of on.values()) {
    if (l.length < 2) continue; l.sort((a, b) => a.s - b.s); const win = l.map(() => 0); for (let i = 0; i < l.length; i++) for (let j = i + 1; j < l.length; j++) { const v = side(l[i], l[j]); win[i] += v; win[j] -= v; }
    const row = l.map((_, i) => i).sort((a, b) => win[b] - win[a] || a - b).map(i => l[i]), d = row.map(o => S[o.s].d), a = S[row[0].s].l[row[0].i], b = S[row[0].s].l[row[0].i + 1], n = across(pr, a, b), pins = row.flatMap((o, i) => (S[o.s].pin ? [i] : [])), pin = pins.length ? pins[0] : -1;
    const line = (ids: number[]) => { let at = (ids.reduce((q, i) => q + d[i], 0) + GAP * (ids.length - 1)) / 2; return ids.map(i => { const x = at - d[i] / 2; at -= d[i] + GAP; return x; }); };
    const well = Math.hypot(a[0] - b[0], a[1] - b[1]) < 1 && pin < 0 ? wells.find(q => Math.hypot(q.x - a[0], q.y - a[1]) < 1) : undefined; let v: P3[];
    if (well) {
      // pęk w przelotce i w osłonie: kilka warstw blisko siebie zamiast długiego rzędu
      const rows = stackRows(d, Math.min(well.room, Math.max(...d, Math.sqrt(d.reduce((q, x) => q + x * x, 0)) * 1.15))), high = rows.map(r => Math.max(...r.map(i => d[i])) + 0.4); v = d.map(() => [0, 0, 0]); let y = high.reduce((q, h) => q + h, 0) / 2;
      rows.forEach((r, m) => { const x = line(r); r.forEach((i, k) => { v[i] = [x[k], y - high[m] / 2, 0]; }); y -= high[m]; }); const most = Math.max(...v.map(q => Math.hypot(q[0], q[1]))), k = Math.min(1, Math.max(0, well.room - Math.max(...d)) / 2 / (most || 1)); v = v.map(q => [q[0] * k, q[1] * k, 0]);
    } else {
      // pod krawędzią kable schodzą jeden pod drugi, nigdy w stronę blatu
      const x = line(d.map((_, i) => i)), z = pin >= 0 ? (n[2] && a[2] < 0 ? x[pin] : pins.reduce((q, i) => q + x[i], 0) / pins.length) : n[2] && a[2] < 0 ? x[0] : 0; v = x.map(q => [n[0] * (q - z), n[1] * (q - z), n[2] * (q - z)]);
    }
    row.forEach((o, i) => { by[o.s][o.i] = { n, v: v[i] }; });
  }
  return S.map((s, k) => s.l.map((_, i): P3 => {
    if (i < s.lo || i > s.hi) return [0, 0, 0]; const p = i ? by[k][i - 1] : null, q = by[k][i]; if (!p || !q) return (p ?? q)?.v ?? [0, 0, 0];
    const c = dot(p.n, q.n); if (Math.abs(c) > 0.9) return [(p.v[0] + q.v[0]) / 2, (p.v[1] + q.v[1]) / 2, (p.v[2] + q.v[2]) / 2];
    // na zakręcie punkt leży na przecięciu obu pasów
    const a = dot(p.v, p.n), b = dot(q.v, q.n), x = (a - c * b) / (1 - c * c), y = (b - c * a) / (1 - c * c), m = [0, 1, 2].map(j => x * p.n[j] + y * q.n[j]) as P3, l = Math.hypot(...m), most = 2.5 * Math.max(Math.abs(a), Math.abs(b)); return l > most && l > 0 ? (m.map(o => o * most / l) as P3) : m;
  }));
}
