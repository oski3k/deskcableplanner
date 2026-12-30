/** Reads my-desk/desk.json, lists what is missing or lays out the cables and saves a project to load in the app. */
import { inLang } from '../src/i18n/lang';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { BRAND } from '../src/config/brand';
import { myDesk } from '../src/data/myDesk';
import { solve } from '../src/engine/solve';
import { validate } from '../src/engine/validate';
import { getSystem } from '../src/systems';

const file = process.argv[2] ?? 'my-desk/desk.json';
if (!existsSync(file)) { console.log(`File not found: ${file}.\nCopy my-desk/template.json as desk.json and enter your dimensions. Coordinates: x from the left edge, y from the front edge, seen from above.`); process.exit(1); }
const { project, missing, assumed } = myDesk(JSON.parse(readFileSync(file, 'utf8')));
if (assumed.length) console.log(`Typical values assumed (check them):\n- ${assumed.join('\n- ')}\n`);
if (!project) { console.log(`Missing data:\n- ${missing.join('\n- ')}`); process.exit(1); }
const r = solve(project), s = r.solutions[0], out = `my-desk/project.${BRAND.fileExt}`;
for (const i of s?.issues ?? r.issues) console.log(`[${i.level}] ${inLang(i.text)}${i.fix ? ` ${inLang(i.fix)}` : ''}`);
if (s) { const e = validate(project, s, getSystem(project.system)); console.log(`\n${inLang(s.title)}: ${(s.metrics.cableLength / 1000).toFixed(1)} m of cable, ${s.metrics.parts} prints, ${s.failed.length} cables without a route. Layout check: ${e.length ? e.join('; ') : 'no errors'}.`); }
writeFileSync(out, JSON.stringify(project, null, 1)); console.log(`Project saved to ${out}. Load it from the Project menu in the app.`);
