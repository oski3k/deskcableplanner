import { useMemo } from 'react';
import { BRAND } from '../config/brand';
import { instructions, type Step } from '../engine/instructions';
import type { Solution } from '../engine/types';
import { useStore } from '../state/store';
import { getSystem } from '../systems';
import { Drawing } from './Drawing';
import { useT } from './i18n';
import { BedList, GROUPS, PHASES, Thumb, kg } from './Result';

/** Wersja do druku lub zapisu jako PDF. Korzysta z tego samego rysunku co ekran. */
export default function PrintSheet({ sol }: { sol: Solution }) {
  const { t, msg, len, long } = useT(), pr = useStore(s => s.project), pack = getSystem(pr.system), steps = useMemo(() => instructions(pr, sol, pack), [sol, pr]), ph = PHASES(t);
  const plan = (ids: string[], cable: string | null, labels = true) => <svg className="pplan" viewBox={`-90 -60 ${pr.desk.width + 140} ${pr.desk.depth + 150}`}><Drawing pr={pr} pack={pack} sol={sol} bottom mode="result" ids={new Set(ids)} cable={cable} labels={labels} mounts={ids.length > 0} t={t} /></svg>;
  const phases = steps.reduce<{ p: Step['phase']; s: { s: Step; n: number }[] }[]>((a, s, i) => { const l = a[a.length - 1]; if (l?.p === s.phase) l.s.push({ s, n: i + 1 }); else a.push({ p: s.phase, s: [{ s, n: i + 1 }] }); return a; }, []);
  return <div className="sheet">
    <header><h1>{pr.name}</h1><p>{BRAND.name} · {t(sol.title)} · {len(pr.desk.width)} × {len(pr.desk.depth)} · {pr.printer.name}</p></header>
    <h2>{t('Widok od spodu', 'View from below')}</h2>{plan([], null)}
    <h2>{t('Lista części', 'Part list')}</h2>
    {GROUPS(t).map(([g, n]) => { const l = sol.bom.filter(r => r.group === g); return l.length ? <section key={g}><h3>{n}</h3><table className="bom"><tbody>{l.map(r => <tr key={r.key}><td className="tick">☐ ☐</td><td><Thumb row={r} pack={pack} /></td><td><b>{t(r.info.name)}</b><br />{r.info.size}{r.ids.length ? `: ${r.ids.join(', ')}` : ''}<br /><small>{r.info.settings.map(([a, b]) => `${a}: ${b}`).join(' · ')}</small></td><td>{r.qty}×</td><td>{r.mass ? `~${kg(r.mass * r.qty)}` : ''}</td></tr>)}</tbody></table></section> : null; })}
    <p className="note">{t('Kratki: wydrukowane, zamontowane. Masy to szacunek.', 'Boxes: printed, mounted. Masses are estimates.')}</p>
    <h2>{t('Kable', 'Cables')}</h2><table className="bom"><tbody>{pr.cables.map(c => { const r = sol.routes.find(q => q.id === c.id); return <tr key={c.id}><td>{c.name}</td><td>{r ? len(r.needed) : t('brak drogi', 'no route')}</td><td>{c.owned === null ? '' : `${t('masz', 'you have')} ${len(c.owned)}${r && c.owned < r.needed ? `, ${t('za krótki', 'too short')}` : ''}`}</td></tr>; })}</tbody></table><p>{t('Razem', 'Total')}: {long(sol.metrics.cableLength)}</p>
    <h2>{t('Stoły drukarki', 'Print beds')}</h2><BedList sol={sol} small />
    <h2>{t('Montaż', 'Assembly')}</h2>{phases.map(({ p, s }) => <section key={p} className="phase"><h3>{ph[p]}</h3>{p !== 'prepare' && p !== 'check' && p !== 'cables' && plan(s.flatMap(q => q.s.ids), null)}<ol>{s.map(({ s: q, n }) => <li key={q.id} value={n}><b>{t(q.title)}</b>{p === 'cables' && plan([], q.cables[0], false)}{q.lines.map((l, i) => <p key={i}>{msg(l)}</p>)}</li>)}</ol></section>)}
    <footer>{t('Nieoficjalne narzędzie, niezwiązane z MultiBuild. Underware: Hands on Katie i BlackjackDuck, CC BY-NC-SA 4.0. Płytki: MultiBuild, MultiBuild License.', 'Unofficial tool, not affiliated with MultiBuild. Underware: Hands on Katie and BlackjackDuck, CC BY-NC-SA 4.0. Plates: MultiBuild, MultiBuild License.')}</footer>
  </div>;
}
