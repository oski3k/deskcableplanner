import { cutText, diamonds } from '../engine/diamonds';
import type { PlateInst } from '../engine/types';
import { tr } from '../i18n/lang';

const C = 0.29, D = 0.3;
/**
 * A single plate as it lies in the generator and as it is seen from under the desk: the front of the desk is at the bottom.
 * Black diamonds on the edges stay, crossed-out ones have to be removed in “Edit Tiles”.
 */
export function PlateDraw({ p, small }: { p: PlateInst; small?: boolean }) {
  const { nx, ny } = p.spec, { keep, cut } = diamonds(p), Y = (y: number) => ny - y, range = (n: number) => Array.from({ length: n }, (_, i) => i), dia = (x: number, y: number, r = D) => `M${x + r} ${Y(y)}L${x} ${Y(y) - r}L${x - r} ${Y(y)}L${x} ${Y(y) + r}z`, x2 = D * 1.25;
  const hole = (i: number, j: number) => { const a = i + 0.07, b = i + 0.93, c = Y(j + 1) + 0.07, d = Y(j) - 0.07; return `M${a + C} ${c}L${b - C} ${c}L${b} ${c + C}L${b} ${d - C}L${b - C} ${d}L${a + C} ${d}L${a} ${d - C}L${a} ${c + C}z`; };
  const f = Math.max(0.5, Math.min(1, Math.max(nx, ny) / 9)), ml = 0.4, mr = 0.9 + 2.6 * f, mt = 0.8 + 1.2 * f, mb = 0.4 + 1.5 * f;
  return <figure className="plate-draw"><svg viewBox={`${-ml} ${-mt} ${nx + ml + mr} ${ny + mt + mb}`} style={{ maxWidth: `${Math.min(small ? 46 : 80, (nx + ml + mr) * (small ? 5 : 9))}mm` }} role="img" aria-label={tr(`Plate ${nx}×${ny}. Remove these edge diamonds: ${cutText(p)}.`, `Płytka ${nx}×${ny}. Usuń te romby na krawędziach: ${cutText(p)}.`)}>
    <rect x={0} y={0} width={nx} height={ny} className="pd-body" /><path className="pd-hole" d={range(nx).flatMap(i => range(ny).map(j => hole(i, j))).join('')} />
    <path className="pd-keep" d={keep.map(q => dia(...q)).join('')} />
    {cut.map(([x, y]) => <g key={`${x},${y}`} className="pd-cut"><path d={dia(x, y)} /><path d={`M${x - x2} ${Y(y) - x2}L${x + x2} ${Y(y) + x2}M${x + x2} ${Y(y) - x2}L${x - x2} ${Y(y) + x2}`} />{!(x === nx && y === ny) && <text fontSize={0.62} x={x === nx ? nx + 0.75 : x} y={x === nx ? Y(y) : -0.72}>{x === nx ? y : x}</text>}</g>)}
    <text fontSize={0.72 * f} x={nx / 2} y={-mt + 0.45 * f}>{tr('top', 'góra')}</text><text fontSize={0.72 * f} x={nx + (cut.some(q => q[0] === nx && q[1] < ny) ? 1.2 : 0.5)} y={ny / 2} className="pd-r">{tr('right', 'prawa')}</text><text fontSize={0.72 * f} x={nx / 2} y={ny + 0.85 * f}>{tr('↓ desk front', '↓ przód biurka')}</text>
  </svg>{!small && <figcaption>{tr('Crossed diamonds: remove. Black diamonds: keep. The plate is shown as in the generator, which is also how you see it from under the desk.', 'Romby przekreślone: usuń. Czarne: zostaw. Płytka jest pokazana tak jak w generatorze i tak samo widać ją spod biurka.')}</figcaption>}</figure>;
}
