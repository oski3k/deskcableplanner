import { afterEach, describe, expect, it, vi } from 'vitest';
vi.unmock('../src/i18n/both');
import { both, nom, pick, plural, quo } from '../src/i18n/both';
import { dec, firstLang, inEnglish, inLang, nm, setLang, stored, tr } from '../src/i18n/lang';
import { gaps } from '../src/data/gaps';
import { addWired, freshProject } from '../src/data/guide';
import { CABLES, DEVICES } from '../src/data/presets';
import { creatorProject, smallProject } from '../src/data/sample';
import { instructions } from '../src/engine/instructions';
import { solve } from '../src/engine/solve';
import type { Project } from '../src/engine/types';
import { validate } from '../src/engine/validate';
import { multiboard as pack } from '../src/systems/multiboard';
import { partsCsv, shopping, trial } from '../src/ui/shopping';
import { splitIssue } from '../src/ui/issueText';
import { units } from '../src/ui/units';

const MARK = /[\u0002-\u0004]/;
/** English words that never stand in a Polish sentence. */
const ENGLISH = /\b(the|and|with|from|your|this|that|cable|cables|desk|holder|channel|strip|route|screw|under|plate|plates|lid|lids|is|are|does|do not|it|fits?|offset|left|right|for)\b/i;
/** Exact names of someone else's parts and settings of a generator stay English in both languages. */
const EXACT = /Underware|Multi[Bb]oard|MultiBuild|Edit Tiles|[Cc]ustom|Hands on Katie|Plate Generator|MakerWorld/;
const strings = (v: unknown, out: string[] = [], seen = new Set<unknown>()): string[] => { if (typeof v === 'string') out.push(v); else if (v && typeof v === 'object' && !seen.has(v)) { seen.add(v); for (const x of Object.values(v)) strings(x, out, seen); } return out; };
afterEach(() => setLang('en'));

describe('texts in two languages', () => {
  it('nested and joined texts resolve to one language', () => {
    const t = `${both(`A ${quo('Monitor')} b`, `C ${quo('Monitor')} d`)}, ${both('x', 'y')} z`;
    expect(pick(t, 'en')).toBe('A “Monitor” b, x z'); expect(pick(t, 'pl')).toBe('C „Monitor” d, y z'); expect(pick(both('', 'tak'), 'pl')).toBe('tak'); expect(pick('plain', 'pl')).toBe('plain');
  });
  it('Polish word forms after a number', () => { expect([0, 1, 2, 4, 5, 12, 14, 21, 22, 25, 102, 112].map(n => plural(n, 'kabel', 'kable', 'kabli'))).toEqual(['kabli', 'kabel', 'kable', 'kable', 'kabli', 'kabli', 'kabli', 'kabli', 'kable', 'kabli', 'kable', 'kabli']); });
  it('the language to start with', () => { expect(firstLang('pl')).toBe('pl'); expect(firstLang('en')).toBe('en'); expect(firstLang(null)).toBe('en'); });
  it('a shown name goes back to the same stored name, and a typed one stays', () => {
    setLang('pl'); const names = [...DEVICES, ...CABLES, ...creatorProject().devices, ...creatorProject().cables].flatMap(d => [d.name, `${d.name} 2`]);
    for (const n of names) expect(stored(nm(n)), n).toBe(n); expect(nm('Moje biurko u Kasi')).toBe('Moje biurko u Kasi'); expect(pick(nom('Keyboard'), 'pl')).toBe('Klawiatura');
  });
  it('a button has one name in the statistics', () => { setLang('pl'); expect(inEnglish(tr('Save project', 'Zapisz projekt'))).toBe('Save project'); });
  it('numbers get a decimal comma, thread sizes and part names do not change', () => {
    setLang('pl'); const u = units('mm', 'pl'); expect(dec('1.5')).toBe('1,5'); expect(u.metres(1500)).toBe('1,5 m'); expect(u.msg(both('Needs 12.7 mm.', 'Potrzeba 12.7 mm.'))).toBe('Potrzeba 12,7 mm.');
  });
  it('a long Polish message is split into a title and a body', () => { const s = splitIssue(`„Kabel A” nie sięgnie, bo jego trasa jest za długa na posiadany przewód: łącznie masz 500 mm, a z zapasem potrzeba 900 mm.`); expect(s.more).toBe('Łącznie masz 500 mm, a z zapasem potrzeba 900 mm.'); });
});

describe('messages of a whole layout', () => {
  const hard = (): Project => { let p = freshProject(); for (const t of ['laptop', 'dock', 'monitor', 'monitor', 'speaker', 'nas']) p = addWired(p, t).project; p.desk = { ...p.desk, thickness: 8, sitStand: true, heightMin: 720, heightMax: 1180 }; p.cables = p.cables.map((c, i) => ({ ...c, owned: [300, 3000, null][i % 3] })); return p; };
  it.each([['small', smallProject], ['hard', hard]] as const)('%s: everything has a Polish version, no marks are left and the layout is valid', (_, make) => {
    const p = make(), r = solve(p, undefined, 1); expect(r.solutions.length).toBeGreaterThan(0); setLang('pl');
    for (const s of r.solutions) {
      expect(validate(p, s, pack)).toEqual([]);
      const all = [...strings([s.title, s.issues, s.failed.map(f => f.issue), s.bom.map(b => b.info), instructions(p, s, pack), gaps(p), trial(p, s).map(t => t.check)]), ...shopping(p, s).flatMap(w => [w.name, w.detail, w.note, w.warn ?? ''])];
      for (const t of all) for (const l of ['en', 'pl'] as const) expect(pick(t, l)).not.toMatch(MARK);
      expect(all.map(inLang).filter(t => / /.test(t) && !/^(\w+ \+ )+\w+$/.test(t) /* borders, as named in the generator */ && !EXACT.test(t) && ENGLISH.test(t))).toEqual([]);
      expect(partsCsv(p, s, units('mm', 'pl').metres)).not.toMatch(MARK);
    }
  });
  it('ticked cables have the same key in both languages', () => {
    const p = smallProject(), s = solve(p, undefined, 1).solutions[0], en = shopping(p, s).map(w => w.key); setLang('pl'); expect(shopping(p, s).map(w => w.key)).toEqual(en); expect(en.join()).not.toMatch(MARK);
  });
});
