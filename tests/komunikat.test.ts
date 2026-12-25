import { describe, expect, it } from 'vitest';
import { capital, splitIssue } from '../src/ui/issueText';

/* Komunikaty silnika dłuższe niż 90 znaków dzielą się na dwukropku. */
const long = 'Cables with a very long description of the situation in the layout here';

describe('podział komunikatu na tytuł i treść', () => {
  it('wielka litera po dwukropku, gdy zwykłe słowo', () => {
    const s = splitIssue(`“Kabel A” will not reach, the route is too long for it: you have 500 mm, with slack it needs 900 mm.`);
    expect(s.more).toBe('You have 500 mm, with slack it needs 900 mm.');
    expect(s.title).toBe('“Kabel A” will not reach, the route is too long for it');
  });
  it('liczba w tytule zostaje, treść po kropce też z wielkiej litery', () => {
    expect(splitIssue(`Cables longer than needed: 3. total spare length to coil: 2 m. ${long}`).more).toBe(`Total spare length to coil: 2 m. ${long}`);
  });
  it('nie rusza treści zaczynającej się od cudzysłowu, liczby albo nazwy z kodem', () => {
    expect(splitIssue(`${long} and more words here: “k5” and “x”.`).more).toBe('“k5” and “x”.');
    expect(splitIssue(`${long} and more words here: 5 cables, k5 and more.`).more).toBe('5 cables, k5 and more.');
    expect(splitIssue(`${long} and more words here: k5 hangs loose under the desk.`).more).toBe('k5 hangs loose under the desk.');
  });
  it('nie zmienia nazwy wpisanej przez użytkownika małą literą', () => {
    expect(splitIssue(`${long} and more words here: laptop, dock.`, ['laptop']).more).toBe('laptop, dock.');
    expect(splitIssue(`${long} and more words here: laptop lies outside.`, ['laptop']).more).toBe('laptop lies outside.');
    expect(capital('laptopy stoją', ['laptop'])).toBe('Laptopy stoją');
  });
  it('krótki komunikat bez dwukropka dzieli się jak dotąd', () => {
    expect(splitIssue('Cable “A” lies outside the desk. It runs into the wall behind.')).toEqual({ title: 'Cable “A” lies outside the desk', more: 'It runs into the wall behind.' });
  });
});
