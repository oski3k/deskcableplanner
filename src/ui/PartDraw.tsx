import type { ReactNode } from 'react';
import type { BomRow } from '../engine/types';
import type { SystemPack } from '../systems/types';

const range = (n: number) => Array.from({ length: n }, (_, i) => i);
/** A body with an outline: a wide line in the edge colour and a narrower one on top. */
const band = (d: string, w: number) => <><path className="p-edge" d={d} strokeWidth={w} /><path className="p-body" d={d} strokeWidth={w - 2.4} /></>;

/** What to draw, its size in mm and the smallest frame, shared by plates and straight channels so that lengths can be compared. */
function shape({ thumb: t }: BomRow, pack: SystemPack): { w: number; h: number; least: number; body: ReactNode } {
  const P = pack.pitch;
  if (t.plate) {
    const { nx, ny } = t.plate, a = P * 0.08, c = P * 0.27, s = P - 2 * a;
    const hole = (i: number, j: number) => `M${i * P + a + c} ${j * P + a}h${s - 2 * c}l${c} ${c}v${s - 2 * c}l${-c} ${c}h${2 * c - s}l${-c} ${-c}v${2 * c - s}z`;
    return { w: nx * P, h: ny * P, least: 9 * P, body: <><rect className="p-dark" width={nx * P} height={ny * P} /><path className="p-hole" d={range(nx).flatMap(i => range(ny).map(j => hole(i, j))).join('')} /></> };
  }
  if (t.channel) {
    const s = t.channel, W = s.w * P, m = W / 2, out = pack.channel.arm * P;
    if (s.kind === 'I') { const L = s.len! * P; return { w: L, h: W, least: 7 * P, body: <><rect className="p-area" width={L} height={W} rx={1} /><path className="p-line" d={`M0 ${W * 0.2}H${L}M0 ${W * 0.8}H${L}`} />{(s.cuts ?? []).map(c => <rect key={c} className="p-hole" x={(c + 0.5) * P - 6} y={0} width={12} height={W * 0.2} />)}</> }; }
    if (s.kind === 'C') { const R = (s.r! - 1) * P + m, z = R + m; return { w: z, h: z, least: 0, body: band(`M0 ${m}A${R} ${R} 0 0 1 ${R} ${z}`, W) }; }
    if (s.kind === 'L') { const x = W + s.lx! * P, y = W + s.ly! * P; return { w: x, h: y, least: 0, body: band(`M${x} ${m}H${m}V${y}`, W) }; }
    const z = W + 2 * out, k = out + m; return s.kind === 'X' ? { w: z, h: z, least: 0, body: band(`M0 ${k}H${z}M${k} 0V${z}`, W) } : { w: z, h: W + out, least: 0, body: band(`M0 ${m}H${z}M${k} ${m}V${W + out}`, W) };
  }
  if (t.spool && pack.spool) { const w = t.spool.n * P, h = pack.spool.depth * P, r = Math.min(w, h) / 2; return { w, h, least: 0, body: <><path className="p-area" d={`M0 0H${w}V${h - r}A${r} ${r} 0 0 1 ${w - r} ${h}H${r}A${r} ${r} 0 0 1 0 ${h - r}z`} /><rect className="p-line" x={r * 0.6} y={h - r * 1.4} width={w - r * 1.2} height={r * 0.8} rx={r * 0.4} /></> }; }
  if (t.holder) {
    // seen from the open front: the space for the device and the two lips
    const s = t.holder, e = 4, w = s.iw + 2 * e, h = s.ih + 2 * e, lip = Math.min(15, w / 3); return { w, h, least: 0, body: <path className="p-area" d={`M0 0H${w}V${h}H${w - lip}V${h - e}H${w - e}V${e}H${e}V${h - e}H${lip}V${h}H0z`} /> };
  }
  if (t.screw) { const L = t.screw; return { w: L + 3, h: 9, least: 26, body: <><path className="p-area" d={`M0 0L3 2.5H${L}L${L + 3} 4.5L${L} 6.5H3L0 9z`} /><path className="p-line" d={range(Math.floor((L - 5) / 2)).map(i => `M${5 + i * 2} 6.5l1 -4`).join('')} /></> }; }
  if (t.drop) return { w: 120, h: 24, least: 0, body: <><rect className="p-dark" width={120} height={24} rx={t.drop === 'braid' ? 12 : 3} />{t.drop === 'braid' ? <path className="p-line" d={range(9).map(i => `M${8 + i * 12} 2l10 20M${18 + i * 12} 2l-10 20`).join('')} /> : <path className="p-line" d="M0 17H120" />}</> };
  // the connector: an octagon with a threaded hole
  const z = 20, c = 6; return { w: z, h: z, least: 0, body: <><path className="p-area" d={`M${c} 0H${z - c}L${z} ${c}V${z - c}L${z - c} ${z}H${c}L0 ${z - c}V${c}z`} /><circle className="p-line" cx={z / 2} cy={z / 2} r={6.5} /><circle className="p-line" cx={z / 2} cy={z / 2} r={5} /></> };
}
/** A plain drawing of a part, for when the browser cannot give a picture of the model. */
export function PartDraw({ row, pack }: { row: BomRow; pack: SystemPack }) {
  const { w, h, least, body } = shape(row, pack), W = Math.max(w * 1.2, h * 1.6, least), H = W * 0.75;
  return <svg viewBox={`${(w - W) / 2} ${(h - H) / 2} ${W} ${H}`} aria-hidden="true">{body}</svg>;
}
