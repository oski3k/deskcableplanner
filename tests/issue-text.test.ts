import { describe, expect, it } from 'vitest';
import { capital, splitIssue } from '../src/ui/issueText';

/* Engine messages longer than 90 characters are split at the colon. */
const long = 'Cables with a very long description of the situation in the layout here';

describe('splitting a message into a title and a body', () => {
  it('a capital letter after the colon for an ordinary word', () => {
    const s = splitIssue(`“Cable A” will not reach, the route is too long for it: you have 500 mm, with slack it needs 900 mm.`);
    expect(s.more).toBe('You have 500 mm, with slack it needs 900 mm.');
    expect(s.title).toBe('“Cable A” will not reach, the route is too long for it');
  });
  it('a number in the title stays, and the body after a full stop starts with a capital too', () => {
    expect(splitIssue(`Cables longer than needed: 3. total spare length to coil: 2 m. ${long}`).more).toBe(`Total spare length to coil: 2 m. ${long}`);
  });
  it('does not touch a body starting with a quotation mark, a number or a name with a code', () => {
    expect(splitIssue(`${long} and more words here: “k5” and “x”.`).more).toBe('“k5” and “x”.');
    expect(splitIssue(`${long} and more words here: 5 cables, k5 and more.`).more).toBe('5 cables, k5 and more.');
    expect(splitIssue(`${long} and more words here: k5 hangs loose under the desk.`).more).toBe('k5 hangs loose under the desk.');
  });
  it('does not change a lower-case name typed by the user', () => {
    expect(splitIssue(`${long} and more words here: laptop, dock.`, ['laptop']).more).toBe('laptop, dock.');
    expect(splitIssue(`${long} and more words here: laptop lies outside.`, ['laptop']).more).toBe('laptop lies outside.');
    expect(capital('laptops stand', ['laptop'])).toBe('Laptops stand');
  });
  it('a short message without a colon is split as before', () => {
    expect(splitIssue('Cable “A” lies outside the desk. It runs into the wall behind.')).toEqual({ title: 'Cable “A” lies outside the desk', more: 'It runs into the wall behind.' });
  });
});
