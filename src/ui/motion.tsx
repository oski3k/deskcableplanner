import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';

/** Jedna krzywa i trzy czasy dla całej aplikacji. Te same wartości są w styles.css (--ease, --t1, --t2, --t3). */
export const EASE = 'cubic-bezier(.2, 0, 0, 1)';
export const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches || document.hidden;
export const out = (k: number) => 1 - (1 - k) ** 4;
export const inOut = (k: number) => (k < 0.5 ? 4 * k ** 3 : 1 - (2 - 2 * k) ** 3 / 2);
/** Animacja poza CSS (kadr rysunku, kamera 3D). Zwraca funkcję, która ją przerywa. */
export function tween(ms: number, step: (k: number) => void, done?: () => void): () => void {
  if (calm()) { step(1); done?.(); return () => {}; }
  // Długa klatka (np. kompilacja shaderów) wstrzymuje ruch, zamiast przeskakiwać go w połowie.
  let id = 0, last = 0, sum = 0;
  const f = (now: number) => { if (last) sum += Math.min(34, now - last); last = now; const k = Math.min(1, sum / ms); step(k); if (k < 1) id = requestAnimationFrame(f); else done?.(); };
  id = requestAnimationFrame(f); return () => cancelAnimationFrame(id);
}

/** Płynne dochodzenie do celu, który może się zmieniać w trakcie, np. przy kółku myszy. `step` dostaje część drogi do pokonania w tej klatce i zwraca true, gdy jest na miejscu. */
export function chase(step: (share: number) => boolean, ms = 60): () => void {
  if (calm()) { step(1); return () => {}; }
  let id = 0, last = performance.now();
  const f = (now: number) => { const dt = Math.min(34, Math.max(1, now - last)); last = now; if (!step(1 - Math.exp(-dt / ms))) id = requestAnimationFrame(f); };
  id = requestAnimationFrame(f); return () => cancelAnimationFrame(id);
}

/** Wskaźnik, który przejeżdża pod wybrany przycisk grupy (klasa `glide`). Położenie trafia do zmiennych CSS. */
export function useGlide<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  const was = useRef<[Element | null | undefined, string]>([undefined, '']);
  // Pomiar położenia zmusza przeglądarkę do przeliczenia strony, więc po zwykłym rysowaniu robimy go tylko, gdy wybór się zmienił.
  const check = () => { const b = ref.current?.querySelector(':scope > [aria-pressed=true], :scope > [aria-selected=true]') ?? null, s = ref.current?.textContent ?? ''; if (was.current[0] === b && was.current[1] === s) return; was.current = [b, s]; place(); };
  const place = () => { const el = ref.current, b = el?.querySelector<HTMLElement>(':scope > [aria-pressed=true], :scope > [aria-selected=true]'); if (!el) return; el.style.setProperty('--gx', `${b?.offsetLeft ?? 0}px`); el.style.setProperty('--gw', `${b?.offsetWidth ?? 0}px`); };
  useLayoutEffect(check);
  useEffect(() => { const el = ref.current!, ro = new ResizeObserver(place), id = requestAnimationFrame(() => el.classList.add('live')); ro.observe(el); void document.fonts?.ready.then(place); return () => { ro.disconnect(); cancelAnimationFrame(id); }; }, []);
  return ref;
}

/** Rozwijanie w pionie. Przy zamykaniu treść zostaje do końca ruchu, potem znika z drzewa. */
export type Lazy = ReactNode | (() => ReactNode);
export function Reveal({ open, children }: { open: boolean; /** funkcja, gdy treści nie warto tworzyć, póki jest zwinięta */ children: Lazy }) {
  const [live, setLive] = useState(open), first = useRef(open);
  useEffect(() => { if (open) { setLive(true); return; } first.current = false; const h = setTimeout(() => setLive(false), calm() ? 0 : 190); return () => clearTimeout(h); }, [open]);
  if (!open && !live) return null;
  return <div className={`reveal ${open ? (first.current ? '' : 'in') : 'out'}`} inert={!open}><div>{typeof children === 'function' ? children() : children}</div></div>;
}
