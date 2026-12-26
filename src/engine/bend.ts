import type { P3 } from './types';

/** Wolny koniec kabla: koniec wtyczki i kierunek, w którym kabel z niej wychodzi. */
export interface Tip { p: P3; u: P3; /** najmniejszy promień zgięcia tego kabla */ r: number }
/** Łuk od wylotu kanału do wtyczki. */
export interface Arc { /** ile razem skręca kabel, patrząc z góry [rad] */ turn: number; /** najciaśniejsze miejsce względem dozwolonego zgięcia; 1 i więcej: mieści się */ ease: number; pts: P3[] }

const STEPS = 12, REACH = [0.3, 0.45, 0.65, 0.9];
const at = (a: P3, b: P3, c: P3, d: P3, t: number, k: number) => { const s = 1 - t; return a[k] * s * s * s + 3 * b[k] * s * s * t + 3 * c[k] * s * t * t + d[k] * t * t * t; };
const angle = (x: number, y: number, X: number, Y: number) => Math.abs(Math.atan2(x * Y - y * X, x * X + y * Y));

/**
 * Najłagodniejszy łuk, którym kabel dojdzie z wylotu do wtyczki: wychodzi na wprost z kanału i wchodzi w osi wtyczki.
 * Ta sama krzywa wycenia wejście w routerze i jest potem rysowana, więc widać dokładnie to, co wybrał algorytm.
 */
export function bestArc(face: P3, out: readonly [number, number], tip: Tip): Arc {
  const L = Math.hypot(face[0] - tip.p[0], face[1] - tip.p[1], face[2] - tip.p[2]) || 1; let best: { turn: number; ease: number; a: P3; b: P3; k: number } | null = null;
  for (const f of REACH) for (const e of REACH) {
    const a: P3 = [face[0] + out[0] * f * L, face[1] + out[1] * f * L, face[2]], b: P3 = [tip.p[0] + tip.u[0] * e * L, tip.p[1] + tip.u[1] * e * L, tip.p[2] + tip.u[2] * e * L];
    let turn = 0, tight = Infinity, px = face[0], py = face[1], pz = face[2], ax = out[0], ay = out[1], az = 0, al = 1, hx = out[0], hy = out[1], last = 0;
    for (let i = 1; i <= STEPS; i++) {
      const t = i / STEPS, x = at(face, a, b, tip.p, t, 0), y = at(face, a, b, tip.p, t, 1), z = at(face, a, b, tip.p, t, 2), dx = x - px, dy = y - py, dz = z - pz, l = Math.hypot(dx, dy, dz) || 1e-6;
      const w = Math.acos(Math.min(1, Math.max(-1, (dx * ax + dy * ay + dz * az) / l / al))), r = (l + last) / 2 / Math.max(w, 1e-6); if (i > 1 && r < tight) tight = r;
      if (Math.hypot(dx, dy) > 0.5) { turn += angle(hx, hy, dx, dy); hx = dx; hy = dy; }
      px = x; py = y; pz = z; ax = dx; ay = dy; az = dz; al = l; last = l;
    }
    if (Math.hypot(tip.u[0], tip.u[1]) > 0.5) turn += angle(hx, hy, -tip.u[0], -tip.u[1]);
    const ease = tight / tip.r, k = turn + Math.max(0, 1 - ease) * 2; if (!best || k < best.k - 1e-9) best = { turn, ease, a, b, k };
  }
  const { a, b, turn, ease } = best!, n = Math.max(6, Math.ceil(L / 10)); return { turn, ease, pts: Array.from({ length: n + 1 }, (_, i) => [0, 1, 2].map(k => at(face, a, b, tip.p, i / n, k)) as P3) };
}
/** Najłagodniejsza krzywa między dwoma końcami kabla, z których każdy ma już swój kierunek: na przykład od wylotu szpuli do wtyczki. k: im mniej, tym łagodniej. */
export function gentle(a: Tip, b: Tip): { k: number; pts: P3[] } {
  const L = Math.hypot(a.p[0] - b.p[0], a.p[1] - b.p[1], a.p[2] - b.p[2]); if (L < 1) return { k: 0, pts: [a.p, b.p] };
  const n = Math.max(8, Math.ceil(L / 6)), r = Math.max(a.r, b.r); let best = { k: Infinity, pts: [] as P3[] };
  for (const f of [...REACH, 1.3]) for (const e of [...REACH, 1.3]) {
    const A = a.p.map((v, k) => v + a.u[k] * f * L) as P3, B = b.p.map((v, k) => v + b.u[k] * e * L) as P3, pts = Array.from({ length: n + 1 }, (_, i) => [0, 1, 2].map(k => at(a.p, A, B, b.p, i / n, k)) as P3);
    let turn = 0, tight = Infinity; for (let i = 1; i < n; i++) { const u = pts[i].map((v, k) => v - pts[i - 1][k]), v = pts[i + 1].map((q, k) => q - pts[i][k]), lu = Math.hypot(...u) || 1e-6, lv = Math.hypot(...v) || 1e-6, w = Math.acos(Math.min(1, Math.max(-1, (u[0] * v[0] + u[1] * v[1] + u[2] * v[2]) / lu / lv))); turn += w; tight = Math.min(tight, (lu + lv) / 2 / Math.max(w, 1e-6)); }
    const k = turn + Math.max(0, 1 - tight / r) * 6; if (k < best.k - 1e-9) best = { k, pts };
  }
  return best;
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
