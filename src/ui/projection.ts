import type { Project, Rect } from '../engine/types';

/**
 * Jedyne miejsce, w którym biurko zamienia się w obrazek: odbicie w widoku od spodu i obrót o 90° na telefonie.
 * Napisy zostają czytelne, bo odwracamy tylko położenia.
 */
export interface Proj { bottom: boolean; turn: boolean; /** rozmiar obrazka w mm */ W: number; H: number; p(x: number, y: number): [number, number]; u(sx: number, sy: number): [number, number]; r(r: Rect): { x: number; y: number; width: number; height: number } }
export const projection = (pr: Project, bottom: boolean, turn = false): Proj => {
  const W = pr.desk.width, D = pr.desk.depth;
  const p = (x: number, y: number): [number, number] => (turn ? [y, bottom ? W - x : x] : [bottom ? W - x : x, D - y]), u = (a: number, b: number): [number, number] => (turn ? [bottom ? W - b : b, a] : [bottom ? W - a : a, D - b]);
  return { bottom, turn, W: turn ? D : W, H: turn ? W : D, p, u, r: q => { const a = p(q.x, q.y), b = p(q.x + q.w, q.y + q.d); return { x: Math.min(a[0], b[0]), y: Math.min(a[1], b[1]), width: Math.abs(a[0] - b[0]), height: Math.abs(a[1] - b[1]) }; } };
};
