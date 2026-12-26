import { describe, expect, it } from 'vitest';
import { solve } from '../src/engine/solve';
import type { P3 } from '../src/engine/types';
import { validate } from '../src/engine/validate';
import { multiboard } from '../src/systems/multiboard';
import { mixedProject } from './helpers/random-desks';

/** A loose stretch under the desktop, from the channel mouth to the plug, the edge or the drop. */
const last = (l: P3[]) => Math.hypot(l[l.length - 1][0] - l[l.length - 2][0], l[l.length - 1][1] - l[l.length - 2][1]);

describe('cables that only just reach do not hang under the desktop', () => {
  // known regression of the new generator, see docs/status.md
  it.fails('a cable that is long enough runs in a channel, although diagonally it would have a little more slack', () => {
    const p = mixedProject(401), s = solve(p, undefined, 2).solutions[0], r = s.routes.find(q => q.id === 'k1')!, c = p.cables.find(q => q.id === 'k1')!;
    expect(validate(p, s, multiboard)).toEqual([]); expect(c.owned!).toBeGreaterThanOrEqual(r.length);
    // since the channel avoids a cell where the plate cannot be screwed down, the cable runs in it for 400 mm instead of 725 and is 41 mm longer; at most 73 mm still hangs loose
    expect(r.channelLength).toBeGreaterThan(300); expect(Math.max(last(r.startFree), last([...r.endFree].reverse()))).toBeLessThan(300);
  });
  it('a long loose stretch is always listed in the notes', () => {
    for (const i of [401, 408, 409]) {
      const p = mixedProject(i), s = solve(p, undefined, 2).solutions[0], long = s.routes.filter(r => !r.direct && Math.max(last(r.startFree), last([...r.endFree].reverse())) > 300).map(r => r.id).sort();
      expect([...(s.issues.find(q => q.code === 'hanging')?.refs ?? [])].sort(), `desk ${i}`).toEqual(long);
    }
  });
});
