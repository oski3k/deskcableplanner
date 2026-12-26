import { describe, expect, it } from 'vitest';
import { emptyProject } from '../src/data/sample';
import { buildGrid, gridIssues, OK } from '../src/engine/grid';
import { multiboard } from '../src/systems/multiboard';

const grid = (w: number, d: number, f: (p: ReturnType<typeof emptyProject>) => void = () => {}) => { const p = emptyProject(); p.desk.width = w; p.desk.depth = d; f(p); return { p, g: buildGrid(p, multiboard) }; };
const count = (g: { s: Uint8Array }) => g.s.reduce((n, v) => n + (v === OK ? 1 : 0), 0);

describe('25 mm grid', () => {
  it.each([[1000, 500, 40, 20, 0, 0], [1200, 600, 48, 24, 0, 0], [1410, 705, 56, 28, 10, 5], [1337, 689, 53, 27, 12, 14], [1624, 749, 64, 29, 24, 24], [999.5, 612.5, 39, 24, 24.5, 12.5]])('%d × %d mm', (w, d, nx, ny, rx, ry) => {
    const { g } = grid(w, d);
    expect([g.nx, g.ny]).toEqual([nx, ny]);
    expect(g.rest.left + g.rest.right).toBeCloseTo(rx); expect(g.rest.front + g.rest.back).toBeCloseTo(ry);
    expect(g.rest.left).toBeCloseTo(rx / 2); expect(count(g)).toBe(nx * ny);
  });
  it('aligning to an edge moves the whole remainder to the other side', () => {
    const { g } = grid(1410, 705, p => { p.desk.alignX = 'right'; p.desk.alignY = 'front'; });
    expect(g.rest).toEqual({ left: 10, right: 0, front: 0, back: 5 });
  });
  it('an obstacle removes cells together with its margin', () => {
    const f = (m: number) => count(grid(1000, 500, p => { p.obstacles = [{ id: 'o', name: 'Leg', kind: 'leg', x: 100, y: 100, w: 50, d: 50, h: 700, margin: m }]; }).g);
    expect(800 - f(0)).toBe(4); expect(800 - f(1)).toBe(16); expect(800 - f(25)).toBe(16); expect(800 - f(26)).toBe(36);
  });
  it('an L-shaped desk loses the cells of the cut corner', () => { expect(count(grid(1000, 500, p => { p.desk.shape = 'L'; p.desk.notch = { side: 'left', w: 500, d: 250 }; }).g)).toBe(800 - 200); });
  it('warns about a detached fragment', () => {
    const { p, g } = grid(1000, 500, q => { q.removed = Array.from({ length: 20 }, (_, j) => `10,${j}`); });
    expect(gridIssues(p, g, multiboard).map(i => i.code)).toContain('grid-islands');
  });
});
