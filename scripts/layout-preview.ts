/** Draws the example layout from below as SVG and prints its routes: vite-node scripts/layout-preview.ts <file.svg> [seeds] [no-files] */
import { inLang } from '../src/i18n/lang';
import { writeFileSync } from 'node:fs';
import { creatorProject } from '../src/data/sample';
import { buildGrid, clamps } from '../src/engine/grid';
import { mouths } from '../src/engine/mouths';
import { cableShapes } from '../src/engine/paths';
import { solve } from '../src/engine/solve';
import type { Project, Solution } from '../src/engine/types';
import { validate } from '../src/engine/validate';
import { multiboard as pack } from '../src/systems/multiboard';

const [file = 'layout-preview.svg', n] = process.argv.slice(2), R = Math.round;
/** A flat drawing from below: channels, devices and the real course of the cables. */
export function sketch(p: Project, s: Solution): string {
  const g = buildGrid(p, pack), W = p.desk.width, D = p.desk.depth, X = (x: number) => R((W - x) * 10) / 10, Y = (y: number) => R((D - y) * 10) / 10, out: string[] = [];
  const rect = (x: number, y: number, w: number, d: number, a: string) => out.push(`<rect x="${X(x + w)}" y="${Y(y + d)}" width="${R(w * 10) / 10}" height="${R(d * 10) / 10}" ${a}/>`), text = (x: number, y: number, t: string, z = 13, c = '#111') => out.push(`<text x="${X(x)}" y="${Y(y)}" font-size="${z}" font-family="Arial" fill="${c}" text-anchor="middle">${t}</text>`);
  rect(0, 0, W, D, 'fill="#e2b783"'); g.s.forEach((v, k) => { if (v === 1) rect(g.ox + (k % g.nx) * g.p, g.oy + ((k / g.nx) | 0) * g.p, g.p, g.p, 'fill="none" stroke="#0002" stroke-width="0.6"'); });
  for (const o of p.obstacles) rect(o.x, o.y, o.w, o.d, 'fill="#555"'); for (const o of clamps(p)) rect(o.x, o.y, o.w, o.d, 'fill="#555"');
  for (const c of s.channels) { for (const [i, j] of c.cells) rect(g.ox + i * g.p, g.oy + j * g.p, g.p, g.p, 'fill="#fffdf8"'); const xs = c.cells.map(q => q[0]), ys = c.cells.map(q => q[1]); if (c.spec.kind === 'I') rect(g.ox + Math.min(...xs) * g.p, g.oy + Math.min(...ys) * g.p, (Math.max(...xs) - Math.min(...xs) + 1) * g.p, (Math.max(...ys) - Math.min(...ys) + 1) * g.p, 'fill="none" stroke="#999"'); }
  for (const q of s.spools) for (const [i, j] of q.cells) rect(g.ox + i * g.p, g.oy + j * g.p, g.p, g.p, 'fill="#d5dcec"');
  for (const d of s.devices) { const v = p.devices.find(o => o.id === d.id)!; if (v.zone === 'under') { rect(d.outer.x, d.outer.y, d.outer.w, d.outer.d, 'fill="#f4efe4" stroke="#777"'); rect(d.rect.x, d.rect.y, d.rect.w, d.rect.d, 'fill="#333"'); text(d.rect.x + d.rect.w / 2, d.rect.y + d.rect.d / 2, d.id, 16, '#fff'); } else if (v.zone === 'top') { out.push(`<circle cx="${X(d.rect.x + d.rect.w / 2)}" cy="${Y(d.rect.y + d.rect.d / 2)}" r="4" fill="#0007"/>`); text(d.rect.x + d.rect.w / 2, d.rect.y + d.rect.d / 2 + 8, d.id, 11, '#0007'); } else { rect(d.rect.x, d.rect.y, d.rect.w, d.rect.d, 'fill="#ddd" stroke="#777"'); text(d.rect.x + d.rect.w / 2, d.rect.y + d.rect.d + 6, d.id, 12); } }
  for (const [id, l] of cableShapes(p, s, g, pack)) { const c = p.cables.find(q => q.id === id)!; const cut: { up: boolean; l: typeof l }[] = []; for (const q of l) { const up = q[2] > 0 || q[2] < -300, z = cut[cut.length - 1]; if (!z || z.up !== up) cut.push({ up, l: z ? [z.l[z.l.length - 1], q] : [q] }); else z.l.push(q); }
    for (const q of cut) out.push(`<polyline points="${q.l.map(v => `${X(v[0])},${Y(v[1])}`).join(' ')}" fill="none" stroke="${c.color}" stroke-width="${q.up ? 1.5 : c.diameter}" ${q.up ? 'stroke-dasharray="6 5"' : ''} stroke-linejoin="round" stroke-linecap="round" opacity="${q.up ? 0.5 : 0.85}"/>`); const m = l[Math.floor(l.length / 2)]; text(m[0], m[1], id, 11, '#000'); }
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="-60 -200 ${W + 120} ${D + 260}" width="${W + 120}" height="${D + 260}"><rect x="-60" y="-200" width="100%" height="100%" fill="#f3f3f1"/>${out.join('')}</svg>`;
}
const p = creatorProject(), t = Date.now(), r = solve(p, undefined, n ? Number(n) : undefined), g = buildGrid(p, pack);
r.solutions.forEach((s, k) => {
  if (!process.argv.includes('no-files')) writeFileSync(file.replace(/\.svg$/, `-${k + 1}.svg`), sketch(p, s));
  const l = mouths(g, s.routes, s.channels, s.width);
  console.log(`== ${s.id} ${inLang(s.title)} W${s.width}, ok=${s.ok}, check ${validate(p, s, pack).join('; ') || 'clean'}, channel ${s.channels.reduce((q, c) => q + c.cells.length, 0)} cells, parts ${s.channels.length}, cables ${R(s.metrics.cableLength)} mm, ${Date.now() - t} ms`);
  for (const q of s.routes) { const c = p.cables.find(o => o.id === q.id)!, m = l.filter(o => o.cable === q.id).map(o => `${o.end}: ${o.turn === null ? '-' : R(o.turn) + '°'}${o.over ? ` over ${o.over}` : ''}`).join(', '); console.log(`  ${q.id.padEnd(4)}${c.name.padEnd(27)} ${q.direct ? `outside channels (${q.why})` : `channel ${R(q.channelLength)}, bends ${q.bends}`}, total ${R(q.length)}${c.owned ? ` of ${c.owned}` : ''}; ${m}`); }
  for (const i of s.issues) if (i.level !== 'info' || ['on-desk', 'behind-edge', 'hanging', 'side-exit', 'cut', 'bundle-left', 'length-unknown'].includes(i.code)) console.log(`  [${i.level}] ${i.code} ${i.refs?.join(',') ?? ''}: ${inLang(i.text).slice(0, 140)}`);
});
