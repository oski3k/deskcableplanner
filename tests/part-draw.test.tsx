import { renderToStaticMarkup } from 'react-dom/server';
import { expect, it } from 'vitest';
import type { BomRow } from '../src/engine/types';
import { multiboard } from '../src/systems/multiboard';
import { differs } from '../src/three/scrambled';
import { fitted } from '../src/three/stage';
import { PartDraw } from '../src/ui/PartDraw';

it('a picture never exceeds the limit of the card and keeps its proportions', () => {
  expect(fitted(1200.4, 600, 2048)).toEqual([1200, 600]); expect(fitted(2300, 900, 2048)).toEqual([2048, 801]); expect(fitted(900, 4096, 2048)).toEqual([450, 2048]); expect(fitted(0, 0, 2048)).toEqual([1, 1]);
});
it('made-up pixels are recognised, light noise is not', () => {
  const a = Array.from({ length: 1024 }, (_, i) => (i % 4 === 3 ? 255 : (i * 37) % 256)); expect(differs(a, a)).toBe(false); expect(differs(a, a.map((v, i) => v + (i % 2 ? 2 : -2)))).toBe(false);
  expect(differs(a, a.map((_, i) => (i * 101 + 13) % 256))).toBe(true); expect(differs(a, a.map(() => 255))).toBe(true);
});
it('every kind of part has a drawing', () => {
  const b = { top: true, right: true, bottom: true, left: true }, thumbs: BomRow['thumb'][] = [{ plate: { nx: 9, ny: 2, borders: b, custom: false } }, { channel: { kind: 'I', w: 1, h: 18, len: 3, cuts: [1] } }, { channel: { kind: 'L', w: 1, h: 18, lx: 1, ly: 2 } }, { channel: { kind: 'C', w: 2, h: 18, r: 2 } }, { channel: { kind: 'T', w: 1, h: 18 } }, { channel: { kind: 'X', w: 1, h: 18 } }, { spool: { n: 5 } }, { holder: { iw: 60, id: 200, ih: 40, openLeft: false, openRight: false, openEnd: false } }, { drop: 'sleeve' }, { drop: 'braid' }, { snap: true }, { screw: 16 }];
  const all = thumbs.map(thumb => renderToStaticMarkup(<PartDraw row={{ key: 'x', thumb } as BomRow} pack={multiboard} />));
  for (const s of all) { expect(s).toMatch(/<(path|rect)/); expect(s).not.toMatch(/NaN|undefined|Infinity/); } expect(new Set(all).size).toBe(all.length);
});
