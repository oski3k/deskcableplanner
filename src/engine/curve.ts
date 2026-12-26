import type { P3 } from './types';

/** Punkt, przez który prowadzi wolny odcinek kabla. r: własny promień łuku w tym miejscu, way: kabel mija tu narożnik sprzętu, więc łuk ma iść przez ten punkt, a nie ścinać róg. */
export interface Knot { p: P3; r?: number; way?: boolean; /** miejsce, w którym kabel jest przypięty do ramienia: nie znika i najwyżej lekko się od niego odsuwa */ keep?: P3 }

export const add = (a: P3, u: P3, k: number): P3 => [a[0] + u[0] * k, a[1] + u[1] * k, a[2] + u[2] * k];
export const dot = (a: P3, b: P3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const span = (a: P3, b: P3) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
/** Kierunek od a do b; zero, gdy punkty się pokrywają. */
export const unit = (a: P3, b: P3): P3 => { const l = span(a, b) || 1; return [(b[0] - a[0]) / l, (b[1] - a[1]) / l, (b[2] - a[2]) / l]; };
/** Droga od początku linii do każdego punktu. */
export const runs = (l: P3[]) => { const s = [0]; for (let i = 1; i < l.length; i++) s.push(s[i - 1] + span(l[i - 1], l[i])); return s; };
/** Od tego kąta skrętu [rad] punkt jest zakrętem, a powyżej MOST kabel zawraca w miejscu i żaden łuk się nie zmieści. */
const FLAT = 0.02, MOST = 2.8;

/** Usuwa punkty powtórzone i leżące na prostej między sąsiadami, bo niepotrzebnie skracałyby miejsce na łuk. */
export function prune(k: Knot[]): Knot[] {
  const q: Knot[] = []; k.forEach((v, i) => { if (q.length && span(q[q.length - 1].p, v.p) < 0.5) { if (i === k.length - 1 && q.length > 1) q[q.length - 1] = v; } else q.push(v); });
  for (let i = 1; i + 1 < q.length;) { const a = q[i - 1].p, b = q[i].p, c = q[i + 1].p, u = unit(a, c), t = dot([b[0] - a[0], b[1] - a[1], b[2] - a[2]], u); if (t > 0 && t < span(a, c) && span(add(a, u, t), b) < 0.4) q.splice(i, 1); else i++; }
  return q;
}
interface Shape { u: P3[]; L: number[]; /** kąt skrętu */ a: number[]; t: number[]; R: number[] }
/** Największe promienie, które mieszczą się na łamanej, każdy najwyżej taki, o jaki prosimy. Dwa sąsiednie zakręty dzielą się odcinkiem między nimi. */
function fit(k: Knot[], want: number): Shape {
  const n = k.length, u: P3[] = [], L: number[] = [], a = new Array<number>(n).fill(0), t = new Array<number>(n).fill(0), w = k.map(q => q.r ?? want), R = [...w];
  for (let i = 0; i + 1 < n; i++) { u.push(unit(k[i].p, k[i + 1].p)); L.push(span(k[i].p, k[i + 1].p)); }
  for (let i = 1; i + 1 < n; i++) { a[i] = Math.acos(Math.min(1, Math.max(-1, dot(u[i - 1], u[i])))); t[i] = a[i] < FLAT ? 0 : Math.tan(Math.min(a[i], MOST) / 2); }
  for (let i = 1; i + 1 < n; i++) if (t[i]) R[i] = Math.min(w[i], L[i - 1] / (t[i - 1] + t[i]), L[i] / (t[i] + t[i + 1]));
  for (let m = 0; m < 3; m++) for (let i = 1; i + 1 < n; i++) if (t[i]) R[i] = Math.max(0, Math.min(w[i], (L[i - 1] - (t[i - 1] ? R[i - 1] * t[i - 1] : 0)) / t[i], (L[i] - (t[i + 1] ? R[i + 1] * t[i + 1] : 0)) / t[i]));
  return { u, L, a, t, R };
}
/** Najciaśniejszy łuk i suma skrętów po zaokrągleniu. */
export function measure(k: Knot[], want: number): { least: number; turn: number } {
  const { a, R } = fit(k, want); let least = want, turn = 0; for (let i = 1; i + 1 < k.length; i++) { turn += a[i]; if (a[i] > 0.08) least = Math.min(least, a[i] > MOST ? 0 : R[i]); } return { least, turn };
}
/** Odsuwa narożniki na zewnątrz, żeby łuk przechodził przez podany punkt, zamiast wchodzić w sprzęt, który kabel omija. */
export function widen(k: Knot[], want: number): Knot[] {
  const { u, a, R } = fit(k, want); return k.map((q, i) => { if (!q.way || a[i] < FLAT || a[i] > 2) return q; const m = Math.min(15, R[i] * (1 / Math.cos(a[i] / 2) - 1)), v = unit(u[i], u[i - 1]); return { ...q, p: add(q.p, v, m) }; });
}
/** Łamana zamieniona na proste i łuki okręgu styczne do nich. Punkty leżą najwyżej co `step` mm. */
export function filleted(k: Knot[], want: number, step = 8): P3[] {
  if (k.length < 2) return k.map(q => q.p); const { u, a, t, R } = fit(k, want), out: P3[] = [k[0].p];
  const line = (b: P3) => { const s = out[out.length - 1], l = span(s, b), m = Math.ceil(l / step); if (l < 0.01) return; for (let i = 1; i < m; i++) out.push([s[0] + (b[0] - s[0]) * i / m, s[1] + (b[1] - s[1]) * i / m, s[2] + (b[2] - s[2]) * i / m]); out.push(b); };
  for (let i = 1; i + 1 < k.length; i++) {
    const V = k[i].p; if (a[i] < FLAT || a[i] > MOST || R[i] < 0.3) { line(V); continue; }
    const r = R[i], A = add(V, u[i - 1], -r * t[i]), s = Math.sin(a[i]), c = Math.cos(a[i]), v = u[i].map((x, m) => (x - c * u[i - 1][m]) / s) as P3, m = Math.max(2, Math.ceil(a[i] / 0.2), Math.ceil(a[i] * r / step)); line(A);
    for (let j = 1; j <= m; j++) { const f = a[i] * j / m; out.push(add(add(A, u[i - 1], r * Math.sin(f)), v, r * (1 - Math.cos(f)))); }
  }
  line(k[k.length - 1].p); return out;
}
/** Najmniejszy promień wygięcia gotowej linii. */
export function tightest(l: P3[]): number {
  let least = Infinity; for (let i = 1; i + 1 < l.length; i++) { const a = span(l[i - 1], l[i]), b = span(l[i], l[i + 1]); if (a < 0.5 || b < 0.5) continue; const w = Math.acos(Math.min(1, Math.max(-1, dot(unit(l[i - 1], l[i]), unit(l[i], l[i + 1]))))); if (w > 0.02) least = Math.min(least, (a + b) / 2 / w); } return least;
}
