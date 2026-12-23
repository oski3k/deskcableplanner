import type { SystemPack } from '../systems/types';
import type { Cell, Device, Issue, Project, Rect } from './types';
import { grow, overlap, T } from './util';

export const OFF = 0, OK = 1, REMOVED = 2, OBSTACLE = 3, CUT = 4;
export interface Grid { nx: number; ny: number; ox: number; oy: number; p: number; s: Uint8Array; rest: { left: number; right: number; front: number; back: number } }

export const cellRect = (g: Grid, i: number, j: number): Rect => ({ x: g.ox + i * g.p, y: g.oy + j * g.p, w: g.p, d: g.p });
export const cellMid = (g: Grid, i: number, j: number): [number, number] => [g.ox + (i + 0.5) * g.p, g.oy + (j + 0.5) * g.p];
export const cellAt = (g: Grid, x: number, y: number): Cell | null => {
  const i = Math.floor((x - g.ox) / g.p), j = Math.floor((y - g.oy) / g.p);
  return i >= 0 && j >= 0 && i < g.nx && j < g.ny ? [i, j] : null;
};
export const key = (i: number, j: number) => `${i},${j}`;

/** Zaciski ramion monitorów: trzymają tylną krawędź blatu i zajmują jego spód. */
export const clamps = (pr: Project): (Rect & { id: string })[] => pr.devices.filter((d): d is Device & { arm: NonNullable<Device['arm']> } => d.zone === 'top' && !!d.arm).map(d => ({ id: d.id, x: d.arm.x - d.arm.w / 2, y: pr.desk.depth - d.arm.d, w: d.arm.w, d: d.arm.d }));
/** Wszystko poza `desk`, `removed` i `obstacles`, od czego zależy siatka. Do pamiętania wyniku w interfejsie. */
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

/** Spójne fragmenty siatki, od największego. */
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
  if (!isl.length) out.push({ level: 'error', code: 'grid-empty', text: T('Na biurku nie ma ani jednego pola siatki.', 'There is not a single grid cell on the desk.'), fix: T('Powiększ blat albo przywróć usunięte pola.', 'Enlarge the desk or restore removed cells.') });
  if (isl.length > 1) {
    const small = isl.slice(1).reduce((s, c) => s + c.length, 0);
    out.push({ level: 'warn', code: 'grid-islands', text: T(`Siatka jest rozdzielona na ${isl.length} fragmenty (${small} pól poza największym). Kable nie przejdą między nimi kanałem.`, `The grid is split into ${isl.length} parts (${small} cells outside the largest). Cables cannot cross between them in a channel.`), fix: T('Przywróć pola łączące albo usuń oderwany fragment.', 'Restore connecting cells or remove the detached part.') });
  }
  const need = pack.screw.length - pack.screw.seat;
  if (pr.desk.thickness < need + 3) out.push({ level: 'warn', code: 'screw-long', text: T(`Wkręt ${pack.screw.length} mm może przebić blat grubości ${pr.desk.thickness} mm (wchodzi ok. ${need} mm).`, `A ${pack.screw.length} mm screw may go through a ${pr.desk.thickness} mm desktop (it enters about ${need} mm).`), fix: T('Użyj krótszych wkrętów i sprawdź głębokość na próbnym otworze.', 'Use shorter screws and test the depth first.') });
  return out;
}
