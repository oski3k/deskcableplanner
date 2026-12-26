import { describe, expect, it } from 'vitest';
import { numNote, readNum } from '../src/ui/fields';
import { fraction, units } from '../src/ui/units';

const desk = { min: 100, max: 4000, mark: 'mm' };
describe('number field', () => {
  it('a comma works like a point', () => { expect(readNum('1200,5', 100, 4000)).toEqual({ v: 1200.5, out: false }); expect(readNum('1,5', 50, 30000, 1000)).toEqual({ v: 1500, out: false }); });
  it('what is not a number gives no value', () => { for (const s of ['', '  ', 'abc', '12a', '1,2,3', '1e999']) expect(readNum(s, 0, 100), s).toBeNull(); });
  it('a value out of range is clamped and described', () => {
    expect(readNum('999999', 100, 4000)).toEqual({ v: 4000, out: true });
    expect(numNote('999999', desk, 4000)).toBe('Must be 100–4000 mm. Set to 4000.');
    for (const s of ['0', '-500', '12,5']) expect(numNote(s, desk, 100), s).toBe('Must be 100–4000 mm. Set to 100.');
    expect(numNote('999999', desk)).toBe('Must be 100–4000 mm.');
  });
  it('letters and an empty field say what stayed', () => { for (const s of ['', 'abc']) expect(numNote(s, desk, 1400)).toBe('Enter a number. Kept 1400 mm.'); expect(numNote('', desk)).toBe(''); });
  it('a correct entry has no note', () => { expect(numNote('1400', desk, 1400)).toBe(''); });
  it('in inches and metres the range is in the unit of the field', () => {
    expect(numNote('500', { min: 100, max: 4000, f: 25.4, mark: 'in' }, 4000)).toBe('Must be 3 15/16–157 1/2 in. Set to 157 1/2.');
    expect(readNum('3.94', 100, 4000, 25.4)!.out).toBe(false); expect(readNum('157.48', 100, 4000, 25.4)!.out).toBe(false);
    expect(numNote('500', { min: 50, max: 30000, f: 1000, mark: 'm' }, 30000)).toBe('Must be 0.05–30 m. Set to 30.');
  });
  it('without an upper limit or with a negative lower one', () => {
    expect(numNote('-1', { min: 0, max: 99999, mark: 'mm' }, 0)).toBe('Must be at least 0 mm. Set to 0.');
    expect(numNote('400', { min: -360, max: 360, mark: '°' }, 360)).toBe('Must be -360 to 360°. Set to 360.');
  });
});

describe('inches', () => {
  const read = (s: string) => readNum(s, -4000, 4000, 25.4)?.v;
  it('fractions can be typed in several ways', () => {
    for (const s of ['47 1/4', '47-1/4', '47 1/4"', '47 1/4 in', '47.25', '47,25', ' 47  1/4″ ']) expect(read(s), s).toBeCloseTo(1200.15);
    expect(read('1/2')).toBeCloseTo(12.7); expect(read('-1 1/2')).toBeCloseTo(-38.1);
  });
  it('an incomplete or wrong fraction gives no value', () => { for (const s of ['47 1/', '47-', '1/0', '1 2', '1/2/3', '"']) expect(readNum(s, 0, 4000, 25.4), s).toBeNull(); });
  it('there are no fractions in a millimetre field', () => { expect(readNum('1/2', 0, 100)).toBeNull(); expect(readNum('12"', 0, 100)).toBeNull(); });
  it('the reading is accurate to 1/16 and can be typed back', () => {
    expect([1200.15, 12.7, 900, 0, -0.3, -38.1, 25.4].map(fraction)).toEqual(['47 1/4', '1/2', '35 7/16', '0', '0', '-1 1/2', '1']);
    for (let mm = -500; mm < 4000; mm += 7.3) expect(Math.abs(read(fraction(mm))! - mm)).toBeLessThanOrEqual(25.4 / 32 + 1e-9);
  });
  it('dimensions and engine messages say the same, also for pairs of dimensions', () => {
    const u = units('in'); expect(u.len(1200.15)).toBe('47 1/4 in'); expect(u.msg('Needs 230×40 mm and 100 mm more.')).toBe('Needs 9 1/16×1 9/16 in and 3 15/16 in more.');
    expect(units('mm').msg('230×40 mm')).toBe('230×40 mm'); expect(u.metres(1828.8)).toBe('6 ft');
  });
});
