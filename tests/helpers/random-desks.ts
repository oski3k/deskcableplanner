import { cable, device, emptyProject } from '../../src/data/sample';
import { ARM, printer, PRINTERS } from '../../src/data/presets';
import { tieOffers, tie } from '../../src/data/connect';
import { rng } from '../../src/engine/util';
import type { Project } from '../../src/engine/types';

/** A random but sensible desk: size, shape, obstacles, devices, cables, rules and printer. */
export function randomProject(seed: number): Project {
  const r = rng(seed * 31 + 5), int = (a: number, b: number) => a + Math.floor(r() * (b - a + 1)), pick = <T,>(a: T[]) => a[int(0, a.length - 1)], yes = (p: number) => r() < p;
  const p = emptyProject(); p.name = `random ${seed}`;
  const W = int(900, 2000), D = int(550, 900);
  p.desk = { ...p.desk, width: W, depth: D, alignX: pick(['left', 'center', 'right']), alignY: pick(['front', 'center', 'back']), sitStand: yes(0.3), heightMax: 1150, wallGap: pick([20, 40, 60]), thickness: pick([18, 25, 38]) };
  if (yes(0.25)) p.desk = { ...p.desk, shape: 'L', width: W + 300, depth: D + 500, notch: { side: pick(['left', 'right']), w: int(400, W - 300), d: int(300, 480) } };
  const w = p.desk.width, d = p.desk.depth;
  for (let i = 0; i < int(1, 3); i++) p.desk.cutouts.push({ id: `g${i}`, name: `Grommet ${i + 1}`, kind: 'grommet', round: yes(0.6), x: Math.round((w * (i + 0.5)) / 3), y: d - 110, w: 80, d: 80 });
  if (yes(0.7)) { p.obstacles.push({ id: 'o1', name: 'Leg L', kind: 'leg', x: int(0, 60), y: d - 480, w: 70, d: 400, h: 700, margin: 10 }, { id: 'o2', name: 'Leg R', kind: 'leg', x: w - int(80, 140), y: d - 480, w: 70, d: 400, h: 700, margin: 10 }); }
  if (yes(0.4)) p.obstacles.push({ id: 'o3', name: 'Beam', kind: 'beam', x: int(100, 300), y: d - 380, w: int(300, w - 500), d: 40, h: 40, margin: 5 });
  for (let i = 0; i < int(0, 12); i++) p.removed.push(`${int(0, 50)},${int(0, 25)}`);
  p.devices.push(device('strip', 'strip', 'Power strip', 0, 0), device('wall-power', 'wall', 'Wall outlet', int(100, w - 180), d + p.desk.wallGap));
  p.cables.push(cable('strip-lead', 'k0', 'Power strip', 'wall.o1', 'strip.in'));
  let k = 1, out = 1; const top = int(1, 4);
  for (let i = 0; i < top; i++) {
    const t = pick(['monitor', 'lamp', 'speaker', 'router']); p.devices.push(device(t, `t${i}`, `${t} ${i}`, int(0, w - 620), d - int(210, 300)));
    if (out <= 5) p.cables.push(cable(pick(['c13', 'flat']), `k${k++}`, `Power ${i}`, `strip.out${out++}`, `t${i}.ac`));
  }
  if (yes(0.6)) { p.devices.push(device('pc-under', 'pc', 'Mini PC', 0, 0)); if (out <= 5) p.cables.push(cable('dc', `k${k++}`, 'PC', `strip.out${out++}`, 'pc.ac'));
    const m = p.devices.find(q => q.template === 'monitor'); if (m) p.cables.push(cable('hdmi', `k${k++}`, 'Video', 'pc.hdmi', `${m.id}.dp`)); }
  else if (yes(0.5)) { p.devices.push(device('pc-floor', 'pc', 'PC', int(200, w - 300), 100)); const m = p.devices.find(q => q.template === 'monitor'); if (m) p.cables.push(cable('dp', `k${k++}`, 'Video', 'pc.dp1', `${m.id}.dp`)); }
  if (yes(0.5)) { p.devices.push(device('hub', 'hub', 'Hub', 0, 0)); if (p.devices.some(q => q.id === 'pc')) p.cables.push(cable('usba', `k${k++}`, 'Hub', 'pc.usb1', 'hub.up')); const m = p.devices.find(q => q.template === 'monitor'); if (m) p.cables.push(cable('usbc', `k${k++}`, 'Monitor USB', 'hub.p1', `${m.id}.usb`)); }
  if (yes(0.4) && out <= 5) { p.devices.push(device('psu', 'psu', 'Power brick', 0, 0), device('laptop', 'lap', 'Laptop', int(0, w - 340), d - 400)); p.cables.push(cable('flat', `k${k++}`, 'Power brick', `strip.out${out++}`, 'psu.ac'), cable('dc', `k${k++}`, 'Laptop', 'psu.dc', 'lap.pwr')); }
  if (yes(0.2)) p.avoid.push({ id: 'z', name: 'Knees', x: w / 2 - 250, y: 0, w: 500, d: d * 0.4, cables: [] });
  p.rules = { ...p.rules, mode: pick(['auto', 'auto', 'together', 'separate']), separatePower: yes(0.7), preference: pick(['shortest', 'bends', 'filament', 'easy']), minimalGrid: yes(0.35), maxHeight: pick([12, 18, 30]), maxFill: pick([0.5, 0.6, 0.8]) };
  if (p.cables.length > 3 && yes(0.3)) p.rules.pairs.push({ a: p.cables[1].id, b: p.cables[2].id, rule: pick(['together', 'apart']) });
  p.printer = { ...printer(pick(PRINTERS).id), diagonal: yes(0.3) };
  return p;
}
/** The same desk with what a user cares about: their own cable lengths, chosen places, cables outside channels, no strip. */
export function strictProject(seed: number): Project {
  const p = randomProject(seed), r = rng(seed * 977 + 3), yes = (q: number) => r() < q, pick = <T,>(a: readonly T[]) => a[Math.floor(r() * a.length)];
  p.cables = p.cables.map(c => ({ ...c, owned: yes(0.8) ? pick([500, 1000, 1500, 1800, 2000, 3000, 5000]) : null, way: yes(0.1) ? 'free' : 'auto' }));
  p.devices = p.devices.map(d => (d.zone === 'under' && yes(0.5) ? { ...d, area: pick(['left-front', 'left-center', 'left-back', 'center-front', 'center-center', 'center-back', 'right-front', 'right-center', 'right-back'] as const), anyRot: yes(0.7), rot: pick([0, 90, 180, 270] as const) } : d));
  if (yes(0.25)) { const w = p.devices.find(d => d.id === 'wall')!, n = p.cables.filter(c => c.from.device === 'strip').length + 1; w.ports = Array.from({ length: n }, (_, i) => ({ ...w.ports[0], id: `o${i + 1}`, offset: 10 + i * 12 })); let k = 1; p.cables = p.cables.filter(c => c.to.device !== 'strip').map(c => (c.from.device === 'strip' ? { ...c, from: { device: 'wall', port: `o${k++}` } } : c)); p.devices = p.devices.filter(d => d.id !== 'strip'); }
  return p;
}
/** A strict desk whose devices stand at any angle, higher above the desktop or on an arm, and under the desktop are sometimes mounted their own way. */
export function mixedProject(seed: number): Project {
  const p = strictProject(seed), r = rng(seed * 613 + 11), yes = (q: number) => r() < q, turn = () => Math.floor(r() * 360);
  p.devices = p.devices.map(d => {
    if (d.zone === 'top') { const x = Math.round(p.desk.width * (0.1 + 0.8 * r())); return { ...d, rot: turn(), lift: yes(0.3) ? Math.round(r() * 200) : 0, arm: d.template === 'monitor' && yes(0.4) ? { x, ...ARM } : null }; }
    if (d.zone === 'floor') return { ...d, rot: turn() };
    return d.zone === 'under' && yes(0.6) ? { ...d, mount: 'own', rot: turn(), anyRot: yes(0.3) } : d;
  });
  p.cables = p.cables.map(c => (yes(0.15) ? { ...c, solo: yes(0.7) } : c));
  return p;
}
/** A desk with a computer that six cables leave from, and with everything possible tied into bundles. */
export function tiedProject(seed: number): Project {
  let p = seed % 2 ? mixedProject(seed) : randomProject(seed); const r = rng(seed * 389 + 7), yes = (q: number) => r() < q;
  if (!p.devices.some(d => d.id === 'pc')) {
    const floor = yes(0.5), m = p.devices.filter(d => d.template === 'monitor'); p.devices.push(device('pc-floor', 'pc', 'Computer', Math.round(p.desk.width * (0.1 + 0.6 * r())), floor ? 100 : Math.round(p.desk.depth * 0.3), floor ? {} : { zone: 'top', pinned: true }), device('hub', 'hub2', 'Hub 2', 0, 0));
    const len = () => (yes(0.7) ? null : [2000, 3000][Math.floor(r() * 2)]), pc = p.devices.find(d => d.id === 'pc')!, q = pc.ports.filter(o => o.kind !== 'power').map(o => o.id);
    p.cables.push(cable('usba', 'z1', 'Hub 2', `pc.${q[0]}`, 'hub2.up', { owned: len() }), ...m.slice(0, 2).map((d, i) => cable('hdmi', `z2${i}`, `Video ${i}`, `pc.${q[1 + i] ?? q[0]}`, `${d.id}.${d.ports.find(o => o.kind === 'video')!.id}`, { owned: len() })), ...['p1', 'p2'].map((o, i) => cable('usba', `z3${i}`, `USB ${i}`, `hub2.${o}`, `pc.${q[3 + i] ?? q[0]}`, { owned: len() })));
  }
  for (const o of tieOffers(p)) if (yes(0.85)) p = tie(p, o.device.id, o.all.map(c => c.id));
  return p;
}
