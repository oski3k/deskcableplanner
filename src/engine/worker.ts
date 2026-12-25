import { getSystem } from '../systems';
import { checked } from './check';
import { crew, serve, solvePooled, type Helper } from './pool';
import type { Project, SolveResult } from './types';

export type WorkerOut = { type: 'progress'; value: number } | { type: 'done'; result: SolveResult } | { type: 'error'; message: string };
/** Ten sam plik jest głównym workerem i jego pomocnikami. Pomocników rozpoznaje po nazwie, a ich praca kończy się razem z głównym. */
const HELPER = 'gridroute-helper', send = (m: unknown) => (self as unknown as Worker).postMessage(m), out = (m: WorkerOut) => send(m);
function helpers(): Helper[] {
  const l: Helper[] = []; if (typeof Worker === 'undefined') return l;
  try { for (let k = crew(navigator); k > 0; k--) l.push(new Worker(self.location.href, { type: 'module', name: HELPER })); } catch { /* bez pomocników układ policzy się tutaj, po kolei */ } return l;
}
if (self.name === HELPER) { const take = serve(send); self.onmessage = e => take(e.data); }
else self.onmessage = (e: MessageEvent<Project>) => {
  let last = 0; const tick = (value: number) => { const t = Date.now(); if (t - last > 60) { last = t; out({ type: 'progress', value }); } };
  solvePooled(e.data, helpers(), tick).then(r => out({ type: 'done', result: checked(e.data, r, getSystem(e.data.system)) }))
    .catch(x => out({ type: 'error', message: x instanceof Error ? x.message : String(x) }));
};
