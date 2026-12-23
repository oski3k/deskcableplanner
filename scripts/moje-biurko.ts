/** Czyta moje-biurko/biurko.json, wypisuje braki albo układa kable i zapisuje projekt do wczytania w aplikacji. */
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { BRAND } from '../src/config/brand';
import { mojeBiurko } from '../src/data/mojeBiurko';
import { solve } from '../src/engine/solve';
import { validate } from '../src/engine/validate';
import { getSystem } from '../src/systems';

const file = process.argv[2] ?? 'moje-biurko/biurko.json';
if (!existsSync(file)) { console.log(`Brak pliku ${file}.\nSkopiuj moje-biurko/wzor.json jako biurko.json i wpisz swoje wymiary. Współrzędne: x od lewej krawędzi, y od przedniej, patrząc z góry.`); process.exit(1); }
const { project, missing, assumed } = mojeBiurko(JSON.parse(readFileSync(file, 'utf8')));
if (assumed.length) console.log(`Przyjęte wartości typowe (sprawdź je):\n- ${assumed.join('\n- ')}\n`);
if (!project) { console.log(`Brakuje danych:\n- ${missing.join('\n- ')}`); process.exit(1); }
const r = solve(project), s = r.solutions[0], out = `moje-biurko/projekt.${BRAND.fileExt}`;
for (const i of s?.issues ?? r.issues) console.log(`[${i.level}] ${i.text.pl}${i.fix ? ` ${i.fix.pl}` : ''}`);
if (s) { const e = validate(project, s, getSystem(project.system)); console.log(`\n${s.title.pl}: ${(s.metrics.cableLength / 1000).toFixed(1)} m kabla, ${s.metrics.parts} wydruków, ${s.failed.length} kabli bez drogi. Kontrola układu: ${e.length ? e.join('; ') : 'bez błędów'}.`); }
writeFileSync(out, JSON.stringify(project, null, 1)); console.log(`Projekt zapisany w ${out}. W aplikacji: Projekt, Wczytaj projekt.`);
