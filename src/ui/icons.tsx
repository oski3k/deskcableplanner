/** Our own icon set: a 24 grid, a 1.75 line, no external library. */
const D = {
  undo: 'M8 5 4 9l4 4M4 9h10.5a5 5 0 0 1 0 10H11', redo: 'm16 5 4 4-4 4M20 9H9.5a5 5 0 0 0 0 10H13',
  left: 'M4 5v5h5M4.6 10A8 8 0 1 1 4 13.5', right: 'M20 5v5h-5M19.4 10A8 8 0 1 0 20 13.5', plus: 'M12 5v14M5 12h14', minus: 'M5 12h14', fit: 'M4 9V5a1 1 0 0 1 1-1h4M15 4h4a1 1 0 0 1 1 1v4M20 15v4a1 1 0 0 1-1 1h-4M9 20H5a1 1 0 0 1-1-1v-4',
  down: 'm6 9 6 6 6-6', out: 'M14 4h6v6M20 4l-9 9M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5', next: 'm9 6 6 6-6 6', close: 'M6 6l12 12M18 6 6 18',
  ok: 'm5 12.5 4.5 4.5L19 7.5', error: 'M12 7v6M12 16.6v.1M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18Z', warn: 'M12 9.5v4.5M12 17.2v.1M10.3 4.2 2.9 17a2 2 0 0 0 1.7 3h14.8a2 2 0 0 0 1.7-3L13.7 4.2a2 2 0 0 0-3.4 0Z', info: 'M12 11v6M12 7.4v.1M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18Z',
  desk: 'M3 7h18M5 7v12M19 7v12M5 12h14', parts: 'M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM16.5 13v7M13 16.5h7', cable: 'M7 3v4M11 3v4M5 7h8v3a4 4 0 0 1-8 0zM9 14v2a4 4 0 0 0 8 0V9a3 3 0 0 1 3-3', build: 'M9 6h11M9 12h11M9 18h11M4 6l1 1 1.6-2M4 12l1 1 1.6-2M4 18l1 1 1.6-2',
  fresh: 'M13 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V9zM12 11v6M9 14h6', sample: 'M4 6h16v10H4zM9 20h6M12 16v4', save: 'M12 4v11M7.5 10.5 12 15l4.5-4.5M5 20h14', open: 'M12 15V4M7.5 8.5 12 4l4.5 4.5M5 20h14', link: 'M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1',
  table: 'M4 5h16v14H4zM4 10h16M4 14.5h16M10 5v14', print: 'M7 9V4h10v5M7 17H4v-6a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v6h-3M7 14h10v6H7z', flip: 'M12 4v16M8.5 8 4 12l4.5 4M15.5 8 20 12l-4.5 4', lock: 'M6 11h12v9H6zM8.5 11V8a3.5 3.5 0 0 1 7 0v3', trash: 'M5 7h14M10 7V4h4v3M7 7l1 13h8l1-13',
} as const;
export type IconName = keyof typeof D;
export const Icon = ({ n, size = 18 }: { n: IconName; size?: number }) => <svg className={`ico ico-${n}`} viewBox="0 0 24 24" width={size} height={size} aria-hidden="true"><path d={D[n]} pathLength={n === 'ok' ? 1 : undefined} /></svg>;
/** The logo: the octagonal hole of a plate as a cable in the shape of a G, ending in a plug. The same drawing, with a white outline, is the tab icon in index.html. */
export const Mark = () => <svg className="logo" viewBox="0 0 32 32" width="28" height="28" aria-hidden="true"><path d="M25.5 7.5 21 3H11l-8 8v10l8 8h10l4.5-4.5" /><path className="cord" d="M20 16h10" /><path className="pin" d="M12.8 13.7H9.8M12.8 18.3H9.8" /><path className="plug" d="M13.6 11.2h2.6a4.8 4.8 0 0 1 0 9.6h-2.6a.8 .8 0 0 1-.8-.8v-8a.8 .8 0 0 1 .8-.8z" /></svg>;
