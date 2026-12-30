import { useEffect, useId, useRef } from 'react';
import { KINDS, useFeedback, type Kind } from '../state/feedback';
import { both } from '../i18n/both';
import { inLang, tr } from '../i18n/lang';
import { Check, Pills } from './fields';

const ASK: Record<Kind, [string, string]> = {
  idea: [both('What would make this better?', 'Co można tu poprawić?'), both('I would like to…', 'Chcę…')],
  problem: [both('What went wrong?', 'Co poszło nie tak?'), both('I did… and expected…', 'Po zrobieniu… oczekiwany efekt to…')],
  device: [both('What is missing?', 'Czego brakuje?'), both('Name, model and size if you know them', 'Nazwa, model i wymiary, jeśli je znasz')],
};

function Form() {
  const { draft, status, close, edit, send } = useFeedback(), ref = useRef<HTMLDialogElement>(null), id = useId(), [ask, hint] = ASK[draft.kind].map(inLang), busy = status === 'sending';
  useEffect(() => { ref.current?.showModal(); ref.current?.focus(); }, []);
  // the form disappears after sending and takes the focus with it
  useEffect(() => { if (status === 'sent') ref.current?.focus(); }, [status]);
  // keys stay in the window: Ctrl+Z in the message must not undo a change in the desk
  return <dialog ref={ref} tabIndex={-1} aria-labelledby={`${id}h`} onKeyDown={e => e.stopPropagation()} onClose={close} onClick={e => { if (e.target === ref.current) ref.current?.close(); }}>
    {status === 'sent' ? <div className="dlg" role="status"><h2 id={`${id}h`}>{tr('Thank you!', 'Dziękuję!')}</h2><p>{tr('Your message is on its way to the author.', 'Wiadomość jest w drodze do autora.')}</p><button className="primary" onClick={() => ref.current?.close()}>{tr('Close', 'Zamknij')}</button></div>

      : <form className="dlg feedback" onSubmit={e => { e.preventDefault(); void send(); }}><h2 id={`${id}h`}>{tr('Share an idea', 'Podziel się pomysłem')}</h2>
        <fieldset disabled={busy}>
          <Pills label={tr('Kind of message', 'Rodzaj wiadomości')} value={draft.kind} set={kind => edit({ kind })} options={KINDS.map(([k, label]): [Kind, string] => [k, inLang(label)])} />
          <div className="field"><label htmlFor={`${id}t`}>{ask}</label><textarea id={`${id}t`} rows={5} required maxLength={4000} placeholder={hint} value={draft.text} onChange={e => edit({ text: e.target.value })} /></div>
          <div className="field"><label htmlFor={`${id}e`}>{tr('Email, only if you want a reply', 'E-mail, tylko jeśli chcesz dostać odpowiedź')}</label><input id={`${id}e`} type="email" autoComplete="email" maxLength={200} value={draft.email} onChange={e => edit({ email: e.target.value })} /></div>
          <Check label={tr('Attach my desk', 'Dołącz moje biurko')} hint={tr('Helps to repeat a problem. Includes the names you typed.', 'Pomaga odtworzyć problem. Zawiera wpisane przez Ciebie nazwy.')} value={draft.desk} set={desk => edit({ desk })} />
        </fieldset>
        <p className="note">{tr('Sent by email through Web3Forms, together with the current step, app version, browser and window size.', 'Wiadomość idzie e-mailem przez Web3Forms razem z bieżącym krokiem, wersją aplikacji, przeglądarką i rozmiarem okna.')}</p>
        {status === 'failed' && <p role="alert">{tr('The message was not sent. Check your connection or ad blocker and try again. Your text is still here.', 'Nie udało się wysłać wiadomości. Sprawdź połączenie lub blokadę reklam i spróbuj ponownie. Twój tekst nadal tu jest.')}</p>}
        <div className="feedback-end"><button className="primary" disabled={busy || !draft.text.trim()}>{busy ? tr('Sending…', 'Wysyłanie…') : tr('Send', 'Wyślij')}</button><button type="button" className="second" onClick={() => ref.current?.close()}>{tr('Close', 'Zamknij')}</button></div></form>}
  </dialog>;
}

export const Feedback = () => (useFeedback(s => s.shown) ? <Form /> : null);
