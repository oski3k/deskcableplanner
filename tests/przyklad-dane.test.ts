import { expect, it } from 'vitest';
import { sampleProject } from '../src/data/sample';
import frozen from './przyklad-dane.json';

/** Dane przykładu ustawił autor. Plik obok to ich zamrożona kopia: aktualizuje się ją tylko na jego życzenie. */
it('dane stanowiska przykładowego są identyczne z ustawionymi przez autora', () => {
  expect(JSON.parse(JSON.stringify(sampleProject()))).toEqual(frozen);
});
