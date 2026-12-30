import { useEffect, useId, useRef } from 'react';
import { KINDS, useFeedback, type Kind } from '../state/feedback';
import { Check, Pills } from './fields';

const ASK: Record<Kind, [string, string]> = {
  idea: ['What would make this better?', 'I would like to…'],
  problem: ['What went wrong?', 'I did… and expected…'],
  device: ['What is missing?', 'Name, model and size if you know them'],
};

function Form() {
  const { draft, status, close, edit, send } = useFeedback(), ref = useRef<HTMLDialogElement>(null), id = useId(), [ask, hint] = ASK[draft.kind], busy = status === 'sending';
  useEffect(() => { ref.current?.showModal(); ref.current?.focus(); }, []);
  // the form disappears after sending and takes the focus with it
  useEffect(() => { if (status === 'sent') ref.current?.focus(); }, [status]);
  // keys stay in the window: Ctrl+Z in the message must not undo a change in the desk
  return <dialog ref={ref} tabIndex={-1} aria-labelledby={`${id}h`} onKeyDown={e => e.stopPropagation()} onClose={close} onClick={e => { if (e.target === ref.current) ref.current?.close(); }}>
    {status === 'sent' ? <div className="dlg" role="status"><h2 id={`${id}h`}>Thank you!</h2><p>Your message is on its way to the author.</p><button className="primary" onClick={() => ref.current?.close()}>Close</button></div>
      : <form className="dlg feedback" onSubmit={e => { e.preventDefault(); void send(); }}><h2 id={`${id}h`}>Share an idea</h2>
        <fieldset disabled={busy}>
          <Pills label="Kind of message" value={draft.kind} set={kind => edit({ kind })} options={KINDS} />
          <div className="field"><label htmlFor={`${id}t`}>{ask}</label><textarea id={`${id}t`} rows={5} required maxLength={4000} placeholder={hint} value={draft.text} onChange={e => edit({ text: e.target.value })} /></div>
          <div className="field"><label htmlFor={`${id}e`}>Email, only if you want a reply</label><input id={`${id}e`} type="email" autoComplete="email" maxLength={200} value={draft.email} onChange={e => edit({ email: e.target.value })} /></div>
          <Check label="Attach my desk" hint="Helps to repeat a problem. Includes the names you typed." value={draft.desk} set={desk => edit({ desk })} />
        </fieldset>
        <p className="note">Sent by email through Web3Forms, together with the current step, app version, browser and window size.</p>
        {status === 'failed' && <p role="alert">The message was not sent. Check your connection or ad blocker and try again. Your text is still here.</p>}
        <div className="feedback-end"><button className="primary" disabled={busy || !draft.text.trim()}>{busy ? 'Sending…' : 'Send'}</button><button type="button" className="second" onClick={() => ref.current?.close()}>Close</button></div></form>}
  </dialog>;
}

export const Feedback = () => (useFeedback(s => s.shown) ? <Form /> : null);
