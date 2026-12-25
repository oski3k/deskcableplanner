import { useEffect, useMemo, useState } from 'react';
import { BRAND } from '../config/brand';
import { instructions } from '../engine/instructions';
import { shopLength, shortage } from '../engine/lengths';
import type { Solution } from '../engine/types';
import { useStore } from '../state/store';
import { getSystem } from '../systems';
import { Drawing } from './Drawing';
import { useT } from './i18n';
import { Mark } from './icons';
import { projection } from './projection';
import { BedList, inOrder, kg, Needs, rest, SECTIONS, Thumb } from './Result';

const NONE = new Set<string>();
/** Wersja do druku lub zapisu jako PDF: te same zdjęcia modelu i ten sam rysunek co na ekranie, na białym papierze. */
export default function PrintSheet({ sol, step }: { sol: Solution; step: (k: number) => void }) {
  const { t, msg, len, long, metres, unit } = useT(), pr = useStore(s => s.project), pack = getSystem(pr.system), steps = useMemo(() => instructions(pr, sol, pack), [sol, pr]), q = useMemo(() => projection(pr, true), [pr]), [img, setImg] = useState<Map<string, string>>(new Map());
  const wall = pr.devices.some(d => d.zone === 'wall'), f = { x: -10, y: wall ? -Math.max(100, pr.desk.wallGap + 60) : -70, w: pr.desk.width + 20, h: 0 }; f.h = pr.desk.depth + 10 - f.y; // rysunek kroku ma ograniczoną wysokość, żeby na stronie A4 mieściły się dwa kroki; napisy rosną, żeby zostały czytelne. Krok z wieloma numerami dostaje całą szerokość
  const k = f.w / 640, size = (n: number) => Math.min(182, (n > 12 ? 110 : 54) * f.w / f.h);
  useEffect(() => {
    let on = true;
    void (async () => {
      const m = await import('../three/thumbs'), jobs = [{ id: 'all', o: {} }, ...steps.flatMap((s, i) => (s.ids.length || s.cables.length ? [{ id: s.id, o: { ids: new Set(steps.slice(0, i + 1).flatMap(x => x.ids)), cables: new Set(steps.slice(0, i + 1).flatMap(x => x.cables)) } }] : []))], got = new Map<string, string>();
      const all = sol.bom.length + jobs.length; let n = 0; const tick = () => { if (on) step(++n / all); };
      for (const r of sol.bom) { if (!on) return; await m.thumb(r, pack); tick(); }
      for (let i = 0; i < jobs.length && on; i++) { const u = await m.deskPhoto(pr, sol, pack, jobs[i].o, f, jobs[i].id === 'all' ? 1800 : 1300, ['lids', 'hide'].includes(steps.find(s => s.id === jobs[i].id)?.phase ?? '')); if (u) got.set(jobs[i].id, u); tick(); }
      if (!on) return; setImg(got); await new Promise(r => setTimeout(r, 150)); await Promise.all([...document.querySelectorAll<HTMLImageElement>('.sheet img')].map(x => x.decode().catch(() => {}))); if (on) window.print();
    })();
    return () => { on = false; };
  }, []);
  const plan = (id: string, ids: Set<string>, cable: string | null, names = false) => { const mm = names ? 182 : size(ids.size); return <div className={names ? 'pplan cover' : 'pplan'} style={{ aspectRatio: `${f.w} / ${f.h}`, width: names ? undefined : `${mm}mm` }}>{img.get(id) && <img src={img.get(id)} alt="" />}<svg viewBox={`${f.x} ${f.y} ${f.w} ${f.h}`}><Drawing pr={pr} pack={pack} sol={sol} q={q} k={k * Math.min(1.3, 182 / mm)} photo={!!img.get(id)} ink ids={ids} cable={cable} marks={ids.size > 0} names={names} inch={unit === 'in'} t={t} len={len} /></svg></div>; };
  const brand = <span className="pb"><Mark /><strong>{BRAND.name}</strong></span>, foot = t('Patrzysz od spodu: lewa i prawa strona są zamienione. Narzędzie nieoficjalne, niezwiązane z MultiBuild.', 'You are looking from below: left and right are swapped. Unofficial tool, not affiliated with MultiBuild.');
  return <div className="sheet">
    <section><header>{brand}<span className="mono">{len(pr.desk.width)} × {len(pr.desk.depth)}</span></header><h1>{pr.name}</h1>{plan('all', NONE, null, true)}<p className="foot">{foot}</p>
      <dl className="facts"><div><dt>{t('Układ', 'Layout')}</dt><dd>{t(sol.title)}</dd></div><div><dt>{t('Kable razem', 'Cables, total')}</dt><dd>{long(sol.metrics.cableLength)}</dd></div><div><dt>{t('Wydruki', 'Prints')}</dt><dd>{sol.metrics.parts}</dd></div><div><dt>{t('Filament, około', 'Filament, approx.')}</dt><dd>{kg(sol.metrics.filament)}</dd></div><div><dt>{t('Drukarka', 'Printer')}</dt><dd>{pr.printer.name}</dd></div></dl><p className="foot">{t('Underware: Hands on Katie i BlackjackDuck, CC BY-NC-SA 4.0. Underware Cable Spool: JoshPrints, MakerWorld Exclusive License. Płytki: MultiBuild, MultiBuild License.', 'Underware: Hands on Katie and BlackjackDuck, CC BY-NC-SA 4.0. Underware Cable Spool: JoshPrints, MakerWorld Exclusive License. Plates: MultiBuild, MultiBuild License.')}</p></section>
    <section className="page-b"><header>{brand}<span>{t('Lista części', 'Part list')}</span></header>{SECTIONS(t).map(([gs, n]) => { const l = inOrder(sol.bom.filter(r => gs.includes(r.group))); return l.length ? <div key={n}><h2>{n}</h2><table><tbody>{l.map(r => { const nm = t(r.info.name); return <tr key={r.key}><td className="th"><Thumb row={r} pack={pack} /></td><td className="qt mono">{r.qty}×</td><td><b>{nm}</b><small>{[rest(r, nm), r.ids.join(', ')].filter(Boolean).join('  ')}</small>{r.info.settings.length > 0 && <small className="set">{r.info.settings.map(([a, b]) => `${a}: ${b}`).join(' · ')}</small>}</td><td className="mono ms">{r.mass ? kg(r.mass * r.qty) : ''}</td><td className="tick"><i />{t('druk', 'printed')}<br /><i />{t('montaż', 'mounted')}</td></tr>; })}</tbody></table></div> : null; })}<p className="foot">{t('Masa podana razem za wszystkie sztuki, to szacunek z wymiarów. Obrazki to nasze modele poglądowe.', 'Mass is for all pieces together, estimated from dimensions. Pictures are our own simplified models.')}</p></section>
    <section className="page-b"><header>{brand}<span>{t('Kable i stoły drukarki', 'Cables and print beds')}</span></header><h2>{t('Kable', 'Cables')}</h2><table className="cab"><thead><tr><th>{t('Kabel', 'Cable')}</th><th>{t('Potrzeba', 'Needed')}</th><th>{t('Masz', 'You have')}</th><th /></tr></thead><tbody>{pr.cables.map(c => { const r = sol.routes.find(x => x.id === c.id), k = r ? shortage(c, r.length, pr.rules.slack) : 0; return <tr key={c.id}><td><i className="dash" style={{ background: c.color }} />{c.name}</td><td className="mono">{r ? len(r.needed) : t('brak drogi', 'no route')}</td><td className="mono">{c.owned === null ? '' : metres(c.owned)}</td><td>{!r ? '' : c.owned === null ? t(`kup co najmniej ${metres(shopLength(r.needed))}`, `buy at least ${metres(shopLength(r.needed))}`) : k === 2 ? t('za krótki', 'too short') : k ? t('sięgnie na styk', 'only just reaches') : r.coil?.spools.length ? t(`${r.coil.spools.length > 1 ? 'szpule' : 'szpula'} ${r.coil.spools.map(q => q.id).join(', ')}: ${len(r.coil.spare - r.coil.left)}`, `${r.coil.spools.length > 1 ? 'spools' : 'spool'} ${r.coil.spools.map(q => q.id).join(', ')}: ${len(r.coil.spare - r.coil.left)}`) : r.coil ? t(`zwiń ${len(r.coil.spare)}`, `coil ${len(r.coil.spare)}`) : ''}</td></tr>; })}</tbody></table><h2>{t('Stoły drukarki', 'Print beds')}</h2><BedList sol={sol} plain /></section>
    {steps.map((s, i) => <section key={s.id} className={i ? 'pstep' : 'pstep first'}><header>{brand}<span>{(s.ids.length > 0 || s.cables.length > 0) && t('Widok od spodu, strony zamienione', 'Seen from below, sides swapped')} <span className="mono">{t(`Krok ${i + 1} z ${steps.length}`, `Step ${i + 1} of ${steps.length}`)}</span></span></header><h1>{t(s.title)}</h1>{(s.ids.length > 0 || s.cables.length > 0) && plan(s.id, s.cables.length ? NONE : new Set(s.ids), s.cables[0] ?? null)}<Needs s={s} sol={sol} pack={pack} /><ol>{s.lines.map((l, n) => <li key={n}>{msg(l)}</li>)}</ol></section>)}
  </div>;
}
