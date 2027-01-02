import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { freshProject, ownGear } from '../data/guide';
import { tr } from '../i18n/lang';
import { useStore, type StepId, type View } from '../state/store';
import { firstTime, useTour } from '../state/tour';
import { Icon } from './icons';
import { calm, out } from './motion';
import { cord, spotFor, type Box } from './tourPlace';

interface Stop { id: string; step: StepId; view?: View; /** what the light falls on */ at: string; title: string; text: ReactNode; /** a hand that shows the gesture, and the place where it does it */ hand?: 'drag' | 'click'; on?: string }
/** The stops lead over the real interface, so whatever is lit can be used right away. */
const stops = (narrow: boolean): Stop[] => [
  { id: 'layout', step: 'layout', view: 'bottom', at: '.stage', title: tr('Your cables have a plan', 'Twoje kable mają już plan'), text: tr('This is the desk seen from below. The dark grid is screwed to the desktop, the white channels hold the cables, and each colour is a different kind of cable.', 'Tak wygląda biurko od spodu. Ciemną siatkę przykręcasz do blatu, białe kanały trzymają kable, a każdy kolor to inny rodzaj kabla.') },
  { id: '3d', step: 'layout', view: '3d', at: '.stage', hand: 'drag', title: tr('Look at it from any side', 'Obejrzyj go z każdej strony'), text: tr('Drag to turn the model. Click a cable or a part to see what it is.', 'Przeciągnij, żeby obrócić model. Kliknij kabel lub część, żeby zobaczyć, co to jest.') },
  { id: 'variants', step: 'layout', view: 'bottom', at: '.compare', title: tr('Pick the layout you like', 'Wybierz układ dla siebie'), text: tr('The app looks for several. Compare how much you would print and how much cable stays in sight. The drawing changes as you click.', 'Aplikacja szuka kilku. Porównaj, ile trzeba wydrukować i ile kabla zostanie na widoku. Rysunek zmienia się po kliknięciu.') },
  { id: 'add', step: 'devices', view: 'top', at: '.pickdev', hand: 'click', on: '.pickdev .kinds button', title: tr('Add your own device', 'Dodaj własne urządzenie'), text: tr('Click something you have. It appears on the desk together with its usual cables. Try it now.', 'Kliknij coś, co masz. Pojawi się na biurku razem z typowymi kablami. Spróbuj od razu.') },
  { id: 'place', step: 'devices', view: 'top', at: '.stage', hand: 'drag', title: tr('Put things where they stand', 'Ustaw rzeczy na swoich miejscach'), text: narrow ? tr('Drag a device to its real place on the desk. Tap it in the list to enter its exact size.', 'Przeciągnij urządzenie tam, gdzie naprawdę stoi. Dotknij go na liście, żeby wpisać dokładne wymiary.') : tr('Drag a device to its real place on the desk. Click it to turn it or enter its exact size. Ctrl+Z undoes anything.', 'Przeciągnij urządzenie tam, gdzie naprawdę stoi. Kliknij je, żeby je obrócić lub wpisać dokładne wymiary. Ctrl+Z cofa każdą zmianę.') },
  { id: 'cables', step: 'cables', view: 'top', at: '.panel .list, .ph-panel .list', title: tr('Check what plugs in where', 'Sprawdź, co do czego podłączasz'), text: tr('Open a device to see its cables. Change where one goes, or enter the length of a cable you already own.', 'Otwórz urządzenie, żeby zobaczyć jego kable. Możesz zmienić, dokąd biegną, albo wpisać długość kabla, który już masz.') },
  { id: 'build', step: 'cables', at: narrow ? '.tabbar' : '.top nav', title: tr('Then print and build', 'A potem drukuj i składaj'), text: tr('Layout routes the cables again after your changes. Print and build gives you the list of parts and the assembly, step by step.', '„Układ” na nowo wyznaczy trasy po Twoich zmianach. „Druk i montaż” da Ci listę części i instrukcję składania krok po kroku.') },
];
const seen = (q: string) => [...document.querySelectorAll<HTMLElement>(q)].find(e => e.getClientRects().length > 0) ?? null;
/** The visible part of an element: a long list is cut to the panel it scrolls in. */
function boxOf(e: HTMLElement | null, pad: number): Box | null {
  if (!e) return null; const r = e.getBoundingClientRect(), p = e.closest('.scrolls, .ph-panel')?.getBoundingClientRect();
  const x = Math.max(r.left - pad, 4), y = Math.max(r.top - pad, (p?.top ?? 0) + 4), x1 = Math.min(r.right + pad, innerWidth - 4), y1 = Math.min(r.bottom + pad, (p?.bottom ?? innerHeight) - 4);
  return x1 - x > 8 && y1 - y > 8 ? { x, y, w: x1 - x, h: y1 - y } : null;
}
const hole = ({ x, y, w, h }: Box, W: number, H: number) => { const r = Math.min(12, w / 2, h / 2); return `path(evenodd,"M0 0H${W}V${H}H0ZM${x + r} ${y}H${x + w - r}A${r} ${r} 0 0 1 ${x + w} ${y + r}V${y + h - r}A${r} ${r} 0 0 1 ${x + w - r} ${y + h}H${x + r}A${r} ${r} 0 0 1 ${x} ${y + h - r}V${y + r}A${r} ${r} 0 0 1 ${x + r} ${y}Z")`; };
const ease = (a: Box, b: Box, k: number): Box => ({ x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k, w: a.w + (b.w - a.w) * k, h: a.h + (b.h - a.h) * k });

/** Waits for the first finished layout and then shows the tour. */
export function TourGate({ goTo, ready, narrow }: { goTo: (s: StepId) => void; /** a finished, current layout is on the screen */ ready: boolean; narrow: boolean }) {
  const { on, wanted, begin } = useTour(), step = useStore(s => s.step), intro = useStore(s => s.intro), warn = useStore(s => s.warn);
  useEffect(() => { if (wanted && step !== 'layout') goTo('layout'); }, [wanted]);
  useEffect(() => {
    if (on || intro || !ready || step !== 'layout' || warn || !(wanted || firstTime())) return;
    // a moment to see the result first
    const h = setTimeout(() => { if (!document.querySelector('dialog[open]')) begin(); }, wanted ? 300 : 1400); return () => clearTimeout(h);
  }, [on, intro, ready, step, warn, wanted]);
  return on ? <Tour goTo={goTo} narrow={narrow} /> : null;
}

function Tour({ goTo, narrow }: { goTo: (s: StepId) => void; narrow: boolean }) {
  const { example, end } = useTour(), now = useStore(s => s.step), gear = useStore(s => ownGear(s.project).length);
  // without 3D or with a single layout there is nothing to show there
  const [skip] = useState(() => [seen('.stage.plain') ? '3d' : '', (useStore.getState().result?.solutions.length ?? 0) < 2 ? 'variants' : '']);
  const all = stops(narrow).filter(s => !skip.includes(s.id)), [i, setI] = useState(0), s = all[i], last = i === all.length - 1;
  const [used, setUsed] = useState(false), had = useRef(gear), added = s.id === 'add' && gear > had.current;
  const veil = useRef<HTMLDivElement>(null), ring = useRef<HTMLDivElement>(null), card = useRef<HTMLDivElement>(null), line = useRef<SVGPathElement>(null), plug = useRef<SVGGElement>(null), hand = useRef<HTMLDivElement>(null), title = useRef<HTMLHeadingElement>(null), since = useRef(0), cur = useRef(s); cur.current = s;

  const enter = (k: number) => {
    const t = all[k], st = useStore.getState(); if (st.step !== t.step) goTo(t.step);
    useStore.getState().set({ sel: null, tool: 'select', msg: null, ...(t.view ? { view: t.view } : {}) }); had.current = ownGear(useStore.getState().project).length; since.current = 0; setUsed(false); setI(k);
  };
  const close = (how: 'finished' | 'skipped') => { const st = useStore.getState(); if (st.step === 'layout' && st.view === '3d') st.set({ view: 'bottom' }); end(how, s.id); };
  const back = () => { close('finished'); goTo('layout'); }, mine = () => { close('finished'); useStore.getState().load(freshProject()); goTo('devices'); };
  const first = useRef(true); useEffect(() => { if (first.current) { first.current = false; enter(0); } }, []);
  // the lit tabs work, and whoever uses one has finished the tour
  useEffect(() => { if (now !== s.step) end(last ? 'finished' : 'skipped', s.id); }, [now]);
  useEffect(() => { const h = setTimeout(() => { seen(s.at)?.scrollIntoView({ block: 'nearest' }); title.current?.focus({ preventScroll: true }); }, 60); return () => clearTimeout(h); }, [i]);

  const keys = useRef((_: KeyboardEvent) => {}); keys.current = e => {
    if (document.querySelector('dialog[open]')) return;
    if (e.key === 'Escape') { e.stopImmediatePropagation(); close('skipped'); return; }
    // arrows turn the pages only from the card: elsewhere they move a value or a choice
    if (!card.current?.contains(document.activeElement)) return;
    if (e.key === 'ArrowRight' && !last) enter(i + 1); else if (e.key === 'ArrowLeft' && i) enter(i - 1); else if (e.key === 'Delete' || e.key === 'Backspace') e.stopImmediatePropagation();
  };
  useEffect(() => { const f = (e: KeyboardEvent) => keys.current(e); addEventListener('keydown', f, true); return () => removeEventListener('keydown', f, true); }, []);
  // Everything follows the real place of the lit element in every frame, because panels slide, lists grow and the window changes its size.
  useLayoutEffect(() => {
    let id = 0, then = 0, light: Box | null = null, pos: { x: number; y: number } | null = null, shape = '';
    const frame = (t: number) => {
      id = requestAnimationFrame(frame); const c = card.current, v = veil.current; if (!c || !v) return;
      const dt = Math.min(34, then ? t - then : 16), still = calm(), k = still ? 1 : 1 - Math.exp(-dt / 105), W = innerWidth, H = innerHeight; then = t; since.current += dt;
      const el = seen(cur.current.at), to = boxOf(el, el?.matches('.stage') ? -6 : 10), size = { w: c.offsetWidth, h: c.offsetHeight }, spot = spotFor(to, size, W, H, narrow);
      // the light comes in from the edges of the window
      light = light ? ease(light, to ?? { x: W / 2, y: H / 2, w: 0, h: 0 }, k) : still && to ? to : { x: 0, y: 0, w: W, h: H };
      pos = pos ? { x: pos.x + (spot.x - pos.x) * k, y: pos.y + (spot.y - pos.y) * k } : { x: spot.x, y: spot.y + (still ? 0 : 24) };
      const wire = to && cord(light, { ...pos, ...size }, spot.side), p = still ? 1 : out(Math.max(0, Math.min(1, (since.current - 260) / 620)));
      const q = [light.x, light.y, light.w, light.h, pos.x, pos.y].map(n => n.toFixed(1)).join() + p + W + H + (wire?.d ?? ''); if (q !== shape) {
        shape = q; v.style.clipPath = hole(light, W, H); c.style.transform = `translate(${pos.x}px, ${pos.y}px)`;
        Object.assign(ring.current!.style, { transform: `translate(${light.x}px, ${light.y}px)`, width: `${light.w}px`, height: `${light.h}px` });
        line.current!.setAttribute('d', wire?.d ?? ''); line.current!.style.strokeDashoffset = String(1 - p);
        plug.current!.style.opacity = wire ? String(Math.max(0, p * 5 - 4)) : '0'; if (wire) plug.current!.setAttribute('transform', `translate(${wire.x} ${wire.y}) rotate(${wire.turn}) translate(${(p - 1) * 60} 0)`);
      }
      if (hand.current) { const b = boxOf(cur.current.on ? seen(cur.current.on) : el, 0); hand.current.style.transform = b ? `translate(${b.x + b.w / 2}px, ${b.y + b.h / 2}px)` : 'translate(-200px, 0)'; }
    };
    frame(performance.now()); return () => cancelAnimationFrame(id);
  }, [narrow]);
  useEffect(() => { const f = (e: PointerEvent) => { if (!card.current?.contains(e.target as Node)) setUsed(true); }; addEventListener('pointerdown', f, true); return () => removeEventListener('pointerdown', f, true); }, []);

  return <div className="tour">
    <div ref={veil} className="tour-veil" /><div ref={ring} className="tour-ring" />
    <svg className="tour-cord" aria-hidden="true"><path ref={line} pathLength={1} /><g ref={plug}><path className="pins" d="M6 -4H14M6 4H14" /><path d="M-7 -8H0A8 8 0 0 1 0 8H-7A1.5 1.5 0 0 1 -8.5 6.5V-6.5A1.5 1.5 0 0 1 -7 -8Z" /></g></svg>
    {s.hand && !used && <div ref={hand} className="tour-hand" key={s.id} aria-hidden="true"><div className={s.hand}><i /><svg viewBox="0 0 24 24" width="30" height="30"><path d="M5 3l14 8.5-6.2 1.6L9.6 19z" /></svg></div></div>}
    <div ref={card} className="tour-card" role="dialog" aria-labelledby="tour-title" aria-describedby="tour-text">
      <div className="tour-top"><div className="tour-way" role="img" aria-label={tr(`Step ${i + 1} of ${all.length}`, `Krok ${i + 1} z ${all.length}`)} style={{ '--p': i / (all.length - 1) } as React.CSSProperties}><b />{all.map((a, n) => <i key={a.id} className={n < i ? 'ok' : n === i ? 'now' : ''} />)}</div>
        <button className="icon" aria-label={tr('Close the tour', 'Zamknij samouczek')} onClick={() => close('skipped')}><Icon n="close" /></button></div>
      <div className="tour-body" key={`${s.id}${added}`}><h2 id="tour-title" ref={title} tabIndex={-1}>{added && <Icon n="ok" size={22} />}{added ? tr('Added, cables included', 'Dodane razem z kablami') : s.title}</h2>
        <p id="tour-text" role={added ? 'status' : undefined}>{added ? tr('Add more if you like, or go on and put it in its place.', 'Możesz dodać kolejne albo przejść dalej i ustawić je na miejscu.') : s.text}</p></div>
      <div className="tour-foot">{last && example ? <><button className="second" onClick={back}>{tr('Back to layout', 'Do układu')}</button><button className="primary" onClick={mine}>{tr('Plan my desk', 'Zaplanuj moje biurko')}</button></>
        : <>{i > 0 ? <button className="second" onClick={() => enter(i - 1)}>{tr('Back', 'Wstecz')}</button> : <button className="quiet" onClick={() => close('skipped')}>{tr('Skip the tour', 'Pomiń samouczek')}</button>}{last ? <button className="primary" onClick={back}>{tr('Show my layout', 'Pokaż mój układ')}</button> : <button className="primary" onClick={() => enter(i + 1)}>{i ? tr('Next', 'Dalej') : tr('Show me around', 'Oprowadź mnie')}</button>}</>}</div>
    </div>
  </div>;
}
