import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { mojeBiurko } from '../src/data/mojeBiurko';
import { freshProject } from '../src/data/guide';
import { emptyProject, sampleProject, smallProject } from '../src/data/sample';
import { benchProject } from './biurko';
import { projectSafety } from '../src/engine/safety';
import { solve } from '../src/engine/solve';
import { validate } from '../src/engine/validate';
import { decodeProject, encodeProject, readProject } from '../src/state/io';
import { multiboard } from '../src/systems/multiboard';
import { randomProject } from './random';

const wzor = () => JSON.parse(readFileSync('moje-biurko/wzor.json', 'utf8'));
describe('zapis, wczytanie i link', () => {
  it('projekt wraca bez zmian z pliku i z linku', async () => {
    for (const p of [benchProject(), smallProject(), ...Array.from({ length: 12 }, (_, i) => randomProject(i))]) {
      expect(readProject(JSON.parse(JSON.stringify(p)))).toEqual(p); expect(await decodeProject(await encodeProject(p))).toEqual(p);
    }
  });
  it('link przykładu jest rozsądnie krótki', async () => { expect((await encodeProject(benchProject())).length).toBeLessThan(4000); });
  it('śmieci są odrzucane, a braki uzupełniane', async () => {
    for (const x of [null, 5, 'a', [], {}, { desk: {} }]) expect(() => readProject(x)).toThrow();
    await expect(decodeProject('zzz')).rejects.toThrow();
    const p = readProject({ desk: { width: 'x', depth: 1e9 }, devices: [{ template: 'strip' }, null, 7], cables: [{ from: 1 }], removed: ['1,2', 'zły'] });
    expect(p.desk.width).toBe(1400); expect(p.desk.depth).toBe(3000); expect(p.devices).toHaveLength(1); expect(p.removed).toEqual(['1,2']); expect(() => solve(p, undefined, 1)).not.toThrow();
  });
});
describe('moje biurko', () => {
  it('wzór daje poprawny układ', () => {
    const { project, missing } = mojeBiurko(wzor()); expect(missing).toEqual([]);
    const s = solve(project!, undefined, 3).solutions[0]; expect(s.failed).toEqual([]); expect(validate(project!, s, multiboard)).toEqual([]);
  });
  it('braki są wypisane z nazwy', () => {
    const w = wzor(); w.blat.szerokosc = null; w.drukarka = null; w.urzadzenia[2].x = null; w.kable[0].do = 'listwa.cos';
    const r = mojeBiurko(w); expect(r.project).toBeNull(); const m = r.missing.join('\n');
    for (const q of ['blat: szerokosc', 'drukarka', 'Monitor: x', 'Przewód listwy: do']) expect(m).toContain(q);
    expect(mojeBiurko({}).missing.length).toBeGreaterThan(4);
  });
  it('wartości typowe są jawnie wymienione', () => { expect(mojeBiurko(wzor()).assumed).toContain('Noga lewa: margines = 10 mm'); });
});
describe('ostrzeżenia', () => {
  const codes = (p: ReturnType<typeof benchProject>) => projectSafety(p).filter(i => i.code === 'off-desk').flatMap(i => i.refs);
  it('rzeczy poza blatem, także w wycięciu L', () => {
    const p = benchProject(); expect(codes(p)).toEqual([]);
    p.desk.shape = 'L'; p.desk.notch = { side: 'left', w: 700, d: 500 }; expect(codes(p)).toEqual(['o1']);
  });
  it('zasilacz nie liczy mocy laptopa podwójnie', () => {
    const p = benchProject(), over = (max: number) => { p.devices.find(d => d.id === 'strip')!.stripMax = max; p.devices.find(d => d.id === 'psu')!.watts = 100; return projectSafety(p).some(i => i.code === 'overload'); };
    expect(over(203)).toBe(false); expect(over(201)).toBe(true); // 2×45 + 12 + 100 = 202 W
  });
});
it('projekt sprzed zmiany języka dostaje angielskie nazwy, a własne nazwy zostają', () => {
  const old = { ...benchProject(), version: 1 }, en = readProject(old), all = [en.name, ...en.desk.cutouts, ...en.obstacles, ...en.devices, ...en.cables, ...en.devices.flatMap(d => d.ports)].map(q => (typeof q === 'string' ? q : q.name));
  expect(all.filter(n => /[ąćęłńóśźż]|Listwa|Gniazd|Zasil|Noga|Obraz|Belka|Lampka/i.test(n))).toEqual([]);
  // nazwy z formularza: numer na końcu i kabel złożony z nazw końców
  old.devices[0].name = 'Listwa zasilająca 2'; old.devices[2].name = 'Monitor Kasi'; old.cables[1].name = 'Listwa zasilająca 2 → Monitor Kasi, Zasilający IEC C13';
  const own = readProject(old); expect([own.devices[0].name, own.devices[2].name, own.cables[1].name]).toEqual(['Power strip 2', 'Monitor Kasi', 'Power strip 2 → Monitor Kasi, Mains IEC C13']);
  // tłumaczenie jest jednorazowe: później polską nazwę mógł wpisać tylko użytkownik
  own.devices[0].name = 'Listwa'; expect(readProject(JSON.parse(JSON.stringify(own))).devices[0].name).toBe('Listwa');
});

describe('oszczędna siatka domyślnie', () => {
  it('nowy projekt i przykład ją mają', () => { for (const p of [emptyProject(), freshProject(), sampleProject()]) expect(p.rules.minimalGrid).toBe(true); });
  it('zapisany projekt zachowuje swój wybór, a bez pola ma pełną siatkę', () => {
    const p = sampleProject(), read = (rules: object) => readProject({ ...p, rules }).rules.minimalGrid, { minimalGrid, ...old } = p.rules;
    expect(read(p.rules)).toBe(true); expect(read({ ...p.rules, minimalGrid: false })).toBe(false); expect(read(old)).toBe(false);
  });
});
