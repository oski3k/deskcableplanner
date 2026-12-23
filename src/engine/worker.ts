import { getSystem } from '../systems';
import { checked } from './check';
import { solve } from './solve';
import type { Project, SolveResult } from './types';

export type WorkerOut = { type: 'progress'; value: number } | { type: 'done'; result: SolveResult } | { type: 'error'; message: string };
const send = (m: WorkerOut) => (self as unknown as Worker).postMessage(m);
self.onmessage = (e: MessageEvent<Project>) => {
  try { let last = 0; send({ type: 'done', result: checked(e.data, solve(e.data, v => { const t = Date.now(); if (t - last > 60) { last = t; send({ type: 'progress', value: v }); } }), getSystem(e.data.system)) }); }
  catch (x) { send({ type: 'error', message: x instanceof Error ? x.message : String(x) }); }
};
