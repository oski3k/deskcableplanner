import { add, dot, span, unit } from './curve';
import type { P3 } from './types';

/** Kabel w pęku. a i b: miejsca, do których idzie przed początkiem pęku i za jego końcem. */
export interface Cord { d: number; a: P3; b: P3 }
/** Luz między kablami w pęku [mm] i największy skręt pęku na milimetr drogi [rad]. */
const GAP = 0.3, TWIST = 0.03;
type V = [number, number];

/** Miejsca okrągłych kabli w kole o średnicy room: obok siebie, każdy cały w środku. Gdy koło jest za małe, kable wciskają się w siebie, ale z niego nie wychodzą. */
export function nest(d: number[], room: number): V[] {
  const by = d.map((_, i) => i).sort((a, b) => d[b] - d[a] || a - b), p: V[] = d.map(() => [0, 0]), most = d.map(x => Math.max(0, (room - x) / 2)); if (d.length < 2) return p;
  // start: spirala od najgrubszego, potem na zmianę odpychanie i powrót do koła
  by.forEach((i, k) => { const a = k * 2.399963, R = d[by[0]] * 0.55 * Math.sqrt(k); p[i] = [R * Math.cos(a), R * Math.sin(a)]; });
  const keep = () => p.forEach((q, i) => { const l = Math.hypot(q[0], q[1]); if (l > most[i]) p[i] = [q[0] * most[i] / l, q[1] * most[i] / l]; });
  for (let n = 0; n < 200; n++) {
    let any = false; for (let i = 0; i < d.length; i++) for (let j = i + 1; j < d.length; j++) { const x = p[j][0] - p[i][0], y = p[j][1] - p[i][1], l = Math.hypot(x, y) || 1e-6, m = (d[i] + d[j]) / 2 + GAP - l; if (m <= 0.01) continue; any = true; const f = m / 2 / l; p[i] = [p[i][0] - x * f, p[i][1] - y * f]; p[j] = [p[j][0] + x * f, p[j][1] + y * f]; }
    keep(); if (!any) break;
  }
  return p;
}
/** Dwa kierunki poprzeczne w każdym punkcie linii, bez obracania się wokół niej. */
function frames(l: P3[]): { n: P3; m: P3 }[] {
  const T = l.map((_, i) => unit(l[Math.max(0, i - 1)], l[Math.min(l.length - 1, i + 1)])), t = T[0], up: P3 = Math.abs(t[2]) > 0.8 ? [1, 0, 0] : [0, 0, 1]; let n = unit([0, 0, 0], add(up, t, -dot(up, t)));
  return T.map(u => { n = unit([0, 0, 0], add(n, u, -dot(n, u))); return { n, m: [u[1] * n[2] - u[2] * n[1], u[2] * n[0] - u[0] * n[2], u[0] * n[1] - u[1] * n[0]] as P3 }; });
}
/**
 * Wszystkie kable wspólnego pęku: jedna oś i stałe miejsca w kole o średnicy room, więc żaden z niego nie wystaje na całej długości.
 * Każdy wchodzi od swojej strony i wychodzi w swoją; gdy strony na obu końcach są inne, cały pęk łagodnie się skręca.
 */
export function cords(axis: P3[], list: Cord[], room: number): P3[][] {
  if (list.length < 2) return list.map(() => axis.map(p => [...p]));
  const F = frames(axis), z = axis.length - 1, slot = nest(list.map(c => c.d), room), s = [0]; for (let i = 1; i <= z; i++) s.push(s[i - 1] + span(axis[i - 1], axis[i]));
  /** Skąd kabel przychodzi, patrząc wzdłuż osi. */
  const seen = (p: P3, k: number): V => { const v: P3 = [p[0] - axis[k][0], p[1] - axis[k][1], p[2] - axis[k][2]], x = dot(v, F[k].n), y = dot(v, F[k].m), l = Math.max(20, Math.hypot(x, y)); return [x / l, y / l]; };
  const A = list.map(c => seen(c.a, 0)), B = list.map(c => seen(c.b, z)), who = list.map((_, i) => i);
  /** Najlepszy obrót miejsc względem stron: suma zgodności i kąt. */
  const turn = (W: V[]) => { let x = 0, y = 0; who.forEach((k, i) => { const [u, v] = slot[k], [p, q] = W[i]; x += u * p + v * q; y += u * q - v * p; }); return { fit: Math.hypot(x, y), a: Math.atan2(y, x) }; }, score = () => turn(A).fit + turn(B).fit;
  let top = score(); for (let n = 0, any = true; any && n < 8; n++) { any = false; for (let i = 0; i < who.length; i++) for (let j = i + 1; j < who.length; j++) { if (Math.abs(list[i].d - list[j].d) > 1) continue; [who[i], who[j]] = [who[j], who[i]]; const v = score(); if (v > top + 1e-6) { top = v; any = true; } else [who[i], who[j]] = [who[j], who[i]]; } }
  const a0 = turn(A).a, most = TWIST * s[z]; let da = turn(B).a - a0; da -= 2 * Math.PI * Math.round(da / 2 / Math.PI); da = Math.min(most, Math.max(-most, da));
  return who.map(k => axis.map((p, i) => { const f = s[z] ? s[i] / s[z] : 0, a = a0 + da * f * f * (3 - 2 * f), [u, v] = slot[k], x = u * Math.cos(a) - v * Math.sin(a), y = u * Math.sin(a) + v * Math.cos(a); return add(add(p, F[i].n, x), F[i].m, y); }));
}
