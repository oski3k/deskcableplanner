import { describe, expect, it } from 'vitest';
import { autowire } from '../src/data/autowire';
import { addDevice, withoutStrip } from '../src/data/connect';
import { emptyProject } from '../src/data/sample';
import { benchProject } from './biurko';
import type { Project } from '../src/engine/types';

const drop = (p: Project, id: string): Project => ({ ...p, devices: p.devices.filter(d => d.id !== id), cables: p.cables.filter(c => c.from.device !== id && c.to.device !== id) });
const tpl = (p: Project, id: string) => p.devices.find(d => d.id === id)!.template;
const pairs = (p: Project, ids: string[]) => p.cables.filter(c => ids.includes(c.id)).map(c => `${tpl(p, c.from.device)}>${tpl(p, c.to.device)}`).sort();
const desk = (...t: string[]) => t.reduce((p, k) => addDevice(p, 'pl', k).project, emptyProject());
const clean = (p: Project) => { const used = p.cables.flatMap(c => [`${c.from.device}.${c.from.port}`, `${c.to.device}.${c.to.port}`]); expect(new Set(used).size).toBe(used.length); for (const c of p.cables) for (const e of [c.from, c.to]) expect(p.devices.find(d => d.id === e.device)?.ports.some(o => o.id === e.port)).toBe(true); };

describe('podpinanie kabli', () => {
  it('komputer zamiast laptopa: oba monitory i prąd, długości do wpisania', () => {
    const a = addDevice(drop(benchProject(), 'lap'), 'pl', 'pc-floor'), w = autowire(a.project, 'pl', a.id);
    expect(pairs(w.project, w.added)).toEqual(['pc-floor>monitor', 'pc-floor>monitor', 'strip>pc-floor']); expect(w.moved).toBe(2);
    expect(w.project.cables.filter(c => c.kind === 'video').map(c => c.owned)).toEqual([1500, 2000]); // te same kable, tylko przepięte
    expect(w.project.cables.find(c => c.to.device === a.id)!.owned).toBeNull(); expect(w.notes.some(n => n.pl.includes('Stacja dokująca'))).toBe(true); clean(w.project);
    expect(autowire(w.project, 'pl').added).toEqual([]); // stacja bez laptopa nie dostaje prądu
  });
  it('w gotowym biurku dopina tylko brakujący prąd stacji, a drugie naciśnięcie nic nie dodaje', () => {
    const s = autowire(benchProject(), 'pl'); expect(pairs(s.project, s.added)).toEqual(['strip>dock']); expect(s.project.cables.slice(0, 9)).toEqual(benchProject().cables);
    const w = autowire(desk('wall-power', 'strip', 'pc-floor', 'monitor', 'monitor', 'speaker', 'hub', 'router', 'wall-lan'), 'pl'); clean(w.project);
    expect(pairs(w.project, w.added)).toEqual(['pc-floor>hub', 'pc-floor>monitor', 'pc-floor>monitor', 'pc-floor>speaker', 'router>pc-floor', 'strip>monitor', 'strip>monitor', 'strip>pc-floor', 'strip>router', 'strip>speaker', 'wall-lan>router', 'wall-power>strip'].sort());
    expect(autowire(w.project, 'pl').added).toEqual([]);
  });
  it('nie zabiera obrazu działającej stacji i mówi, gdy brakuje wyjścia', () => {
    const a = addDevice(benchProject(), 'pl', 'pc-floor'), w = autowire(a.project, 'pl', a.id); expect(w.moved).toBe(0); expect(pairs(w.project, w.added)).toEqual(['strip>pc-floor']);
    const q = autowire(desk('wall-power', 'strip', 'pc-floor', 'monitor', 'monitor', 'monitor'), 'pl'); expect(q.notes.some(n => n.pl.includes('wolnego wyjścia'))).toBe(true); clean(q.project);
  });
  it('bez listwy bierze prąd ze ściany, a bez gniazdka mówi, czego brakuje', () => {
    const p = withoutStrip(benchProject(), 'pl').project, a = addDevice(p, 'pl', 'lamp'), w = autowire(a.project, 'pl', a.id); clean(w.project); expect(w.added.length ? pairs(w.project, w.added) : w.notes.length).toEqual(w.added.length ? ['wall-power>lamp'] : 1);
    const q = autowire(desk('monitor', 'pc-floor'), 'pl'); expect(pairs(q.project, q.added)).toEqual(['pc-floor>monitor']); expect(q.notes).toHaveLength(1);
  });
  it('laptop: stacja, zasilacz i brak zasilacza', () => {
    expect(pairs(...((w): [Project, string[]] => [w.project, w.added])(autowire(desk('wall-power', 'strip', 'laptop', 'psu', 'dock', 'monitor'), 'pl')))).toEqual(['dock>laptop', 'dock>monitor', 'strip>dock', 'strip>monitor', 'strip>psu', 'wall-power>strip'].sort());
    expect(pairs(...((w): [Project, string[]] => [w.project, w.added])(autowire(desk('wall-power', 'laptop', 'psu'), 'pl')))).toEqual(['psu>laptop', 'wall-power>psu']);
    const w = autowire(desk('wall-power', 'laptop'), 'pl'); expect(w.added).toEqual([]); expect(w.notes[0].pl).toContain('zasilacza');
  });
  it('zna nowe wzory: komputer na biurku, dźwięk, USB, sieć i tablet', () => {
    const go = (...t: string[]) => { const w = autowire(desk('wall-power', 'strip', ...t), 'pl'); clean(w.project); expect(autowire(w.project, 'pl').added).toEqual([]); return { w, l: pairs(w.project, w.added) }; };
    expect(go('pc-desk', 'monitor-arm', 'soundbar', 'webcam', 'hub').l).toEqual(['pc-desk>hub', 'pc-desk>monitor', 'pc-desk>soundbar', 'pc-desk>webcam', 'strip>monitor', 'strip>pc-desk', 'strip>soundbar', 'wall-power>strip']);
    expect(go('router', 'switch', 'nas', 'pc-floor', 'console').l).toEqual(['router>switch', 'strip>console', 'strip>nas', 'strip>pc-floor', 'strip>router', 'strip>switch', 'switch>console', 'switch>nas', 'switch>pc-floor', 'wall-power>strip']);
    expect(go('charger', 'tablet').l).toEqual(['charger>tablet', 'strip>charger', 'wall-power>strip']);
    const q = go('tablet', 'keyboard', 'mouse', 'pc-desk'); expect(q.l).toEqual(['strip>pc-desk', 'wall-power>strip']); expect(q.w.notes.map(n => n.pl).join()).toContain('ładowarki');
  });
});
