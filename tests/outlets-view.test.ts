import { expect, it } from 'vitest';
import { addWired, freshProject } from '../src/data/guide';
import { instructions } from '../src/engine/instructions';
import { wired } from '../src/engine/outlets';
import type { Solution } from '../src/engine/types';
import { solve } from '../src/engine/solve';
import { readProject } from '../src/state/io';
import { multiboard as pack } from '../src/systems/multiboard';
import { buildScene } from '../src/three/model';

/** The strip, its plugs in the model, the instructions and the saved project name the same sockets as the layout. */
it('the model, instructions and save give the sockets from the layout', () => {
  const p = ['laptop', 'monitor', 'dock', 'lamp'].reduce((q, t) => addWired(q, t).project, freshProject()), d = p.devices.find(q => q.strip)!, l = p.cables.filter(c => c.from.device === d.id).slice(0, 2), s0 = solve({ ...p, cables: p.cables.map(c => ({ ...c, from: { ...c.from, kept: true as const } })) }, undefined, 1).solutions[0];
  const s: Solution = { ...s0, ports: { [l[0].id]: l[1].from.port, [l[1].id]: l[0].from.port } }, q = wired(p, s), name = (id: string) => d.ports.find(o => o.id === id)!.name;
  expect(instructions(p, s, pack).find(x => x.id === `cable-${l[0].id}`)!.lines[0]).toContain(name(l[1].from.port)); expect(instructions(p, s, pack)).toEqual(instructions(q, s, pack));
  const plugs = (pr: typeof p) => buildScene(pr, s, pack).children.filter(o => o.userData.kind === 'plug').map(o => [o.userData.cable, o.userData.at, ...o.children[0].position.toArray().map(Math.round)]); expect(plugs(p)).toEqual(plugs(q)); expect(plugs(p)).not.toEqual(plugs({ ...p, cables: p.cables.map(c => c) }).map(v => v.slice(0, 2)));
  const kept = { ...p, cables: p.cables.map(c => (c.id === l[0].id ? { ...c, from: { ...c.from, kept: true as const } } : c)) }; expect(readProject(JSON.parse(JSON.stringify(kept))).cables.find(c => c.id === l[0].id)!.from.kept).toBe(true);
});
