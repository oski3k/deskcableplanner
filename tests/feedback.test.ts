import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { sampleProject } from '../src/data/sample';
import { report, useFeedback } from '../src/state/feedback';
import { decodeProject } from '../src/state/io';

const draft = { kind: 'problem' as const, text: ' It broke\nhere ', email: '', desk: false };
beforeEach(() => { vi.stubGlobal('innerWidth', 1200); vi.stubGlobal('innerHeight', 800); useFeedback.setState({ shown: true, status: 'idle', draft }); });
afterEach(() => vi.unstubAllGlobals());

it('sends the desk and an address only when given', async () => {
  const pr = sampleProject(), bare = await report(draft, pr, 'layout');
  expect(bare).toMatchObject({ subject: 'Problem: It broke here', message: 'It broke\nhere', step: 'layout' });
  expect(bare).not.toHaveProperty('desk'); expect(bare).not.toHaveProperty('email');
  const full = await report({ ...draft, email: 'a@example.com', desk: true }, pr, 'layout');
  expect(full.email).toBe('a@example.com');
  expect((await decodeProject(full.desk.split('#p=')[1])).devices).toHaveLength(pr.devices.length);
});

it('clears the draft after sending', async () => {
  vi.stubGlobal('fetch', vi.fn(async () => Response.json({ success: true })));
  await useFeedback.getState().send();
  expect(useFeedback.getState()).toMatchObject({ status: 'sent', draft: { text: '' } });
});

it.each([['refused', async () => Response.json({ success: false }, { status: 400 })], ['offline', async () => { throw new TypeError(); }]])('keeps the draft when %s', async (_, f) => {
  vi.stubGlobal('fetch', vi.fn(f));
  await useFeedback.getState().send();
  expect(useFeedback.getState()).toMatchObject({ status: 'failed', draft });
});
