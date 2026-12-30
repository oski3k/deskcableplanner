import { BRAND } from '../config/brand';
import { tr } from '../i18n/lang';
import { useFeedback } from '../state/feedback';

// Brand marks as plain paths, drawn in the text colour.
const GH = 'M12 2a10 10 0 0 0-3.16 19.49c.5.09.68-.22.68-.48v-1.7c-2.78.6-3.37-1.34-3.37-1.34-.45-1.16-1.11-1.47-1.11-1.47-.91-.62.07-.6.07-.6 1 .07 1.53 1.03 1.53 1.03.9 1.52 2.34 1.08 2.91.83.09-.65.35-1.09.63-1.34-2.22-.25-4.55-1.11-4.55-4.94 0-1.09.39-1.98 1.03-2.68-.1-.25-.45-1.27.1-2.64 0 0 .84-.27 2.75 1.02a9.6 9.6 0 0 1 5 0c1.91-1.3 2.75-1.02 2.75-1.02.55 1.37.2 2.39.1 2.64.64.7 1.03 1.59 1.03 2.68 0 3.84-2.34 4.69-4.57 4.93.36.31.68.92.68 1.85v2.75c0 .27.18.58.69.48A10 10 0 0 0 12 2Z';
const Gh = () => <svg className="brandmark" viewBox="0 0 24 24" aria-hidden="true"><path d={GH} /></svg>;
const Ig = () => <svg className="brandmark ig" viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="3" width="18" height="18" rx="5" /><circle cx="12" cy="12" r="4.2" /><circle className="dot" cx="17.4" cy="6.6" r="1.1" /></svg>;

const Web = () => <svg className="brandmark ig" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9" /><path d="M3 12h18M12 3c2.5 2.6 3.7 5.6 3.7 9s-1.2 6.4-3.7 9c-2.5-2.6-3.7-5.6-3.7-9S9.5 5.6 12 3Z" /></svg>;
const Cord = () => <svg className="cord" viewBox="0 0 28 12" preserveAspectRatio="none" aria-hidden="true"><path d="M0 6c7 0 7 4 14 4s7-4 14-4" vectorEffect="non-scaling-stroke" /></svg>;

/** Footer: a way to write to the author and three “sockets” joined by a cable that flows on hover. */
export function Credit() {
  return <footer className="credit">
    <button className="second" onClick={() => useFeedback.getState().open()}>{tr('Share an idea', 'Podziel się pomysłem')}</button>
    <p className="legal">{tr('Made by ', 'Autor: ')}<b>oski3k</b>{tr('. Unofficial tool, not affiliated with MultiBuild.', '. Narzędzie nieoficjalne, niezwiązane z MultiBuild.')}</p>
    <div className="credit-row">
      <a className="plug" href={BRAND.github} target="_blank" rel="noreferrer" aria-label={tr('Source code on GitHub', 'Kod źródłowy na GitHubie')}><Gh /><span>{tr('Source', 'Kod')}</span></a>
      <Cord />
      <a className="plug" href={BRAND.instagram} target="_blank" rel="noreferrer" aria-label={tr('oski3k on Instagram', 'oski3k na Instagramie')}><Ig /><span>@oski3k</span></a>
      <Cord />
      <a className="plug" href={BRAND.portfolio} target="_blank" rel="noreferrer" aria-label={tr('Portfolio of oski3k', 'Portfolio oski3k')}><Web /><span>Portfolio</span></a>
    </div>
  </footer>;
}
