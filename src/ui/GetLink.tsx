import type { BomRow, Solution } from '../engine/types';
import { useStore } from '../state/store';
import type { PartInfo, SystemPack } from '../systems/types';
import { Icon } from './icons';
import { settingsOf } from './shopping';

/** Where to get the file of a part: the author's page, never a file of our own. Parts to buy have none. */
export interface PartLink { url: string; /** the name of the page */ title: string; /** a short name of the site */ site: string; /** the text of the link */ label: string }
export function partLink(pack: SystemPack, info: PartInfo): PartLink | null {
  const s = info.get ? pack.sources[info.get] : undefined; if (!s?.url) return null;
  const host = new URL(s.url).hostname.replace(/^www\./, ''), site = host === 'makerworld.com' ? 'MakerWorld' : host;
  return { url: s.url, title: s.title, site, label: info.settings.length ? `Open the generator on ${site}` : `Get it on ${site}` };
}
/** Every page the parts of a layout come from, once each, in the order of the list. */
export function partLinks(pack: SystemPack, rows: BomRow[]): (PartLink & { names: string[] })[] {
  const out: (PartLink & { names: string[] })[] = [];
  for (const r of rows) { const l = partLink(pack, r.info); if (!l) continue; const was = out.find(o => o.url === l.url); if (was) { if (!was.names.includes(r.info.name)) was.names.push(r.info.name); } else out.push({ ...l, names: [r.info.name] }); }
  return out;
}
const copy = async (text: string) => { const set = useStore.getState().set; try { await navigator.clipboard.writeText(text); set({ msg: 'Copied the generator settings.' }); } catch { prompt('Copy the settings', text); } };
/** The link to the author's page and, for a generator, a button that copies the settings to type in there. */
export function GetLink({ row, pack, sol, copyable = true }: { row: BomRow; pack: SystemPack; sol: Solution; copyable?: boolean }) {
  const l = partLink(pack, row.info); if (!l) return null; const set = settingsOf(row, sol);
  return <span className="get">
    <a className="link" href={l.url} target="_blank" rel="noopener noreferrer">{l.label}<Icon n="out" size={14} /></a>
    {copyable && set.length > 0 && <button className="link" onClick={() => void copy(set.map(([a, b]) => `${a}: ${b}`).join('\n'))}>Copy settings</button>}
  </span>;
}
