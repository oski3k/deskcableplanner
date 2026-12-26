import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
/** One curve and three durations for the whole app. The same values are in styles.css (--ease, --t1, --t2, --t3). */
export const EASE = 'cubic-bezier(.2, 0, 0, 1)';
export const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches || document.hidden;
export const out = (k: number) => 1 - (1 - k) ** 4;
export const inOut = (k: number) => (k < 0.5 ? 4 * k ** 3 : 1 - (2 - 2 * k) ** 3 / 2);
/** An animation outside CSS (the frame of the drawing, the 3D camera). Returns a function that stops it. */
export function tween(ms: number, step: (k: number) => void, done?: () => void): () => void {
  if (calm()) { step(1); done?.(); return () => {}; }
  // A long frame (e.g. shader compilation) holds the motion instead of skipping through it.
  let id = 0, last = 0, sum = 0;
  const f = (now: number) => { if (last) sum += Math.min(34, now - last); last = now; const k = Math.min(1, sum / ms); step(k); if (k < 1) id = requestAnimationFrame(f); else done?.(); };
  id = requestAnimationFrame(f); return () => cancelAnimationFrame(id);
}
/** Smoothly approaches a target that may change on the way, e.g. with the mouse wheel. `step` gets the part of the way to cover in this frame and returns true when it has arrived. */
export function chase(step: (share: number) => boolean, ms = 60): () => void {
  if (calm()) { step(1); return () => {}; }
  let id = 0, last = performance.now();
  const f = (now: number) => { const dt = Math.min(34, Math.max(1, now - last)); last = now; if (!step(1 - Math.exp(-dt / ms))) id = requestAnimationFrame(f); };
  id = requestAnimationFrame(f); return () => cancelAnimationFrame(id);
}
/** A pointer that slides under the selected button of a group (class `glide`). Its position goes to CSS variables. */
export function useGlide<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  const was = useRef<[Element | null | undefined, string]>([undefined, '']);
  // Measuring positions forces the browser to lay out the page again, so after an ordinary render it is done only when the selection has changed.
  const check = () => { const b = ref.current?.querySelector(':scope > [aria-pressed=true], :scope > [aria-selected=true]') ?? null, s = ref.current?.textContent ?? ''; if (was.current[0] === b && was.current[1] === s) return; was.current = [b, s]; place(); };
  const place = () => { const el = ref.current, b = el?.querySelector<HTMLElement>(':scope > [aria-pressed=true], :scope > [aria-selected=true]'); if (!el) return; el.style.setProperty('--gx', `${b?.offsetLeft ?? 0}px`); el.style.setProperty('--gw', `${b?.offsetWidth ?? 0}px`); };
  useLayoutEffect(check);
  useEffect(() => { const el = ref.current!, ro = new ResizeObserver(place), id = requestAnimationFrame(() => el.classList.add('live')); ro.observe(el); void document.fonts?.ready.then(place); return () => { ro.disconnect(); cancelAnimationFrame(id); }; }, []);
  return ref;
}
/** Vertical expansion. When closing, the content stays until the end of the motion, then disappears from the tree. */
export type Lazy = ReactNode | (() => ReactNode);
export function Reveal({ open, children }: { open: boolean; /** a function when the content is not worth creating while collapsed */ children: Lazy }) {
  const [live, setLive] = useState(open), first = useRef(open);
  useEffect(() => { if (open) { setLive(true); return; } first.current = false; const h = setTimeout(() => setLive(false), calm() ? 0 : 190); return () => clearTimeout(h); }, [open]);
  if (!open && !live) return null;
  return <div className={`reveal ${open ? (first.current ? '' : 'in') : 'out'}`} inert={!open}><div>{typeof children === 'function' ? children() : children}</div></div>;
}
