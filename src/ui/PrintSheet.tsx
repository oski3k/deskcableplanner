import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { BRAND } from '../config/brand';
import { gaps } from '../data/gaps';
import { buildGrid } from '../engine/grid';
import { instructions, type Step } from '../engine/instructions';
import { cableShapes } from '../engine/paths';
import type { Project, Solution } from '../engine/types';
import { useStore } from '../state/store';
import { getSystem } from '../systems';
import { deskPath, Drawing } from './Drawing';
import { useUnits } from './units';
import { Mark } from './icons';
import { around, bodies, stepFrame, type Box } from './labels';
import { PlateDraw } from './PlateDraw';
import { projection, type Proj } from './projection';
import { FIRST, inOrder, kg, Needs, rest, SECTIONS, Thumb, wantSize } from './Result';
import { partLink, partLinks } from './GetLink';
import { cableNeed, cableType, plainNote, settingsOf, shopping, trial } from './shopping';
const NONE = new Set<string>();
/** How many nominal pixels wide an A4 page is: the size of labels and circles in the drawing depends on it. */
const PX = 640;
/** A map of the whole desk: where the frame and the parts of this step are. */
const DeskMap = ({ pr, q, f, parts }: { pr: Project; q: Proj; f: Box; parts: Box[] }) => <figure className="pmap"><svg viewBox={`-20 -20 ${q.W + 40} ${q.H + 40}`}><path className="pm-desk" d={deskPath(pr, q)} />{pr.obstacles.map(o => <rect key={o.id} className="pm-obs" {...q.r(o)} />)}{parts.map((b, i) => <rect key={i} className="pm-part" x={b.x} y={b.y} width={b.w} height={b.h} />)}<rect className="pm-frame" x={Math.max(-12, f.x)} y={Math.max(-12, f.y)} width={Math.min(q.W + 12, f.x + f.w) - Math.max(-12, f.x)} height={Math.min(q.H + 12, f.y + f.h) - Math.max(-12, f.y)} /></svg><figcaption><span>right</span><span>front</span><span>left</span></figcaption></figure>;
/** The version for printing or saving as PDF: the same pictures of the model and the same drawing as on the screen, on white paper. */
export default function PrintSheet({ sol, step, fail }: { sol: Solution; step: (k: number) => void; fail: () => void }) {
  const { msg, len, long, metres, unit } = useUnits(), pr = useStore(s => s.project), pack = getSystem(pr.system), steps = useMemo(() => instructions(pr, sol, pack), [sol, pr]), q = useMemo(() => projection(pr, true), [pr]), [img, setImg] = useState<Map<string, string>>(new Map());
  const wall = pr.devices.some(d => d.zone === 'wall'), back = wall ? Math.max(100, pr.desk.wallGap + 60) : 70, f: Box = { x: -10, y: -back, w: pr.desk.width + 20, h: pr.desk.depth + 10 + back };
  // every step has its own frame: its parts with a margin, across the full width of the page. A step that cannot be seen from below gets no drawing
  const shots = useMemo(() => {
    const g = buildGrid(pr, pack), wires = cableShapes(pr, sol, g, pack), D = pr.desk;
    return new Map(steps.flatMap((s): [string, { f: Box; parts: Box[] }][] => {
      const parts = bodies(sol, g, q, new Set(s.ids)).flatMap(b => b.body), dots: Box[] = [];
      for (const id of s.cables) for (const a of wires.get(id) ?? []) if (a[2] <= D.thickness && a[1] > -10 && a[1] < D.depth + back - 10 && a[0] > -10 && a[0] < D.width + 10) { const c = q.p(a[0], a[1]); dots.push({ x: c[0], y: c[1], w: 0, h: 0 }); }
      for (const b of sol.bundles) if (s.ids.includes(b.id)) for (const a of b.path) if (a[2] <= 0) { const c = q.p(a[0], Math.min(a[1], D.depth)); dots.push({ x: c[0] - 10, y: c[1] - 10, w: 20, h: 20 }); }
      for (const d of sol.devices) if (s.ids.includes(d.id)) { const r = q.r(d.rect); dots.push({ x: r.x, y: r.y, w: r.width, h: r.height }); }
      const all = around(s.cables.length && dots.length < 2 ? [] : [...parts, ...dots]); return all ? [[s.id, { f: stepFrame(pr, all, back), parts: [...parts, ...(s.cables.length ? [] : dots)] }]] : [];
    }));
  }, [steps, q]);
  useEffect(() => {
    let on = true; const got = new Map<string, string>(), free = () => { for (const u of got.values()) URL.revokeObjectURL(u); got.clear(); };
    (async () => {
      const m = await import('../three/thumbs'), jobs = [{ id: 'all', o: {}, f }, ...steps.flatMap((s, i) => { const p = shots.get(s.id); return p ? [{ id: s.id, f: p.f, o: { ids: new Set(steps.slice(0, i + 1).flatMap(x => x.ids)), cables: new Set(steps.slice(0, i + 1).flatMap(x => x.cables)) } }] : []; })];
      const all = sol.bom.length + jobs.length; let n = 0; const tick = () => { if (on) step(++n / all); };
      for (const r of sol.bom) { if (!on) return; await m.thumb(r, pack); tick(); }
      for (let i = 0; i < jobs.length && on; i++) { const u = await m.deskPhoto(pr, sol, pack, jobs[i].o, jobs[i].f, jobs[i].id === 'all' ? 1800 : 1500, ['lids', 'hide'].includes(steps.find(s => s.id === jobs[i].id)?.phase ?? '')); if (u) got.set(jobs[i].id, u); if (!on) free(); tick(); }
      if (!on) return; setImg(new Map(got)); await new Promise(r => setTimeout(r, 150)); await Promise.all([...document.querySelectorAll<HTMLImageElement>('.sheet img')].map(x => x.decode().catch(() => {}))); if (on) window.print();
    })().catch(e => { console.error(e); if (on) fail(); });
    // only this sheet needs the pictures of the steps
    return () => { on = false; free(); };
  }, []);
  /** Edge labels: when an edge is in the frame, they stand at it, and when not, an arrow shows in which direction it is. */
  const sides = (b: Box) => <p className="psides"><span>{b.x > 5 ? '← right side' : 'right side'}</span><span>{b.y + b.h < q.H - 5 ? '↓ front edge' : 'front edge, you sit here'} (seen from below)</span><span>{b.x + b.w < q.W - 5 ? 'left side →' : 'left side'}</span></p>;
  const plan = (id: string, b: Box, d: { ids?: Set<string>; cable?: string | null; names?: boolean; rings?: boolean }) => <><div className={d.names ? 'pplan cover' : 'pplan'} style={{ aspectRatio: `${b.w} / ${b.h}` }}>{img.get(id) && <img src={img.get(id)} alt="" />}<svg viewBox={`${b.x} ${b.y} ${b.w} ${b.h}`}><Drawing pr={pr} pack={pack} sol={sol} q={q} k={b.w / PX} photo={!!img.get(id)} ink ids={d.ids ?? NONE} cable={d.cable ?? null} marks={!!d.ids?.size} rings={!!d.rings} area={b} names={!!d.names} inch={unit === 'in'} len={len} /></svg></div>{sides(b)}</>;
  const brand = <span className="pb"><Mark /><strong>{BRAND.name}</strong></span>, foot = 'You are looking from below, so left and right are swapped. Unofficial tool, not affiliated with MultiBuild.', wants = useMemo(() => shopping(pr, sol), [pr, sol]), first = useMemo(() => trial(pr, sol), [pr, sol]), open = gaps(pr);
  const part = (s: Step): ReactNode => { const p = shots.get(s.id); return <>{p && plan(s.id, p.f, { ids: new Set(s.ids), cable: s.cables[0] ?? null, rings: s.phase === 'bases' || s.phase === 'devices' })}<div className="pmeta"><div><Needs s={s} sol={sol} pack={pack} /><ol>{s.lines.map((l, n) => <li key={n}>{msg(l)}</li>)}</ol></div>{p && <DeskMap pr={pr} q={q} f={p.f} parts={p.parts} />}</div></>; };
  const shop = (title: string, l: typeof wants, tick: string) => l.length > 0 && <div key={title}><h2>{title}</h2><table className="cab buy"><tbody>{l.map(w => <tr key={w.key}><td className="qt mono">{w.qty !== null && `${w.qty}×`}</td><td><b>{w.name}</b>{w.detail && <small>{w.detail}</small>}</td><td className="mono ms">{wantSize(w, metres)}</td><td className="use">{w.use.join(w.row ? ', ' : '; ')}{plainNote(w) && <small>{plainNote(w)}</small>}{w.warn && <small className="pwarn">{msg(w.warn)}</small>}</td><td className="tick">{tick && <><i />{tick}</>}</td></tr>)}</tbody></table></div>;
  return <div className="sheet">
    <section><header>{brand}<span className="mono">{len(pr.desk.width)} × {len(pr.desk.depth)}</span></header><h1>{pr.name}</h1>{plan('all', f, { names: true })}<p className="foot">{foot}</p>
      <dl className="facts"><div><dt>Layout</dt><dd>{sol.title}</dd></div><div><dt>Cables, total</dt><dd>{long(sol.metrics.cableLength)}</dd></div><div><dt>Prints</dt><dd>{sol.metrics.parts}</dd></div><div><dt>Filament, approx.</dt><dd>{kg(sol.metrics.filament)}</dd></div><div><dt>Printer</dt><dd>{pr.printer.name}</dd></div></dl><p className="foot">Underware: Hands on Katie and BlackjackDuck, CC BY-NC-SA 4.0. Underware Cable Spool: JoshPrints, MakerWorld Exclusive License. Plates: MultiBuild, MultiBuild License.</p></section>
    {first.length > 0 && <section className="page-b"><header>{brand}<span>{FIRST.title}</span></header><h2>{FIRST.title}</h2><p className="foot">{FIRST.text}</p><table className="trial"><tbody>{first.map(t => <tr key={t.row.key}><td className="th"><Thumb row={t.row} pack={pack} /></td><td className="qt mono">{t.qty}×</td><td><b>{t.row.info.name}</b><small>{rest(t.row, t.row.info.name)}{t.ids.length > 0 && <strong className="mono">{t.ids.join(', ')}</strong>}</small><small className="set">{settingsOf(t.row, sol).map(([a, b]) => `${a}: ${b}`).join(' · ')}</small><small>{t.row.info.where}</small>{(() => { const l = partLink(pack, t.row.info); return l && <small><a href={l.url}>{l.url}</a></small>; })()}</td><td className="use">{msg(t.check)}</td><td className="tick"><i />fits</td></tr>)}</tbody></table></section>}
    <section className="page-b"><header>{brand}<span>Shopping and cables</span></header>
      {open.length > 0 && <><h2>Not connected yet</h2><ul className="pgaps">{open.map((o, i) => <li key={i}>{o.text}</li>)}</ul></>}
      {shop('To buy', wants.filter(w => w.act === 'buy'), 'bought')}{shop('Do not use on this desk', wants.filter(w => w.act === 'avoid'), '')}{shop('Swap cables you already have: nothing to buy', wants.filter(w => w.act === 'swap'), 'swapped')}{shop('Check yours: these usually come with the device', wants.filter(w => w.act === 'check'), 'long enough')}
      <h2>All cables</h2><table className="cab"><thead><tr><th>Cable</th><th>Type</th><th>Needed</th><th>You have</th><th /></tr></thead><tbody>{pr.cables.map(c => { const r = sol.routes.find(x => x.id === c.id), n = cableNeed(pr, sol, c); return <tr key={c.id}><td><i className="dash" style={{ background: c.color }} />{c.name}</td><td>{cableType(c).short}</td><td className="mono">{r ? len(r.needed) : 'no route'}</td><td className="mono">{c.owned === null ? '' : metres(c.owned)}</td><td>{!r ? '' : n.act === 'buy' ? `${n.lack === 2 ? 'too short, ' : ''}buy ${metres(n.length!)}` : n.swap ? `${['', 'only just reaches, ', 'too short, '][n.lack]}swap with “${n.swap.name}”` : n.act === 'check' ? 'check yours' : n.lack ? 'only just reaches' : r.coil?.spools.length ? `${r.coil.spools.length > 1 ? 'spools' : 'spool'} ${r.coil.spools.map(q => q.id).join(', ')}: ${len(r.coil.spare - r.coil.left)}` : r.coil ? `coil ${len(r.coil.spare)}` : ''}</td></tr>; })}</tbody></table></section>
    <section className="page-b"><header>{brand}<span>Parts to print</span></header>{SECTIONS.map(([gs, n]) => { const l = inOrder(sol.bom.filter(r => gs.includes(r.group))); return l.length ? <div key={n}><h2>{n}</h2><table><tbody>{l.map(r => { const nm = r.info.name, edit = r.thumb.plate?.custom ? sol.plates.find(p => p.id === r.ids[0]) : null; return <tr key={r.key}><td className="th"><Thumb row={r} pack={pack} /></td><td className="qt mono">{r.qty}×</td><td><div className="pr"><div><b>{nm}</b><small>{rest(r, nm)}{r.ids.length > 0 && <strong className="mono">{[...new Set(r.ids)].join(', ')}</strong>}</small>{r.info.settings.length > 0 && <small className="set">{settingsOf(r, sol).map(([a, b]) => `${a}: ${b}`).join(' · ')}</small>}{(() => { const l = partLink(pack, r.info); return l && <small><a href={l.url}>{l.title} on {l.site}</a></small>; })()}</div>{edit && <PlateDraw p={edit} small />}</div></td><td className="mono ms">{r.mass ? kg(r.mass * r.qty) : ''}</td><td className="tick"><i />printed<br /><i />mounted</td></tr>; })}</tbody></table></div> : null; })}<h2>Where to get the files</h2><ul className="pgets">{partLinks(pack, sol.bom).map(l => <li key={l.url}><b>{l.title}</b>{` (${l.names.length} ${l.names.length === 1 ? 'kind' : 'kinds'} of part): `}<a className="mono" href={l.url}>{l.url}</a></li>)}</ul><p className="foot">Mass is for all pieces together, estimated from dimensions. Pictures are our own simplified models. Plates with a drawing need “Edit Tiles” in the generator: remove the crossed diamonds, keep the black ones. The drawing lies as in the generator and as you see the plate from under the desk.</p></section>
    {steps.map((s, i) => <section key={s.id} className={i ? 'pstep' : 'pstep first'}><h1><span className="mono">{`Step ${i + 1} of ${steps.length}`}</span>{s.title}</h1>{part(s)}</section>)}
  </div>;
}
