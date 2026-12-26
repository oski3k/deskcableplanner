import { describe, expect, it } from 'vitest';
import { cablesOf, addWired, freshProject, otherEnd, ownGear, rewire, targets, wiredGear } from '../src/data/guide';
import { readProject } from '../src/state/io';
import { autowire } from '../src/data/autowire';
import { connect, dropRefs } from '../src/data/connect';
import { gaps } from '../src/data/gaps';
import { creatorProject } from '../src/data/sample';
import { fitting } from '../src/data/guide';
import type { Project } from '../src/engine/types';

const add = (...t: string[]) => t.reduce((p, k) => addWired(p, k).project, freshProject());
const tpl = (p: Project, id: string) => p.devices.find(d => d.id === id)!.template;
const pairs = (p: Project) => p.cables.map(c => `${tpl(p, c.from.device)}>${tpl(p, c.to.device)}`).sort();
const sound = (p: Project) => { const ends = p.cables.flatMap(c => [c.from, c.to]); expect(new Set(ends.map(e => `${e.device}.${e.port}`)).size).toBe(ends.length); for (const e of ends) expect(p.devices.find(d => d.id === e.device)?.ports.some(o => o.id === e.port)).toBe(true); };

describe('step-by-step guidance', () => {
  it('a new desk has a strip and an outlet but no user devices', () => {
    const p = freshProject(); expect(ownGear(p)).toEqual([]); expect(pairs(p)).toEqual(['wall-power>strip']); expect(readProject(JSON.parse(JSON.stringify(p)))).toEqual(p);
  });
  it('the order of adding does not change the cables', () => {
    const want = ['pc-floor>monitor', 'pc-floor>monitor', 'strip>monitor', 'strip>monitor', 'strip>pc-floor', 'wall-power>strip'];
    for (const l of [['pc-floor', 'monitor', 'monitor'], ['monitor', 'monitor', 'pc-floor'], ['monitor', 'pc-floor', 'monitor']]) { const p = add(...l); expect(pairs(p)).toEqual(want); sound(p); }
  });
  it('a laptop gets a power brick and the app says so', () => {
    const r = addWired(freshProject(), 'laptop'); expect(pairs(r.project)).toEqual(['psu>laptop', 'strip>psu', 'wall-power>strip']); expect(r.notes[0]).toContain('laptop charger');
    expect(add('dock', 'laptop').devices.some(d => d.template === 'psu')).toBe(false); expect(pairs(add('laptop', 'dock'))).toEqual(pairs(add('dock', 'laptop'))); expect(pairs(add('dock', 'monitor', 'laptop'))).toEqual(pairs(add('laptop', 'monitor', 'dock')));
  });
  it('a dock added after a laptop takes over the monitor but leaves a cable with an entered length alone', () => {
    const a = add('laptop', 'monitor'), b = addWired(a, 'dock').project; expect(pairs(b)).toContain('dock>monitor'); expect(pairs(b)).toContain('dock>laptop'); expect(pairs(b)).not.toContain('laptop>monitor'); sound(b);
    const own = { ...a, cables: a.cables.map(c => (c.kind === 'video' ? { ...c, owned: 2000 } : c)) }; expect(pairs(addWired(own, 'dock').project)).toContain('laptop>monitor');
  });
  it('when sockets run out, the strip grows and the app says so', () => {
    let p = freshProject(), said = false; for (let i = 0; i < 8; i++) { const r = addWired(p, 'lamp'); p = r.project; said ||= r.notes.some(n => n.includes('Sockets ran out')); }
    expect(p.cables.filter(c => tpl(p, c.to.device) === 'lamp')).toHaveLength(8); expect(said).toBe(true); sound(p);
  });
  it('a deleted cable does not come back when something else is added', () => {
    const p = add('monitor', 'lamp'), q = { ...p, cables: p.cables.filter(c => tpl(p, c.to.device) !== 'lamp') }; expect(pairs(addWired(q, 'speaker').project)).not.toContain('strip>lamp');
  });
  it('every cable is listed with at least one device', () => {
    const p = add('laptop', 'monitor', 'dock', 'wall-lan', 'router', 'speaker'), seen = new Set(wiredGear(p).flatMap(d => cablesOf(p, d).map(c => c.id))); expect(p.cables.filter(c => !seen.has(c.id))).toEqual([]);
  });
  it('changing the kind and target: the ports fit, the length and a custom name stay', () => {
    const p0 = add('pc-floor', 'monitor', 'lamp'), v = p0.cables.find(c => c.kind === 'video')!, p = { ...p0, cables: p0.cables.map(c => (c.id === v.id ? { ...c, owned: 1500, name: 'My cable' } : c)) }, r = rewire(p, v.id, v.to.device, { to: v.from.device, cable: 'hdmi' });
    expect(r.ok).toBe(true); if (!r.ok) return; const c = r.project.cables.find(x => x.id === v.id)!; expect([c.owned, c.name, c.diameter]).toEqual([1500, 'My cable', 7]); expect(r.project.devices.find(d => d.id === c.from.device)!.ports.find(o => o.id === c.from.port)!.name).toMatch(/HDMI/); sound(r.project);
    const lamp = p.devices.find(d => d.template === 'lamp')!, pw = cablesOf(p, lamp)[0], wall = p.devices.find(d => d.template === 'wall-power')!, w = rewire(p, pw.id, lamp.id, { to: wall.id, cable: 'flat' }); expect(w.ok && otherEnd(w.project.cables.find(x => x.id === pw.id)!, lamp.id)).toBe(wall.id); if (w.ok) sound(w.project);
  });
  it('changing only the target leaves the dimensions entered by the user alone', () => {
    const p0 = add('lamp'), lamp = p0.devices.find(d => d.template === 'lamp')!, wall = p0.devices.find(d => d.template === 'wall-power')!, id = cablesOf(p0, lamp)[0].id, own = { diameter: 6.4, minBend: 51, bendKnown: true, owned: 1700 }, p = { ...p0, cables: p0.cables.map(c => (c.id === id ? { ...c, ...own } : c)) };
    const r = rewire(p, id, lamp.id, { to: wall.id }); expect(r.ok).toBe(true); if (!r.ok) return; const was = p.cables.find(c => c.id === id)!, c = r.project.cables.find(x => x.id === id)!;
    expect(c).toMatchObject({ ...own, kind: 'power', plugA: was.plugA, plugB: was.plugB, color: was.color }); expect(otherEnd(c, lamp.id)).toBe(wall.id); expect(r.notes).toEqual([]); sound(r.project);
  });
  it('a second laptop gets its own power brick, and a free power brick is enough', () => {
    for (const l of [['laptop', 'laptop'], ['tablet', 'laptop'], ['dock', 'laptop', 'laptop'], ['psu', 'laptop']]) {
      const p = add(...l); for (const d of p.devices.filter(x => ['laptop', 'tablet'].includes(x.template))) expect(cablesOf(p, d).filter(c => ['psu', 'charger', 'dock'].includes(tpl(p, otherEnd(c, d.id)))), l.join()).toHaveLength(1); sound(p);
    }
    expect(add('psu', 'laptop').devices.filter(d => d.template === 'psu')).toHaveLength(1); const n = add('laptop', 'laptop').devices.map(d => d.name); expect(new Set(n).size).toBe(n.length);
  });
  it('a second strip takes power from the wall, also when the outlet has been removed', () => {
    const p = add('strip', 'strip'); expect(pairs(p)).toEqual(['wall-power>strip', 'wall-power>strip', 'wall-power>strip']); sound(p);
    const f = freshProject(), bare = { ...f, devices: f.devices.filter(d => d.strip), cables: [] }; expect(pairs(addWired(bare, 'strip').project)).toContain('wall-power>strip'); expect(pairs(addWired(bare, 'wall-power').project)).toEqual(['wall-power>strip']);
  });
  it('power goes only to power sources, and video does not go to a strip', () => {
    const p = add('pc-floor', 'monitor', 'mat'), m = p.devices.find(d => d.template === 'monitor')!; expect(targets(p, m, true).map(d => d.template).sort()).toEqual(['strip', 'wall-power']); expect(targets(p, m, false).map(d => d.template)).toEqual(['pc-floor']);
  });
});

/** All the orders of a list, repeated ones computed once. */
const orders = (l: string[]): string[][] => (l.length < 2 ? [l] : [...new Set(l)].flatMap(h => { const rest = [...l]; rest.splice(rest.indexOf(h), 1); return orders(rest).map(o => [h, ...o]); }));
const missing = (p: Project) => gaps(p).map(g => g.text);

describe('we say plainly what is missing', () => {
  it('the example and an ordinary desk lack nothing', () => {
    expect(gaps(creatorProject())).toEqual([]); expect(gaps(add('pc-floor', 'monitor', 'monitor'))).toEqual([]);
  });
  it('a second monitor with only a laptop has no video, a dock fixes that', () => {
    const p = add('laptop', 'monitor', 'monitor'), g = gaps(p); expect(g).toHaveLength(1); expect(p.devices.find(d => d.id === g[0].device)!.name).toBe('Monitor 2'); expect(g[0].text).toMatch(/no picture.*docking station.*USB-C/);
    expect(gaps(addWired(p, 'dock').project)).toEqual([]);
  });
  it('missing power, network and audio; wireless devices without an alarm', () => {
    const p = add('monitor', 'keyboard', 'mouse', 'headphones', 'speaker', 'nas'); expect(missing(p).filter(t => /Keyboard|Mouse|Headphones/.test(t))).toEqual([]);
    expect(missing(p).join()).toMatch(/“Monitor” has no picture/); expect(missing(p).join()).toMatch(/“Speaker” has no sound cable.*Bluetooth/); expect(missing(p).join()).toMatch(/“NAS storage” has no network cable/);
    expect(missing({ ...p, cables: [] }).join()).toMatch(/“Monitor” has no power cable/);
  });
  it('a router, a dock and a pair of speakers: the same connections in every order', () => {
    const set = ['laptop', 'dock', 'monitor', 'monitor', 'lamp', 'router', 'speaker', 'speaker'], seen = new Set<string>();
    // every 97th order out of ten thousand: about a hundred different ones
    for (const l of orders(set).filter((_, i) => i % 97 === 0)) { const p = add(...l); seen.add(pairs(p).join(' ')); expect(missing(p), l.join()).toEqual([]); }
    expect([...seen]).toEqual(['dock>laptop dock>monitor dock>monitor dock>speaker router>dock speaker>speaker strip>dock strip>lamp strip>monitor strip>monitor strip>router strip>speaker strip>speaker wall-power>strip']);
    sound(add(...set));
  }, 60000);
  it('a dock takes over audio and USB from a laptop', () => {
    const a = add('laptop', 'speaker', 'webcam'); expect(pairs(a)).toContain('laptop>speaker'); expect(pairs(a)).toContain('laptop>webcam');
    const b = addWired(a, 'dock').project; expect(pairs(b)).toEqual(pairs(add('dock', 'laptop', 'speaker', 'webcam'))); expect(pairs(b)).toContain('dock>webcam'); sound(b);
  });
  it('a full strip grows first, also under the button, and the app says so', () => {
    let p = freshProject(); for (let i = 0; i < 5; i++) p = addWired(p, 'lamp').project;
    const r = addWired(p, 'lamp'); expect(r.notes.join()).toContain('now has 6'); expect(r.project.cables.filter(c => tpl(r.project, c.from.device) === 'wall-power')).toHaveLength(1);
    const lamp = r.project.cables.find(c => c.to.device === r.id)!, w = autowire({ ...r.project, cables: r.project.cables.filter(c => c !== lamp), devices: r.project.devices.map(d => (d.strip ? { ...d, ports: d.ports.filter(o => o.id !== lamp.from.port) } : d)) }, r.id);
    expect(w.notes.join()).toContain('Sockets ran out'); expect(tpl(w.project, w.project.cables.find(c => c.to.device === r.id)!.from.device)).toBe('strip');
  });
  it('cable targets fit its kind, and an added port disappears with its cable', () => {
    const p = add('router', 'lamp', 'pc-floor', 'monitor'), id = (t: string) => p.devices.find(d => d.template === t)!, [good, rest] = fitting(id('router'), targets(p, id('router'), false), 'lan');
    expect(good.map(d => d.template)).toEqual(['pc-floor']); expect(rest.map(d => d.template)).toContain('lamp');
    const r = connect(p, { from: id('router').id, to: id('lamp').id, cable: 'lan', owned: null }); expect(r.ok).toBe(true); if (!r.ok) return;
    const lampOf = (q: Project) => q.devices.find(d => d.template === 'lamp')!.ports.map(o => o.name); expect(lampOf(r.project)).toContain('LAN');
    expect(lampOf(dropRefs(r.project, { ...r.project, cables: r.project.cables.filter(c => c.id !== r.id) }))).toEqual(['Power']);
    const moved = rewire(r.project, r.id, id('router').id, { to: id('pc-floor').id }); expect(moved.ok && lampOf(dropRefs(r.project, moved.project))).toEqual(['Power']);
  });
});
