import type { Lang } from '../i18n/both';
import { tr } from '../i18n/lang';
import { useStore } from '../state/store';
import { Pills } from './fields';
import { calm, EASE } from './motion';

const NAMES: Record<Lang, string> = { pl: 'Polski', en: 'English' };
/** Changes the language. The new words fade in, so that a whole screen of text does not jump. */
function speak(lang: Lang) {
  if (useStore.getState().lang === lang) return; useStore.getState().set({ lang });
  if (!calm()) requestAnimationFrame(() => { for (const e of document.querySelectorAll('.top nav, .menu, .scrolls, .foot, .page, .viewbar, .ph-body, .tabbar, .sub, .step-h')) if (!e.parentElement?.closest('.scrolls, .page')) e.animate([{ opacity: 0.25 }, { opacity: 1 }], { duration: 260, easing: EASE }); });
}
/** Two language codes in the header. The line under the chosen one stretches to the other like a pulled cable, then its end catches up. */
export function LangSwitch() {
  const lang = useStore(s => s.lang);
  return <div className={`lang ${lang}`} role="group" aria-label={tr('Language', 'Język')}>
    {(['pl', 'en'] as const).map(l => <button key={l} type="button" lang={l} aria-label={NAMES[l]} title={NAMES[l]} aria-pressed={l === lang} onClick={() => speak(l)}>{l.toUpperCase()}</button>)}<i aria-hidden="true" />
  </div>;
}
/** The same choice in the Project menu, for a phone header without room for both codes. */
export const LangPills = () => { const lang = useStore(s => s.lang); return <Pills label={tr('Language', 'Język')} value={lang} set={speak} options={[['pl', NAMES.pl], ['en', NAMES.en]]} />; };
