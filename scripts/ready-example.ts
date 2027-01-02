// The finished layout of the example desk, put into the app by vite.config.ts.
import { sampleProject } from '../src/data/sample';
import { checked } from '../src/engine/check';
import { solve } from '../src/engine/solve';
import type { SolveResult } from '../src/engine/types';
import { getSystem } from '../src/systems';

/** The same as the worker returns: the layout and the independent check of it. */
export function readyExample(): SolveResult { const p = sampleProject(); return checked(p, solve(p), getSystem(p.system)); }
