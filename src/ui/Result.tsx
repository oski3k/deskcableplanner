import { useEffect, useMemo, useRef, useState } from 'react';
import { placedNow } from '../engine/devices';
import { instructions, type Step } from '../engine/instructions';
import { shopLength, shortage } from '../engine/lengths';
import { printBeds } from '../engine/printbeds';
import type { BomRow, Issue, Solution } from '../engine/types';
import { useSolution, useStale, useStore, withGrid, type View } from '../state/store';
import { getSystem } from '../systems';
import type { SystemPack } from '../systems/types';
import { More } from './fields';
import { plural, useT } from './i18n';
import { Icon } from './icons';
import { Reveal } from './motion';
import { AutoPlace, isBrick, PlaceBox, placeInfo } from './Place';
import { Fact, Head, Issues, Item } from './Steps';
import { BundleBox, ChannelChoice } from './Wire';

type Tx = (a: string, b: string) => string;
export const SECTIONS = (t: Tx): [BomRow['group'][], string][] => [[['straight', 'joints'], t('Kanały', 'Channels')], [['spools'], t('Szpule na nadmiar kabla', 'Spools for spare cable')], [['holders', 'mounts', 'buy'], t('Uchwyty i mocowanie', 'Holders and fixings')], [['plates'], t('Płytki', 'Plates')]];
export const kg = (g: number) => (g >= 1000 ? `${(g / 1000).toFixed(2).replace('.', useStore.getState().lang === 'pl' ? ',' : '.')} kg` : `${Math.round(g)} g`);
/** Ta część rozmiaru, której nie ma jeszcze w nazwie. */
export const rest = (r: BomRow, name: string) => r.info.size.split(' ').filter(q => q !== 'MU' && !name.replace(/ /g, '').includes(q)).join(' ').replace(/\./g, useStore.getState().lang === 'pl' ? ',' : '.');
export function Thumb({ row, pack }: { row: BomRow; pack: SystemPack }) {
  const [src, setSrc] = useState<string | null>(null);
  useEffect(() => { let on = true; void import('../three/thumbs').then(m => m.thumb(row, pack)).then(u => { if (on) setSrc(u); }); return () => { on = false; }; }, [row.key, pack]);
  return <span className="thumb">{src && <img src={src} alt="" />}</span>;
}
const uniq = (l: Issue[]) => l.filter((a, i) => l.findIndex(b => b.code === a.code && b.text.pl === a.text.pl) === i).sort((a, b) => ['error', 'warn', 'info'].indexOf(a.level) - ['error', 'warn', 'info'].indexOf(b.level));

/** Stan przed układem: trwa liczenie, brak wyniku albo wynik sprzed zmian. Zwraca null, gdy układ jest gotowy. */
function Waiting({ title }: { title: string }) {
  const { t } = useT(), { running, progress, result, project: pr } = useStore(), { cancel } = useStore.getState();
  if (running) return <><Head title={t('Układam kable', 'Routing cables')}>{t(`Szukam najlepszych tras. Kable: ${pr.cables.length}.`, `Looking for the best routes. Cables: ${pr.cables.length}.`)}</Head><div className="calc"><output>{Math.round(progress * 100)}%</output><div className="bar" role="progressbar" aria-label={t('Postęp układania', 'Routing progress')} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(progress * 100)}><i style={{ transform: `scaleX(${progress})` }} /></div><button className="second" onClick={cancel}>{t('Przerwij', 'Stop')}</button></div></>;
  return <Head title={title}>{!pr.cables.length ? t('Nie ma jeszcze żadnego kabla do ułożenia. Dodaj go w kroku Kable.', 'There are no cables to route yet. Add one in the Cables step.') : !result ? t('Wszystko gotowe do ułożenia kabli.', 'Everything is ready to route the cables.') : t('Projekt się zmienił, więc poprzedni układ i lista części są nieaktualne.', 'The project has changed, so the previous layout and part list are out of date.')}</Head>;
}

function Variants() {
  const { t } = useT(), { result, variant, project: pr } = useStore(), lean = pr.rules.minimalGrid, set = useStore(s => s.set), list = result!.solutions;
  return <div className="variants" role="radiogroup" aria-label={t('Warianty', 'Variants')}>{list.map((s, i) => <button key={s.id} role="radio" aria-checked={i === variant} onClick={() => set({ variant: i, sel: null, stepId: null })}><i aria-hidden="true" /><span>{t(s.title)}</span><b>{kg(withGrid(s, lean).metrics.filament)}</b></button>)}</div>;
}
/** Zostawia płytki tylko pod kanałami, uchwytami i szpulami. Trasy się nie zmieniają, więc wynik widać od razu, a pełną siatkę da się przywrócić. */
function Simplify({ sol }: { sol: Solution }) {
  const { t, lang } = useT(), { edit, set } = useStore.getState(), both = useStore(s => s.result?.solutions[s.variant]), full = both?.lean ? both.twin : both, lean = both?.lean ? both : both?.twin, less = full && lean ? full.metrics.filament - lean.metrics.filament : 0;
  if (!full || !lean || (!sol.lean && less < 1)) return null;
  const put = (v: boolean) => { edit(p => ({ ...p, rules: { ...p.rules, minimalGrid: v } })); set({ sel: null, stepId: null, ...(useStore.getState().view === 'top' ? { view: 'bottom' as const } : {}) }); };
  if (sol.lean) return <p className="note">{t('Siatka jest tylko tam, gdzie coś trzyma.', 'The grid is only where it holds something.')} <button className="link" onClick={() => put(false)}>{t('Przywróć całą siatkę', 'Restore the full grid')}</button></p>;
  return <div className="simplify"><button className="second" onClick={() => put(true)}>{t('Uprość siatkę', 'Simplify the grid')}</button><p className="note">{lang === 'pl' ? `Usuwa płytki, które nic nie trzymają. Około ${kg(less)} filamentu mniej.` : `Removes plates that hold nothing. About ${kg(less)} less filament.`}</p></div>;
}
/** Kabla idącego po blacie nie widać od spodu, a kabla w kanale z góry. */
const seen = (r: Solution['routes'][number]): { view?: View } => { const { view, project: p } = useStore.getState(); if (view === '3d') return {}; const over = r.direct && r.why !== 'near' && r.startFree.some(q => q[2] > p.desk.thickness); return over ? { view: 'top' } : r.nodes.length ? { view: 'bottom' } : {}; };
export function CableList({ sol }: { sol: Solution }) {
  const { t, len, metres } = useT(), { project: pr, sel } = useStore(), { set, addLock, clearLocks, solve } = useStore.getState();
  return <ul className="list" aria-label={t('Kable', 'Cables')}>{pr.cables.map(c => {
    const r = sol.routes.find(q => q.id === c.id), f = sol.failed.find(q => q.cable === c.id), on = sel?.t === 'cable' && sel.id === c.id, locked = pr.locks.some(l => l.cables.includes(c.id)), k = r ? shortage(c, r.length, pr.rules.slack) : 0;
    const lock = () => { if (locked) clearLocks(c.id); else addLock({ kind: 'cable', cables: [c.id], cells: r!.nodes, w: sol.width }); solve(); set({ sel: { t: 'cable', id: c.id } }); };
    return <Item key={c.id} dash={c.color} name={c.name} bad={!!f || k === 2} info={f ? t('brak drogi', 'no route') : k === 2 ? t(`brakuje ${len(r!.needed - c.owned!)}`, `${len(r!.needed - c.owned!)} short`) : k ? t('na styk', 'only just') : c.owned === null ? t(`kup ${metres(shopLength(r!.needed))}`, `buy ${metres(shopLength(r!.needed))}`) : metres(c.owned)} on={on} pick={() => set({ sel: on ? null : { t: 'cable', id: c.id }, ...(!on && r ? seen(r) : {}) })}>
      {f && <Issues list={[f.issue]} />}{r && <dl className="facts"><Fact k={t('Potrzeba z zapasem', 'Needed with slack')} v={len(r.needed)} />{c.owned === null ? <Fact k={t('Kup co najmniej', 'Buy at least')} v={metres(shopLength(r.needed))} /> : <Fact k={t('Masz', 'You have')} v={metres(c.owned)} />}{r.coil && <Fact k={r.coil.spools.length ? t(`${r.coil.spools.length > 1 ? 'Na szpulach' : 'Na szpuli'} ${r.coil.spools.map(q => q.id).join(', ')}`, `On ${r.coil.spools.length > 1 ? 'spools' : 'spool'} ${r.coil.spools.map(q => q.id).join(', ')}`) : t('Do zwinięcia', 'To coil up')} v={len(r.coil.spare - r.coil.left)} />}{r.direct ? <Fact k={t('Droga', 'Route')} v={r.why === 'near' ? t('wprost, bez kanału', 'direct, no channel') : t('poza kanałami', 'outside the channels')} /> : <><Fact k={t('W kanale', 'In channels')} v={len(r.channelLength)} /><Fact k={t('Zakręty', 'Bends')} v={r.bends} /></>}</dl>}
      {r && r.nodes.length > 0 && <button className="quiet strong" onClick={lock}>{locked ? t('Odblokuj trasę', 'Unlock route') : t('Zablokuj tę trasę', 'Lock this route')}</button>}
    </Item>; })}</ul>;
}

/** Sprzęt pod blatem i to, kto wybiera jego miejsce. */
export function UnderList({ sol }: { sol: Solution }) {
  const { t } = useT(), { project: pr, sel } = useStore(), set = useStore(s => s.set), l = pr.devices.filter(d => d.zone === 'under' && placedNow(d, sol)); if (!l.length) return null;
  return <section><h2>{t('Sprzęt pod blatem', 'Devices under the desk')}</h2><ul className="list">{l.map(d => { const on = sel?.t === 'device' && sel.id === d.id; return <Item key={d.id} name={d.name} info={placeInfo(d, t)} on={on} pick={() => set({ sel: on ? null : { t: 'device', id: d.id }, ...(on ? {} : { view: 'bottom' as const }) })}><AutoPlace d={d} /><PlaceBox d={d} />{isBrick(d) && <button className="quiet strong" onClick={() => set({ step: 'devices', view: 'bottom', sel: { t: 'device', id: d.id } })}>{t('Podaj długości kabli', 'Enter the cable lengths')}</button>}</Item>; })}</ul><p className="note">{t('Coś ma być gdzie indziej? Wybierz rejon albo przeciągnij to na rysunku.', 'Want something elsewhere? Choose an area or drag it on the drawing.')}</p></section>;
}

export function LayoutPanel({ narrow = false }: { narrow?: boolean }) {
  const { t, lang } = useT(), { running, result, project: pr, sel } = useStore(), sol = useSolution(), stale = useStale(), { set, clearLocks, solve } = useStore.getState(), [more, setMore] = useState(false), [place, setPlace] = useState(false), [cables, setCables] = useState(false);
  // sprzęt pod blatem lub kabel wskazany na rysunku otwiera swoją listę
  useEffect(() => { if (sel?.t === 'device') setPlace(true); if (sel?.t === 'cable') setCables(true); }, [sel]);
  if (running || !result || stale) return <Waiting title={t('Układ', 'Layout')} />;
  if (!sol) return <><Head title={t('Nie znalazłem układu', 'No layout found')} /><Issues list={result.issues} /></>;
  const m = sol.metrics, issues = uniq([...sol.failed.map(f => f.issue), ...sol.issues]), infos = issues.filter(i => i.level === 'info'), n = sol.routes.length, part = sel?.t === 'parts' ? sol.bom.find(r => (sel.key ? r.key === sel.key : sel.ids.some(i => r.ids.includes(i)))) : null;
  const said = sol.ok ? (lang === 'pl' ? (n === 1 ? 'Kabel ma swoją drogę.' : `Wszystkie ${n} ${n % 10 >= 2 && n % 10 <= 4 && (n % 100 < 12 || n % 100 > 14) ? 'kable mają' : 'kabli ma'} swoją drogę.`) : n === 1 ? 'The cable has a route.' : `All ${n} cables have a route.`) : sol.failed.length ? t(`Kable bez drogi: ${sol.failed.length} z ${pr.cables.length}.`, `Cables without a route: ${sol.failed.length} of ${pr.cables.length}.`) : t('Układ wymaga poprawek opisanych niżej.', 'This layout needs the fixes described below.');
  const shown = part && <div className="picked"><b>{t(part.info.name)}</b><span>{sel?.t === 'parts' && sel.ids.length === 1 ? sel.ids[0] : `${part.qty}×`}</span><button className="link" onClick={() => set({ step: 'parts', sel: { t: 'parts', ids: part.ids, key: part.key } })}>{t('Zobacz na liście części', 'See in the part list')}</button></div>;
  const list = <More title={t('Kable i długości', 'Cables and lengths') + ` (${pr.cables.length})`} on={cables} toggle={setCables}><CableList sol={sol} /></More>;
  const change = <More title={t('Zmień układ', 'Change the layout')} on={place} toggle={setPlace}><section><span className="lab">{t('Warianty i ilość filamentu', 'Variants and filament')}</span><Variants /></section><UnderList sol={sol} /><ChannelChoice short /><BundleBox short /></More>;
  const notes = (l: Issue[]) => l.length > 0 && <More title={t('Uwagi', 'Notes') + ` (${l.length})`}><Issues list={l} /></More>;
  if (narrow) return <div className="phone-sum"><div className="ps-t"><div><h1>{t('Najlepszy znaleziony układ', 'Best layout found')}</h1><p>{lang === 'pl' ? plural(m.parts, 'część', 'części', 'części') : `${m.parts} parts`}, {kg(m.filament)}</p></div><button className="second" aria-expanded={more} onClick={() => setMore(!more)}>{more ? t('Zwiń', 'Less') : t('Szczegóły', 'Details')}</button></div><Issues list={issues.filter(i => i.level === 'error')} /><Simplify sol={sol} />{shown}<Reveal open={more}><p className="note">{said}</p><Issues list={issues.filter(i => i.level === 'warn')} /><div className="mores">{list}{change}{notes(infos)}</div></Reveal></div>;
  return <>
    <Head title={t('Najlepszy znaleziony układ', 'Best layout found')}>{said} {lang === 'pl' ? `Do druku: ${plural(m.parts, 'część', 'części', 'części')}, około ${kg(m.filament)} filamentu.` : `To print: ${m.parts} parts, about ${kg(m.filament)} of filament.`}</Head>
    <Issues list={issues.filter(i => i.level === 'error')} />
    {shown}<Issues list={issues.filter(i => i.level === 'warn')} />
    {pr.locks.length > 0 && <p className="note">{t(`Zablokowane fragmenty: ${pr.locks.length}.`, `Locked sections: ${pr.locks.length}.`)} <button className="link" onClick={() => { clearLocks(); solve(); }}>{t('Odblokuj i ułóż od nowa', 'Unlock and route again')}</button></p>}
    <Simplify sol={sol} />
    <div className="mores">{list}{change}
      {notes(infos)}</div>
  </>;
}

function Count({ label, n, of, set }: { label: string; n: number; of: number; set: (n: number) => void }) {
  const { t } = useT();
  return <div className="count"><label className="check"><input type="checkbox" checked={n >= of} ref={e => { if (e) e.indeterminate = n > 0 && n < of; }} onChange={() => set(n >= of ? 0 : of)} /><span>{label}</span></label>{of > 1 && <span className="stepper"><button aria-label={t(`${label}: mniej`, `${label}: fewer`)} disabled={n <= 0} onClick={() => set(n - 1)}><Icon n="minus" size={14} /></button><output>{Math.min(n, of)}/{of}</output><button aria-label={t(`${label}: więcej`, `${label}: more`)} disabled={n >= of} onClick={() => set(n + 1)}><Icon n="plus" size={14} /></button></span>}</div>;
}
const span = (r: BomRow) => { const p = r.thumb.plate, c = r.thumb.channel; return p ? p.nx * p.ny : c ? (c.len ?? 0.5) : 0; };
export const inOrder = (l: BomRow[]) => [...l].sort((a, b) => span(b) - span(a));
export function PartsPage() {
  const { t, lang } = useT(), { project: pr, sel, running } = useStore(), sol = useSolution(), stale = useStale(), { set, mark } = useStore.getState(), pack = getSystem(pr.system);
  const cur = sel?.t === 'parts' ? sel.key ?? sol?.bom.find(r => sel.ids.some(i => r.ids.includes(i)))?.key ?? null : null;
  if (running || !sol || stale) return <div className="page wait"><Waiting title={t('Części', 'Parts')} /></div>;
  const qty = (f: (r: BomRow) => boolean) => sol.bom.filter(f).reduce((a, r) => a + r.qty, 0), prints = qty(r => r.group !== 'buy' && r.group !== 'mounts'), snaps = qty(r => r.group === 'mounts'), screws = qty(r => !!r.thumb.screw), own = sol.bom.filter(r => r.group !== 'buy'), total = own.reduce((a, r) => a + r.qty, 0), done = own.reduce((a, r) => a + Math.min(r.qty, pr.progress[r.key]?.printed ?? 0), 0);
  return <div className="page">
    <Head title={lang === 'pl' ? `${plural(prints, 'wydruk', 'wydruki', 'wydruków')}, ${plural(snaps, 'łącznik', 'łączniki', 'łączników')}, ${plural(screws, 'wkręt', 'wkręty', 'wkrętów')}` : `${prints} prints, ${snaps} connectors, ${screws} screws`}>{t(`Około ${kg(sol.metrics.filament)} filamentu. Kliknij część, żeby zobaczyć ustawienia i gdzie ją znaleźć.`, `About ${kg(sol.metrics.filament)} of filament. Click a part for its settings and where to find it.`)}{done > 0 && ` ${t(`Wydrukowane: ${done} z ${total}.`, `Printed: ${done} of ${total}.`)}`}</Head>
    {SECTIONS(t).map(([gs, name]) => { const l = inOrder(sol.bom.filter(r => gs.includes(r.group))); if (!l.length) return null; return <section key={name}><h2>{name}{!gs.includes('mounts') && <span>{l.reduce((a, r) => a + r.qty, 0)} {gs.includes('spools') ? t('szt.', 'pcs') : t('szt., jedna skala', 'pcs, same scale')}</span>}</h2><ul className="tiles">{l.flatMap(r => { const i = r.info, nm = t(i.name), p = pr.progress[r.key] ?? { printed: 0, mounted: 0 }, on = cur === r.key, buy = r.group === 'buy', sub = [rest(r, nm), buy ? t('do kupienia', 'to buy') : kg(r.mass * r.qty)].filter(Boolean).join(', ');
      return [<li key={r.key} className={`tile${on ? ' on' : ''}`}><button aria-expanded={on} onClick={() => set({ sel: on ? null : { t: 'parts', ids: r.ids, key: r.key } })}><Thumb row={r} pack={pack} /><b className="qty">{p.printed >= r.qty && <Icon n="ok" size={16} />}{r.qty}×</b><span className="nm">{nm}</span><span className="sub">{sub}</span></button></li>,
        on && <li key={`${r.key}+`} className="detail"><div className="d-l"><h3>{nm}</h3>{r.ids.length > 0 && <p className="mono">{[...new Set(r.ids)].join(', ')}</p>}<Count label={buy ? t('Kupione', 'Bought') : t('Wydrukowane', 'Printed')} n={p.printed} of={r.qty} set={n => mark(r.key, 'printed', n)} /><Count label={t('Zamontowane', 'Mounted')} n={p.mounted} of={r.qty} set={n => mark(r.key, 'mounted', n)} /><button className="quiet strong" onClick={() => set({ step: 'layout', view: 'bottom' })}>{t('Pokaż na rysunku', 'Show on the drawing')}</button></div>
          {i.settings.length > 0 && <div><h4>{t('Ustawienia w generatorze', 'Generator settings')}</h4><dl className="facts mono-k">{i.settings.map(([a, b]) => <Fact key={a} k={a} v={b} />)}</dl></div>}
          <div className="d-r"><h4>{t('Gdzie znaleźć', 'Where to find it')}</h4><p>{t(i.where)}</p><h4>{buy ? t('Wskazówka', 'Tip') : t('Druk', 'Printing')}</h4><p>{t(i.print)}</p>{i.author && <><h4>{t('Autor i licencja', 'Author and licence')}</h4><p>{i.author}. {i.licence}.</p></>}{r.mass > 0 && <><h4>{t('Masa jednej sztuki', 'Mass of one')}</h4><p>{t('około', 'about')} {r.mass < 10 ? r.mass.toFixed(1).replace('.', lang === 'pl' ? ',' : '.') : Math.round(r.mass)} g</p></>}<h4>{t('Pewność wymiarów', 'Dimension certainty')}</h4><p>{i.certainty === 'measured' ? t('Zmierzone.', 'Measured.') : i.certainty === 'documented' ? t('Z dokumentacji lub kodu źródłowego, niesprawdzone na wydruku.', 'From documentation or source code, not checked on a print.') : t('Założone.', 'Assumed.')}</p></div></li>]; })}</ul></section>; })}
    <section><h2>{t('Stoły drukarki', 'Print beds')}</h2><BedList sol={sol} /></section>
    <p className="legal">{t('Nieoficjalne narzędzie, niezwiązane z MultiBuild.', 'Unofficial tool, not affiliated with MultiBuild.')}</p>
  </div>;
}

export function BedList({ sol, plain }: { sol: Solution; plain?: boolean }) {
  const { t, len, lang } = useT(), pr = useStore(s => s.project), sel = useStore(s => s.sel), set = useStore(s => s.set), P = pr.printer, beds = useMemo(() => printBeds(sol.bom, P), [sol, P]), cur = !plain && sel?.t === 'parts' ? sel.key ?? null : null;
  const same: { b: (typeof beds)[number]; n: number; from: number }[] = []; beds.forEach((b, i) => { const k = JSON.stringify(b), l = same[same.length - 1]; if (l && JSON.stringify(l.b) === k) l.n++; else same.push({ b, n: 1, from: i + 1 }); });
  return <><p className="note">{lang === 'pl' ? `${plural(beds.length, 'stół', 'stoły', 'stołów')} po ${len(P.x)} × ${len(P.y)}. To propozycja, slicer może ułożyć części inaczej.` : `${beds.length} beds of ${len(P.x)} × ${len(P.y)}. This is a suggestion; your slicer may arrange them differently.`}</p>
    <div className="beds">{same.map(({ b, n, from }) => { const c = new Map<string, number>(); b.items.forEach(i => { const k = `${t(i.name)}${i.label.pl === 'Element' ? '' : `, ${t(i.label).toLowerCase()}`}`; c.set(k, (c.get(k) ?? 0) + 1); }); return <figure key={from}><svg viewBox={`0 0 ${P.x} ${P.y}`} role="img" aria-label={t(`Stół ${from}`, `Bed ${from}`)}><rect className="bed" width={P.x} height={P.y} />{b.items.map((i, k) => { const cx = P.x / 2, cy = P.y / 2; return <rect key={k} className={`it${/^P/.test(i.key) ? ' black' : ''}${cur === i.key ? ' on' : ''}`} onClick={() => { const r = sol.bom.find(q => q.key === i.key)!; set({ sel: { t: 'parts', ids: r.ids, key: r.key } }); }} {...(b.diagonal ? { x: cx - i.w / 2, y: cy - i.d / 2, width: i.w, height: i.d, transform: `rotate(-45 ${cx} ${cy})` } : { x: i.x, y: P.y - i.y - i.d, width: i.w, height: i.d })} rx={2} />; })}</svg><figcaption><b>{n > 1 ? t(`Stoły ${from}–${from + n - 1}`, `Beds ${from}–${from + n - 1}`) : t(`Stół ${from}`, `Bed ${from}`)}</b>{[...c].slice(0, 5).map(([k, v]) => <span key={k}>{v}× {k}</span>)}{c.size > 5 && <span>{t(`i ${c.size - 5} innych`, `and ${c.size - 5} more`)}</span>}</figcaption></figure>; })}</div></>;
}

export const PHASES = (t: Tx): Record<Step['phase'], string> => ({ prepare: t('Przygotowanie', 'Preparation'), plates: t('Płytki', 'Plates'), devices: t('Urządzenia', 'Devices'), bases: t('Podstawy kanałów', 'Channel bases'), cables: t('Kable', 'Cables'), lids: t('Pokrywy', 'Lids'), hide: t('Zapas i zejścia', 'Spare cable and drops'), check: t('Kontrola', 'Final check') });
/** Części potrzebne w jednym kroku: numery z kroku plus łączniki i wkręty, które do nich należą. */
export function needed(s: Step, sol: Solution): { r: BomRow; n: number }[] {
  if (s.phase === 'cables' || s.phase === 'lids') return []; const has = new Set(s.ids), out: { r: BomRow; n: number }[] = [];
  const screws = sol.plates.filter(p => has.has(p.id)).reduce((a, p) => a + p.screws.length, 0), snaps = [...sol.channels, ...sol.holders, ...sol.spools].filter(c => has.has(c.id)).reduce((a, c) => a + c.snaps.length, 0);
  for (const r of sol.bom) { const n = r.key === 'screw' ? screws : r.key === 'snap' ? snaps : r.ids.filter(i => has.has(i)).length; if (n) out.push({ r, n }); }
  return out.sort((a, b) => Number(a.r.ids.length === 0) - Number(b.r.ids.length === 0) || span(b.r) - span(a.r));
}
const label = (r: BomRow) => { const p = r.thumb.plate, c = r.thumb.channel, l = useStore.getState().lang; return p ? `${p.nx}×${p.ny}` : c ? r.info.size.replace(/ H\d+$/, '') : r.thumb.spool ? (l === 'pl' ? 'szpula' : 'spool') + ` ${r.info.size}` : r.thumb.snap ? (l === 'pl' ? 'łącznik' : 'connector') : r.thumb.screw ? (l === 'pl' ? 'wkręt' : 'screw') + ` ${r.info.size}` : r.thumb.drop ? r.info.name[l] : (l === 'pl' ? 'uchwyt' : 'holder'); };
export const Needs = ({ s, sol, pack }: { s: Step; sol: Solution; pack: SystemPack }) => { const { t } = useT(), l = needed(s, sol); return l.length ? <ul className="needs" aria-label={t('Potrzebne części', 'Parts needed')}>{l.map(({ r, n }) => <li key={r.key}><Thumb row={r} pack={pack} /><span><b>{n}×</b> {label(r)}</span></li>)}</ul> : null; };
export function useAssembly() {
  const { project: pr, stepId } = useStore(), sol = useSolution(), { set, mark } = useStore.getState(), steps = useMemo(() => (sol ? instructions(pr, sol, getSystem(pr.system)) : []), [sol, pr.desk, pr.devices, pr.cables]), key = (id: string) => `krok:${id}`, ok = (s: Step) => !!pr.progress[key(s.id)]?.mounted, n = Math.max(0, steps.findIndex(s => s.id === stepId));
  const go = (i: number) => { const s = steps[i]; if (s) set({ stepId: s.id, sel: null, ...(useStore.getState().view === 'top' ? { view: 'bottom' as const } : {}) }); };
  return { pr, sol, steps, ok, n, go, done: () => { mark(key(steps[n].id), 'mounted', 1); go(n + 1); }, undo: (s: Step) => mark(key(s.id), 'mounted', ok(s) ? 0 : 1) };
}
export const Segments = () => { const { t } = useT(), { steps, ok, n, go } = useAssembly(); return <div className="segs" role="group" aria-label={t('Kroki montażu', 'Assembly steps')}>{steps.map((s, i) => <button key={s.id} className={ok(s) || i < n ? 'ok' : ''} aria-current={i === n ? 'step' : undefined} aria-label={t(`Krok ${i + 1}: `, `Step ${i + 1}: `) + t(s.title.pl, s.title.en)} title={`${i + 1}. ${t(s.title.pl, s.title.en)}`} onClick={() => go(i)} />)}</div>; };
export function AssemblyPanel({ part }: { part?: 'top' | 'text' | 'nav' }) {
  const { t, msg } = useT(), { pr, sol, steps, ok, n, go, done, undo } = useAssembly(), { running } = useStore(), stale = useStale(), s = steps[n], all = part === undefined, ph = PHASES(t), pack = getSystem(pr.system), [list, setList] = useState(false);
  // Po powrocie zaczynamy od pierwszego nieskończonego kroku.
  useEffect(() => { if (!useStore.getState().stepId && steps.length) { const i = steps.findIndex(x => !ok(x)); go(i < 0 ? steps.length - 1 : i); } }, [steps]);
  // następny krok zaczyna się od tytułu, także gdy przycisk był niżej niż ekran
  const box = useRef<HTMLDivElement>(null); useEffect(() => { const el = box.current?.closest('.scrolls'); if (el) el.scrollTop = 0; }, [s?.id]);
  if (running || !sol || stale || !s) return part && part !== 'text' ? null : <Waiting title={t('Montaż', 'Assembly')} />;
  const finished = steps.every(ok), nav = <div className="step-nav"><button className="second" disabled={n === 0} onClick={() => go(n - 1)}>{t('Wstecz', 'Back')}</button>{!(finished && n === steps.length - 1) && <button className="primary" onClick={done}>{n === steps.length - 1 ? t('Zakończ', 'Finish') : t('Zrobione', 'Done')}</button>}</div>;
  return <>
    {(all || part === 'top') && <><div className="step-top"><span className="mono">{t(`Krok ${n + 1} z ${steps.length}`, `Step ${n + 1} of ${steps.length}`)}</span><Segments /></div><h1 className="step-h" key={s.id}>{t(s.title.pl, s.title.en)}</h1></>}
    {(all || part === 'text') && <div className="step-b" key={`b${s.id}`} ref={box}><Needs s={s} sol={sol} pack={pack} />{s.lines.map((l, i) => <p key={i}>{msg(l)}</p>)}{finished && n === steps.length - 1 && <p className="fin"><Icon n="ok" size={18} />{t('Wszystkie kroki gotowe.', 'All steps done.')}</p>}</div>}
    {(all || part === 'nav') && nav}
    {all && <div className="more-steps"><button className="quiet" aria-expanded={list} onClick={() => setList(!list)}>{list ? t('Ukryj listę kroków', 'Hide the step list') : t('Wszystkie kroki', 'All steps')}</button><Reveal open={list}><ol className="steps">{steps.map((x, i) => <li key={x.id} value={i + 1}>{(i === 0 || steps[i - 1].phase !== x.phase) && <h3>{ph[x.phase]}</h3>}<div className={i === n ? 'on' : ''}><input type="checkbox" aria-label={t(`Krok ${i + 1} gotowy`, `Step ${i + 1} done`)} checked={ok(x)} onChange={() => undo(x)} /><button onClick={() => go(i)}><span className="mono">{i + 1}</span>{t(x.title.pl, x.title.en)}</button></div></li>)}</ol></Reveal></div>}
  </>;
}
