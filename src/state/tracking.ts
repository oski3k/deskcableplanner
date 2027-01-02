// What people click and how far they get. Only names of controls, steps, device
// types and counts are sent: names typed by the user are masked, and field
// values are never read.
import { track, type Params } from '../config/analytics';
import { DEVICES } from '../data/presets';
import type { Project } from '../engine/types';
import { useStore } from './store';
import { pick } from '../i18n/both';
import { inEnglish } from '../i18n/lang';
import { plName } from '../i18n/names';

/** Screens in the order of the way through the app. */
const SCREENS = ['intro', 'devices', 'cables', 'desk', 'layout', 'parts', 'assembly'];
const screenOf = () => { const s = useStore.getState(); return s.intro ? 'intro' : s.step; };
const sent = new Set<string>();
const once = (name: string, params: Params = {}, key = name) => { if (!sent.has(key)) { sent.add(key); track(name, params); } };

let furthest = 0;
function visit() {
  const screen = screenOf();
  furthest = Math.max(furthest, SCREENS.indexOf(screen));
  // a name of its own for each step, so that GA shows the funnel without any setup
  once(`reached_${screen === 'desk' ? 'underside' : screen}`);
  track('step_view', { step_name: screen });
}

/** Names of our own presets, also numbered ("Monitor 2"), are safe to send. */
const presets = new RegExp(`^(${DEVICES.flatMap(d => [d.name, plName(d.name)]).map(n => n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|')})( \\d+)?$`);
const tidy = (t: string) => t.replace(/\s+/g, ' ').trim();
/** One button has one label in the statistics, whatever the language on the screen. */
const english = (t: string) => { const s = tidy(t); return s ? ` ${inEnglish(s)} ` : t; };
function mask(text: string): string {
  const p = useStore.getState().project;
  // a name is masked as typed and as shown in the other language
  const names = [p.name, ...p.devices.flatMap(d => [d.name, ...d.ports.map(o => o.name)]), ...p.cables.map(c => c.name), ...p.obstacles.map(o => o.name), ...p.desk.cutouts.map(o => o.name), ...p.avoid.map(o => o.name), p.printer.name].flatMap(n => [n, plName(n)])
    // the same spacing on both sides, or a name with a double space would slip through
    .map(tidy)
    .filter(n => n.length > 1 && !presets.test(n)).sort((a, b) => b.length - a.length);
  return names.reduce((t, n) => t.split(n).join('[name]'), tidy(text)).slice(0, 100);
}

/** The visible text of a control, without the options of lists inside it. */
function textOf(el: Element): string {
  const walk = document.createTreeWalker(el, NodeFilter.SHOW_TEXT), out: string[] = [];
  for (let n = walk.nextNode(); n; n = walk.nextNode()) if (!n.parentElement?.closest('select')) out.push(english(n.textContent ?? ''));
  return tidy(out.join(' '));
}
function labelOf(el: Element): string {
  // previous desks carry the name of a desk that is not open, which the mask does not know
  if (el.matches('.kept')) return 'Previous desk';
  const aria = el.getAttribute('aria-label');
  if (aria) return mask(english(aria));
  if (el instanceof HTMLInputElement || el instanceof HTMLSelectElement) { const l = el.labels?.[0]; return l ? mask(textOf(l)) : el.tagName.toLowerCase(); }
  return mask(textOf(el) || english(el.getAttribute('title') ?? '') || el.tagName.toLowerCase());
}
const AREAS: [string, string][] = [['dialog', 'dialog'], ['.tour', 'tour'], ['.pop', 'project menu'], ['.toast', 'message'], ['header', 'header'], ['.tabbar', 'stages'], ['.foot', 'bottom buttons'], ['aside', 'side panel'], ['.ph-panel', 'side panel'], ['main', 'main view']];

/** Controls whose use is worth seeing as an event of its own. */
const ACTIONS: Record<string, string> = {
  'Plan your desk': 'started_planning', 'See an example': 'example_opened', 'Open the example': 'example_opened', "Open the creator's desk": 'creator_desk_opened',
  'Copy link': 'share_link_copied', 'Save project': 'project_saved', 'Load project': 'project_load_clicked', 'Download part list (CSV)': 'csv_downloaded',
  Print: 'print_clicked', 'Print list and instructions': 'print_clicked', Finish: 'assembly_finished',
};

function clicked(e: MouseEvent) {
  const target = e.target;
  if (!(target instanceof Element)) return;
  const screen = screenOf(), el = target.closest('button,a[href],summary,input,select');
  if (!el) { if (target.closest('svg,canvas')) once('drawing_used', { step_name: screen }, `drawing:${screen}`); return; }
  const label = labelOf(el), link = el instanceof HTMLAnchorElement ? el.origin + el.pathname : '';
  track('ui_click', { label, area: AREAS.find(([q]) => el.closest(q))?.[1] ?? 'other', step_name: screen, ...(link ? { link: link.slice(0, 100) } : {}) });
  if (ACTIONS[label]) track(ACTIONS[label], { step_name: screen });
  if (link && el.closest('.gets')) track('part_files_opened', { link: link.slice(0, 100) });
}

/** Devices and cables added by hand, not with a whole desk being opened: that one brings its own desktop object. The first new device is the one that was clicked; the rest (a laptop's charger) came with it. A device may also replace something (a dock takes the charger away), so only new ids count. */
export function additions(now: Project, was: Project): [string, Params][] {
  if (now.desk !== was.desk) return [];
  const fresh = <T extends { id: string }>(a: T[], b: T[]) => a.filter(o => !b.some(q => q.id === o.id));
  const [first, ...more] = fresh(now.devices, was.devices);
  // without a new device, a cable that only takes the place of another was changed, not added
  const cables = first || was.cables.every(c => now.cables.some(q => q.id === c.id)) ? fresh(now.cables, was.cables) : [];
  return [...(first ? [['device_added', { device_type: first.template, came_with: more.length }] as [string, Params]] : []), ...cables.slice(0, 8).map((c): [string, Params] => ['cable_added', { cable_kind: c.kind }])];
}

export function startTracking(): void {
  addEventListener('click', clicked, true);
  if (/^#p=./.test(location.hash)) track('shared_link_opened');
  visit();
  useStore.subscribe((s, o) => {
    if (s.step !== o.step || s.intro !== o.intro) visit();
    if (s.project !== o.project && s.past !== o.past && !s.future.length && s.past[s.past.length - 1] === o.project) for (const [name, params] of additions(s.project, o.project)) track(name, params);
    if (s.result && s.result !== o.result) {
      const sol = s.result.solutions[s.variant], size = { devices: s.project.devices.length, cables: s.project.cables.length };
      if (sol) track('layout_computed', { ...size, parts: sol.metrics.parts, unrouted: sol.failed.length, errors: sol.issues.filter(i => i.level === 'error').length });
      else track('layout_failed', size);
    }
    if (s.msg !== o.msg && s.msg && pick(s.msg, 'en').startsWith('The calculation')) track('app_error', { message: mask(pick(s.msg, 'en')) });
  });
  let errors = 0;
  const failed = (m: unknown) => { if (errors++ < 5) track('app_error', { message: mask(String(m)) }); };
  addEventListener('error', e => failed(e.message));
  addEventListener('unhandledrejection', e => failed(e.reason));
  // where people stop: the screen they leave from and the furthest one they saw
  let last = '';
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) return;
    const at = { step_name: screenOf(), furthest: SCREENS[furthest] }, key = `${at.step_name}/${at.furthest}`;
    if (key !== last) { last = key; track('left_page', at); }
  });
}
