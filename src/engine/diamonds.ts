import type { PlateInst } from './types';

/** Romby na prawej i górnej krawędzi płytki, liczone od lewego dolnego rogu w widoku z generatora (tak samo płytka wygląda od spodu biurka, z przodem biurka na dole). */
export interface Diamonds { keep: [number, number][]; cut: [number, number][] }
/**
 * Generator daje romb w każdym wierzchołku krawędzi bez obramowania. Zostają tylko te z `teeth`:
 * pozostałe trafiłyby w puste miejsce albo w romb sąsiedniej płytki, więc trzeba je usunąć.
 */
export function diamonds(p: Pick<PlateInst, 'i' | 'j' | 'spec' | 'teeth'>): Diamonds {
  const { nx, ny, borders: b } = p.spec, has = new Set(p.teeth.map(t => `${p.i + nx - t[0]},${t[1] - p.j}`)), all: [number, number][] = [];
  if (!b.right) for (let y = 1; y <= ny - (b.top ? 1 : 0); y++) all.push([nx, y]);
  if (!b.top) for (let x = 1; x < nx; x++) all.push([x, ny]);
  return { keep: all.filter(q => has.has(q.join())), cut: all.filter(q => !has.has(q.join())) };
}
/** To samo słowami, na przykład do pliku CSV, w którym nie ma rysunku. */
export function cutText(p: Pick<PlateInst, 'i' | 'j' | 'spec' | 'teeth'>): string {
  const { nx, ny } = p.spec, { cut } = diamonds(p), corner = cut.some(q => q[0] === nx && q[1] === ny), right = cut.filter(q => q[0] === nx && q[1] < ny).map(q => q[1]), top = cut.filter(q => q[1] === ny && q[0] < nx).map(q => q[0]);
  return [right.length ? `right edge no. ${right.join(', ')} from the bottom` : '', top.length ? `top edge no. ${top.join(', ')} from the left` : '', corner ? 'the top right corner' : ''].filter(Boolean).join('; ');
}
