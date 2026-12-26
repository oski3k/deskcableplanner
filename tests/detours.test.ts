import { expect, it } from 'vitest';
import { cable, device, emptyProject } from '../src/data/sample';
import { solve } from '../src/engine/solve';
import { stackHeight } from '../src/engine/stack';
import { multiboard as pack } from '../src/systems/multiboard';

it('warstwy kabli mieszczą się w kanale, także gdy samo pole przekroju wystarcza', () => {
  const p = emptyProject(); p.desk.width = 1500; p.desk.depth = 700; p.desk.wallGap = 40; p.rules = { ...p.rules, mode: 'together', separatePower: false, maxFill: 0.9, spare: 0 };
  p.devices = [device('strip', 'strip', 'Listwa', 150, 400, { pinned: true }), ...[0, 1, 2].map(i => device('lamp', `l${i}`, `Lampka ${i}`, 1000 + i * 150, 450))];
  p.cables = [0, 1, 2].map(i => ({ ...cable('flat', `k${i}`, `Kabel ${i}`, `strip.out${i + 1}`, `l${i}.ac`), diameter: 8 }));
  const d = new Map(p.cables.map(c => [c.id, c.diameter]));
  for (const s of solve(p, undefined, 2).solutions) {
    expect(s.failed).toEqual([]); const load = new Map<string, string[]>(); for (const r of s.routes) r.nodes.forEach((n, i) => { if (!i) return; const k = [String(r.nodes[i - 1]), String(n)].sort().join('|'); load.set(k, [...(load.get(k) ?? []), r.id]); });
    for (const [k, l] of load) { const [a, b] = k.split('|'), c = s.channels.find(q => q.cells.some(z => String(z) === a || String(z) === b)); if (c) expect(stackHeight(l.map(id => d.get(id)!), pack.channel.innerWidth(s.width)), k).toBeLessThanOrEqual(c.spec.h); }
  }
}, 120000);
