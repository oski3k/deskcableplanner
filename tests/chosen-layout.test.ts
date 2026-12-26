import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { freshProject, routable } from '../src/data/guide';
import { creatorProject, smallProject } from '../src/data/sample';
import { hash, isStep, layoutPrint, mountKey, stepKeys } from '../src/engine/imprint';
import { instructions } from '../src/engine/instructions';
import { portIn, wired } from '../src/engine/outlets';
import { solve } from '../src/engine/solve';
import type { Project, Solution, SolveResult } from '../src/engine/types';
import { decodeProject, encodeProject, readProject } from '../src/state/io';
import { valid } from '../src/state/cache';
import { multiboard as pack } from '../src/systems/multiboard';
import { benchProject } from './helpers/bench-desk';

const copy = <T>(v: T): T => JSON.parse(JSON.stringify(v)), desk = benchProject(), base = solve(desk, undefined, 4), [one, two] = base.solutions;
const keys = (p: Project, s: Solution) => stepKeys(p, s, pack, instructions(p, s, pack));

describe('fingerprint of a layout and a step', () => {
  it('distinguishes variants and does not depend on the grid, texts or copies', () => {
    expect(base.solutions.length).toBeGreaterThan(1); const l = base.solutions.map(layoutPrint); expect(new Set(l).size).toBe(l.length); expect(l.every(k => /^[0-9a-z]{1,16}$/.test(k))).toBe(true);
    for (const s of base.solutions) { expect(layoutPrint(copy(s))).toBe(layoutPrint(s)); expect(layoutPrint(s.twin!)).toBe(layoutPrint(s)); expect(layoutPrint({ ...s, title: 'x', issues: [], metrics: { ...s.metrics, parts: 1 } })).toBe(layoutPrint(s)); }
    expect(hash('a')).not.toBe(hash('b'));
  });
  it('step keys are different, stable and independent of names', () => {
    const k = keys(desk, one); expect(new Set(k).size).toBe(k.length); expect(k.every(isStep)).toBe(true); expect(keys(copy(desk), copy(one))).toEqual(k);
    expect(keys({ ...desk, name: 'x', cables: desk.cables.map(c => ({ ...c, name: `${c.name}!` })) }, one)).toEqual(k);
  });
  it('the same step number with other content has a different key in another variant and with another grid, and unchanged steps the same one', () => {
    const a = instructions(desk, one, pack), ka = keys(desk, one), kl = keys(desk, one.twin!), b = instructions(desk, two, pack), kb = keys(desk, two);
    // simplifying the grid affects the plates and the final check, and the rest hangs the same way
    a.forEach((s, i) => { if (s.phase !== 'plates' && s.phase !== 'check') expect(kl).toContain(ka[i]); }); expect(kl).not.toContain(ka[a.findIndex(s => s.id === 'plates-0')]); expect(kl.at(-1)).not.toBe(ka.at(-1));
    // only steps with the same screws and parts may have the same key
    let same = 0; b.forEach((s, i) => { const j = ka.indexOf(kb[i]); if (j < 0) return; same++; expect(a[j].id).toBe(s.id); if (s.phase === 'plates' || s.phase === 'devices') expect(a[j].lines).toEqual(s.lines); }); expect(same).toBeLessThan(b.length); expect(ka.at(-1)).not.toBe(kb.at(-1));
  });
  it('a wider desktop changes the keys of plates and cables', () => {
    const q = { ...desk, desk: { ...desk.desk, width: desk.desk.width + 100 } }, s = solve(q, undefined, 1).solutions[0], was = new Set(keys(desk, one)), st = instructions(q, s, pack), k = keys(q, s);
    expect(k.filter((x, i) => ['plates', 'check'].includes(st[i].phase) && was.has(x))).toEqual([]);
  });
  it('the mounted counter belongs to the place of a part', () => {
    const row = (s: Solution, key: string) => s.bom.find(r => r.key === key)!; expect(mountKey(desk, one, pack, row(one, 'snap'))).toBe(mountKey(copy(desk), copy(one), pack, row(one, 'snap')));
    expect(mountKey(desk, one, pack, row(one, 'snap'))).not.toBe(mountKey(desk, two, pack, row(two, 'snap')));
  });
});
describe('project', () => {
  it('carries the choice through a file and a link, and without it nothing changes', async () => {
    const p: Project = { ...desk, chosen: layoutPrint(two), built: { layout: layoutPrint(one), lean: true } }, q = readProject(copy(p)); expect([q.chosen, q.built]).toEqual([p.chosen, p.built]); expect((await decodeProject(await encodeProject(p))).chosen).toBe(p.chosen);
    for (const o of [creatorProject(), freshProject()]) expect(Object.keys(readProject(copy(o)))).toEqual(Object.keys(o));
  });
  it.each([[5], [''], ['<b>'], [{}], ['x'.repeat(40)], [null]])('rejects the bad fingerprint %j', v => { const q = readProject({ ...copy(desk), chosen: v, built: { layout: v, lean: 'yes' } }); expect('chosen' in q || 'built' in q).toBe(false); });
  it('a cable with the id constructor does not get a socket from the prototype', () => {
    const p = { ...desk, cables: desk.cables.map((c, i) => (i ? c : { ...c, id: 'constructor' })) }; expect(portIn({ ports: {} }, 'constructor')).toBeUndefined(); expect(wired(p, { ports: {} })).toBe(p);
  });
  it('a desk without the user\'s own devices has nothing to lay out', () => { expect(routable(freshProject())).toBe(false); expect(routable(smallProject())).toBe(true); });
  it('a remembered layout must belong to the project and be readable', () => {
    const e = { id: 'x', at: 0, sig: 's', result: base }; expect(valid(e, 's')).toBe(base); expect(valid(e, 't')).toBeNull(); expect(valid(undefined, 's')).toBeNull(); expect(valid({ ...e, result: { solutions: [{}], issues: [] } as unknown as SolveResult }, 's')).toBeNull();
  });
});

/** A fresh tab with a controlled worker and a layout cache. */
describe('choosing a variant in a tab', () => {
  let jobs: { onmessage?: (e: unknown) => void; dead?: boolean }[], mem: Map<string, SolveResult>, slow: ((r: SolveResult | null) => void)[] | null;
  beforeEach(() => {
    jobs = []; mem = new Map(); slow = null; vi.resetModules();
    const ls = new Map<string, string>(); vi.stubGlobal('localStorage', { getItem: (k: string) => ls.get(k) ?? null, setItem: (k: string, v: string) => ls.set(k, v), removeItem: (k: string) => ls.delete(k) });
    vi.stubGlobal('Worker', class { onmessage?: (e: unknown) => void; dead = false; constructor() { jobs.push(this); } postMessage() {} terminate() { this.dead = true; } });
    vi.doMock('../src/state/cache', () => ({ recall: (s: string) => (slow ? new Promise(ok => slow!.push(ok)) : mem.has(s) ? Promise.resolve(mem.get(s)) : null), remember: async (s: string, r: SolveResult) => { mem.set(s, r); }, forget: async (s: string) => { mem.delete(s); } }));
  });
  afterEach(() => { vi.doUnmock('../src/state/cache'); vi.unstubAllGlobals(); vi.resetModules(); });
  const tab = async () => { const m = await import('../src/state/store'); return { ...m, s: () => m.useStore.getState() }; }, answer = (r = base) => jobs.at(-1)!.onmessage!({ data: { type: 'done', result: r } }), settle = () => new Promise(r => setTimeout(r, 0));
  const step = (p: Project, s: Solution) => keys(p, s)[1];

  it('the choice survives saving and reopening, does not make the layout stale, and nothing is computed a second time', async () => {
    const a = await tab(); a.s().load(copy(desk)); a.s().solve(); answer(); const sig = a.signature(a.s().project); expect(a.s().variant).toBe(0); expect(a.s().project.chosen).toBeUndefined();
    a.s().choose(1); expect(a.s().variant).toBe(1); expect(a.signature(a.s().project)).toBe(sig); expect(a.s().past).toHaveLength(1);
    const file = copy(a.s().project); a.s().load(readProject(file)); a.s().solve(); expect(a.s().running).toBe(true); await settle(); expect(jobs).toHaveLength(1); expect([a.s().variant, a.s().running]).toEqual([1, false]);
    mem.clear(); a.s().load(readProject(file)); a.s().solve(); answer(); expect(a.s().variant).toBe(1); expect(a.s().warn).toBeNull();
  });
  it('when the layout being built no longer exists, says so, but only to someone who ticked something', async () => {
    const a = await tab(), other = { ...base, solutions: [two] }; a.s().load({ ...copy(desk), chosen: layoutPrint(one) }); a.s().solve(); answer(other); expect([a.s().variant, a.s().warn]).toEqual([0, null]);
    a.s().load(copy(desk)); a.s().solve(); mem.clear(); answer(); a.s().mark('snap', 'printed', 2); expect(a.s().project.built).toEqual({ layout: layoutPrint(one), lean: one.lean }); mem.clear();
    a.s().load(readProject(copy(a.s().project))); a.s().solve(); answer(other); expect(a.s().warn).toBe('moved'); expect(a.s().project.progress.snap.printed).toBe(2);
  });
  it('stopping and changing the project during a cache read win over the read', async () => {
    const a = await tab(); a.s().load(copy(desk)); slow = []; a.s().solve(); a.s().cancel(); slow[0](base); await settle(); expect([a.s().result, a.s().running, jobs.length]).toEqual([null, false, 0]);
    a.s().solve(); a.s().load(copy(smallProject())); slow[1](base); await settle(); expect(a.s().result).toBeNull();
    a.s().solve(); a.s().solve(); slow[2](null); await settle(); expect(jobs).toHaveLength(0); slow[3](null); await settle(); expect(jobs).toHaveLength(1);
  });
  it('returns to the layout being built from another variant, another grid and after a desk change', async () => {
    const a = await tab(); a.s().load(copy(desk)); a.s().solve(); answer(); a.s().choose(1); a.s().mark(step(desk, two), 'mounted', 1); const done = a.s().project.progress;
    a.s().choose(0); expect(a.s().project.built!.layout).toBe(layoutPrint(two)); a.s().edit(p => ({ ...p, rules: { ...p.rules, minimalGrid: true } })); a.backToBuilt(); expect([a.s().variant, a.s().project.rules.minimalGrid]).toEqual([1, false]);
    a.s().edit(p => ({ ...p, desk: { ...p.desk, width: p.desk.width + 100 } })); a.s().solve(); answer({ ...base, solutions: [one] }); expect(a.s().variant).toBe(0); expect(a.s().warn).toBeNull();
    a.backToBuilt(); await settle(); expect(a.s().project.desk.width).toBe(desk.desk.width); expect(a.s().variant).toBe(1); expect(a.s().project.progress).toEqual(done); expect(jobs).toHaveLength(2);
    a.s().undo(); expect(a.s().project.desk.width).toBe(desk.desk.width + 100); expect(a.s().project.progress).toEqual(done);
  });
  it('mentions a missing layout once, and not at all after the user changes the desk', async () => {
    const a = await tab(), other = { ...base, solutions: [one] }, p: Project = { ...copy(desk), built: { layout: layoutPrint(two), lean: false } }, again = () => { mem.clear(); a.s().set({ warn: null }); a.s().load(readProject(copy(a.s().project))); a.s().solve(); };
    a.s().load(p); a.s().solve(); answer(other); expect(a.s().warn).toBe('moved'); again(); answer(other); expect(a.s().warn).toBeNull();
    // it was found, so the next time it is missing is news again
    again(); answer(); expect(a.s().project.built).toEqual(p.built); a.s().edit(q => ({ ...q, desk: { ...q.desk, width: 1500 } })); a.s().solve(); answer(other); expect(a.s().warn).toBeNull(); again(); answer(other); expect(a.s().warn).toBeNull();
    a.s().mark('snap', 'printed', 1); expect(a.s().project.built!.gone).toBeUndefined();
  });
  it('a new result resets the step opened on the previous one', async () => {
    const a = await tab(); a.s().load(copy(desk)); a.s().solve(); answer(); a.s().choose(1); a.s().mark(step(desk, two), 'mounted', 1); a.s().edit(q => ({ ...q, desk: { ...q.desk, width: 1500 } })); a.s().solve(); answer({ ...base, solutions: [one] });
    a.backToBuilt(); a.s().set({ stepId: 'plates-0' }); await settle(); expect([a.s().variant, a.s().stepId]).toEqual([1, null]);
  });
  it('a layout that crashed the view is computed again', async () => {
    const a = await tab(); a.s().load(copy(desk)); a.s().solve(); answer(); a.s().choose(1); expect(mem.size).toBe(1); await a.dropResult(); expect(mem.size).toBe(0); a.s().load(copy(a.s().project)); a.s().solve(); expect(jobs).toHaveLength(2);
  });
  it('the way back also works after a refresh, and without it there is nowhere to return to', async () => {
    const a = await tab(), p: Project = { ...copy(desk), chosen: layoutPrint(two), built: { layout: layoutPrint(two), lean: two.lean } }; a.s().load(p); a.s().solve(); answer();
    a.s().edit(q => ({ ...q, desk: { ...q.desk, width: q.desk.width + 100 } })); a.s().solve(); answer({ ...base, solutions: [one] }); a.backToBuilt(); await settle(); expect([a.s().project.desk.width, a.s().variant]).toEqual([desk.desk.width, 1]);
    a.s().load({ ...copy(p), name: 'x' }); a.s().edit(q => ({ ...q, desk: { ...q.desk, width: 1000 } })); a.backToBuilt(); expect(a.s().project.desk.width).toBe(1000);
  });
  it('the first step ticked the new way removes the old ticks, and the prints stay', async () => {
    const a = await tab(); a.s().load({ ...copy(desk), progress: { 'krok:plates-0': { printed: 0, mounted: 1 }, snap: { printed: 4, mounted: 2 } } }); a.s().solve(); answer(); const k = step(desk, one); expect(a.s().project.progress[k]).toBeUndefined();
    a.s().mark(k, 'mounted', 1); expect(Object.keys(a.s().project.progress).sort()).toEqual([k, 'snap'].sort()); expect(a.s().project.progress.snap).toEqual({ printed: 4, mounted: 0 });
  });
  it('an empty desk in a later step goes back to devices', async () => {
    const a = await tab(); a.s().load(copy(desk)); a.s().set({ step: 'layout', view: 'bottom' }); a.s().load(freshProject()); expect([a.s().step, a.s().view]).toEqual(['devices', 'top']);
    a.s().undo(); a.s().set({ step: 'parts' }); a.s().redo(); expect(a.s().step).toBe('devices');
  });
});
