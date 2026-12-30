import type { SystemPack } from '../systems/types';
import { screwFor, STICK, tooLong } from './screws';
import type { Cell, Device, Issue, Project, Rect } from './types';
import { grow, overlap } from './util';
import { both } from '../i18n/both';

export const OFF = 0, OK = 1, REMOVED = 2, OBSTACLE = 3, CUT = 4;
export interface Grid { nx: number; ny: number; ox: number; oy: number; p: number; s: Uint8Array; rest: { left: number; right: number; front: number; back: number } }

export const cellRect = (g: Grid, i: number, j: number): Rect => ({ x: g.ox + i * g.p, y: g.oy + j * g.p, w: g.p, d: g.p });
export const cellMid = (g: Grid, i: number, j: number): [number, number] => [g.ox + (i + 0.5) * g.p, g.oy + (j + 0.5) * g.p];
export const cellAt = (g: Grid, x: number, y: number): Cell | null => {
  const i = Math.floor((x - g.ox) / g.p), j = Math.floor((y - g.oy) / g.p);
  return i >= 0 && j >= 0 && i < g.nx && j < g.ny ? [i, j] : null;
};
export const key = (i: number, j: number) => `${i},${j}`;

/** Monitor arm clamps: they grip the back edge of the desktop and take up its underside. */
export const clamps = (pr: Project): (Rect & { id: string })[] => pr.devices.filter((d): d is Device & { arm: NonNullable<Device['arm']> } => d.zone === 'top' && !!d.arm).map(d => ({ id: d.id, x: d.arm.x - d.arm.w / 2, y: pr.desk.depth - d.arm.d, w: d.arm.w, d: d.arm.d }));
/** Everything except `desk`, `removed` and `obstacles` that the grid depends on. Used to remember the result in the interface. */
export const gridKey = (pr: Project) => JSON.stringify(clamps(pr));
export function buildGrid(pr: Project, pack: SystemPack): Grid {
  const { desk } = pr, p = pack.pitch;
  const nx = Math.max(0, Math.floor(desk.width / p + 1e-9)), ny = Math.max(0, Math.floor(desk.depth / p + 1e-9));
  const rx = desk.width - nx * p, ry = desk.depth - ny * p;
  const ox = desk.alignX === 'left' ? 0 : desk.alignX === 'right' ? rx : rx / 2;
  const oy = desk.alignY === 'front' ? 0 : desk.alignY === 'back' ? ry : ry / 2;
  const s = new Uint8Array(nx * ny).fill(OK);
  const g: Grid = { nx, ny, ox, oy, p, s, rest: { left: ox, right: rx - ox, front: oy, back: ry - oy } };
  const mark = (r: Rect, v: number) => {
    const i0 = Math.max(0, Math.floor((r.x - ox) / p + 1e-6)), i1 = Math.min(nx - 1, Math.ceil((r.x + r.w - ox) / p - 1e-6) - 1);
    const j0 = Math.max(0, Math.floor((r.y - oy) / p + 1e-6)), j1 = Math.min(ny - 1, Math.ceil((r.y + r.d - oy) / p - 1e-6) - 1);
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) s[j * nx + i] = v;
  };
  for (const k of pr.removed) { const [i, j] = k.split(',').map(Number); if (i >= 0 && j >= 0 && i < nx && j < ny) s[j * nx + i] = REMOVED; }
  for (const o of pr.obstacles) mark(grow(o, o.margin), OBSTACLE);
  for (const c of clamps(pr)) mark(c, OBSTACLE);
  for (const c of desk.cutouts) mark(c, CUT);
  const n = notchRect(pr); if (n) mark(n, OFF);
  return g;
}
export function notchRect(pr: Project): Rect | null {
  const { desk } = pr;
  if (desk.shape !== 'L') return null;
  return { x: desk.notch.side === 'left' ? 0 : desk.width - desk.notch.w, y: 0, w: desk.notch.w, d: desk.notch.d };
}
export const onDesk = (pr: Project, r: Rect) => {
  const n = notchRect(pr);
  return r.x >= -0.5 && r.y >= -0.5 && r.x + r.w <= pr.desk.width + 0.5 && r.y + r.d <= pr.desk.depth + 0.5 && !(n && overlap(r, n, 0.5));
};

/** Connected fragments of the grid, largest first. */
export function islands(g: Grid, has: (k: number) => boolean): number[][] {
  const seen = new Uint8Array(g.nx * g.ny), out: number[][] = [];
  for (let k = 0; k < seen.length; k++) {
    if (seen[k] || !has(k)) continue;
    const st = [k], c: number[] = []; seen[k] = 1;
    while (st.length) {
      const q = st.pop()!; c.push(q);
      const i = q % g.nx, j = (q / g.nx) | 0;
      for (const [a, b] of [[i + 1, j], [i - 1, j], [i, j + 1], [i, j - 1]]) {
        const m = b * g.nx + a;
        if (a >= 0 && b >= 0 && a < g.nx && b < g.ny && !seen[m] && has(m)) { seen[m] = 1; st.push(m); }
      }
    }
    out.push(c);
  }
  return out.sort((a, b) => b.length - a.length || a[0] - b[0]);
}

export function gridIssues(pr: Project, g: Grid, pack: SystemPack): Issue[] {
  const out: Issue[] = [];
  const isl = islands(g, k => g.s[k] === OK);
  if (!isl.length) out.push({ level: 'error', code: 'grid-empty', text: both('There is not a single grid cell on the desk.', 'Na biurku nie ma ani jednego pola siatki.'), fix: both('Enlarge the desk or restore removed cells.', 'Powiększ biurko albo przywróć usunięte pola.') });
  if (isl.length > 1) {
    const small = isl.slice(1).reduce((s, c) => s + c.length, 0);
    out.push({ level: 'warn', code: 'grid-islands', text: both(`The grid is split into ${isl.length} parts (${small} cells outside the largest). Cables cannot cross between them in a channel.`, `Siatka jest w kawałkach, a kable nie przejdą między nimi w kanale. Osobne części: ${isl.length}, pola poza największą: ${small}.`), fix: both('Restore connecting cells or remove the detached part.', 'Przywróć pola łączące albo usuń oderwaną część.') });
  }
  const q = screwFor(pack.screw, pr.desk.thickness);
  if (!q.safe) out.push({ level: 'warn', code: 'screw-long', text: both(`Do not screw plates to this ${pr.desk.thickness} mm desktop: ${tooLong(pack.screw, pr.desk.thickness)}.`, `Nie przykręcaj płytek do tego blatu o grubości ${pr.desk.thickness} mm: ${tooLong(pack.screw, pr.desk.thickness)}.`), fix: STICK });
  return out;
}
