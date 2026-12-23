/** Tworzy docs/katalog-czesci.md z danych pakietu systemu, żeby dokument nie rozjechał się z aplikacją. */
import { writeFileSync } from 'node:fs';
import { DEFAULT_SYSTEM, getSystem } from '../src/systems';

const p = getSystem(DEFAULT_SYSTEM), C = { measured: 'zmierzony', documented: 'z dokumentacji', assumed: 'założony' }, U = { used: 'używana przez planer', catalog: 'tylko w katalogu', announced: 'zapowiedziana, brak plików' };
const o = [`# Katalog części: ${p.name}`, '', 'Plik tworzy `npm run katalog` z `src/systems/multiboard`. Nie edytuj ręcznie.', '', 'Pewność: **zmierzony** na prawdziwym elemencie, **z dokumentacji** autora lub publicznego kodu, **założony** przez nas. Dziś żaden wymiar nie jest zmierzony.', ''];
for (const g of [...new Set(p.catalog.map(e => e.group.pl))]) {
  o.push(`## ${g}`, '');
  for (const e of p.catalog.filter(x => x.group.pl === g)) {
    const s = p.sources[e.source];
    o.push(`### ${e.name.pl}`, '', `- Status: ${U[e.use]}`, `- Autor i licencja: ${s.author}, ${s.licence}`, `- Źródło: ${s.title}`, `- Długości i rozmiary: ${e.lengths.pl}`, `- Pojemność: ${e.capacity.pl}`, `- Mocowanie: ${e.mounting.pl}`, `- Druk: ${e.printing.pl}`, ...(e.note ? [`- Uwaga: ${e.note.pl}`] : []), '');
    if (e.dims.length) o.push('| Wymiar | Wartość | Pewność | Źródło | Uwaga |', '|---|---|---|---|---|', ...e.dims.map(({ label, dim }) => `| ${label.pl} | ${String(dim.v).replace('.', ',')} | ${C[dim.c]} | ${dim.src === 'own' ? 'GridRoute' : p.sources[dim.src]?.title ?? dim.src} | ${dim.note?.pl ?? ''} |`), '');
  }
}
o.push('## Źródła', '', ...Object.values(p.sources).filter(s => s.url).map(s => `- [${s.title}](${s.url}): ${s.author}, ${s.licence}`), '');
writeFileSync('docs/katalog-czesci.md', o.join('\n')); console.log(`docs/katalog-czesci.md: ${p.catalog.length} części`);
