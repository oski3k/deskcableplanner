// Ideas and problems sent by people, delivered to the author by e-mail through
// Web3Forms. Nothing leaves the browser before someone presses Send.
import { create } from 'zustand';
import { track } from '../config/analytics';
import { BRAND } from '../config/brand';
import { both, pick } from '../i18n/both';
import type { Project } from '../engine/types';
import { encodeProject } from './io';
import { useStore } from './store';

const ENDPOINT = 'https://api.web3forms.com/submit';
/** Public by design: it only lets a form write to the author's inbox and reads nothing. */
const ACCESS_KEY = 'c8d5e966-5c9a-4c0f-b07b-cac167139d16';
declare const __VERSION__: string;

export type Kind = 'idea' | 'problem' | 'device';
export const KINDS: [Kind, string][] = [['idea', both('Idea', 'Pomysł')], ['problem', both('Problem', 'Problem')], ['device', both('Missing device', 'Brakujące urządzenie')]];
export interface Draft { kind: Kind; text: string; email: string; desk: boolean }
const EMPTY: Draft = { kind: 'idea', text: '', email: '', desk: false };

interface Feedback {
  shown: boolean; draft: Draft; status: 'idle' | 'sending' | 'sent' | 'failed';
  open(kind?: Kind): void; close(): void; edit(q: Partial<Draft>): void; send(): Promise<void>;
}

/** The body of the message. The desk goes as a link that opens it in the app. */
export async function report(d: Draft, pr: Project, where: string): Promise<Record<string, string>> {
  const text = d.text.trim(), email = d.email.trim(), kind = pick(KINDS.find(k => k[0] === d.kind)![1], 'en');
  return {
    access_key: ACCESS_KEY,
    subject: `${kind}: ${text.replace(/\s+/g, ' ').slice(0, 60)}`,
    from_name: BRAND.name,
    ...(email ? { email } : {}),
    kind, message: text, step: where,
    version: __VERSION__, browser: navigator.userAgent, window: `${innerWidth} × ${innerHeight}`,
    ...(d.desk ? { desk: `${BRAND.url}#p=${await encodeProject({ ...pr, progress: {}, built: undefined })}` } : {}),
  };
}

/** The draft lives here, so closing the window by accident or a failed send loses nothing. */
export const useFeedback = create<Feedback>((set, get) => ({
  shown: false, draft: EMPTY, status: 'idle',
  open: kind => set(s => ({ shown: true, status: s.status === 'sending' ? s.status : 'idle', draft: kind && s.status !== 'sending' ? { ...s.draft, kind } : s.draft })),
  close: () => set({ shown: false }),
  edit: q => set(s => ({ draft: { ...s.draft, ...q }, status: 'idle' })),
  async send() {
    const { draft, status } = get(); if (status === 'sending' || !draft.text.trim()) return;
    set({ status: 'sending' });
    try {
      const s = useStore.getState(), body = await report(draft, s.project, s.intro ? 'intro' : s.step);
      const r = await fetch(ENDPOINT, { method: 'POST', headers: { 'Content-Type': 'application/json', Accept: 'application/json' }, body: JSON.stringify(body), signal: AbortSignal.timeout(20000) });
      if (!r.ok || !(await r.json()).success) throw new Error('refused');
      set({ status: 'sent', draft: EMPTY }); track('feedback_sent', { kind: draft.kind });
      if (!get().shown) s.set({ msg: both('Your message was sent. Thank you!', 'Wiadomość wysłana. Dziękuję!') });
    } catch {
      set({ status: 'failed' }); track('feedback_failed', { kind: draft.kind });
      if (!get().shown) useStore.getState().set({ msg: both('Your message was not sent. Open “Share an idea” to try again.', 'Nie udało się wysłać wiadomości. Otwórz „Podziel się pomysłem” i spróbuj ponownie.') });
    }
  },
}));
