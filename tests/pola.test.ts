import { describe, expect, it } from 'vitest';
import { numNote, readNum } from '../src/ui/fields';

const desk = { min: 100, max: 4000, mark: 'mm' };
describe('pole liczbowe', () => {
  it('przecinek działa jak kropka', () => { expect(readNum('1200,5', 100, 4000)).toEqual({ v: 1200.5, out: false }); expect(readNum('1,5', 50, 30000, 1000)).toEqual({ v: 1500, out: false }); });
  it('to, co nie jest liczbą, nie daje wartości', () => { for (const s of ['', '  ', 'abc', '12a', '1,2,3', '1e999']) expect(readNum(s, 0, 100), s).toBeNull(); });
  it('wartość spoza zakresu jest przycięta i opisana', () => {
    expect(readNum('999999', 100, 4000)).toEqual({ v: 4000, out: true });
    expect(numNote('999999', desk, 4000)).toBe('Must be 100–4000 mm. Set to 4000.');
    for (const s of ['0', '-500', '12,5']) expect(numNote(s, desk, 100), s).toBe('Must be 100–4000 mm. Set to 100.');
    expect(numNote('999999', desk)).toBe('Must be 100–4000 mm.');
  });
  it('litery i puste pole mówią, co zostało', () => { for (const s of ['', 'abc']) expect(numNote(s, desk, 1400)).toBe('Enter a number. Kept 1400 mm.'); expect(numNote('', desk)).toBe(''); });
  it('poprawny wpis nie ma uwagi', () => { expect(numNote('1400', desk, 1400)).toBe(''); });
  it('w calach i metrach zakres jest w jednostce pola', () => {
    expect(numNote('500', { min: 100, max: 4000, f: 25.4, mark: 'in' }, 4000)).toBe('Must be 3.94–157.48 in. Set to 157.48.');
    expect(readNum('3.94', 100, 4000, 25.4)!.out).toBe(false); expect(readNum('157.48', 100, 4000, 25.4)!.out).toBe(false);
    expect(numNote('500', { min: 50, max: 30000, f: 1000, mark: 'm' }, 30000)).toBe('Must be 0.05–30 m. Set to 30.');
  });
  it('bez górnej granicy albo z ujemną dolną', () => {
    expect(numNote('-1', { min: 0, max: 99999, mark: 'mm' }, 0)).toBe('Must be at least 0 mm. Set to 0.');
    expect(numNote('400', { min: -360, max: 360, mark: '°' }, 360)).toBe('Must be -360 to 360°. Set to 360.');
  });
});
