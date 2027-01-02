import { describe, expect, it } from 'vitest';
import { cord, spotFor, type Box } from '../src/ui/tourPlace';

const card = { w: 372, h: 250 }, over = (a: Box, b: Box) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
describe('the card of the tour', () => {
  it.each<[string, Box, string]>([['side panel', { x: 30, y: 200, w: 290, h: 220 }, 'right'], ['tabs at the top', { x: 500, y: 10, w: 340, h: 50 }, 'bottom'], ['buttons at the bottom', { x: 30, y: 800, w: 1300, h: 60 }, 'top'], ['the drawing', { x: 352, y: 70, w: 1080, h: 750 }, 'in']])('stands beside %s and stays in the window', (_, t, side) => {
    const s = spotFor(t, card, 1440, 900, false); expect(s.side).toBe(side);
    expect(s.x).toBeGreaterThanOrEqual(16); expect(s.y).toBeGreaterThanOrEqual(16); expect(s.x + card.w).toBeLessThanOrEqual(1424); expect(s.y + card.h).toBeLessThanOrEqual(884);
    if (s.side !== 'in') { expect(over({ ...s, ...card }, t)).toBe(false); expect(cord(t, { ...s, ...card }, s.side)).not.toBeNull(); }
  });
  it('on a phone keeps away from the target', () => {
    const c = { w: 343, h: 230 }; expect(spotFor({ x: 0, y: 60, w: 375, h: 300 }, c, 375, 812, true)).toMatchObject({ side: 'bottom' }); expect(spotFor({ x: 0, y: 750, w: 375, h: 60 }, c, 375, 812, true)).toMatchObject({ y: 16, side: 'top' });
  });
  it('has no cable without a target or over it', () => { expect(spotFor(null, card, 1440, 900, false).side).toBe('in'); expect(cord({ x: 0, y: 0, w: 9, h: 9 }, { x: 0, y: 0, ...card }, 'in')).toBeNull(); });
});
