import { describe, expect, it } from 'vitest';
import { namesIn } from '../src/data/names';
import { sampleProject } from '../src/data/sample';
import { arrangeIssues } from '../src/engine/arrange';
import { solve } from '../src/engine/solve';
import { validate } from '../src/engine/validate';
import { readProject } from '../src/state/io';
import { getSystem } from '../src/systems';

describe('przykład na start', () => {
  const p = sampleProject();
  it('ma wymiary i długości podane przez autora, a reszty nie zgaduje', () => {
    expect([p.desk.width, p.desk.depth]).toEqual([1770, 650]);
    expect(p.cables.filter(c => c.owned !== null).map(c => [c.to.device, c.owned])).toEqual([['mon1', 3000], ['mon2', 2000]]);
  });
  it('każdy kabel ma istniejące końce, a żaden port nie jest zajęty dwa razy', () => {
    const ends = p.cables.flatMap(c => [c.from, c.to]); for (const e of ends) expect(p.devices.find(d => d.id === e.device)?.ports.some(o => o.id === e.port), `${e.device}.${e.port}`).toBe(true);
    expect(new Set(ends.map(e => `${e.device}.${e.port}`)).size).toBe(ends.length);
  });
  it('nic na siebie nie wchodzi i zapis odtwarza projekt', () => { expect(arrangeIssues(p)).toEqual([]); expect(readProject(JSON.parse(JSON.stringify(p)))).toEqual(p); });
  it('po angielsku nie zostają polskie nazwy', () => { const en = namesIn('en', p); for (const q of [en, ...en.obstacles, ...en.devices, ...en.cables, ...en.devices.flatMap(d => d.ports)]) expect(q.name).not.toMatch(/[ąćęłńóśźż]|Zasil|Monitor (lewy|prawy)|Mikrofon|Komputer|Gniazdo|Listwa/i); });
  it('wszystkie kable mają drogę i układ przechodzi kontrolę', () => {
    for (const s of solve(p).solutions) { expect(s.failed.map(f => f.cable)).toEqual([]); expect(s.issues.filter(i => i.level === 'error')).toEqual([]); expect(validate(p, s, getSystem(p.system))).toEqual([]); }
  });
});
