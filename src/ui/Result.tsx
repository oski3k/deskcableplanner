import { useEffect, useMemo, useRef, useState } from 'react';
import { buildGrid } from '../engine/grid';
import { instructions } from '../engine/instructions';
import { printBeds } from '../engine/printbeds';
import type { BomRow, Issue, Solution } from '../engine/types';
import { useSolution, useStale, useStore, type Tab } from '../state/store';
import { getSystem } from '../systems';
import type { SystemPack } from '../systems/types';
import { plural, useT } from './i18n';
import { Issues } from './Steps';

export const GROUPS = (t: (a: string, b: string) => string): [BomRow['group'], string][] => [['plates', t('Płytki', 'Plates')], ['mounts', t('Mocowania', 'Mounts')], ['straight', t('Kanały proste', 'Straight channels')], ['joints', t('Zakręty i łączniki', 'Corners and joints')], ['holders', t('Uchwyty', 'Holders')], ['buy', t('Śruby i zakupy', 'Screws and shopping')]];
export function Thumb({ row, pack }: { row: BomRow; pack: SystemPack }) {
  const [src, setSrc] = useState<string | null>(null);
  useEffect(() => { let on = true; void import('../three/thumbs').then(m => { if (on) setSrc(m.thumb(row, pack)); }); return () => { on = false; }; }, [row.key, pack]);
  return <span className="thumb">{src && <img src={src} alt="" />}</span>;
}
const uniq = (l: Issue[]) => l.filter((a, i) => l.findIndex(b => b.code === a.code && b.text.pl === a.text.pl) === i).sort((a, b) => ['error', 'warn', 'info'].indexOf(a.level) - ['error', 'warn', 'info'].indexOf(b.level));

export function ResultPanel({ tabs }: { tabs?: Tab[] }) {
  const { t, lang } = useT(), { running, progress, result, tab } = useStore(), sol = useSolution(), stale = useStale(), { set, solve, cancel } = useStore.getState();
  if (running) return <div className="busy"><h3>{t('Układam kable', 'Routing cables')}</h3><progress value={progress} max={1} /><p>{Math.round(progress * 100)}%</p><button onClick={cancel}>{t('Przerwij', 'Stop')}</button></div>;
  if (!result) return <div className="busy"><p>{t('Nie ma jeszcze układu dla tego biurka.', 'There is no layout for this desk yet.')}</p><button className="primary" onClick={solve}>{t('Ułóż kable', 'Route cables')}</button></div>;
  if (stale) return <div className="busy"><p>{t('Projekt się zmienił, więc poprzedni układ i lista części są nieaktualne.', 'The project has changed, so the previous layout and part list are out of date.')}</p><button className="primary" onClick={solve}>{t('Ułóż ponownie', 'Route again')}</button></div>;
  if (!sol) return <Issues list={result.issues} />;
  const all: [Tab, string][] = [['summary', t('Warianty', 'Variants')], ['parts', t('Części', 'Parts')], ['cables', t('Kable', 'Cables')], ['beds', t('Stoły druku', 'Print beds')], ['assembly', t('Montaż', 'Assembly')]], show = tabs ? all.filter(x => tabs.includes(x[0])) : all, cur = show.some(x => x[0] === tab) ? tab : show[0][0];
  return <div className="result">
    {show.length > 1 && <div className="tabs" role="tablist">{show.map(([k, n]) => <button key={k} role="tab" aria-selected={cur === k} onClick={() => set({ tab: k, ...(k === 'assembly' ? { view: useStore.getState().view === 'top' ? 'bottom' : useStore.getState().view } : { stepId: null }) })}>{n}</button>)}</div>}
    <div className="tabbody">{cur === 'summary' ? <Summary sol={sol} /> : cur === 'parts' ? <Parts sol={sol} /> : cur === 'cables' ? <Cables sol={sol} /> : cur === 'beds' ? <Beds sol={sol} /> : <Assembly sol={sol} />}</div>
    {void lang}
  </div>;
}

function Summary({ sol }: { sol: Solution }) {
  const { t, long } = useT(), { result, variant, project: pr } = useStore(), { set, clearLocks, solve } = useStore.getState(), list = result!.solutions, min = (f: (s: Solution) => number) => Math.min(...list.map(f));
  const issues = uniq([...sol.failed.map(f => f.issue), ...sol.issues]);
  return <>
    <p className={`verdict ${sol.ok ? 'ok' : 'bad'}`}>{sol.ok ? t(`Najlepszy znaleziony układ. ${sol.routes.length === 1 ? 'Kabel ma swoją drogę.' : `Wszystkie kable (${sol.routes.length}) mają swoją drogę.`}`, `Best layout found. All ${sol.routes.length} cables have a route.`) : sol.failed.length ? t(`Nie udało się poprowadzić ${sol.failed.length} z ${pr.cables.length} kabli. Powody są niżej.`, `Could not route ${sol.failed.length} of ${pr.cables.length} cables. The reasons are below.`) : t('Układ wymaga poprawek opisanych niżej.', 'This layout needs the fixes described below.')}</p>
    <div className="variants">{list.map((s, i) => { const m = s.metrics, cell = (v: string, on: boolean) => <td className={on ? 'best' : ''}>{v}</td>; return <button key={s.id} aria-pressed={i === variant} onClick={() => set({ variant: i, sel: null, stepId: null })}><b>{t(s.title)}</b><table><tbody><tr><th>{t('Kable', 'Cables')}</th>{cell(long(m.cableLength), m.cableLength === min(q => q.metrics.cableLength))}<th>{t('Zakręty', 'Bends')}</th>{cell(String(m.bends), m.bends === min(q => q.metrics.bends))}</tr><tr><th>{t('Wydruki', 'Prints')}</th>{cell(String(m.parts), m.parts === min(q => q.metrics.parts))}<th>{t('Filament, ok.', 'Filament, approx.')}</th>{cell(`${(m.filament / 1000).toFixed(2)} kg`, m.filament === min(q => q.metrics.filament))}</tr></tbody></table></button>; })}</div>
    {list.length < 2 && <p className="note">{t('Inne podejścia dały prawie taki sam układ, więc ich nie pokazujemy.', 'The other approaches gave nearly the same layout, so they are not shown.')}</p>}
    {pr.locks.length > 0 && <div className="fact"><b>{pr.locks.length}</b><span>{t('zablokowane fragmenty', 'locked sections')}</span><p><button className="link" onClick={() => { clearLocks(); solve(); }}>{t('Odblokuj wszystkie i ułóż od nowa', 'Unlock all and route again')}</button></p></div>}
    <Issues list={issues} />
    <p className="note">{t('Masa filamentu to szacunek z wymiarów. Dokładną poda slicer.', 'Filament mass is an estimate from dimensions. Your slicer will give the exact figure.')}</p>
  </>;
}

function Count({ label, n, of, set }: { label: string; n: number; of: number; set: (n: number) => void }) {
  const { t } = useT();
  return <div className={`count${n >= of ? ' full' : ''}`}><label><input type="checkbox" checked={n >= of} ref={e => { if (e) e.indeterminate = n > 0 && n < of; }} onChange={() => set(n >= of ? 0 : of)} />{label}</label>{of > 1 && <span><button aria-label={t(`${label}: mniej`, `${label}: fewer`)} disabled={n <= 0} onClick={() => set(n - 1)}>−</button><output>{Math.min(n, of)}/{of}</output><button aria-label={t(`${label}: więcej`, `${label}: more`)} disabled={n >= of} onClick={() => set(n + 1)}>+</button></span>}</div>;
}
export const kg = (g: number) => (g >= 1000 ? `${(g / 1000).toFixed(2).replace('.', useStore.getState().lang === 'pl' ? ',' : '.')} kg` : `${Math.round(g)} g`);
function Parts({ sol }: { sol: Solution }) {
  const { t, lang } = useT(), { project: pr, sel } = useStore(), { set, mark } = useStore.getState(), pack = getSystem(pr.system), [open, setOpen] = useState<string | null>(null), box = useRef<HTMLDivElement>(null);
  const cur = sel?.t === 'parts' ? sel.key ?? sol.bom.find(r => sel.ids.some(i => r.ids.includes(i)))?.key ?? null : null;
  useEffect(() => { if (cur) { setOpen(cur); box.current?.querySelector(`[data-k="${CSS.escape(cur)}"]`)?.scrollIntoView({ block: 'nearest', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }); } }, [cur]);
  const rows = sol.bom, done = (f: 'printed' | 'mounted', q = rows.filter(r => r.group !== 'buy')) => q.reduce((a, r) => a + Math.min(r.qty, pr.progress[r.key]?.[f] ?? 0), 0), total = rows.filter(r => r.group !== 'buy').reduce((a, r) => a + r.qty, 0);
  return <div className="parts" ref={box}>
    <div className="prog"><span>{t('Wydrukowane', 'Printed')} <b>{done('printed')}/{total}</b></span><progress max={total} value={done('printed')} /><span>{t('Zamontowane', 'Mounted')} <b>{done('mounted')}/{total}</b></span><progress max={total} value={done('mounted')} /></div>
    {GROUPS(t).map(([g, name]) => { const l = rows.filter(r => r.group === g); if (!l.length) return null; const m = l.reduce((a, r) => a + r.mass * r.qty, 0); return <section key={g}><h3>{name}<span>{l.reduce((a, r) => a + r.qty, 0)} {t('szt.', 'pcs')}{m > 0 && `, ${t('ok.', 'approx.')} ${kg(m)}`}</span></h3>
      {l.map(r => { const on = cur === r.key, i = r.info, p = pr.progress[r.key] ?? { printed: 0, mounted: 0 }; return <div key={r.key} data-k={r.key} className={`part${on ? ' on' : ''}${p.mounted >= r.qty ? ' done' : ''}`}>
        <button className="phead" aria-expanded={open === r.key} onClick={() => { const same = open === r.key && on; setOpen(same ? null : r.key); set({ sel: same ? null : { t: 'parts', ids: r.ids, key: r.key } }); }}><Thumb row={r} pack={pack} /><span className="pname"><b>{t(i.name)}</b><small>{i.size}{r.ids.length > 0 && ` · ${r.ids.length > 5 ? `${r.ids.slice(0, 5).join(', ')}…` : r.ids.join(', ')}`}</small></span><strong>{r.qty}×</strong></button>
        <div className="marks"><Count label={g === 'buy' ? t('Kupione', 'Bought') : t('Wydrukowane', 'Printed')} n={p.printed} of={r.qty} set={n => mark(r.key, 'printed', n)} /><Count label={t('Zamontowane', 'Mounted')} n={p.mounted} of={r.qty} set={n => mark(r.key, 'mounted', n)} /></div>
        {open === r.key && <dl>{i.settings.length > 0 && <><dt>{t('Ustawienia w generatorze', 'Generator settings')}</dt><dd><table>{<tbody>{i.settings.map(([a, b]) => <tr key={a}><th>{a}</th><td>{b}</td></tr>)}</tbody>}</table></dd></>}<dt>{t('Gdzie znaleźć', 'Where to find it')}</dt><dd>{t(i.where)}</dd><dt>{g === 'buy' ? t('Wskazówka', 'Tip') : t('Druk', 'Printing')}</dt><dd>{t(i.print)}</dd>{i.author && <><dt>{t('Autor i licencja', 'Author and licence')}</dt><dd>{i.author}. {i.licence}.</dd></>}{r.mass > 0 && <><dt>{t('Masa jednej sztuki', 'Mass of one')}</dt><dd>{t('ok.', 'approx.')} {r.mass < 10 ? r.mass.toFixed(1).replace('.', lang === 'pl' ? ',' : '.') : Math.round(r.mass)} g</dd></>}<dt>{t('Pewność wymiarów', 'Dimension certainty')}</dt><dd>{i.certainty === 'measured' ? t('zmierzone', 'measured') : i.certainty === 'documented' ? t('z dokumentacji lub kodu źródłowego, niesprawdzone na wydruku', 'from documentation or source code, not checked on a print') : t('założone', 'assumed')}</dd></dl>}
      </div>; })}</section>; })}
  </div>;
}

function Cables({ sol }: { sol: Solution }) {
  const { t, len } = useT(), { project: pr, sel } = useStore(), set = useStore(s => s.set), dn = (id: string) => pr.devices.find(d => d.id === id), { addLock, clearLocks } = useStore.getState();
  return <><p className="note">{t(`Potrzebna długość obejmuje zapas ${len(pr.rules.slack)} przy każdej wtyczce.`, `The needed length includes ${len(pr.rules.slack)} of slack at each plug.`)}</p>{pr.cables.map(c => {
    const r = sol.routes.find(q => q.id === c.id), f = sol.failed.find(q => q.cable === c.id), on = sel?.t === 'cable' && sel.id === c.id, locked = pr.locks.some(l => l.cables.includes(c.id)), short = r && c.owned !== null && c.owned < r.needed;
    const p = (e: typeof c.from) => `${dn(e.device)?.name ?? '?'} (${dn(e.device)?.ports.find(q => q.id === e.port)?.name ?? '?'})`;
    return <div key={c.id} className={`card${on ? ' on' : ''}`}><button className="head" aria-expanded={on} onClick={() => set({ sel: on ? null : { t: 'cable', id: c.id } })}><i style={{ background: c.color }} /><b>{c.name}</b><span className={short || f ? 'bad' : ''}>{f ? t('brak drogi', 'no route') : short ? t(`za krótki o ${len(r!.needed - c.owned!)}`, `${len(r!.needed - c.owned!)} too short`) : len(r!.needed)}</span></button>
      {on && <div className="body"><p>{p(c.from)} → {p(c.to)}</p>{f && <Issues list={[f.issue]} />}{r && <table className="kv"><tbody><tr><th>{t('Potrzeba z zapasem', 'Needed with slack')}</th><td>{len(r.needed)}</td></tr><tr><th>{t('W kanale', 'Inside channels')}</th><td>{len(r.channelLength)}</td></tr><tr><th>{t('Zakręty', 'Bends')}</th><td>{r.bends}</td></tr><tr><th>{t('Masz', 'You have')}</th><td>{c.owned === null ? t('nie podano', 'not set') : len(c.owned)}</td></tr></tbody></table>}
        {r && r.nodes.length > 0 && <button onClick={() => (locked ? clearLocks(c.id) : lockCable(c.id))}>{locked ? t('Odblokuj trasę', 'Unlock route') : t('Zablokuj tę trasę', 'Lock this route')}</button>}</div>}
    </div>;
    function lockCable(id: string) { addLock({ kind: 'cable', cables: [id], cells: r!.nodes, w: sol.width }); const s = useStore.getState(); s.solve(); s.set({ tab: 'cables', sel: { t: 'cable', id } }); }
  })}</>;
}

export function BedList({ sol, small }: { sol: Solution; small?: boolean }) {
  const { t, len } = useT(), pr = useStore(s => s.project), sel = useStore(s => s.sel), set = useStore(s => s.set), P = pr.printer, beds = useMemo(() => printBeds(sol.bom, P), [sol, P]), cur = sel?.t === 'parts' ? sel.key ?? sol.bom.find(r => sel.ids.some(i => r.ids.includes(i)))?.key : null;
  const same: { b: (typeof beds)[number]; n: number; from: number }[] = []; beds.forEach((b, i) => { const k = JSON.stringify(b), l = same[same.length - 1]; if (l && JSON.stringify(l.b) === k) l.n++; else same.push({ b, n: 1, from: i + 1 }); });
  return <><p className="note">{t(`${plural(beds.length, 'stół', 'stoły', 'stołów')} o wymiarach ${len(P.x)} × ${len(P.y)}. To propozycja; slicer może ułożyć inaczej.`, `${beds.length} beds of ${len(P.x)} × ${len(P.y)}. This is a suggestion; your slicer may arrange them differently.`)}</p>
    <div className={`beds${small ? ' small' : ''}`}>{same.map(({ b, n, from }) => { const c = new Map<string, number>(); b.items.forEach(i => { const k = `${t(i.name)} ${i.size}${i.label.pl === 'Element' ? '' : `, ${t(i.label).toLowerCase()}`}`; c.set(k, (c.get(k) ?? 0) + 1); }); return <figure key={from}><svg viewBox={`0 0 ${P.x} ${P.y}`} role="img" aria-label={t(`Stół ${from}`, `Bed ${from}`)}><rect className="bed" width={P.x} height={P.y} />{b.items.map((i, k) => { const cx = P.x / 2, cy = P.y / 2; return <rect key={k} className={`it${cur === i.key ? ' on' : ''}`} onClick={() => { const r = sol.bom.find(q => q.key === i.key)!; set({ sel: { t: 'parts', ids: r.ids, key: r.key } }); }} {...(b.diagonal ? { x: cx - i.w / 2, y: cy - i.d / 2, width: i.w, height: i.d, transform: `rotate(-45 ${cx} ${cy})` } : { x: i.x, y: P.y - i.y - i.d, width: i.w, height: i.d })} rx={2} />; })}</svg><figcaption><b>{n > 1 ? t(`Stoły ${from}–${from + n - 1}`, `Beds ${from}–${from + n - 1}`) : t(`Stół ${from}`, `Bed ${from}`)}</b>{[...c].slice(0, 6).map(([k, v]) => <span key={k}>{v}× {k}</span>)}{c.size > 6 && <span>{t(`i ${c.size - 6} innych`, `and ${c.size - 6} more`)}</span>}</figcaption></figure>; })}</div></>;
}
const Beds = ({ sol }: { sol: Solution }) => <BedList sol={sol} />;

export const PHASES = (t: (a: string, b: string) => string): Record<string, string> => ({ prepare: t('Przygotowanie', 'Preparation'), plates: t('Płytki', 'Plates'), devices: t('Urządzenia', 'Devices'), bases: t('Podstawy kanałów', 'Channel bases'), cables: t('Kable', 'Cables'), lids: t('Pokrywy', 'Lids'), check: t('Kontrola', 'Final check') });
function Assembly({ sol }: { sol: Solution }) {
  const { t, msg } = useT(), { project: pr, stepId } = useStore(), { set, mark } = useStore.getState(), steps = useMemo(() => instructions(pr, sol, getSystem(pr.system)), [sol, pr.desk, pr.devices, pr.cables]), k = (id: string) => `krok:${id}`, ph = PHASES(t), done = steps.filter(s => pr.progress[k(s.id)]?.mounted).length;
  void buildGrid;
  return <><div className="prog"><span>{t('Kroki', 'Steps')} <b>{done}/{steps.length}</b></span><progress max={steps.length} value={done} /></div><ol className="steps">{steps.map((s, i) => { const on = stepId === s.id, ok = !!pr.progress[k(s.id)]?.mounted; return <li key={s.id} className={`${on ? 'on' : ''}${ok ? ' done' : ''}`}>{(i === 0 || steps[i - 1].phase !== s.phase) && <h3>{ph[s.phase]}</h3>}
    <div className="stephead"><input type="checkbox" aria-label={t(`Krok ${i + 1} gotowy`, `Step ${i + 1} done`)} checked={ok} onChange={e => mark(k(s.id), 'mounted', e.target.checked ? 1 : 0)} /><button aria-expanded={on} onClick={() => set(on ? { stepId: null, sel: null } : { stepId: s.id, sel: s.cables[0] ? { t: 'cable', id: s.cables[0] } : s.ids.length ? { t: 'parts', ids: s.ids } : null })}><span>{i + 1}</span><b>{t(s.title)}</b></button></div>{on && <ul>{s.lines.map((l, n) => <li key={n}>{msg(l)}</li>)}</ul>}</li>; })}</ol></>;
}
