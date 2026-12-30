import { useEffect, useId, useRef, useState, type ChangeEvent, type ReactNode } from 'react';
import { fraction, useUnits } from './units';
import { Icon } from './icons';
import { Reveal, useGlide } from './motion';
import { tr, nm, inLang, dec, stored } from '../i18n/lang';
const INCH = 25.4;
/** A value in inches: “47 1/4”, “47-1/4”, “1/2”, “47,25”, also with an inch mark at the end. */
function inches(s: string): number {
  const t = s.trim().replace(/\s*(?:"|″|”|''|in)$/i, ''), m = /^(-?)\s*(?:(\d+)(?:\s+|\s*-\s*))?(\d+)\s*\/\s*(\d+)$/.exec(t);
  if (m) return (m[1] ? -1 : 1) * (Number(m[2] ?? 0) + Number(m[3]) / Number(m[4]));
  return t ? Number(t.replace(',', '.')) : NaN;
}
/** Reads a number field: a comma works like a point, in inches fractions do too. null when it is not a number; outside the range `out` is set and `v` (in mm) is already clamped. */
export function readNum(s: string, min: number, max: number, f = 1) {
  const n = (f === INCH ? inches(s) : Number(s.replace(',', '.'))) * f; if (s.trim() === '' || !Number.isFinite(n)) return null; const v = Math.min(max, Math.max(min, n));
  return { v, /* the field shows rounded limits (two decimal places, inches to 1/16), so typing them back is not an error */ out: Math.abs(v - n) > f * (f === INCH ? 1 / 32 : 0.005) };
}
const NO_MAX = 99999, shown = (mm: number, f: number) => (f === INCH ? fraction(mm) : dec(Math.round(mm / f * 100) / 100));
/** An explanation at the field when an entry could not be accepted unchanged. `kept`: the value that stays after leaving the field; without it someone is still typing. */
export function numNote(s: string, { min, max, f = 1, mark = '' }: { min: number; max: number; f?: number; mark?: string }, kept?: number): string {
  const r = readNum(s, min, max, f), unit = mark && mark !== '°' && mark !== '″' ? ` ${mark}` : mark, at = (mm: number) => `${shown(mm, f)}${unit}`;
  if (!r) return kept === undefined ? '' : tr(`Enter a number. Kept ${at(kept)}.`, `Wpisz liczbę. Zostaje ${at(kept)}.`);
  if (!r.out) return '';
  const range = max >= NO_MAX ? (r.v === min ? tr(`at least ${at(min)}`, `co najmniej ${at(min)}`) : tr(`at most ${at(max)}`, `co najwyżej ${at(max)}`)) : min < 0 ? tr(`${shown(min, f)} to ${at(max)}`, `od ${shown(min, f)} do ${at(max)}`) : `${shown(min, f)}–${at(max)}`;
  return `${tr(`Must be ${range}.`, `Dozwolona wartość: ${range}.`)}${kept === undefined ? '' : tr(` Set to ${shown(kept, f)}.`, ` Ustawiono ${shown(kept, f)}.`)}`;
}
/** A number field. The data is always in mm, the field shows mm or inches. */
export function Num({ label, value, set, min = 0, max = NO_MAX, unit = 'len', step }: { label: string; value: number; set: (v: number) => void; min?: number; max?: number; unit?: 'len' | string; step?: number }) {
  const { unit: u } = useUnits(), id = useId(), inch = unit === 'len' && u === 'in', /* m: long cables, still stored in mm */ f = inch ? INCH : unit === 'm' ? (u === 'in' ? 304.8 : 1000) : 1, mark = unit === 'len' ? (inch ? tr('in', '″') : 'mm') : unit === 'm' && u === 'in' ? 'ft' : unit, show = (v: number) => shown(v, f);
  const [txt, setTxt] = useState(show(value)), [foc, setFoc] = useState(false), [note, setNote] = useState('');
  const mine = useRef(value), dirty = useRef(false), /* the value from before typing, comes back when what is left is not a number */ start = useRef(value), wait = useRef<ReturnType<typeof setTimeout>>(undefined);
  const say = (s: string, ms: number) => { clearTimeout(wait.current); if (ms) wait.current = setTimeout(() => setNote(s), ms); else setNote(s); };
  // while typing the field shows what was typed, unless something else changed the value, for example Undo
  useEffect(() => { const other = value !== mine.current; if (!foc || other) { setTxt(show(value)); dirty.current = false; } if (other) say('', 0); mine.current = value; }, [value, foc, u]);
  useEffect(() => { say('', 0); return () => clearTimeout(wait.current); }, [u]);
  const put = (v: number) => { if (v !== value) { mine.current = v; set(v); } };
  // typing back what the field showed keeps the exact value, not its rounding
  const read = (s: string) => (s === show(start.current) ? { v: start.current, out: false } : readNum(s, min, max, f));
  const type = (s: string) => {
    if (!dirty.current) { dirty.current = true; start.current = value; } setTxt(s);
    // out of range changes nothing while someone is typing: “5” on the way to “500” does not narrow the desk to the minimum
    const r = read(s); if (r && !r.out) put(r.v);
    say('', 0); if (r?.out) say(numNote(s, { min, max, f, mark }), 700);
  };
  const commit = () => {
    setFoc(false); if (!dirty.current) return; dirty.current = false;
    const v = read(txt)?.v ?? start.current; put(v); setTxt(show(v));
    // a moment of delay, so that a new line does not move a button someone is just clicking
    const m = numNote(txt, { min, max, f, mark }, v); say(m, m && !note ? 200 : 0);
  };
  const bump = (d: number) => { const n = Math.min(max, Math.max(min, value + d * (step ?? (inch ? 25.4 / 8 : unit === 'm' ? f / 10 : 1)))); mine.current = n; dirty.current = false; say('', 0); set(n); setTxt(show(n)); };
  return <div className={`field num${inch ? ' inch' : ''}`}><label htmlFor={id}>{label}</label><span className="inp"><input id={id} inputMode={/* a fraction needs a space and a slash, which a phone number keypad does not have; with a mouse it stays “decimal”, by which App recognises a number field for Undo */ inch && matchMedia('(pointer: coarse)').matches ? 'text' : 'decimal'} aria-describedby={note ? `${id}n` : undefined} value={txt} onFocus={e => { setFoc(true); say('', 0); e.target.select(); }} onBlur={commit} onChange={e => type(e.target.value)} onKeyDown={e => { if (e.key === 'ArrowUp') { e.preventDefault(); bump(e.shiftKey ? 10 : 1); } if (e.key === 'ArrowDown') { e.preventDefault(); bump(e.shiftKey ? -10 : -1); } if (e.key === 'Enter') e.currentTarget.blur(); }} />{mark && <i>{mark}</i>}</span><small className="field-note" id={`${id}n`} aria-live="polite">{note}</small></div>;
}
/** A field with a name. It shows the name in the language on the screen and stores the one the project keeps. While someone is typing it shows exactly what was typed. */
export function useName(value: string, set: (v: string) => void) {
  const [draft, setDraft] = useState<string | null>(null), mine = useRef(value);
  return { value: draft !== null && mine.current === value ? draft : nm(value), onChange: (e: ChangeEvent<HTMLInputElement>) => { const v = e.target.value; mine.current = stored(v); setDraft(v); set(mine.current); }, onBlur: () => setDraft(null) };
}
export function Txt({ label, value, set }: { label: string; value: string; set: (v: string) => void }) { const id = useId(), field = useName(value, set); return <div className="field"><label htmlFor={id}>{label}</label><input id={id} {...field} maxLength={80} /></div>; }
export function Pick<T extends string>({ label, value, set, options, bare }: { /** without a visible label when the meaning follows from the place */ bare?: boolean; label: string; value: T; set: (v: T) => void; options: /* the third element: name of the group */ [T, string, string?][] }) { const id = useId(), groups = [...new Set(options.map(o => o[2] ?? ''))], opt = ([v, n]: [T, string, string?]) => <option key={v} value={v}>{inLang(n)}</option>; return <div className="field">{!bare && <label htmlFor={id}>{label}</label>}<span className="sel"><select id={id} aria-label={bare ? label : undefined} value={value} onChange={e => set(e.target.value as T)}>{groups.map(g => { const l = options.filter(o => (o[2] ?? '') === g); return g ? <optgroup key={g} label={inLang(g)}>{l.map(opt)}</optgroup> : l.map(opt); })}</select><Icon n="down" size={16} /></span></div>; }
export function Seg<T extends string | number>({ label, value, set, options }: { label?: string; value: T; set: (v: T) => void; options: [T, string][] }) { return <div className="field seg-f">{label && <span className="lab">{label}</span>}<Pills label={label} value={value} set={set} options={options} /></div>; }
export function Pills<T extends string | number>({ label, value, set, options }: { label?: string; value: T; set: (v: T) => void; options: [T, string][] }) { const ref = useGlide<HTMLDivElement>(); return <div className="seg glide" role="group" aria-label={label} ref={ref}>{options.map(([v, n]) => <button key={v} type="button" aria-pressed={v === value} onClick={() => set(v)}>{inLang(n)}</button>)}</div>; }
export function Check({ label, value, set, hint }: { label: string; value: boolean; set: (v: boolean) => void; hint?: string }) { return <label className="check"><input type="checkbox" checked={value} onChange={e => set(e.target.checked)} /><span>{label}{hint && <small>{hint}</small>}</span></label>; }
export function Switch({ label, value, set }: { label: string; value: boolean; set: (v: boolean) => void }) { return <button type="button" className="switch" role="switch" aria-checked={value} onClick={() => set(!value)}><i aria-hidden="true" /><span>{label}</span></button>; }
export const Row = ({ children, n = 2 }: { children: ReactNode; n?: 2 | 3 }) => <div className={`grid${n}`}>{children}</div>;
/** A collapsible part of the panel. Without `on` it remembers by itself whether it is open. */
export function More({ title, children, on, toggle }: { title: string; children: ReactNode; on?: boolean; toggle?: (v: boolean) => void }) { const [own, setOwn] = useState(false), v = on ?? own; return <div className={`more${v ? ' on' : ''}`}><button type="button" className="more-h" aria-expanded={v} onClick={() => { if (toggle) toggle(!v); else setOwn(!v); }}>{title}<Icon n="down" size={16} /></button><Reveal open={v}><div className="more-b">{children}</div></Reveal></div>; }
export const Slide = ({ label, value, set, min, max, step, show }: { label: string; value: number; set: (v: number) => void; min: number; max: number; step: number; show: string }) => { const id = useId(); return <div className="field slide"><label htmlFor={id}>{label}<b>{show}</b></label><input id={id} type="range" style={{ '--v': `${(value - min) / (max - min) * 100}%` } as React.CSSProperties} min={min} max={max} step={step} value={value} onChange={e => set(Number(e.target.value))} /></div>; };
