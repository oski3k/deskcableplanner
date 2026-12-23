import type { Size3, Text } from '../systems/types';
import type { Printer, Rect, Side } from './types';

export const T = (pl: string, en: string): Text => ({ pl, en });
/** Kierunki w widoku z góry, przeciwnie do ruchu wskazówek: prawo, tył, lewo, przód. */
export const DX = [1, 0, -1, 0], DY = [0, 1, 0, -1];
export const opp = (d: number) => (d + 2) & 3;
export const SIDES: Side[] = ['right', 'back', 'left', 'front'];
export const mm = (v: number) => `${Math.round(v)} mm`;

export function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
export const overlap = (a: Rect, b: Rect, tol = 0) => a.x < b.x + b.w - tol && b.x < a.x + a.w - tol && a.y < b.y + b.d - tol && b.y < a.y + a.d - tol;
export const grow = (r: Rect, m: number): Rect => ({ x: r.x - m, y: r.y - m, w: r.w + 2 * m, d: r.d + 2 * m });

/** Czy odcinek przecina wnętrze prostokąta (Liang–Barsky). */
export function segHits(x1: number, y1: number, x2: number, y2: number, r: Rect): boolean {
  let t0 = 0, t1 = 1;
  const dx = x2 - x1, dy = y2 - y1, e = 0.01;
  for (const [p, q] of [[-dx, x1 - r.x - e], [dx, r.x + r.w - e - x1], [-dy, y1 - r.y - e], [dy, r.y + r.d - e - y1]]) {
    if (p === 0) { if (q < 0) return false; continue; }
    const t = q / p;
    if (p < 0) { if (t > t1) return false; if (t > t0) t0 = t; } else { if (t < t0) return false; if (t < t1) t1 = t; }
  }
  return t1 > t0;
}

/** Czy wydruk mieści się na stole: obrót o 90°, a gdy drukarka na to pozwala, także po skosie. */
export function fits(s: Size3, p: Printer): boolean {
  const X = p.x - 2 * p.margin, Y = p.y - 2 * p.margin;
  if (s.z > p.z) return false;
  if ((s.x <= X && s.y <= Y) || (s.y <= X && s.x <= Y)) return true;
  if (!p.diagonal) return false;
  for (let a = 1; a < 90; a++) {
    const c = Math.cos(a * Math.PI / 180), n = Math.sin(a * Math.PI / 180);
    if (s.x * c + s.y * n <= X && s.x * n + s.y * c <= Y) return true;
  }
  return false;
}
export const dist = (a: readonly number[], b: readonly number[]) => Math.hypot(a[0] - b[0], a[1] - b[1], (a[2] ?? 0) - (b[2] ?? 0));
export const polyLen = (p: readonly (readonly number[])[]) => p.reduce((s, q, i) => i ? s + dist(p[i - 1], q) : 0, 0);
