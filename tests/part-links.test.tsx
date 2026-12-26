import { renderToString } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { addWired, freshProject } from '../src/data/guide';
import { solve } from '../src/engine/solve';
import { multiboard as pack } from '../src/systems/multiboard';
import { GetLink, partLink, partLinks } from '../src/ui/GetLink';
import { partsCsv } from '../src/ui/shopping';
import { benchProject } from './helpers/bench-desk';

let p = freshProject(); for (const t of ['laptop', 'dock', 'monitor', 'monitor', 'lamp']) p = addWired(p, t).project;
const sol = solve(p, undefined, 1).solutions[0], bench = benchProject(), benchSol = solve(bench, undefined, 1).solutions[0];
const cell = (s: string) => [...s.matchAll(/"((?:[^"]|"")*)"/g)].map(m => m[1].replace(/""/g, '"'));

describe('where to get a part', () => {
  it('every printed part links to its author\'s page, and parts to buy link nowhere', () => {
    for (const s of [sol, sol.twin!, benchSol]) for (const r of s.bom) {
      const l = partLink(pack, r.info);
      if (r.group === 'buy') expect(l, r.key).toBeNull(); else { expect(l?.url, r.key).toMatch(/^https:\/\/(multibuild\.io|makerworld\.com)\//); expect(l!.url).toBe(pack.sources[r.info.get!].url); }
    }
  });
  it('generators say so, files say get it, and the layout uses only a few pages', () => {
    expect(partLink(pack, pack.plate.info({ nx: 2, ny: 2, borders: { top: false, right: false, bottom: false, left: false }, custom: false }))!.label).toBe('Open the generator on multibuild.io');
    expect(partLink(pack, pack.spool!.info({ n: 3 }))!.label).toBe('Get it on MakerWorld');
    const all = partLinks(pack, [...sol.bom, ...benchSol.bom]); expect(all.length).toBeLessThanOrEqual(4); expect(new Set(all.map(l => l.url)).size).toBe(all.length);
  });
  it('the CSV file has the link in the last column', () => {
    const rows = partsCsv(p, sol, v => `${v} mm`).replace('\ufeff', '').split('\r\n').map(cell); expect(rows[0].at(-1)).toBe('Link');
    for (const r of rows.slice(1)) { const b = sol.bom.find(q => q.info.name === r[1]); expect(r.at(-1), r[1]).toBe(b ? partLink(pack, b.info)?.url ?? '' : ''); }
    expect(rows.filter(r => r[0] === 'Print' && r.at(-1)).length).toBe(sol.bom.filter(r => r.group !== 'buy').length);
  });
  it('the link opens in a new tab, and a generator also offers its settings', () => {
    const plate = sol.bom.find(r => r.thumb.plate)!, html = renderToString(<GetLink row={plate} pack={pack} sol={sol} />);
    expect(html).toContain(`href="${pack.sources['mb-generator'].url}"`); expect(html).toContain('target="_blank"'); expect(html).toContain('noopener'); expect(html).toContain('Copy settings');
    expect(renderToString(<GetLink row={sol.bom.find(r => r.key === 'screw')!} pack={pack} sol={sol} />)).toBe('');
  });
});
